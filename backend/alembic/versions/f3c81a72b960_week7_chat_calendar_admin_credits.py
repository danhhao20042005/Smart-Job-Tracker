"""Week 7 chat, calendar, admin and recruiter credit features.

Revision ID: f3c81a72b960
Revises: d2a7f6c91e40
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "f3c81a72b960"
down_revision: Union[str, Sequence[str], None] = "d2a7f6c91e40"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TYPE userrole ADD VALUE IF NOT EXISTS 'ADMIN'")
        uuid_type = postgresql.UUID(as_uuid=True)
    else:
        uuid_type = sa.Uuid(as_uuid=True)

    user_columns = {column["name"] for column in sa.inspect(bind).get_columns("users")}
    additions = [
        ("phone_number", sa.Column("phone_number", sa.String(length=40), nullable=True)),
        ("google_refresh_token", sa.Column("google_refresh_token", sa.Text(), nullable=True)),
        ("recruiter_credits", sa.Column("recruiter_credits", sa.Integer(), nullable=False, server_default="3")),
        ("is_active", sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true())),
    ]
    for name, column in additions:
        if name not in user_columns:
            op.add_column("users", column)

    job_columns = {column["name"] for column in sa.inspect(bind).get_columns("job_applications")}
    if "google_event_id" not in job_columns:
        op.add_column("job_applications", sa.Column("google_event_id", sa.String(length=255), nullable=True))

    tables = set(sa.inspect(bind).get_table_names())
    if "conversations" not in tables:
        op.create_table(
            "conversations",
            sa.Column("id", uuid_type, nullable=False),
            sa.Column("recruiter_id", uuid_type, nullable=False),
            sa.Column("candidate_id", uuid_type, nullable=False),
            sa.Column("job_id", sa.Integer(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["candidate_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["job_id"], ["job_applications.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["recruiter_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("job_id", name="uq_conversations_job_id"),
        )
        op.create_index("ix_conversations_recruiter_id", "conversations", ["recruiter_id"])
        op.create_index("ix_conversations_candidate_id", "conversations", ["candidate_id"])
        op.create_index("ix_conversations_job_id", "conversations", ["job_id"])

    tables = set(sa.inspect(bind).get_table_names())
    if "messages" not in tables:
        op.create_table(
            "messages",
            sa.Column("id", uuid_type, nullable=False),
            sa.Column("conversation_id", uuid_type, nullable=False),
            sa.Column("sender_id", uuid_type, nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("is_read", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["conversation_id"], ["conversations.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["sender_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_messages_conversation_id", "messages", ["conversation_id"])
        op.create_index("ix_messages_sender_id", "messages", ["sender_id"])
        op.create_index("ix_messages_created_at", "messages", ["created_at"])

    tables = set(sa.inspect(bind).get_table_names())
    if "notifications" not in tables:
        op.create_table(
            "notifications",
            sa.Column("id", uuid_type, nullable=False),
            sa.Column("user_id", uuid_type, nullable=False),
            sa.Column("title", sa.String(length=200), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("type", sa.String(length=50), nullable=False),
            sa.Column("is_read", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_notifications_user_id", "notifications", ["user_id"])
        op.create_index("ix_notifications_created_at", "notifications", ["created_at"])

    tables = set(sa.inspect(bind).get_table_names())
    if "contact_unlocks" not in tables:
        op.create_table(
            "contact_unlocks",
            sa.Column("id", uuid_type, nullable=False),
            sa.Column("recruiter_id", uuid_type, nullable=False),
            sa.Column("candidate_id", uuid_type, nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["candidate_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["recruiter_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("recruiter_id", "candidate_id", name="uq_contact_unlock_recruiter_candidate"),
        )
        op.create_index("ix_contact_unlocks_recruiter_id", "contact_unlocks", ["recruiter_id"])
        op.create_index("ix_contact_unlocks_candidate_id", "contact_unlocks", ["candidate_id"])


def downgrade() -> None:
    bind = op.get_bind()
    for table in ("contact_unlocks", "notifications", "messages", "conversations"):
        if table in sa.inspect(bind).get_table_names():
            op.drop_table(table)
    job_columns = {column["name"] for column in sa.inspect(bind).get_columns("job_applications")}
    if "google_event_id" in job_columns:
        op.drop_column("job_applications", "google_event_id")
    user_columns = {column["name"] for column in sa.inspect(bind).get_columns("users")}
    for name in ("is_active", "recruiter_credits", "google_refresh_token", "phone_number"):
        if name in user_columns:
            op.drop_column("users", name)
