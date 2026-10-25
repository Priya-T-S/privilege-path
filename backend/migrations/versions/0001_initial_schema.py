"""initial workspace-owned PrivilegePath schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-10-23
"""

from alembic import op

from models import Base

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # The model metadata is the single schema source for this first revision.
    # Future revisions should use explicit Alembic operations for incremental changes.
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
