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
    # 1. Create UserTier enum
    usertier_enum = sa.Enum('FREE', 'PRO', name='usertier')
    usertier_enum.create(op.get_bind(), checkfirst=True)

    # 2. Add columns to users table
    op.add_column(
        'users',
        sa.Column('tier', usertier_enum, server_default='FREE', nullable=False),
    )
    op.add_column(
        'users',
        sa.Column('ai_usage_count', sa.Integer(), server_default='0', nullable=False),
    )

    # 3. Create subscriptions table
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
    op.create_index(op.f('ix_subscriptions_momo_order_id'), 'subscriptions', ['momo_order_id'], unique=True)
    op.create_index(op.f('ix_subscriptions_user_id'), 'subscriptions', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_subscriptions_user_id'), table_name='subscriptions')
    op.drop_index(op.f('ix_subscriptions_momo_order_id'), table_name='subscriptions')
    op.drop_table('subscriptions')
    op.drop_column('users', 'ai_usage_count')
    op.drop_column('users', 'tier')
    usertier_enum = sa.Enum('FREE', 'PRO', name='usertier')
    usertier_enum.drop(op.get_bind(), checkfirst=True)

