"""initial_migration

Revision ID: 9867ee710a95
Revises: 
Create Date: 2026-10-14 09:51:28.730387

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9867ee710a95'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create the original account and job application tables."""
    auth_provider = sa.Enum("LOCAL", "GOOGLE", name="authprovider")
    job_status = sa.Enum("SAVED", "APPLIED", "INTERVIEWING", "OFFERED", "REJECTED", name="jobstatus")
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        auth_provider.create(bind, checkfirst=True)
        job_status.create(bind, checkfirst=True)

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "users" not in tables:
        op.create_table(
            "users",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("email", sa.String(length=255), nullable=False),
            sa.Column("password_hash", sa.String(length=255), nullable=True),
            sa.Column("full_name", sa.String(length=100), nullable=False),
            sa.Column("avatar_url", sa.Text(), nullable=True),
            sa.Column("provider", auth_provider, nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("email"),
        )
        op.create_index("ix_users_email", "users", ["email"], unique=True)

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "job_applications" not in tables:
        op.create_table(
            "job_applications",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.UUID(), nullable=False),
            sa.Column("company_name", sa.String(length=255), nullable=False),
            sa.Column("position_title", sa.String(length=255), nullable=False),
            sa.Column("job_url", sa.Text(), nullable=True),
            sa.Column("location", sa.String(length=255), nullable=True),
            sa.Column("salary_range", sa.String(length=100), nullable=True),
            sa.Column("status", job_status, nullable=False),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("applied_date", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_job_applications_id", "job_applications", ["id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_job_applications_id", table_name="job_applications")
    op.drop_table("job_applications")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        sa.Enum("SAVED", "APPLIED", "INTERVIEWING", "OFFERED", "REJECTED", name="jobstatus").drop(bind, checkfirst=True)
        sa.Enum("LOCAL", "GOOGLE", name="authprovider").drop(bind, checkfirst=True)
