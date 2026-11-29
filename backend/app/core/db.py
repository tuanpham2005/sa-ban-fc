from collections.abc import Iterator

from fastapi import Request
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool


def make_session_factory(url: str) -> sessionmaker[Session]:
    if url.startswith('sqlite'):
        options = {'poolclass': StaticPool} if url.endswith(':memory:') else {}
        engine = create_engine(url, connect_args={'check_same_thread': False}, **options)

        @event.listens_for(engine, 'connect')
        def set_sqlite_constraints(connection, _record):
            with connection:
                cursor = connection.cursor()
                cursor.execute('PRAGMA foreign_keys = ON')
                cursor.execute('PRAGMA busy_timeout = 5000')
                cursor.close()
    else:
        engine = create_engine(url, pool_pre_ping=True)
    return sessionmaker(engine, expire_on_commit=False)


def session(request: Request) -> Iterator[Session]:
    with request.app.state.sessions() as db:
        yield db
