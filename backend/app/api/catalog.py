from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import Field
from sqlalchemy import case, func, select

from app.api.auth import Db
from app.engine.player_scoring import score_player
from app.engine.weights import POSITION_GROUPS, STATS
from app.models import (
    CardPosition,
    CardSeason,
    Club,
    GameplayVersion,
    Nationality,
    Player,
    PlayerCard,
    ScoringWeight,
    TeamColor,
)
from app.providers.catalog import search_key
from app.providers.definitions import GAMEPLAY_ID, ROLE_LABELS, ROLE_OPTIONS
from app.repositories.catalog import FIFAADDICT_CARD_URL, card_data, formations_data
from app.schemas import Mode
from app.services.analysis import fetch_presets, fetch_staff

router = APIRouter(tags=['Catalog'])

GARENA_STARTER = (
    ('Trần Trung Kiên', '26VB'),
    ('Đoàn Văn Hậu', '26VB'),
    ('Bùi Hoàng Việt Anh', '26VB'),
    ('Đỗ Duy Mạnh', '26VB'),
    ('Park Ji Sung', 'IP'),
    ('Nguyễn Hoàng Đức', '26VB'),
    ('Nguyễn Quang Hải', '26VB'),
    ('Nguyễn Hai Long', '26VB'),
    ('Khuất Văn Khang', '26VB'),
    ('Nguyễn Xuân Son', '26VB'),
    ('Đỗ Hoàng Hên', '26VB'),
)


@router.get('/catalog')
def catalog(db: Db):
    coaches, skills = fetch_staff(db)
    roles = {
        position: [{'id': key, 'label': ROLE_LABELS[key]} for key in ROLE_OPTIONS[group]]
        for position, group in POSITION_GROUPS.items()
    }
    return dict(
        formations=list(formations_data(db).values()),
        presets=fetch_presets(db),
        coaches=coaches,
        skills=skills,
        colors=[
            dict(id=item.id, name=item.name, required=item.required, status=item.status)
            for item in db.scalars(select(TeamColor).order_by(TeamColor.name))
        ],
        gameplay=[
            dict(
                id=item.id,
                name=item.name,
                released_on=item.released_on,
                salary_cap=item.salary_cap,
                source=item.source,
                config=item.config,
            )
            for item in db.scalars(select(GameplayVersion).order_by(GameplayVersion.released_on.desc()))
        ],
        roles=roles,
        statistics=STATS,
        clubs=[dict(id=item.id, name=item.name) for item in db.scalars(select(Club).order_by(Club.name))],
        countries=[
            dict(id=item.code, name=item.name)
            for item in db.scalars(select(Nationality).order_by(Nationality.name))
        ],
        seasons=[
            dict(id=item.code, name=item.name) for item in db.scalars(select(CardSeason).order_by(CardSeason.code))
        ],
    )


@router.get('/players')
def players(
    db: Db,
    q: Annotated[str, Query(max_length=100)] = '',
    position: str = '',
    club: str = '',
    nationality: str = '',
    season: str = '',
    status: str = '',
    provider: Literal['fifaaddict_vn'] | None = None,
    card_id: Annotated[list[Annotated[int, Field(ge=1)]] | None, Query(max_length=3)] = None,
    max_salary: Annotated[int, Query(ge=1, le=99)] = 99,
    min_ovr: Annotated[int, Query(ge=1, le=160)] = 1,
    max_bp: Annotated[int | None, Query(ge=0, le=9_000_000_000_000_000)] = None,
    page: Annotated[int, Query(ge=1, le=10000)] = 1,
    limit: Annotated[int, Query(ge=1, le=80)] = 24,
):
    conditions = [PlayerCard.salary <= max_salary, PlayerCard.ovr >= min_ovr]
    if q.strip():
        conditions.append(Player.search_name.contains(search_key(q), autoescape=True))
    if position:
        conditions.append(PlayerCard.positions.any(CardPosition.position == position))
    if club:
        conditions.append(Player.club_id == club)
    if nationality:
        conditions.append(Player.nationality_code == nationality)
    if season:
        conditions.append(PlayerCard.season_code == season)
    if status:
        conditions.append(PlayerCard.status == status)
    fifaaddict = PlayerCard.source.startswith(FIFAADDICT_CARD_URL, autoescape=True)
    if provider == 'fifaaddict_vn':
        conditions.append(fifaaddict)
    if card_id is not None:
        conditions.append(PlayerCard.id.in_(card_id))
    if max_bp is not None:
        conditions.append(PlayerCard.bp <= max_bp)
    total = db.scalar(select(func.count(PlayerCard.id)).join(Player).where(*conditions))
    items = db.scalars(
        select(PlayerCard)
        .join(Player)
        .where(*conditions)
        .order_by(
            case((PlayerCard.published_on.is_not(None), 0), (fifaaddict, 1), else_=2),
            PlayerCard.ovr.desc(),
            PlayerCard.id,
        )
        .offset((page - 1) * limit)
        .limit(limit)
    ).all()
    return dict(items=[card_data(card) for card in items], total=total, page=page, limit=limit)


