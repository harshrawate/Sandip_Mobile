"""Invoice PDF rendering. Pure: no DB access beyond reading already-loaded invoice attributes."""
import re
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.models.invoice import Invoice, InvoiceStatus

_CTRL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


@dataclass(frozen=True)
class ShopInfo:
    name: str
    address: str
    phone: str
    gstin: str = ""


def fmt_inr(value: Decimal) -> str:
    """2 decimals with Indian digit grouping (1,23,456.78). No currency symbol."""
    v = Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    sign = "-" if v < 0 else ""
    whole, frac = f"{abs(v):.2f}".split(".")
    if len(whole) > 3:
        head, tail = whole[:-3], whole[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        whole = ",".join(parts + [tail])
    return f"{sign}{whole}.{frac}"


def _safe(text: str) -> str:
    """Base-14 fonts only cover cp1252; replace anything else so rendering never fails."""
    text = _CTRL.sub(" ", text or "")
    return text.encode("cp1252", "replace").decode("cp1252")


def _p(text: str, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape(_safe(text)).replace("\n", "<br/>"), style)


def render_invoice(invoice: Invoice, shop: ShopInfo) -> bytes:
    base = getSampleStyleSheet()["Normal"]
    normal = ParagraphStyle("n", parent=base, fontName="Helvetica", fontSize=9, leading=12)
    right = ParagraphStyle("r", parent=normal, alignment=2)
    bold = ParagraphStyle("b", parent=normal, fontName="Helvetica-Bold")
    title = ParagraphStyle("t", parent=normal, fontName="Helvetica-Bold", fontSize=18, leading=22)
    head = ParagraphStyle("h", parent=bold, textColor=colors.white)
    head_r = ParagraphStyle("hr", parent=head, alignment=2)

    cancelled = invoice.status == InvoiceStatus.cancelled
    # "TAX INVOICE" is a GST-registered-seller document: only when the shop has a GSTIN.
    heading = "TAX INVOICE" if shop.gstin else "INVOICE"
    cust = invoice.customer

    shop_lines = [_p(shop.name, title), _p(shop.address, normal), _p(f"Phone: {shop.phone}", normal)]
    if shop.gstin:
        shop_lines.append(_p(f"GSTIN: {shop.gstin}", normal))
    meta = [_p(heading, ParagraphStyle("m", parent=bold, fontSize=14, leading=18, alignment=2)),
            _p(f"No: {invoice.number}", right), _p(f"Date: {invoice.date.strftime('%d-%m-%Y')}", right)]
    top = Table([[shop_lines, meta]], colWidths=[105 * mm, 75 * mm])
    top.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0),
                             ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))

    bill = [_p("Bill to", bold), _p(cust.name, normal), _p(f"Phone: {cust.phone}", normal)]
    if cust.address:
        bill.append(_p(cust.address, normal))

    rows = [[_p("Description", head), _p("Qty", head_r), _p("Rate", head_r), _p("Tax %", head_r),
             _p("Amount", head_r)]]
    for it in sorted(invoice.items, key=lambda i: i.position):
        rows.append([_p(it.description, normal), _p(str(it.quantity), right), _p(fmt_inr(it.unit_price), right),
                     _p(f"{it.tax_rate.normalize():f}" if it.tax_rate else "0", right),
                     _p(fmt_inr(it.line_subtotal), right)])
    items = Table(rows, colWidths=[85 * mm, 15 * mm, 30 * mm, 18 * mm, 32 * mm], repeatRows=1)
    items.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#333333")),
        ("LINEBELOW", (0, 1), (-1, -1), 0.25, colors.lightgrey),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]))

    balance = max(Decimal(0), invoice.total - invoice.amount_paid)
    tot = [["Subtotal", f"Rs. {fmt_inr(invoice.subtotal)}"]]
    if invoice.tax_total > 0:
        tot.append(["Tax (GST)", f"Rs. {fmt_inr(invoice.tax_total)}"])
    if invoice.discount > 0:
        tot.append(["Discount (after tax)", f"- Rs. {fmt_inr(invoice.discount)}"])
    tot += [["Total", f"Rs. {fmt_inr(invoice.total)}"], ["Paid", f"Rs. {fmt_inr(invoice.amount_paid)}"],
            ["Balance due", f"Rs. {fmt_inr(balance)}"]]
    tot_rows = [[_p(a, bold if a in ("Total", "Balance due") else normal), _p(b, right)] for a, b in tot]
    totals = Table(tot_rows, colWidths=[40 * mm, 40 * mm], hAlign="RIGHT")

    def watermark(canvas, doc):
        if cancelled:
            canvas.saveState()
            canvas.setFont("Helvetica-Bold", 90)
            canvas.setFillColor(colors.Color(0.85, 0.1, 0.1, alpha=0.18))
            canvas.translate(A4[0] / 2, A4[1] / 2)
            canvas.rotate(45)
            canvas.drawCentredString(0, 0, "CANCELLED")
            canvas.restoreState()

    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=15 * mm, rightMargin=15 * mm, topMargin=15 * mm,
                            bottomMargin=15 * mm, title=invoice.number, author=_safe(shop.name))
    story = [top, Spacer(1, 6 * mm), Table([[bill]], colWidths=[180 * mm], style=[("LEFTPADDING", (0, 0), (-1, -1), 0)]),
             Spacer(1, 6 * mm), items, Spacer(1, 5 * mm), totals, Spacer(1, 8 * mm),
             _p("Thank you for your purchase.", normal)]
    doc.build(story, onFirstPage=watermark, onLaterPages=watermark)
    return buf.getvalue()
