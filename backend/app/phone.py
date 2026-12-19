import re


def normalize_phone(raw: str) -> str:
    """Return a 10-digit Indian mobile number (starts 6-9) or raise ValueError."""
    s = re.sub(r"[\s\-()]", "", raw or "")
    if s.startswith("+91"):
        s = s[3:]
    elif s.startswith("91") and len(s) == 12:
        s = s[2:]
    if s.startswith("0"):
        s = s[1:]
    if not re.fullmatch(r"[6-9]\d{9}", s):
        raise ValueError("Invalid phone number")
    return s
