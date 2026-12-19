import pytest

from app.config import Settings


def _prod(**kw):
    return Settings(_env_file=None, app_env="production", **kw)


def test_production_rejects_weak_jwt_secret():
    with pytest.raises(ValueError):
        _prod(jwt_secret="short")
    with pytest.raises(ValueError):
        _prod()  # default placeholder


def test_production_rejects_long_placeholder_secret():
    with pytest.raises(ValueError):
        _prod(jwt_secret="change-me-" + "x" * 40)


def test_secret_length_boundary():
    with pytest.raises(ValueError):
        _prod(jwt_secret="x" * 31)
    assert _prod(jwt_secret="x" * 32, shop_phone="+91 98765 43210", shop_address="12 Real Road, Pune").app_env == "production"


@pytest.mark.parametrize("env", ["Production", " PRODUCTION ", "prod", "staging"])
def test_env_casing_cannot_bypass_guard(env):
    with pytest.raises(ValueError):
        Settings(_env_file=None, app_env=env, jwt_secret="short")


def test_development_allows_default_secret():
    s = Settings(_env_file=None, app_env="Development")
    assert s.app_env == "development"


def test_production_rejects_placeholder_shop_phone_and_address():
    ok = dict(jwt_secret="x" * 32, shop_phone="+91 98765 43210", shop_address="12 Real Road, Pune")
    assert _prod(**ok).shop_phone == "+91 98765 43210"
    with pytest.raises(ValueError, match="SHOP_PHONE"):
        _prod(**{**ok, "shop_phone": Settings.model_fields["shop_phone"].default})
    with pytest.raises(ValueError, match="SHOP_ADDRESS"):
        _prod(**{**ok, "shop_address": Settings.model_fields["shop_address"].default})


def test_development_allows_placeholder_shop_details():
    assert Settings(_env_file=None, app_env="development").shop_phone
