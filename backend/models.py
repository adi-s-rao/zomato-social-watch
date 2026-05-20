import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean, DateTime, Float, ForeignKey, Integer,
    JSON, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class RawPost(Base):
    __tablename__ = "raw_posts"
    __table_args__ = (
        UniqueConstraint("source", "source_id", name="uq_raw_posts_source_source_id"),
    )

    id: Mapped[str] = mapped_column(
        String, primary_key=True, default=lambda: str(uuid.uuid4())
    )
    source: Mapped[str] = mapped_column(String, nullable=False)
    source_id: Mapped[str] = mapped_column(String, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    author: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    url: Mapped[str] = mapped_column(String, nullable=False)
    engagement_count: Mapped[int] = mapped_column(Integer, default=0)
    scraped_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    is_classified: Mapped[bool] = mapped_column(Boolean, default=False)
    is_spam: Mapped[bool] = mapped_column(Boolean, default=False)
    raw_metadata: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    classified_post: Mapped[Optional["ClassifiedPost"]] = relationship(
        "ClassifiedPost", back_populates="raw_post", uselist=False
    )


class ClassifiedPost(Base):
    __tablename__ = "classified_posts"

    id: Mapped[str] = mapped_column(
        String, primary_key=True, default=lambda: str(uuid.uuid4())
    )
    raw_post_id: Mapped[str] = mapped_column(
        String, ForeignKey("raw_posts.id"), nullable=False
    )
    category: Mapped[str] = mapped_column(String, nullable=False)
    escalation_score: Mapped[float] = mapped_column(Float, nullable=False)
    severity_score: Mapped[float] = mapped_column(Float, nullable=False)
    reach_score: Mapped[float] = mapped_column(Float, nullable=False)
    recency_score: Mapped[float] = mapped_column(Float, nullable=False)
    category_weight: Mapped[float] = mapped_column(Float, nullable=False)
    is_noise: Mapped[bool] = mapped_column(Boolean, default=False)
    noise_reason: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    location_explicit: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    location_inferred: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    location_final: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    author_type: Mapped[str] = mapped_column(String, nullable=False)
    gemini_reasoning: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_action: Mapped[str] = mapped_column(Text, nullable=False)
    pattern_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    slack_alerted: Mapped[bool] = mapped_column(Boolean, default=False)
    sheets_logged: Mapped[bool] = mapped_column(Boolean, default=False)
    classified_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
    actions_fired: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)

    raw_post: Mapped["RawPost"] = relationship("RawPost", back_populates="classified_post")


class PatternAlert(Base):
    __tablename__ = "pattern_alerts"

    id: Mapped[str] = mapped_column(
        String, primary_key=True, default=lambda: str(uuid.uuid4())
    )
    category: Mapped[str] = mapped_column(String, nullable=False)
    location: Mapped[str] = mapped_column(String, nullable=False)
    post_count: Mapped[int] = mapped_column(Integer, nullable=False)
    threshold_exceeded: Mapped[bool] = mapped_column(Boolean, default=False)
    sample_post_ids: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc))
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    slack_alerted: Mapped[bool] = mapped_column(Boolean, default=False)
