"""Demo account seeder (clean workspace without pre-loaded sample documents)."""

from __future__ import annotations

from sqlalchemy.orm import Session

from .auth import hash_password
from .database import User

DEMO_EMAIL = "student@demo.com"
DEMO_PASSWORD = "demo123"
DEMO_NAME = "Demo Student"


def seed_demo_data(db: Session) -> User:
    """Ensure the clean demo student account (student@demo.com / demo123) exists."""
    demo_user = db.query(User).filter(User.email == DEMO_EMAIL).first()
    if demo_user is None:
        demo_user = User(
            email=DEMO_EMAIL,
            name=DEMO_NAME,
            password_hash=hash_password(DEMO_PASSWORD),
            role="student",
        )
        db.add(demo_user)
        db.commit()
        db.refresh(demo_user)
    return demo_user
