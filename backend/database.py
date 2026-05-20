import os
from typing import Generator

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

load_dotenv()

os.makedirs("data", exist_ok=True)
os.makedirs("data/backup", exist_ok=True)

DATABASE_URL: str = os.getenv(
    "DATABASE_URL", "sqlite:///./data/social_watch.db"
)

_connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=_connect_args)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from models import Base  # local import avoids circular dependency
    Base.metadata.create_all(bind=engine)
