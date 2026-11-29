from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.orm.exc import StaleDataError

from app.api.auth import Db, SignedIn
from app.engine.weights import POSITION_GROUPS
from app.models import IndividualTactics, Match, PlayerSkillCoach, Squad, SquadPlayer, SquadVersion, TeamTactics
from app.providers.definitions import ROLE_OPTIONS
from app.repositories.catalog import formations_data, gameplay
from app.schemas import Mode, SaveTactics, SquadInput, SquadUpdate
from app.services.analysis import check_members, check_tactics, fetch_staff

router = APIRouter(prefix='/squads', tags=['Squads'])


def owned_squad(db, user, squad_id):
    squad = db.scalar(select(Squad).where(Squad.id == squad_id, Squad.user_id == user.id))
    if not squad:
        raise HTTPException(404, 'Không tìm thấy đội hình.')
    return squad


def squad_data(squad):
    tactics = {
        item.mode: dict(
            gameplay_id=item.gameplay_id,
            tactics={
                **item.settings,
                'coach_id': item.coach_id,
                'individual': {
                    role.slot: dict(role=role.role, skills=[skill.skill_id for skill in role.skills])
                    for role in item.instructions
                },
            },
        )
        for item in squad.tactics
    }
    return dict(
        id=squad.id,
        name=squad.name,
        formation_id=squad.formation_id,
        color_id=squad.color_id,
        salary_cap=squad.salary_cap,
        budget=squad.budget,
        revision=squad.revision,
        updated_at=squad.updated_at,
        members=[
            dict(
                slot=member.slot,
                card_id=member.card_id,
                upgrade=member.upgrade,
                level=member.level,
                locked=member.locked,
            )
            for member in squad.members
        ],
        tactics=tactics,
    )


def record_version(db, row):
    data = squad_data(row)
    data.pop('updated_at', None)
    db.add(SquadVersion(squad_id=row.id, revision=row.revision, snapshot=data))


def replace_members(database, row, payload):
    row.members.clear()
    database.flush()
    row.members = [SquadPlayer(**member.model_dump()) for member in payload.members]


def keep_applicable_instructions(db, row, formation):
    positions = {slot['id']: slot['position'] for slot in formation['positions']}
    _, skills = fetch_staff(db)
    valid_skills = {skill['id']: skill for skill in skills}
    for tactic in row.tactics:
        for role in list(tactic.instructions):
            position = positions.get(role.slot)
            if not position or role.role not in ROLE_OPTIONS[POSITION_GROUPS[position]]:
                tactic.instructions.remove(role)
                continue
            role.skills[:] = [
                skill for skill in role.skills if position in valid_skills[skill.skill_id]['positions']
            ]


def save_revision(db, row, revision):
    if row.revision != revision:
        raise HTTPException(409, 'Đội hình đã được chỉnh ở nơi khác. Tải lại trước khi lưu.')
    row.revision += 1
    try:
        db.flush()
    except StaleDataError as exc:
        db.rollback()
        raise HTTPException(409, 'Đội hình vừa được chỉnh ở nơi khác. Tải lại trước khi lưu.') from exc


@router.get('')
def squads(db: Db, user: SignedIn):
    return [
        squad_data(row)
        for row in db.scalars(
            select(Squad).where(Squad.user_id == user.id).order_by(Squad.updated_at.desc(), Squad.id.desc())
        )
    ]


@router.post('', status_code=201)
def create_squad(payload: SquadInput, db: Db, user: SignedIn):
    check_members(db, payload, formations_data(db))
    row = Squad(
        user_id=user.id,
        **payload.model_dump(exclude={'members'}),
        members=[SquadPlayer(**member.model_dump()) for member in payload.members],
    )
    db.add(row)
    db.flush()
    record_version(db, row)
    db.commit()
    return squad_data(row)


@router.get('/{squad_id}')
def read_squad(squad_id: int, db: Db, user: SignedIn):
    return squad_data(owned_squad(db, user, squad_id))


