import re
from decimal import Decimal
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.audit import log_action
from app.config import settings
from app.db import get_session
from app.deps import require_role
from app.images import save_image
from app.pagination import Page, page_params, paginate
from app.models.catalog import Category, Product, ProductImage
from app.models.user import Role, User
from app.schemas.product import ProductCreate, ProductOut, ProductUpdate

public_router = APIRouter(prefix="/api/products", tags=["products"])
admin_router = APIRouter(prefix="/api/admin/products", tags=["admin-products"])

_staff = require_role(Role.admin, Role.employee)
_admin = require_role(Role.admin)


def _out(p: Product) -> ProductOut:
    return ProductOut(
        **{c: getattr(p, c) for c in (
            "id", "category_id", "name", "slug", "brand", "price", "mrp", "description",
            "specs", "is_available", "is_featured", "is_hidden", "created_at")},
        images=[{"id": i.id, "url": f"/uploads/{i.file_path}", "sort_order": i.sort_order}
                for i in p.images],
    )


def _slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") or "product"


def _unique_slug(db: Session, name: str, exclude_id: int | None = None) -> str:
    base = _slugify(name)
    slug, n = base, 2
    while True:
        q = select(Product.id).where(Product.slug == slug)
        if exclude_id is not None:
            q = q.where(Product.id != exclude_id)
        if db.scalar(q) is None:
            return slug
        slug = f"{base}-{n}"
        n += 1


def _esc(v: str) -> str:
    return v.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _base_query():
    return select(Product).options(selectinload(Product.images))


def _get(db: Session, product_id: int) -> Product:
    p = db.scalar(_base_query().where(Product.id == product_id))
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found")
    return p


def _check_category(db: Session, category_id: int) -> None:
    if db.get(Category, category_id) is None:
        raise HTTPException(422, "Unknown category")


@public_router.get("", response_model=list[ProductOut])
def list_products(
    category: str | None = None,
    q: str | None = None,
    brand: str | None = None,
    min_price: Decimal | None = None,
    max_price: Decimal | None = None,
    sort: Literal["price_asc", "price_desc", "newest"] = "newest",
    featured: bool | None = None,
    response: Response = None,
    page: Page = Depends(page_params),
    db: Session = Depends(get_session),
):
    stmt = _base_query().where(Product.is_hidden.is_(False))
    if category:
        stmt = stmt.join(Category, Category.id == Product.category_id).where(Category.slug == category)
    if q:
        like = f"%{_esc(q)}%"
        stmt = stmt.where(or_(Product.name.ilike(like, escape="\\"),
                              Product.brand.ilike(like, escape="\\")))
    if brand:
        stmt = stmt.where(Product.brand.ilike(_esc(brand), escape="\\"))
    if min_price is not None:
        stmt = stmt.where(Product.price >= min_price)
    if max_price is not None:
        stmt = stmt.where(Product.price <= max_price)
    if featured is not None:
        stmt = stmt.where(Product.is_featured.is_(featured))
    order = {
        "price_asc": (Product.price.asc(), Product.id.asc()),
        "price_desc": (Product.price.desc(), Product.id.asc()),
        "newest": (Product.created_at.desc(), Product.id.desc()),
    }[sort]
    return [_out(p) for p in paginate(db, stmt.order_by(*order), page, response).all()]


@public_router.get("/brands", response_model=list[str])
def list_brands(category: str | None = None, q: str | None = None, db: Session = Depends(get_session)):
    """Distinct non-empty brands of visible products matching the category/search (for the filter sheet)."""
    stmt = select(Product.brand).where(Product.is_hidden.is_(False), Product.brand != "")
    if category:
        stmt = stmt.join(Category, Category.id == Product.category_id).where(Category.slug == category)
    if q:
        like = f"%{_esc(q)}%"
        stmt = stmt.where(or_(Product.name.ilike(like, escape="\\"), Product.brand.ilike(like, escape="\\")))
    return list(db.scalars(stmt.distinct().order_by(Product.brand)))


@public_router.get("/{slug}", response_model=ProductOut)
def get_product(slug: str, db: Session = Depends(get_session)):
    p = db.scalar(_base_query().where(Product.slug == slug, Product.is_hidden.is_(False)))
    if p is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Product not found")
    return _out(p)


@admin_router.get("", response_model=list[ProductOut])
def admin_list(q: str | None = None, response: Response = None, page: Page = Depends(page_params),
               db: Session = Depends(get_session), _: User = Depends(_staff)):
    stmt = _base_query()
    if q and q.strip():
        like = f"%{_esc(q.strip())}%"
        stmt = stmt.where(or_(Product.name.ilike(like, escape="\\"), Product.brand.ilike(like, escape="\\")))
    return [_out(p) for p in paginate(db, stmt.order_by(Product.id.desc()), page, response).all()]


@admin_router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(body: ProductCreate, db: Session = Depends(get_session), user: User = Depends(_staff)):
    _check_category(db, body.category_id)
    p = Product(**body.model_dump(), slug=_unique_slug(db, body.name))
    db.add(p)
    db.flush()
    log_action(db, user, "create", "product", p.id)
    db.commit()
    return _out(_get(db, p.id))


@admin_router.patch("/{product_id}", response_model=ProductOut)
def update_product(product_id: int, body: ProductUpdate, db: Session = Depends(get_session),
                   user: User = Depends(_staff)):
    p = _get(db, product_id)
    data = {k: v for k, v in body.model_dump(exclude_unset=True).items()
            if v is not None or k == "mrp"}
    if data.get("category_id") is not None:
        _check_category(db, data["category_id"])
    new_price = data.get("price", p.price)
    new_mrp = data["mrp"] if "mrp" in data else p.mrp
    if new_mrp is not None and new_mrp < new_price:
        raise HTTPException(422, "mrp must be >= price")
    for k, v in data.items():
        if v is None and k not in ("mrp",):
            continue
        setattr(p, k, v)
    log_action(db, user, "update", "product", p.id)
    db.commit()
    return _out(_get(db, p.id))


def _remove_file(file_path: str) -> None:
    (Path(settings.upload_dir) / file_path).unlink(missing_ok=True)


@admin_router.delete("/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(product_id: int, db: Session = Depends(get_session), user: User = Depends(_admin)):
    p = _get(db, product_id)
    files = [i.file_path for i in p.images]
    db.delete(p)
    log_action(db, user, "delete", "product", product_id)
    db.commit()
    for f in files:
        _remove_file(f)


@admin_router.post("/{product_id}/images", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def add_image(product_id: int, file: UploadFile = File(...), db: Session = Depends(get_session),
              user: User = Depends(_staff)):
    p = _get(db, product_id)
    try:
        name = save_image(file, Path(settings.upload_dir))
    except ValueError as e:
        raise HTTPException(422, str(e))
    nxt = (db.scalar(select(func.max(ProductImage.sort_order)).where(ProductImage.product_id == p.id)))
    db.add(ProductImage(product_id=p.id, file_path=name, sort_order=0 if nxt is None else nxt + 1))
    log_action(db, user, "update", "product", p.id)
    try:
        db.commit()
    except Exception:
        db.rollback()
        _remove_file(name)
        raise
    return _out(_get(db, p.id))


@admin_router.delete("/{product_id}/images/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_image(product_id: int, image_id: int, db: Session = Depends(get_session),
                 user: User = Depends(_admin)):
    img = db.get(ProductImage, image_id)
    if img is None or img.product_id != product_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    file_path = img.file_path
    db.delete(img)
    log_action(db, user, "update", "product", product_id)
    db.commit()
    _remove_file(file_path)
