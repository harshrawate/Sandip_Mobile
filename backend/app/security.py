from datetime import datetime, timedelta, timezone
from typing import Literal

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from app.config import settings

_hasher = PasswordHasher()
ALGORITHM = "HS256"
LIFETIMES = {"access": timedelta(minutes=30), "refresh": timedelta(days=7)}


def hash_password(p: str) -> str:
    return _hasher.hash(p)


def verify_password(p: str, h: str) -> bool:
    try:
        return _hasher.verify(h, p)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_token(user_id: int, kind: Literal["access", "refresh"]) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "kind": kind, "iat": now, "exp": now + LIFETIMES[kind]}
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)


def decode_token(token: str, kind: Literal["access", "refresh"]) -> int | None:
    """Return user id if token valid and of the given kind, else None."""
    try:
        data = jwt.decode(token, settings.jwt_secret, algorithms=[ALGORITHM])
        if data.get("kind") != kind:
            return None
        return int(data["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def normalize_email(s: str) -> str:
    return s.strip().lower()
