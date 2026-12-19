"""Create or update one admin user: python -m scripts.seed_admin --email a@b.c --name Admin [--password secret]"""
import argparse
import getpass
import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import engine
from app.models.user import Role, User
from app.security import hash_password, normalize_email


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--email", required=True)
    p.add_argument("--name", required=True)
    p.add_argument("--password", help="omit to be prompted (keeps it out of shell history)")
    a = p.parse_args()
    a.email = normalize_email(a.email)
    if a.password is None:
        a.password = getpass.getpass("Password: ")
        if a.password != getpass.getpass("Repeat password: "):
            sys.exit("Passwords do not match.")
    if len(a.password) < 8:
        sys.exit("Password must be at least 8 characters.")
    with Session(engine) as db:
        user = db.scalar(select(User).where(User.email == a.email))
        if user is None:
            user = User(email=a.email)
            db.add(user)
        user.name = a.name
        user.password_hash = hash_password(a.password)
        user.role = Role.admin
        user.is_active = True
        db.commit()
        print(f"admin ready: {user.email} (id={user.id})")


if __name__ == "__main__":
    main()
