import re


def normalize_phone(raw: str) -> str:
    """Return a 10-digit Indian mobile number (starts 6-9) or raise ValueError."""
    s = re.sub(r"[\s\-()]", "", raw or "")
    if s.startswith("+"):
        s = s[1:]
        if not s.startswith("91"):
            raise ValueError("Invalid phone number")
        s = s[2:]
    elif s.startswith("00"):
        s = s[2:]
        if not s.startswith("91"):
            raise ValueError("Invalid phone number")
        s = s[2:]
    elif s.startswith("91") and len(s) == 12:
        s = s[2:]
    elif s.startswith("0"):
        s = s[1:]
    if not re.fullmatch(r"[6-9][0-9]{9}", s):
        raise ValueError("Invalid phone number")
    return s
