from datetime import date

from fastapi import APIRouter, File, HTTPException, UploadFile
from sqlalchemy import select

from app.api.auth import Admin, Db
from app.engine.player_scoring import FEATURE_LABELS
from app.models import Formation, MetaEntry, ScoringWeight
from app.providers.tabular import validated_upload
from app.repositories.catalog import gameplay
from app.schemas import MetaInput, Mode, WeightInput

router = APIRouter(tags=['Meta and administration'])


@router.get('/meta')
def feed(db: Db, mode: Mode | None = None, gameplay_id: str | None = None):
    query = select(MetaEntry)
    if mode:
        query = query.where(MetaEntry.mode == mode)
    if gameplay_id:
        query = query.where(MetaEntry.gameplay_id == gameplay_id)
    rows = db.scalars(query.order_by(MetaEntry.observed_on.desc(), MetaEntry.matches.desc()).limit(150))
    fields = (
        'id',
        'gameplay_id',
        'mode',
        'formation_id',
        'observed_on',
        'source',
        'rank',
        'matches',
        'usage_pct',
        'status',
        'note',
        'updated_at',
    )
    return [dict((field, getattr(row, field)) for field in fields) for row in rows]


@router.post('/admin/meta/import', status_code=201)
async def import_meta(db: Db, admin: Admin, file: UploadFile = File(...)):
    rows = await validated_upload(file, MetaInput)
    for payload in rows:
        gameplay(db, payload.gameplay_id)
        if not db.get(Formation, payload.formation_id) or payload.observed_on > date.today():
            raise HTTPException(422, 'Sơ đồ không hợp lệ hoặc ngày quan sát ở tương lai.')
    db.add_all(MetaEntry(**payload.model_dump()) for payload in rows)
    db.commit()
    return {'imported': len(rows)}


@router.get('/admin/weights')
def weights(db: Db, admin: Admin):
    rows = db.scalars(select(ScoringWeight).order_by(ScoringWeight.mode, ScoringWeight.position))
    return dict(
        items=[dict(mode=row.mode, position=row.position, weights=row.values) for row in rows],
        labels=FEATURE_LABELS,
    )


@router.put('/admin/weights/{mode}/{position}')
def update_weight(mode: Mode, position: str, payload: WeightInput, db: Db, admin: Admin):
    row = db.get(ScoringWeight, (mode, position))
    if not row:
        raise HTTPException(404, 'Không tìm thấy bộ trọng số cho vị trí.')
    row.values = payload.weights
    db.commit()
    return dict(mode=mode, position=position, weights=row.values)
