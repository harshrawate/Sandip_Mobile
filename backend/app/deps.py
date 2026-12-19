from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db import get_session
from app.models.user import Role, User
from app.security import decode_claims

_bearer = HTTPBearer(auto_error=False)


def _unauthorized() -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated",
                         headers={"WWW-Authenticate": "Bearer"})


def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_session),
) -> User:
    if creds is None:
        raise _unauthorized()
    claims = decode_claims(creds.credentials, "access")
    if claims is None:
        raise _unauthorized()
    user = db.get(User, claims[0])
    if user is None or not user.is_active or user.token_version != claims[1]:
        raise _unauthorized()
    return user


def require_role(*roles: Role):
    def checker(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Forbidden")
        return user

    return checker


require_staff = require_role(Role.admin, Role.employee)
require_admin = require_role(Role.admin)
