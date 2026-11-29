from fastapi import APIRouter, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.api.auth import Db, SignedIn, Viewer
from app.api.squads import owned_squad, squad_data
from app.models import CommunityPost, Favorite
from app.schemas import PostInput

router = APIRouter(prefix='/community', tags=['Community'])


@router.get('')
def posts(db: Db, user: Viewer):
    counts = (
        select(Favorite.post_id, func.count(Favorite.user_id).label('total')).group_by(Favorite.post_id).subquery()
    )
    own = set(db.scalars(select(Favorite.post_id).where(Favorite.user_id == user.id))) if user else set()
    rows = db.execute(
        select(CommunityPost, counts.c.total)
        .outerjoin(counts, counts.c.post_id == CommunityPost.id)
        .order_by(CommunityPost.id.desc())
        .limit(60)
    )
    return [
        dict(
            id=row.id,
            title=row.title,
            body=row.body,
            author=row.user.display_name,
            created_at=row.created_at,
            formation_id=row.squad_snapshot.get('formation_id'),
            favorites=count or 0,
            favorite=row.id in own,
        )
        for row, count in rows
    ]


@router.post('', status_code=201)
def add_post(payload: PostInput, db: Db, user: SignedIn):
    source = squad_data(owned_squad(db, user, payload.squad_id)) if payload.squad_id else None
    snapshot = {key: source[key] for key in ('formation_id', 'members', 'tactics')} if source else {}
    row = CommunityPost(user_id=user.id, title=payload.title, body=payload.body, squad_snapshot=snapshot)
    db.add(row)
    db.commit()
    return {'id': row.id}


@router.get('/{post_id}/tactics')
def shared_tactics(post_id: int, db: Db):
    row = db.get(CommunityPost, post_id)
    if not row or not row.squad_snapshot:
        raise HTTPException(404, 'Bài viết không có cấu hình đội.')
    return row.squad_snapshot


@router.put('/{post_id}/favorite', status_code=204)
def favorite(post_id: int, db: Db, user: SignedIn):
    if not db.get(CommunityPost, post_id):
        raise HTTPException(404, 'Không tìm thấy bài viết.')
    if db.get(Favorite, (user.id, post_id)) is None:
        db.add(Favorite(user_id=user.id, post_id=post_id))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            if not db.get(Favorite, (user.id, post_id)):
                raise


@router.delete('/{post_id}/favorite', status_code=204)
def unfavorite(post_id: int, db: Db, user: SignedIn):
    db.execute(delete(Favorite).where(Favorite.user_id == user.id, Favorite.post_id == post_id))
    db.commit()
