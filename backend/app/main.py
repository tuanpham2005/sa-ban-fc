from contextlib import asynccontextmanager
from pathlib import Path
from threading import BoundedSemaphore

from alembic import command
from alembic.config import Config
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api import auth, catalog, community, intelligence, matches, meta, squads
from app.core.config import Settings
from app.core.db import make_session_factory
from app.providers.catalog import seed_catalog

BACKEND = Path(__file__).resolve().parents[1]


def upgrade_db(engine):
    configuration = Config(str(BACKEND / 'alembic.ini'))
    with engine.connect() as connection:
        configuration.attributes['connection'] = connection
        command.upgrade(configuration, 'head')


def create_app(settings: Settings | None = None):
    settings = settings or Settings.from_env()
    sessions = make_session_factory(settings.database_url)

    @asynccontextmanager
    async def lifespan(app):
        if not settings.production:
            upgrade_db(sessions.kw['bind'])
            with sessions() as session:
                seed_catalog(session, settings.seed_demo)
        yield
        sessions.kw['bind'].dispose()

    application = FastAPI(
        title='FC Tactics AI',
        version='0.1.0',
        docs_url='/api/docs',
        redoc_url=None,
        openapi_url='/api/openapi.json',
        lifespan=lifespan,
    )
    application.state.sessions = sessions
    application.state.settings = settings
    application.state.compute = BoundedSemaphore(2)
    application.state.login_limit = auth.LoginLimit()

    @application.middleware('http')
    async def browser_origin(request: Request, call_next):
        origin = request.headers.get('origin')
        if request.method not in {'GET', 'HEAD', 'OPTIONS'} and origin and origin not in settings.allowed_origins:
            return JSONResponse({'detail': 'Nguồn yêu cầu không được phép.'}, status_code=403)
        response = await call_next(request)
        response.headers.setdefault('X-Content-Type-Options', 'nosniff')
        if request.url.path.startswith(
            ('/api/auth', '/api/squads', '/api/matches', '/api/coach', '/api/community', '/api/admin')
        ):
            response.headers['Cache-Control'] = 'no-store'
        return response

    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.allowed_origins),
        allow_credentials=True,
        allow_methods=['GET', 'POST', 'PUT', 'DELETE'],
        allow_headers=['Content-Type'],
    )

    @application.exception_handler(RequestValidationError)
    async def validation_error(_request, error):
        fields = [
            dict(field='.'.join(str(part) for part in item['loc'][1:]), message=item['msg'])
            for item in error.errors()[:15]
        ]
        return JSONResponse({'detail': 'Dữ liệu nhập chưa hợp lệ.', 'fields': fields}, status_code=422)

    @application.get('/api/health', tags=['System'])
    def health(db: auth.Db):
        db.execute(text('SELECT 1'))
        return {'status': 'ok', 'database': db.bind.dialect.name, 'llm_configured': bool(settings.openai_key)}

    for module in (auth, catalog, squads, intelligence, matches, meta, community):
        application.include_router(module.router, prefix='/api')
    return application


app = create_app()
