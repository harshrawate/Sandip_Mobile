from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.deps import current_user
from app.limiter import limiter
from app.models.user import User
from app.schemas.user import UserOut
from app.security import DUMMY_HASH, create_token, decode_claims, normalize_email, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginIn(BaseModel):
    email: str
    password: str

    @field_validator("email")
    @classmethod
    def _norm(cls, v: str) -> str:
        return normalize_email(v)


class RefreshIn(BaseModel):
    refresh_token: str


def _tokens(user: User) -> dict:
    return {
        "access_token": create_token(user.id, "access", user.token_version),
        "refresh_token": create_token(user.id, "refresh", user.token_version),
        "user": UserOut.model_validate(user),
    }


@router.post("/login")
@limiter.limit("10/minute")
def login(request: Request, body: LoginIn, db: Session = Depends(get_session)):
    user = db.scalar(select(User).where(User.email == body.email))
    # Always run one hash verification so an unknown email is not measurably faster.
    ok = verify_password(body.password, user.password_hash if user else DUMMY_HASH)
    if user is None or not ok or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    return _tokens(user)


@router.post("/refresh")
@limiter.limit("30/minute")
def refresh(request: Request, body: RefreshIn, db: Session = Depends(get_session)):
    claims = decode_claims(body.refresh_token, "refresh")
    user = db.get(User, claims[0]) if claims is not None else None
    if user is None or not user.is_active or user.token_version != claims[1]:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid refresh token")
    return _tokens(user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user
