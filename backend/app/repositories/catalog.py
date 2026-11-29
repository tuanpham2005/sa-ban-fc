from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Formation, GameplayVersion, MetaEntry, PlayerCard, ScoringWeight, TeamColor
from app.providers.definitions import FORMATION_ROWS

FIFAADDICT_CARD_URL = 'https://vn.fifaaddict.com/fo4db/pid'


def card_data(card: PlayerCard) -> dict:
    player = card.player
    return dict(
        id=card.id,
        player_id=player.id,
        name=player.name,
        season=card.season_code,
        ovr=card.ovr,
        salary=card.salary,
        bp=card.bp,
        nationality=player.nationality.name,
        nationality_code=player.nationality_code,
        club=player.club.name,
        club_id=player.club_id,
        height_cm=player.height_cm,
        weight_kg=player.weight_kg,
        body=player.body,
        foot=player.foot,
        weak_foot=player.weak_foot,
        skill=player.skill,
        positions=[item.position for item in card.positions],
        attack_work=card.attack_work,
        defense_work=card.defense_work,
        stats={stat.key: stat.value for stat in card.stats},
        traits=[trait.name for trait in card.traits],
        team_colors=[color.color_id for color in card.colors],
        status=card.status,
        source=card.source,
        published_on=card.published_on,
        fifaaddict=card.source.startswith(FIFAADDICT_CARD_URL),
    )


def cards_by_id(db: Session, ids) -> dict:
    ids = set(ids)
    if not ids:
        return {}
    found = {
        card.id: card_data(card) for card in db.scalars(select(PlayerCard).where(PlayerCard.id.in_(ids))).all()
    }
    if ids.difference(found):
        raise HTTPException(422, 'Một hoặc nhiều thẻ không tồn tại trong danh mục.')
    return found


def formation_data(item: Formation) -> dict:
    return dict(
        id=item.id,
        name=item.name,
        description=item.description,
        positions=[dict(id=slot.id, position=slot.position, x=slot.x, y=slot.y) for slot in item.positions],
    )


def formations_data(db) -> dict:
    items = {item.id: formation_data(item) for item in db.scalars(select(Formation)).all()}
    return {
        code: items[code] for code in [*FORMATION_ROWS, *set(items).difference(FORMATION_ROWS)] if code in items
    }


def color_data(db, color_id):
    if color_id is None:
        return None
    color = db.get(TeamColor, color_id)
    if not color:
        raise HTTPException(422, 'Team Color không có trong danh mục.')
    return dict(id=color.id, name=color.name, required=color.required, status=color.status)


def gameplay(db, version_id):
    version = db.get(GameplayVersion, version_id)
    if not version:
        raise HTTPException(422, 'Phiên bản gameplay không có trong danh mục.')
    return version


def load_weights(db):
    return {(item.mode, item.position): item.values for item in db.scalars(select(ScoringWeight)).all()}


def verified_meta(db, mode, version):
    items = db.scalars(
        select(MetaEntry)
        .where(
            MetaEntry.mode == mode,
            MetaEntry.gameplay_id == version,
            MetaEntry.status == 'verified',
            MetaEntry.matches >= 30,
        )
        .order_by(MetaEntry.observed_on.desc(), MetaEntry.id.desc())
    ).all()
    if not items:
        return {}
    latest = items[0]
    sample = {
        item.formation_id: item.usage_pct
        for item in reversed(items)
        if (item.observed_on, item.source, item.rank) == (latest.observed_on, latest.source, latest.rank)
    }
    peak = max(sample.values(), default=0)
    return {key: score / peak * 100 for key, score in sample.items()} if peak else {}
