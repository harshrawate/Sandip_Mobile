"""Invoice money math. Decimal only, never float."""
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

CENT = Decimal("0.01")


def q2(v: Decimal) -> Decimal:
    return v.quantize(CENT, rounding=ROUND_HALF_UP)


class ItemIn(BaseModel):
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    quantity: int = Field(gt=0, le=100_000)
    unit_price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    tax_rate: Decimal = Field(default=Decimal("0"), ge=0, le=100, max_digits=5, decimal_places=2)


@dataclass(frozen=True)
class LineTotals:
    line_subtotal: Decimal
    line_tax: Decimal


@dataclass(frozen=True)
class Totals:
    subtotal: Decimal
    tax_total: Decimal
    total: Decimal
    lines: list[LineTotals]


def compute(items: list[ItemIn], discount: Decimal) -> Totals:
    """Tax is rounded half-up per line; the invoice tax is the sum of the rounded line taxes."""
    lines = []
    for it in items:
        sub = q2(Decimal(it.quantity) * it.unit_price)
        tax = q2(Decimal(it.quantity) * it.unit_price * it.tax_rate / 100)
        lines.append(LineTotals(sub, tax))
    subtotal = q2(sum((l.line_subtotal for l in lines), Decimal(0)))
    tax_total = q2(sum((l.line_tax for l in lines), Decimal(0)))
    total = q2(subtotal + tax_total - discount)
    return Totals(subtotal, tax_total, total, lines)
