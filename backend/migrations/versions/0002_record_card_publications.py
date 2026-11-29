"""Record the date of card snapshots and allow unpublished work rates."""

import sqlalchemy as sa
from alembic import op

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('player_cards') as batch:
        batch.alter_column('attack_work', existing_type=sa.Integer(), nullable=True)
        batch.alter_column('defense_work', existing_type=sa.Integer(), nullable=True)
        batch.add_column(sa.Column('published_on', sa.Date(), nullable=True))


def downgrade():
    cards = sa.table('player_cards', sa.column('attack_work'), sa.column('defense_work'))
    missing_work = (
        sa.select(sa.literal(1))
        .where(sa.or_(cards.c.attack_work.is_(None), cards.c.defense_work.is_(None)))
        .limit(1)
    )
    if op.get_bind().scalar(missing_work) is not None:
        raise RuntimeError('The previous schema cannot store cards with unpublished work rates.')
    with op.batch_alter_table('player_cards') as batch:
        batch.alter_column('attack_work', existing_type=sa.Integer(), nullable=False)
        batch.alter_column('defense_work', existing_type=sa.Integer(), nullable=False)
        batch.drop_column('published_on')
