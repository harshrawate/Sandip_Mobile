import base64
import zlib
from datetime import date
from decimal import Decimal

from app.models.customer import Customer
from app.models.invoice import Invoice, InvoiceItem, InvoiceStatus
from app.pdf import ShopInfo, fmt_inr, render_invoice

SHOP = ShopInfo(name="Sandip Mobile", address="Main Road, City", phone="+91 99999 99999", gstin="")


def _inv(items=None, tax="0", status=InvoiceStatus.active, cname="Ravi Kumar", number="INV-0001"):
    items = items or [InvoiceItem(description="Phone cover", quantity=2, unit_price=Decimal("150.00"),
                                  tax_rate=Decimal("0"), line_subtotal=Decimal("300.00"),
                                  line_tax=Decimal("0"), position=0)]
    sub = sum(i.line_subtotal for i in items)
    inv = Invoice(number=number, date=date(2026, 12, 19), subtotal=sub, discount=Decimal("0"),
                  tax_total=Decimal(tax), total=sub + Decimal(tax), amount_paid=Decimal("100"),
                  status=status, dues_added=Decimal("0"), add_remainder_to_dues=False)
    inv.customer = Customer(name=cname, phone="9876543210", address="12 Park Street")
    inv.items = items
    return inv


def _text(pdf: bytes) -> str:
    """Crude text extraction: decode every ASCII85/Flate stream (pypdf is not installed)."""
    out, pos = [], 0
    while (i := pdf.find(b"stream", pos)) != -1:
        start = i + len(b"stream")
        if pdf[start:start + 2] == b"\r\n":
            start += 2
        elif pdf[start:start + 1] == b"\n":
            start += 1
        end = pdf.find(b"endstream", start)
        raw = pdf[start:end]
        try:
            raw = raw.strip()
            if raw.endswith(b"~>"):  # ReportLab default: ASCII85 then Flate
                raw = base64.a85decode(raw[:-2])
            out.append(zlib.decompress(raw).decode("latin-1"))
        except Exception:
            out.append(raw.decode("latin-1"))
        pos = end + 9
    return "\n".join(out)


def test_fmt_inr_indian_grouping():
    assert fmt_inr(Decimal("0")) == "0.00"
    assert fmt_inr(Decimal("999.5")) == "999.50"
    assert fmt_inr(Decimal("1234.5")) == "1,234.50"
    assert fmt_inr(Decimal("123456.789")) == "1,23,456.79"
    assert fmt_inr(Decimal("12345678.00")) == "1,23,45,678.00"


def test_render_returns_pdf_with_number():
    pdf = render_invoice(_inv(), SHOP)
    assert pdf.startswith(b"%PDF") and len(pdf) > 1024
    t = _text(pdf)
    assert "INV-0001" in t and "Phone cover" in t and "Ravi Kumar" in t


def test_heading_tax_invoice_only_when_shop_has_gstin():
    gst_shop = ShopInfo(name="S", address="A", phone="1", gstin="22AAAAA0000A1Z5")
    assert "TAX INVOICE" not in _text(render_invoice(_inv(tax="54.00"), SHOP))  # tax but no GSTIN
    assert "TAX INVOICE" in _text(render_invoice(_inv(), gst_shop))  # GSTIN even without tax lines


def test_totals_order_tax_before_discount_after_tax_label():
    inv = _inv(tax="54.00")
    inv.discount = Decimal("10.00")
    t = _text(render_invoice(inv, SHOP))
    assert t.index("Subtotal") < t.index("Tax \\(GST") < t.index("Discount") < t.rindex("Total")
    assert "after tax" in t


def test_cancelled_watermark():
    assert "CANCELLED" in _text(render_invoice(_inv(status=InvoiceStatus.cancelled), SHOP))
    assert "CANCELLED" not in _text(render_invoice(_inv(), SHOP))


def test_gstin_shown_when_set():
    shop = ShopInfo(name="S", address="A", phone="1", gstin="22AAAAA0000A1Z5")
    assert "22AAAAA0000A1Z5" in _text(render_invoice(_inv(), shop))


def test_unicode_emoji_and_long_text_do_not_crash():
    desc = "Case \U0001F4F1 \u20b9 \u0938\u0902\u0926\u0940\u092a <b>&amp;</b> " + "very long description " * 40
    items = [InvoiceItem(description=desc, quantity=1, unit_price=Decimal("10.00"), tax_rate=Decimal("5"),
                         line_subtotal=Decimal("10.00"), line_tax=Decimal("0.50"), position=0)]
    pdf = render_invoice(_inv(items=items, tax="0.50", cname="\U0001F600 \u0938\u0902\u0926\u0940\u092a"), SHOP)
    assert pdf.startswith(b"%PDF") and len(pdf) > 1024


def test_many_items_paginate():
    items = [InvoiceItem(description=f"Item {n}", quantity=1, unit_price=Decimal("1.00"),
                         tax_rate=Decimal("0"), line_subtotal=Decimal("1.00"), line_tax=Decimal("0"),
                         position=n) for n in range(100)]
    pdf = render_invoice(_inv(items=items), SHOP)
    assert pdf.count(b"/Type /Page\n") + pdf.count(b"/Type /Page ") >= 2
