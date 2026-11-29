from fastapi import APIRouter, File, HTTPException, UploadFile
from sqlalchemy import select

from app.api.auth import Db, SignedIn
from app.api.squads import owned_squad
from app.models import Formation, Match, MatchStat
from app.providers.tabular import validated_upload
from app.repositories.catalog import gameplay
from app.schemas import MatchInput, Mode
from app.services.analytics import match_data, report

router = APIRouter(prefix='/matches', tags=['Match Analytics'])
STAT_FIELDS = {'shots', 'on_target', 'possession', 'pass_accuracy', 'scorers', 'defensive_errors'}


def dataset(db, user, mode=None, gameplay_id=None, rank=None):
    query = select(Match).where(Match.user_id == user.id)
    for field, value in [(Match.mode, mode), (Match.gameplay_id, gameplay_id), (Match.rank, rank)]:
        if value:
            query = query.where(field == value)
    return [
        match_data(row) for row in db.scalars(query.order_by(Match.played_on.desc(), Match.id.desc()).limit(5000))
    ]


def prepare(db, user, payload, row=None):
    gameplay(db, payload.gameplay_id)
    if not db.get(Formation, payload.formation_id):
        raise HTTPException(422, 'Sơ đồ không có trong danh mục.')
    if payload.squad_id is not None:
        owned_squad(db, user, payload.squad_id)
    values = payload.model_dump(exclude=STAT_FIELDS)
    stats = payload.model_dump(include=STAT_FIELDS)
    if row is None:
        return Match(user_id=user.id, stats=MatchStat(**stats), **values)
    for key, value in values.items():
        setattr(row, key, value)
    if row.stats is None:
        row.stats = MatchStat(**stats)
    else:
        for key, value in stats.items():
            setattr(row.stats, key, value)
    return row


def owned_match(db, user, match_id):
    row = db.scalar(select(Match).where(Match.user_id == user.id, Match.id == match_id))
    if not row:
        raise HTTPException(404, 'Không tìm thấy trận.')
    return row


@router.get('')
def matches(
    db: Db, user: SignedIn, mode: Mode | None = None, gameplay_id: str | None = None, rank: str | None = None
):
    items = dataset(db, user, mode, gameplay_id, rank)
    return dict(items=items[:100], total=len(items), sample_limit=5000, analytics=report(items))


@router.post('', status_code=201)
def add(payload: MatchInput, db: Db, user: SignedIn):
    row = prepare(db, user, payload)
    db.add(row)
    db.commit()
    return match_data(row)


@router.post('/import', status_code=201)
async def import_matches(db: Db, user: SignedIn, file: UploadFile = File(...)):
    payloads = await validated_upload(file, MatchInput)
    rows = [prepare(db, user, payload) for payload in payloads]
    db.add_all(rows)
    db.commit()
    return {'imported': len(rows)}


@router.put('/{match_id}')
def update(match_id: int, payload: MatchInput, db: Db, user: SignedIn):
    row = prepare(db, user, payload, owned_match(db, user, match_id))
    db.commit()
    return match_data(row)


@router.delete('/{match_id}', status_code=204)
def remove(match_id: int, db: Db, user: SignedIn):
    db.delete(owned_match(db, user, match_id))
    db.commit()
