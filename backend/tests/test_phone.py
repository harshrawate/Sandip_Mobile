import pytest

from app.phone import normalize_phone


@pytest.mark.parametrize("raw", ["+91 98765 43210", "098765-43210", "9876543210"])
def test_normalize_strips_plus91_spaces_dashes_and_leading_zero(raw):
    assert normalize_phone(raw) == "9876543210"


@pytest.mark.parametrize("raw", ["12345", "5876543210"])
def test_normalize_rejects_short_or_starting_with_5(raw):
    with pytest.raises(ValueError):
        normalize_phone(raw)
