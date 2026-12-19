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


def create_token(user_id: int, kind: Literal["access", "refresh"], token_version: int = 0) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "kind": kind, "tv": token_version, "iat": now, "exp": now + LIFETIMES[kind]}
    return jwt.encode(payload, settings.jwt_secret, algorithm=ALGORITHM)


def decode_claims(token: str, kind: Literal["access", "refresh"]) -> tuple[int, int] | None:
    """Return (user id, token version) if the token is valid and of the given kind, else None."""
    try:
        data = jwt.decode(token, settings.jwt_secret, algorithms=[ALGORITHM])
        if data.get("kind") != kind:
            return None
        return int(data["sub"]), int(data.get("tv", 0))
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        return None


def decode_token(token: str, kind: Literal["access", "refresh"]) -> int | None:
    """Return user id if token valid and of the given kind, else None."""
    claims = decode_claims(token, kind)
    return None if claims is None else claims[0]


# Verified against when the account does not exist, so a missing user costs about the same time.
DUMMY_HASH = _hasher.hash("not-a-real-password")


def normalize_email(s: str) -> str:
    return s.strip().lower()
