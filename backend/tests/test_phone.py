import pytest

from app.phone import normalize_phone


@pytest.mark.parametrize("raw", ["+91 98765 43210", "098765-43210", "9876543210"])
def test_normalize_strips_plus91_spaces_dashes_and_leading_zero(raw):
    assert normalize_phone(raw) == "9876543210"


@pytest.mark.parametrize("raw", ["12345", "5876543210"])
def test_normalize_rejects_short_or_starting_with_5(raw):
    with pytest.raises(ValueError):
        normalize_phone(raw)


@pytest.mark.parametrize("raw", [
    "0091 98765 43210", "0091-9876543210", "+919876543210", "  9876543210  ", "919876543210",
])
def test_normalize_more_valid_forms(raw):
    assert normalize_phone(raw) == "9876543210"


def test_normalize_keeps_genuine_ten_digits_starting_91():
    assert normalize_phone("9198765432") == "9198765432"


@pytest.mark.parametrize("raw", ["9٨٧٦٥٤٣٢١٠", "98765abcde", "+449876543210"])
def test_normalize_rejects_non_ascii_digits_letters_other_country(raw):
    with pytest.raises(ValueError):
        normalize_phone(raw)


@pytest.mark.parametrize("raw", ["0098765 43210", "009876543210"])
def test_normalize_rejects_00_prefix_without_91(raw):
    with pytest.raises(ValueError):
        normalize_phone(raw)
