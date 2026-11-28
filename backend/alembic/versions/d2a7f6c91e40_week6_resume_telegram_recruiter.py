"""Week 6 resume builder, Telegram notifications and recruiter pool.

Revision ID: d2a7f6c91e40
Revises: c8f2940251bc
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "d2a7f6c91e40"
down_revision: Union[str, Sequence[str], None] = "c8f2940251bc"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TYPE jobstatus ADD VALUE IF NOT EXISTS 'INVITED'")
        user_role = postgresql.ENUM("CANDIDATE", "RECRUITER", name="userrole")
        user_role.create(bind, checkfirst=True)
    else:
        user_role = sa.Enum("CANDIDATE", "RECRUITER", name="userrole")

    user_columns = {column["name"] for column in sa.inspect(bind).get_columns("users")}
    if "role" not in user_columns:
        op.add_column("users", sa.Column("role", user_role, nullable=False, server_default="CANDIDATE"))
    if "is_open_to_work" not in user_columns:
        op.add_column("users", sa.Column("is_open_to_work", sa.Boolean(), nullable=False, server_default=sa.false()))
    if "telegram_chat_id" not in user_columns:
        op.add_column("users", sa.Column("telegram_chat_id", sa.String(100), nullable=True))
    if "telegram_notifications_enabled" not in user_columns:
        op.add_column(
            "users",
            sa.Column("telegram_notifications_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        )
    user_indexes = {index["name"] for index in sa.inspect(bind).get_indexes("users")}
    if "ix_users_telegram_chat_id" not in user_indexes:
        op.create_index("ix_users_telegram_chat_id", "users", ["telegram_chat_id"], unique=True)

    tables = set(sa.inspect(bind).get_table_names())
    if "generated_resumes" not in tables:
        op.create_table(
            "generated_resumes",
            sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column("job_id", sa.Integer(), nullable=False),
            sa.Column("tailored_content_json", sa.JSON(), nullable=False),
            sa.Column("template_name", sa.String(length=100), server_default="modern-ats", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["job_id"], ["job_applications.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
    resume_indexes = {index["name"] for index in sa.inspect(bind).get_indexes("generated_resumes")}
    if "ix_generated_resumes_job_id" not in resume_indexes:
        op.create_index("ix_generated_resumes_job_id", "generated_resumes", ["job_id"])
    if "ix_generated_resumes_user_id" not in resume_indexes:
        op.create_index("ix_generated_resumes_user_id", "generated_resumes", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_generated_resumes_user_id", table_name="generated_resumes")
    op.drop_index("ix_generated_resumes_job_id", table_name="generated_resumes")
    op.drop_table("generated_resumes")
    op.drop_index("ix_users_telegram_chat_id", table_name="users")
    op.drop_column("users", "telegram_notifications_enabled")
    op.drop_column("users", "telegram_chat_id")
    op.drop_column("users", "is_open_to_work")
    op.drop_column("users", "role")
    if op.get_bind().dialect.name == "postgresql":
        postgresql.ENUM("CANDIDATE", "RECRUITER", name="userrole").drop(op.get_bind(), checkfirst=True)
