"""shop_profile

Revision ID: 0009
Revises: 0008
"""
from alembic import op
import sqlalchemy as sa


revision = '0009'
down_revision = '0008'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('shop_profile',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('shop_name', sa.String(length=120), server_default='', nullable=False),
    sa.Column('tagline', sa.String(length=160), server_default='', nullable=False),
    sa.Column('phone', sa.String(length=10), server_default='', nullable=False),
    sa.Column('whatsapp', sa.String(length=10), server_default='', nullable=False),
    sa.Column('address', sa.Text(), server_default='', nullable=False),
    sa.Column('hours', sa.String(length=200), server_default='', nullable=False),
    sa.Column('map_url', sa.String(length=500), server_default='', nullable=False),
    sa.Column('about_text', sa.Text(), server_default='', nullable=False),
    sa.Column('owner_name', sa.String(length=120), server_default='', nullable=False),
    sa.Column('owner_role', sa.String(length=80), server_default='Owner', nullable=False),
    sa.Column('owner_message', sa.Text(), server_default='', nullable=False),
    sa.Column('owner_photo', sa.String(length=255), nullable=True),
    sa.PrimaryKeyConstraint('id')
    )


def downgrade():
    op.drop_table('shop_profile')