@router.get('/players/{card_id}')
def player(card_id: int, db: Db):
    card = db.get(PlayerCard, card_id)
    if not card:
        raise HTTPException(404, 'Không tìm thấy thẻ cầu thủ.')
    return card_data(card)


@router.get('/players/{card_id}/score')
def player_score(card_id: int, position: str, mode: Mode, db: Db):
    card = db.get(PlayerCard, card_id)
    weights = db.get(ScoringWeight, (mode, position))
    if not card or not weights:
        raise HTTPException(404, 'Không tìm thấy thẻ hoặc vị trí.')
    return score_player(card_data(card), position, weights.values)


@router.get('/catalog/demo')
def demo(db: Db):
    formation = formations_data(db)['4-2-3-1']
    version = db.get(GameplayVersion, GAMEPLAY_ID)
    cards = list(
        db.scalars(
            select(PlayerCard)
            .where(PlayerCard.status == 'demo', PlayerCard.season_code == 'DEMO-26')
            .order_by(PlayerCard.id)
            .limit(18)
        )
    )
    # The seed order mirrors the 4-2-3-1, with the second goalkeeper starting the bench.
    ordered = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    members = [
        dict(slot=slot['id'], card_id=cards[index].id, upgrade=1, level=1, locked=False)
        for index, slot in zip(ordered, formation['positions'], strict=True)
        if index < len(cards)
    ]
    members.extend(
        dict(slot=f'bench-{index}', card_id=card.id, upgrade=1, level=1, locked=False)
        for index, card in enumerate(cards[11:], start=1)
    )
    return dict(
        name='Đội hình demo' if cards else 'Đội hình mới',
        formation_id=formation['id'],
        members=members,
        salary_cap=version.salary_cap,
        color_id=None,
        budget=None,
        cards=[card_data(card) for card in cards],
    )


@router.get('/catalog/starter')
def starter(db: Db):
    formation = formations_data(db)['3-4-3']
    version = db.get(GameplayVersion, GAMEPLAY_ID)
    names = [name for name, _ in GARENA_STARTER]
    rows = db.scalars(
        select(PlayerCard)
        .join(Player)
        .where(Player.name.in_(names), PlayerCard.status == 'verified', PlayerCard.published_on.is_not(None))
    )
    by_name_season = {(card.player.name, card.season_code): card_data(card) for card in rows}
    cards = [by_name_season[key] for key in GARENA_STARTER if key in by_name_season]
    if len(cards) != 11:
        raise HTTPException(503, 'Danh mục cầu thủ chưa được nạp đầy đủ.')
    return dict(
        name='Đội mẫu · Thẻ Garena VN',
        formation_id=formation['id'],
        salary_cap=version.salary_cap,
        color_id=None,
        budget=None,
        members=[
            dict(slot=slot['id'], card_id=card['id'], upgrade=1, level=1, locked=False)
            for slot, card in zip(formation['positions'], cards, strict=True)
        ],
        cards=cards,
    )
