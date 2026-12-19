from datetime import date, datetime
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator, model_validator


def clean_link(v: str | None) -> str | None:
    """Internal path (/x, not //x) or http(s) URL; blank means no link."""
    if v is None:
        return None
    v = v.strip()
    if not v:
        return None
    if len(v) > 500 or any(c.isspace() or ord(c) < 32 or c == "\\" for c in v):
        raise ValueError("Invalid link")
    if v.startswith("/"):
        if v.startswith("//"):
            raise ValueError("Invalid link")
        return v
    u = urlparse(v)
    if u.scheme.lower() in ("http", "https") and u.netloc and u.hostname:
        return v
    raise ValueError("Link must start with / or http(s)://")


class OfferPublic(BaseModel):
    id: int
    title: str
    image_url: str
    link_url: str | None


class OfferAdmin(OfferPublic):
    starts_on: date | None
    ends_on: date | None
    is_active: bool
    sort_order: int
    created_at: datetime


class _Base(BaseModel):
    @field_validator("link_url", check_fields=False)
    @classmethod
    def _link(cls, v):
        return clean_link(v)

    @field_validator("title", check_fields=False)
    @classmethod
    def _title(cls, v):
        if v is None:
            return v
        v = v.strip()
        if not v:
            raise ValueError("Title is required")
        return v

    @model_validator(mode="after")
    def _window(self):
        s, e = getattr(self, "starts_on", None), getattr(self, "ends_on", None)
        if s is not None and e is not None and e < s:
            raise ValueError("ends_on must not be before starts_on")
        return self


class OfferCreate(_Base):
    title: str = Field(min_length=1, max_length=80)
    link_url: str | None = None
    starts_on: date | None = None
    ends_on: date | None = None
    is_active: bool = True



class OfferUpdate(_Base):
    title: str | None = Field(default=None, min_length=1, max_length=80)
    link_url: str | None = None
    starts_on: date | None = None
    ends_on: date | None = None
    is_active: bool | None = None
    sort_order: int | None = Field(default=None, ge=0, le=100000)



class ReorderIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=1000)


class MoveIn(BaseModel):
    direction: str = Field(pattern="^(up|down)$")
