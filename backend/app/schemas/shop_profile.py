import re
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.phone import normalize_phone

_CTRL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")


class ShopProfileOut(BaseModel):
    shop_name: str
    tagline: str
    phone: str
    whatsapp: str
    address: str
    hours: str
    map_url: str
    about_text: str
    owner_name: str
    owner_role: str
    owner_message: str
    owner_photo_url: str | None


class ShopProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    shop_name: str | None = Field(default=None, max_length=120)
    tagline: str | None = Field(default=None, max_length=160)
    phone: str | None = Field(default=None, max_length=30)
    whatsapp: str | None = Field(default=None, max_length=30)
    address: str | None = Field(default=None, max_length=500)
    hours: str | None = Field(default=None, max_length=200)
    map_url: str | None = Field(default=None, max_length=500)
    about_text: str | None = Field(default=None, max_length=3000)
    owner_name: str | None = Field(default=None, max_length=120)
    owner_role: str | None = Field(default=None, max_length=80)
    owner_message: str | None = Field(default=None, max_length=1500)

    @field_validator("*")
    @classmethod
    def _strip(cls, v):
        if isinstance(v, str):
            if _CTRL.search(v):
                raise ValueError("Invalid characters")
            return v.strip()
        return v

    @field_validator("phone", "whatsapp")
    @classmethod
    def _phone(cls, v):
        if not v:
            return v
        return normalize_phone(v)

    @field_validator("map_url")
    @classmethod
    def _map(cls, v):
        if not v:
            return v
        u = urlparse(v)
        if u.scheme.lower() not in ("http", "https") or not u.hostname or re.search(r"\s", v):
            raise ValueError("Map link must be an http(s) URL")
        return v
