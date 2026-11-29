from dataclasses import dataclass

from fastapi import HTTPException
from sqlalchemy import select

from app.engine.formation_optimizer import assign
from app.engine.squad_scoring import evaluate_squad
from app.engine.tactical_optimizer import choose_tactics
from app.engine.weights import POSITION_GROUPS
from app.models import Coach, SkillCoach, TacticalPreset
from app.providers.definitions import ROLE_OPTIONS
from app.repositories.catalog import (
    cards_by_id,
    color_data,
    formations_data,
    gameplay,
    load_weights,
    verified_meta,
)

BENCH = {f'bench-{i}' for i in range(1, 8)}


def fetch_staff(db):
    coaches = [
        dict(
            id=row.id,
            name=row.name,
            modes=row.modes,
            styles=row.styles,
            status=row.status,
            source=row.source,
            rationale=row.rationale,
        )
        for row in db.scalars(select(Coach).order_by(Coach.id))
    ]
    skills = [
        dict(
            id=row.id,
            name=row.name,
            positions=row.positions,
            modes=row.modes,
            stats=row.stats,
            status=row.status,
            source=row.source,
            rationale=row.rationale,
        )
        for row in db.scalars(select(SkillCoach).order_by(SkillCoach.id))
    ]
    return coaches, skills


def fetch_presets(db):
    return [
        dict(id=row.id, name=row.name, description=row.description, settings=row.settings)
        for row in db.scalars(select(TacticalPreset).order_by(TacticalPreset.id))
    ]


def check_members(db, squad, formations):
    formation = formations.get(squad.formation_id)
    if not formation:
        raise HTTPException(422, 'Sơ đồ không có trong danh mục.')
    positions = {slot['id'] for slot in formation['positions']}
    for member in squad.members:
        if member.slot not in positions | BENCH or (member.locked and member.slot in BENCH):
            raise HTTPException(422, 'Vị trí không thuộc sơ đồ hoặc không thể khóa ghế dự bị.')
    cards = cards_by_id(db, [member.card_id for member in squad.members])
    if len({card['player_id'] for card in cards.values()}) != len(cards):
        raise HTTPException(422, 'Một cầu thủ có nhiều mùa thẻ trong đội hình.')
    color = color_data(db, squad.color_id)
    return formation, cards, color


def check_tactics(db, tactics, formation, mode, version, staff=None):
    positions = {slot['id']: slot['position'] for slot in formation['positions']}
    coaches, skills = staff or fetch_staff(db)
    coach_ids = {row['id'] for row in coaches if mode in row['modes']}
    skill_rows = {row['id']: row for row in skills}
    if tactics.coach_id is not None and tactics.coach_id not in coach_ids:
        raise HTTPException(422, 'HLV trưởng không có trong danh mục của chế độ này.')
    rules = version.config
    for field, bounds in rules.get('controls', {}).items():
        if not bounds[0] <= getattr(tactics, field) <= bounds[1]:
            raise HTTPException(422, f'Tham số {field} vượt giới hạn cấu hình phiên bản.')
    for slot, instruction in tactics.individual.items():
        position = positions.get(slot)
        if not position or instruction.role not in ROLE_OPTIONS[POSITION_GROUPS[position]]:
            raise HTTPException(422, 'Vai trò không phù hợp với vị trí đang chọn.')
        valid = {key for key, row in skill_rows.items() if position in row['positions'] and mode in row['modes']}
        if not set(instruction.skills).issubset(valid) or len(instruction.skills) > rules.get(
            'skill_suggestions_per_player', 3
        ):
            raise HTTPException(422, 'Tổ hợp HLV kỹ năng không hợp lệ theo cấu hình phiên bản.')


@dataclass
class Context:
    formations: dict
    formation: dict
    cards: dict
    color: dict | None
    weights: dict
    meta: dict
    cap: int
    staff: tuple


