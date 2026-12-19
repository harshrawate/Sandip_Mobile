from sqlalchemy import or_


def escape_like(v: str) -> str:
    """Escape LIKE wildcards so user input matches literally (use with escape="\\\\")."""
    return v.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def contains_any(q: str, *columns):
    """Case-insensitive substring match of q against any of the given columns."""
    like = f"%{escape_like(q)}%"
    return or_(*(c.ilike(like, escape="\\") for c in columns))