@router.put('/{squad_id}')
def update_squad(squad_id: int, payload: SquadUpdate, db: Db, user: SignedIn):
    row = owned_squad(db, user, squad_id)
    formation, _, _ = check_members(db, payload, formations_data(db))
    save_revision(db, row, payload.revision)
    changed = row.formation_id != payload.formation_id
    for key, value in payload.model_dump(exclude={'members', 'revision'}).items():
        setattr(row, key, value)
    replace_members(db, row, payload)
    if changed:
        keep_applicable_instructions(db, row, formation)
    db.flush()
    record_version(db, row)
    db.commit()
    return squad_data(row)


@router.post('/{squad_id}/copy', status_code=201)
def copy_squad(squad_id: int, db: Db, user: SignedIn):
    original = owned_squad(db, user, squad_id)
    row = Squad(
        user_id=user.id,
        name=f'Bản sao · {original.name}'[:80],
        formation_id=original.formation_id,
        color_id=original.color_id,
        salary_cap=original.salary_cap,
        budget=original.budget,
        members=[
            SquadPlayer(
                slot=item.slot, card_id=item.card_id, upgrade=item.upgrade, level=item.level, locked=item.locked
            )
            for item in original.members
        ],
        tactics=[
            TeamTactics(
                mode=tactic.mode,
                gameplay_id=tactic.gameplay_id,
                coach_id=tactic.coach_id,
                settings=tactic.settings,
                instructions=[
                    IndividualTactics(
                        slot=role.slot,
                        role=role.role,
                        skills=[PlayerSkillCoach(skill_id=skill.skill_id) for skill in role.skills],
                    )
                    for role in tactic.instructions
                ],
            )
            for tactic in original.tactics
        ],
    )
    db.add(row)
    db.flush()
    record_version(db, row)
    db.commit()
    return squad_data(row)


@router.get('/{squad_id}/versions')
def versions(squad_id: int, db: Db, user: SignedIn):
    owned_squad(db, user, squad_id)
    rows = db.scalars(
        select(SquadVersion)
        .where(SquadVersion.squad_id == squad_id)
        .order_by(SquadVersion.revision.desc())
        .limit(50)
    )
    return [dict(revision=row.revision, created_at=row.created_at, snapshot=row.snapshot) for row in rows]


@router.put('/{squad_id}/tactics/{mode}')
def save_tactics(squad_id: int, mode: Mode, payload: SaveTactics, db: Db, user: SignedIn):
    row = owned_squad(db, user, squad_id)
    formation = formations_data(db)[row.formation_id]
    version = gameplay(db, payload.gameplay_id)
    check_tactics(db, payload.tactics, formation, mode, version)
    save_revision(db, row, payload.revision)
    item = next((record for record in row.tactics if record.mode == mode), None)
    if item is None:
        item = TeamTactics(mode=mode, gameplay_id=version.id, settings={})
        row.tactics.append(item)
    else:
        item.instructions.clear()
        db.flush()
    item.gameplay_id = version.id
    item.coach_id = payload.tactics.coach_id
    item.settings = payload.tactics.model_dump(exclude={'individual', 'coach_id'})
    item.instructions = [
        IndividualTactics(
            slot=slot, role=role.role, skills=[PlayerSkillCoach(skill_id=skill_id) for skill_id in role.skills]
        )
        for slot, role in payload.tactics.individual.items()
    ]
    db.flush()
    record_version(db, row)
    db.commit()
    return squad_data(row)


@router.delete('/{squad_id}', status_code=204)
def delete_squad(squad_id: int, db: Db, user: SignedIn):
    row = owned_squad(db, user, squad_id)
    if db.scalar(select(Match.id).where(Match.squad_id == squad_id).limit(1)):
        raise HTTPException(409, 'Đội hình còn gắn với trận đã ghi.')
    db.delete(row)
    db.commit()
