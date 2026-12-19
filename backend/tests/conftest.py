import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.config import settings
from app.db import Base, get_session
from app.limiter import limiter
from app.main import app
from app.models.user import Role, User
from app.security import create_token, hash_password

TEST_DB = "shop_test"


def _test_url():
    return make_url(settings.database_url).set(database=TEST_DB)


def _ensure_test_db():
    url = make_url(settings.database_url)
    with psycopg.connect(
        host=url.host, port=url.port, user=url.username,
        password=url.password, dbname="postgres", autocommit=True,
    ) as conn:
        exists = conn.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (TEST_DB,)
        ).fetchone()
        if not exists:
            conn.execute(f'CREATE DATABASE "{TEST_DB}"')


@pytest.fixture(scope="session")
def engine():
    _ensure_test_db()
    eng = create_engine(_test_url())
    Base.metadata.create_all(eng)
    yield eng
    eng.dispose()


@pytest.fixture(autouse=True)
def _clean(engine):
    yield
    tables = [t.name for t in Base.metadata.sorted_tables]
    if tables:
        names = ", ".join(f'"{n}"' for n in tables)
        with engine.begin() as conn:
            conn.execute(text(f"TRUNCATE {names} RESTART IDENTITY CASCADE"))
            # Standalone sequences are not reset by RESTART IDENTITY.
            conn.execute(text("ALTER SEQUENCE invoice_number_seq RESTART"))


@pytest.fixture
def db(engine):
    with Session(engine) as session:
        yield session


@pytest.fixture
def client(engine):
    def override():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_session] = override
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def _reset_limiter():
    limiter.reset()
    yield
    limiter.reset()


@pytest.fixture
def make_user(db):
    def _make(role=Role.user, active=True) -> User:
        u = User(
            name="Test", email=f"u{uuid.uuid4().hex[:10]}@example.com",
            password_hash=hash_password("secret123"), role=role, is_active=active,
        )
        db.add(u)
        db.commit()
        db.refresh(u)
        return u

    return _make


@pytest.fixture
def auth_header():
    def _h(user: User) -> dict:
        return {"Authorization": f"Bearer {create_token(user.id, 'access', user.token_version)}"}

    return _h
