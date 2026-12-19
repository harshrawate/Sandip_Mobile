from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.audit import log_action
from app.db import get_session
from app.deps import require_admin
from app.models.user import Role, User
from app.schemas.user import EmployeeCreate, EmployeeUpdate, PasswordReset, UserOut
from app.security import hash_password

router = APIRouter(prefix="/api/employees", tags=["employees"])



def _email_taken(db: Session, email: str, exclude_id: int | None = None) -> bool:
    q = select(User.id).where(User.email == email)
    if exclude_id is not None:
        q = q.where(User.id != exclude_id)
    return db.scalar(q) is not None


def _get_staff(db: Session, user_id: int) -> User:
    target = db.get(User, user_id)
    if target is None or target.role == Role.user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Employee not found")
    return target


def _commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already in use") from None


@router.get("", response_model=list[UserOut])
def list_employees(db: Session = Depends(get_session), _: User = Depends(require_admin)):
    return db.scalars(
        select(User).where(User.role.in_([Role.admin, Role.employee])).order_by(User.id)
    ).all()


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_employee(body: EmployeeCreate, db: Session = Depends(get_session), admin: User = Depends(require_admin)):
    if _email_taken(db, body.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already in use") from None
    user = User(name=body.name, email=body.email, password_hash=hash_password(body.password),
                role=Role.employee, is_active=True)
    db.add(user)
    db.flush()
    log_action(db, admin, "create", "user", user.id)
    _commit(db)
    db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserOut)
def update_employee(user_id: int, body: EmployeeUpdate, db: Session = Depends(get_session),
                    admin: User = Depends(require_admin)):
    target = _get_staff(db, user_id)
    if body.is_active is False and target.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot deactivate your own account")
    if body.email is not None and _email_taken(db, body.email, exclude_id=target.id):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already in use") from None
    if body.is_active is False and target.role == Role.admin and target.is_active:
        others = db.scalar(
            select(func.count()).select_from(User).where(
                User.role == Role.admin, User.is_active.is_(True), User.id != target.id
            )
        )
        if not others:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cannot deactivate the last active admin")
    if body.name is not None:
        target.name = body.name
    if body.email is not None:
        target.email = body.email
    if body.is_active is not None:
        if body.is_active is False and target.is_active:
            target.token_version += 1  # revoke tokens issued before deactivation
        target.is_active = body.is_active
    log_action(db, admin, "update", "user", target.id)
    _commit(db)
    db.refresh(target)
    return target


@router.post("/{user_id}/reset-password", response_model=UserOut)
def reset_password(user_id: int, body: PasswordReset, db: Session = Depends(get_session),
                   admin: User = Depends(require_admin)):
    target = _get_staff(db, user_id)
    target.password_hash = hash_password(body.password)
    target.token_version += 1  # sign the employee out everywhere
    log_action(db, admin, "reset-password", "user", target.id)
    _commit(db)
    db.refresh(target)
    return target
