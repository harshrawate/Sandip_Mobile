from decimal import Decimal

from app.invoice_math import ItemIn, compute

D = Decimal


def _item(qty, price, tax="0", desc="Item"):
    return ItemIn(description=desc, quantity=qty, unit_price=D(price), tax_rate=D(tax))


def test_compute_two_lines_with_18_percent_tax():
    t = compute([_item(2, "500.00", "18"), _item(2, "500.00", "18")], D("0"))
    assert (t.subtotal, t.tax_total, t.total) == (D("2000.00"), D("360.00"), D("2360.00"))
    t = compute([_item(2, "500.00", "18")], D("0"))
    assert (t.subtotal, t.tax_total, t.total) == (D("1000.00"), D("180.00"), D("1180.00"))
    assert t.lines[0].line_subtotal == D("1000.00") and t.lines[0].line_tax == D("180.00")


def test_discount_reduces_total():
    t = compute([_item(2, "500.00", "18")], D("80.50"))
    assert t.total == D("1099.50")
    assert t.tax_total == D("180.00")


def test_rounding_half_up():
    # 0.05 * 50% = 0.025 -> 0.03 (banker's rounding would give 0.02)
    t = compute([_item(1, "0.05", "50")], D("0"))
    assert t.tax_total == D("0.03")
    assert t.total == D("0.08")


def test_per_line_rounding_sums_lines():
    # each line: 0.05 * 50% = 0.025 -> 0.03; three lines -> 0.09, not round(0.075)=0.08
    t = compute([_item(1, "0.05", "50")] * 3, D("0"))
    assert t.tax_total == D("0.09")
    assert sum(l.line_tax for l in t.lines) == t.tax_total
    assert t.total == D("0.24")


def test_no_tax_and_exact_types():
    t = compute([_item(3, "10.10")], D("0"))
    assert t.subtotal == D("30.30") and t.tax_total == D("0.00") and t.total == D("30.30")
    assert isinstance(t.total, Decimal)
