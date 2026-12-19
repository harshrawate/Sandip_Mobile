from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class ShopProfile(Base):
    """Single-row shop settings (id is always 1), editable by admins and read publicly."""

    __tablename__ = "shop_profile"

    id: Mapped[int] = mapped_column(primary_key=True)
    shop_name: Mapped[str] = mapped_column(String(120), default="", server_default="")
    tagline: Mapped[str] = mapped_column(String(160), default="", server_default="")
    phone: Mapped[str] = mapped_column(String(10), default="", server_default="")
    whatsapp: Mapped[str] = mapped_column(String(10), default="", server_default="")
    address: Mapped[str] = mapped_column(Text, default="", server_default="")
    hours: Mapped[str] = mapped_column(String(200), default="", server_default="")
    map_url: Mapped[str] = mapped_column(String(500), default="", server_default="")
    about_text: Mapped[str] = mapped_column(Text, default="", server_default="")
    owner_name: Mapped[str] = mapped_column(String(120), default="", server_default="")
    owner_role: Mapped[str] = mapped_column(String(80), default="Owner", server_default="Owner")
    owner_message: Mapped[str] = mapped_column(Text, default="", server_default="")
    owner_photo: Mapped[str | None] = mapped_column(String(255), default=None)
