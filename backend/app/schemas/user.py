from pydantic import BaseModel, Field, field_validator

from app.models.user import Role
from app.security import normalize_email


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: Role
    is_active: bool

    model_config = {"from_attributes": True}


class EmployeeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def _norm_email(cls, v: str) -> str:
        return normalize_email(v)


class EmployeeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    email: str | None = Field(default=None, min_length=3, max_length=255)
    is_active: bool | None = None

    @field_validator("email")
    @classmethod
    def _norm_email(cls, v: str | None) -> str | None:
        return normalize_email(v) if v is not None else None


class PasswordReset(BaseModel):
    password: str = Field(min_length=8, max_length=128)
