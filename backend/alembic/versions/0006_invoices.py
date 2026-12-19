"""invoices

Revision ID: 0006
Revises: 0005
"""
from alembic import op
import sqlalchemy as sa


revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade():
    # Autogenerate does not detect sequences; create it by hand.
    op.execute(sa.schema.CreateSequence(sa.Sequence('invoice_number_seq')))
    op.create_table('invoices',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('number', sa.String(length=20), nullable=False),
    sa.Column('customer_id', sa.Integer(), nullable=False),
    sa.Column('date', sa.Date(), nullable=False),
    sa.Column('subtotal', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('discount', sa.Numeric(precision=12, scale=2), server_default='0', nullable=False),
    sa.Column('tax_total', sa.Numeric(precision=12, scale=2), server_default='0', nullable=False),
    sa.Column('total', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('amount_paid', sa.Numeric(precision=12, scale=2), server_default='0', nullable=False),
    sa.Column('add_remainder_to_dues', sa.Boolean(), server_default='false', nullable=False),
    sa.Column('dues_added', sa.Numeric(precision=12, scale=2), server_default='0', nullable=False),
    sa.Column('status', sa.Enum('active', 'cancelled', name='invoice_status'), server_default='active', nullable=False),
    sa.Column('created_by', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('cancelled_at', sa.DateTime(timezone=True), nullable=True),
    sa.CheckConstraint('amount_paid >= 0', name='ck_invoices_amount_paid_nonneg'),
    sa.CheckConstraint('discount >= 0', name='ck_invoices_discount_nonneg'),
    sa.CheckConstraint('dues_added >= 0', name='ck_invoices_dues_added_nonneg'),
    sa.CheckConstraint('subtotal >= 0', name='ck_invoices_subtotal_nonneg'),
    sa.CheckConstraint('tax_total >= 0', name='ck_invoices_tax_total_nonneg'),
    sa.CheckConstraint('total >= 0', name='ck_invoices_total_nonneg'),
    sa.ForeignKeyConstraint(['created_by'], ['users.id'], ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['customer_id'], ['customers.id'], ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('number')
    )
    op.create_index(op.f('ix_invoices_customer_id'), 'invoices', ['customer_id'], unique=False)
    op.create_index('ix_invoices_date', 'invoices', ['date'], unique=False)
    op.create_index(op.f('ix_invoices_status'), 'invoices', ['status'], unique=False)
    op.create_table('invoice_items',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('invoice_id', sa.Integer(), nullable=False),
    sa.Column('description', sa.String(length=200), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.Column('unit_price', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('tax_rate', sa.Numeric(precision=5, scale=2), server_default='0', nullable=False),
    sa.Column('line_subtotal', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('line_tax', sa.Numeric(precision=12, scale=2), server_default='0', nullable=False),
    sa.Column('position', sa.Integer(), server_default='0', nullable=False),
    sa.CheckConstraint('line_subtotal >= 0', name='ck_invoice_items_line_subtotal_nonneg'),
    sa.CheckConstraint('line_tax >= 0', name='ck_invoice_items_line_tax_nonneg'),
    sa.CheckConstraint('quantity > 0', name='ck_invoice_items_quantity_pos'),
    sa.CheckConstraint('tax_rate >= 0 AND tax_rate <= 100', name='ck_invoice_items_tax_rate_range'),
    sa.CheckConstraint('unit_price >= 0', name='ck_invoice_items_unit_price_nonneg'),
    sa.ForeignKeyConstraint(['invoice_id'], ['invoices.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_invoice_items_invoice_id'), 'invoice_items', ['invoice_id'], unique=False)


def downgrade():
    op.drop_index(op.f('ix_invoice_items_invoice_id'), table_name='invoice_items')
    op.drop_table('invoice_items')
    op.drop_index(op.f('ix_invoices_status'), table_name='invoices')
    op.drop_index('ix_invoices_date', table_name='invoices')
    op.drop_index(op.f('ix_invoices_customer_id'), table_name='invoices')
    op.drop_table('invoices')
    sa.Enum(name='invoice_status').drop(op.get_bind(), checkfirst=True)
    op.execute(sa.schema.DropSequence(sa.Sequence('invoice_number_seq')))
