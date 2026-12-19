from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.user import User


def log_action(db: Session, user: User, action: str, entity: str, entity_id: int | None) -> None:
    """Add an audit row to the session; the caller commits (same transaction as the change)."""
    db.add(AuditLog(user_id=user.id, action=action, entity=entity, entity_id=entity_id))
    db.flush()
