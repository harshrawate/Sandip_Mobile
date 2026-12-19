import pytest

from app.config import Settings


def test_production_rejects_weak_jwt_secret():
    with pytest.raises(ValueError):
        Settings(_env_file=None, app_env="production", jwt_secret="short")
    with pytest.raises(ValueError):
        Settings(_env_file=None, app_env="production")  # default placeholder


def test_production_accepts_strong_secret():
    s = Settings(_env_file=None, app_env="production", jwt_secret="x" * 40)
    assert s.app_env == "production"


def test_development_allows_default_secret():
    Settings(_env_file=None, app_env="development")