def context(db, request):
    formations = formations_data(db)
    formation, cards, color = check_members(db, request.squad, formations)
    version = gameplay(db, request.gameplay_id)
    staff = fetch_staff(db)
    check_tactics(db, request.tactics, formation, request.mode, version, staff)
    return Context(
        formations,
        formation,
        cards,
        color,
        load_weights(db),
        verified_meta(db, request.mode, version.id),
        min(request.squad.salary_cap, version.salary_cap),
        staff,
    )


def analyze(request, data):
    assigned = {
        member.slot: data.cards[member.card_id] for member in request.squad.members if member.slot not in BENCH
    }
    return evaluate_squad(
        data.formation,
        assigned,
        request.tactics,
        request.mode,
        data.weights,
        data.cap,
        request.squad.budget,
        data.color,
        data.meta.get(data.formation['id']),
    )


def optimize(db, request, data, intent=None):
    if request.require_team_color and not data.color:
        raise HTTPException(422, 'Chọn Team Color trước khi bật ràng buộc.')
    original = {member.card_id: member for member in request.squad.members}
    starters = {member.card_id for member in request.squad.members if member.slot not in BENCH}
    if intent and intent.get('preserve_starters'):
        ids = starters
    else:
        ids = set(request.pool) if request.pool is not None else set(original)
    locks = [
        (
            member.slot,
            member.card_id,
            next(slot['position'] for slot in data.formation['positions'] if slot['id'] == member.slot),
        )
        for member in request.squad.members
        if member.locked
    ]
    if any(card_id not in ids for _, card_id, _ in locks):
        raise HTTPException(422, 'Tập cầu thủ phải chứa các cầu thủ đã khóa.')
    pool = list(cards_by_id(db, ids).values())
    formations = list(dict.fromkeys(request.formation_ids or data.formations))
    if set(formations).difference(data.formations):
        raise HTTPException(422, 'Có sơ đồ không thuộc danh mục tối ưu.')
    result = dict(
        mode=request.mode,
        candidates=len(pool),
        formations_tested=0,
        options=[],
        method='MILP theo vị trí; tìm kiếm heuristic trên các preset',
    )
    if len({card['player_id'] for card in pool}) < 11:
        return {**result, 'reason': 'Cần ít nhất 11 cầu thủ khác nhau để xếp đủ đội hình.'}
    constrained_request = request.model_copy(
        update={'squad': request.squad.model_copy(update={'salary_cap': data.cap})}
    )
    presets = fetch_presets(db)
    for formation_id in formations:
        result['formations_tested'] += 1
        formation = data.formations[formation_id]
        aligned = assign(
            formation,
            pool,
            request.mode,
            data.weights,
            data.cap,
            request.squad.budget,
            locks,
            data.color if request.require_team_color else None,
            starters,
        )
        if not aligned:
            continue
        tactical = choose_tactics(
            formation,
            aligned,
            constrained_request,
            data.weights,
            presets,
            *data.staff,
            data.color,
            data.meta.get(formation_id),
            intent.get('styles') if intent else None,
        )
        members = []
        for slot, card in aligned.items():
            old = original.get(card['id'])
            members.append(
                dict(
                    slot=slot,
                    card_id=card['id'],
                    upgrade=old.upgrade if old else 1,
                    level=old.level if old else 1,
                    locked=any(item[0] == slot for item in locks),
                )
            )
        warnings = tactical['analysis']['conflicts']
        result['options'].append(
            dict(
                formation_id=formation_id,
                members=members,
                player_names={slot: card['name'] for slot, card in aligned.items()},
                tradeoffs=[warning['title'] for warning in warnings]
                or ['Cần thử trong game với cùng chế độ và bậc xếp hạng.'],
                changes=len(set(card['id'] for card in aligned.values()) - starters),
                **tactical,
            )
        )
    result['options'].sort(
        key=lambda item: (-(item['analysis']['score'] or 0), item['changes'], item['formation_id'])
    )
    result['options'] = result['options'][:5]
    if not result['options']:
        result['reason'] = (
            'Chưa tìm được phương án thỏa vị trí thủ môn, lương, ngân sách, khóa vị trí và Team Color đã chọn.'
        )
    return result
