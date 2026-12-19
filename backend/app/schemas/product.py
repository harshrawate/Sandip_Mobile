from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    sort_order: int


class ImageOut(BaseModel):
    id: int
    url: str
    sort_order: int


class ProductOut(BaseModel):
    id: int
    category_id: int
    name: str
    slug: str
    brand: str
    price: Decimal
    mrp: Decimal | None
    description: str
    specs: dict
    is_available: bool
    is_featured: bool
    is_hidden: bool
    created_at: datetime
    images: list[ImageOut]


def _check_mrp(price, mrp):
    if mrp is not None and price is not None and mrp < price:
        raise ValueError("mrp must be >= price")


class ProductCreate(BaseModel):
    category_id: int
    name: str = Field(min_length=1, max_length=200)
    brand: str = Field(default="", max_length=120)
    price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    mrp: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    description: str = ""
    specs: dict = Field(default_factory=dict)
    is_available: bool = True
    is_featured: bool = False
    is_hidden: bool = False

    @model_validator(mode="after")
    def _mrp(self):
        _check_mrp(self.price, self.mrp)
        return self


class ProductUpdate(BaseModel):
    category_id: int | None = None
    name: str | None = Field(default=None, min_length=1, max_length=200)
    brand: str | None = Field(default=None, max_length=120)
    price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    mrp: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    description: str | None = None
    specs: dict | None = None
    is_available: bool | None = None
    is_featured: bool | None = None
    is_hidden: bool | None = None

    @model_validator(mode="after")
    def _mrp(self):
        _check_mrp(self.price, self.mrp)
        return self
