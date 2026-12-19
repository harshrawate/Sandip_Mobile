from dataclasses import dataclass

from fastapi import Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

TOTAL_HEADER = "X-Total-Count"
DEFAULT_LIMIT = 20
MAX_LIMIT = 100


@dataclass(frozen=True)
class Page:
    limit: int
    offset: int


def page_params(limit: int = Query(DEFAULT_LIMIT, ge=1, le=MAX_LIMIT), offset: int = Query(0, ge=0)) -> Page:
    return Page(limit, offset)


def count_rows(db: Session, stmt) -> int:
    """Row count of a filtered select, ignoring ordering and paging."""
    return db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0


def paginate(db: Session, stmt, page: Page, response: Response):
    """Run an ordered select for one page and set X-Total-Count to the whole filtered count.

    The caller must give `stmt` a stable ORDER BY that ends in a unique column.
    """
    response.headers[TOTAL_HEADER] = str(count_rows(db, stmt))
    return db.scalars(stmt.limit(page.limit).offset(page.offset))
