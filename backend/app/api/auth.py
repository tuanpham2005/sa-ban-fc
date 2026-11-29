from datetime import UTC, datetime, timedelta
from threading import Lock
from time import monotonic
from typing import Annotated

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.db import session
from app.models import User
from app.schemas import Credentials, Register

router = APIRouter(prefix='/auth', tags=['Authentication'])
PASSWORDS = PasswordHash.recommended()
DUMMY_HASH = PASSWORDS.hash('unused timing equalizer')
COOKIE = 'fc_tactics_session'
Db = Annotated[Session, Depends(session)]


class LoginLimit:
    def __init__(self):
        self.lock = Lock()
        self.entries = {}

    def check(self, request: Request):
        client = request.client.host if request.client else 'unknown'
        now = monotonic()
        with self.lock:
            if len(self.entries) > 2048:
                self.entries = {key: value for key, value in self.entries.items() if now - value[0] < 60}
                if len(self.entries) > 2048 and client not in self.entries:
                    raise HTTPException(429, 'Hãy thử lại sau ít phút.')
            start, attempts = self.entries.get(client, (now, 0))
            if now - start >= 60:
                start, attempts = now, 0
            if attempts >= 20:
                raise HTTPException(429, 'Quá nhiều yêu cầu đăng nhập. Vui lòng thử lại sau một phút.')
            self.entries[client] = (start, attempts + 1)


def user_data(user):
    return dict(id=user.id, display_name=user.display_name, email=user.email, role=user.role_name)


def set_session(user, request, response):
    settings = request.app.state.settings
    start = datetime.now(UTC)
    token = jwt.encode(
        {
            'sub': str(user.id),
            'iss': 'fc-tactics-ai',
            'iat': start,
            'exp': start + timedelta(minutes=settings.jwt_minutes),
        },
        settings.jwt_secret,
        algorithm='HS256',
    )
    response.set_cookie(
        COOKIE,
        token,
        httponly=True,
        secure=settings.production,
        samesite='lax',
        max_age=settings.jwt_minutes * 60,
        path='/api',
    )


def current_user(request: Request, db: Db) -> User | None:
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    try:
        claims = jwt.decode(
            token,
            request.app.state.settings.jwt_secret,
            algorithms=['HS256'],
            issuer='fc-tactics-ai',
            options={'require': ['sub', 'iat', 'exp']},
        )
        return db.get(User, int(claims['sub']))
    except (jwt.InvalidTokenError, ValueError, TypeError):
        return None


def require_user(user: Annotated[User | None, Depends(current_user)]) -> User:
    if not user:
        raise HTTPException(401, 'Đăng nhập để lưu và truy cập dữ liệu cá nhân.')
    return user


def require_admin(user: Annotated[User, Depends(require_user)]) -> User:
    if user.role_name != 'admin':
        raise HTTPException(403, 'Tác vụ cần quyền quản trị.')
    return user


Viewer = Annotated[User | None, Depends(current_user)]
SignedIn = Annotated[User, Depends(require_user)]
Admin = Annotated[User, Depends(require_admin)]


@router.post('/register', status_code=201)
def register(payload: Register, request: Request, response: Response, db: Db):
    request.app.state.login_limit.check(request)
    user = User(
        email=payload.email,
        display_name=payload.display_name,
        password_hash=PASSWORDS.hash(payload.password),
        role_name='member',
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, 'Email đã được sử dụng.') from exc
    set_session(user, request, response)
    return user_data(user)


@router.post('/login')
def login(payload: Credentials, request: Request, response: Response, db: Db):
    request.app.state.login_limit.check(request)
    user = db.scalar(select(User).where(User.email == payload.email))
    authentic = PASSWORDS.verify(payload.password, user.password_hash if user else DUMMY_HASH)
    if not user or not authentic:
        raise HTTPException(401, 'Email hoặc mật khẩu sai.')
    set_session(user, request, response)
    return user_data(user)


@router.get('/me')
def me(user: Viewer):
    return user_data(user) if user else None


@router.post('/logout', status_code=204)
def logout(request: Request):
    response = Response(status_code=204)
    response.delete_cookie(
        COOKIE, path='/api', httponly=True, secure=request.app.state.settings.production, samesite='lax'
    )
    return response
