from alembic import context
from sqlalchemy import create_engine, pool

from app.core.config import Settings
from app.models import Base


def migrate(connection):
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
