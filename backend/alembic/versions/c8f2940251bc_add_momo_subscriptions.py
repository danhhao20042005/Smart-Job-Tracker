"""add_momo_subscriptions

Revision ID: c8f2940251bc
Revises: 519f4415841a
Create Date: 2026-11-08 21:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'c8f2940251bc'
down_revision: Union[str, Sequence[str], None] = '519f4415841a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    user_columns = {column["name"] for column in inspector.get_columns("users")}
    # 1. Create UserTier enum
    usertier_enum = sa.Enum('FREE', 'PRO', name='usertier')
    usertier_enum.create(bind, checkfirst=True)

    # 2. Add columns to users table
    if 'tier' not in user_columns:
        op.add_column('users', sa.Column('tier', usertier_enum, server_default='FREE', nullable=False))
    if 'ai_usage_count' not in user_columns:
        op.add_column('users', sa.Column('ai_usage_count', sa.Integer(), server_default='0', nullable=False))

    # 3. Create subscriptions table
    if 'subscriptions' not in set(sa.inspect(bind).get_table_names()):
        op.create_table(
            'subscriptions',
            sa.Column('id', sa.UUID(), nullable=False),
            sa.Column('user_id', sa.UUID(), nullable=False),
            sa.Column('momo_order_id', sa.String(length=100), nullable=False),
            sa.Column('momo_trans_id', sa.String(length=100), nullable=True),
            sa.Column('amount', sa.Integer(), server_default='99000', nullable=False),
            sa.Column('status', sa.String(length=50), server_default='PENDING', nullable=False),
            sa.Column('plan', sa.String(length=50), server_default='PRO_MONTHLY', nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
    index_names = {index['name'] for index in sa.inspect(bind).get_indexes('subscriptions')}
    if op.f('ix_subscriptions_momo_order_id') not in index_names:
        op.create_index(op.f('ix_subscriptions_momo_order_id'), 'subscriptions', ['momo_order_id'], unique=True)
    if op.f('ix_subscriptions_user_id') not in index_names:
        op.create_index(op.f('ix_subscriptions_user_id'), 'subscriptions', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_subscriptions_user_id'), table_name='subscriptions')
    op.drop_index(op.f('ix_subscriptions_momo_order_id'), table_name='subscriptions')
    op.drop_table('subscriptions')
    op.drop_column('users', 'ai_usage_count')
    op.drop_column('users', 'tier')
    usertier_enum = sa.Enum('FREE', 'PRO', name='usertier')
    usertier_enum.drop(op.get_bind(), checkfirst=True)

