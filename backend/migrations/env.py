from alembic import context
from sqlalchemy import create_engine, pool

from app.core.config import Settings
from app.models import Base


def migrate(connection):
    if connection.dialect.name != 'sqlite':
        run_migrations(connection)
        return

    # A SQLite table rebuild must keep existing squad and stat references intact.
    raw = connection.connection.driver_connection
    foreign_keys = raw.execute('PRAGMA foreign_keys').fetchone()[0]
    raw.execute('PRAGMA foreign_keys = OFF')
    try:
        with connection.begin():
            connection.exec_driver_sql('BEGIN')
            run_migrations(connection)
            if connection.exec_driver_sql('PRAGMA foreign_key_check').fetchone():
                raise RuntimeError('SQLite migration produced an invalid foreign key reference.')
    finally:
        raw.execute(f'PRAGMA foreign_keys = {foreign_keys}')


def run_migrations(connection):
    context.configure(
        connection=connection,
        target_metadata=Base.metadata,
        compare_type=True,
        render_as_batch=connection.dialect.name == 'sqlite',
    )
    with context.begin_transaction():
        context.run_migrations()


if context.is_offline_mode():
    context.configure(
        url=Settings.from_env().database_url,
        target_metadata=Base.metadata,
        literal_binds=True,
        dialect_opts={'paramstyle': 'named'},
    )
    with context.begin_transaction():
        context.run_migrations()
elif context.config.attributes.get('connection') is not None:
    migrate(context.config.attributes['connection'])
else:
    bind = create_engine(Settings.from_env().database_url, poolclass=pool.NullPool)
    with bind.connect() as connection:
        migrate(connection)
