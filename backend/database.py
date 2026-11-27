"""SQLite relational database schema and session management via SQLAlchemy."""

from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

from .config import settings

DATABASE_URL = f"sqlite:///{settings.db_path.as_posix()}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    future=True,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def utc_now() -> datetime:
    """Return timezone-naive UTC datetime for consistent SQLite storage."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    """Registered student or demo tester account."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(255), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="student", nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    documents = relationship("Document", back_populates="user", cascade="all, delete-orphan")
    topics = relationship("Topic", back_populates="user", cascade="all, delete-orphan")
    quiz_attempts = relationship("QuizAttempt", back_populates="user", cascade="all, delete-orphan")
    revision_plans = relationship("RevisionPlan", back_populates="user", cascade="all, delete-orphan")


class Document(Base):
    """Uploaded study document metadata (Syllabus, Study Material, or Past Paper)."""

    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    doc_type = Column(String(50), nullable=False)  # "syllabus" | "notes" | "past_paper"
    file_path = Column(String(1024), nullable=False)
    page_count = Column(Integer, default=1, nullable=False)
    chunk_count = Column(Integer, default=0, nullable=False)
    uploaded_at = Column(DateTime, default=utc_now, nullable=False)

    user = relationship("User", back_populates="documents")
    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")


class DocumentChunk(Base):
    """Persisted document chunk with exact source citation metadata."""

    __tablename__ = "document_chunks"

    id = Column(Integer, primary_key=True, index=True)
    chroma_id = Column(String(128), unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    doc_type = Column(String(50), nullable=False, index=True)
    page_number = Column(Integer, default=1, nullable=False)
    section_heading = Column(String(255), default="General", nullable=False)
    chunk_index = Column(Integer, default=0, nullable=False)
    text = Column(Text, nullable=False)

    document = relationship("Document", back_populates="chunks")


class Topic(Base):
    """Syllabus topic extracted from uploaded syllabus and linked to past papers."""

    __tablename__ = "topics"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, default="", nullable=False)
    subtopics_json = Column(Text, default="[]", nullable=False)
    past_paper_frequency = Column(Integer, default=0, nullable=False)
    matched_questions_json = Column(Text, default="[]", nullable=False)
    order_index = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    user = relationship("User", back_populates="topics")
    quiz_responses = relationship("QuizResponse", back_populates="topic")


class QuizAttempt(Base):
    """A diagnostic quiz attempt taken by a student."""

    __tablename__ = "quiz_attempts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    mode = Column(String(50), default="diagnostic", nullable=False)  # "diagnostic" | "weak_focus"
    total_questions = Column(Integer, default=0, nullable=False)
    correct_count = Column(Integer, default=0, nullable=False)
    score_pct = Column(Float, default=0.0, nullable=False)
    status = Column(String(30), default="in_progress", nullable=False)  # "in_progress" | "completed"
    created_at = Column(DateTime, default=utc_now, nullable=False)
    completed_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="quiz_attempts")
    responses = relationship("QuizResponse", back_populates="attempt", cascade="all, delete-orphan")


class QuizResponse(Base):
    """Individual question and evaluated student response within a quiz attempt."""

    __tablename__ = "quiz_responses"

    id = Column(Integer, primary_key=True, index=True)
    attempt_id = Column(Integer, ForeignKey("quiz_attempts.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="SET NULL"), nullable=True, index=True)
    topic_title = Column(String(255), nullable=False)
    question_text = Column(Text, nullable=False)
    question_type = Column(String(30), default="mcq", nullable=False)  # "mcq" | "short_answer"
    options_json = Column(Text, default="[]", nullable=False)
    correct_answer = Column(Text, nullable=False)
    student_answer = Column(Text, nullable=True)
    is_correct = Column(Boolean, nullable=True)
    score = Column(Float, default=0.0, nullable=False)
    explanation = Column(Text, default="", nullable=False)
    evaluation_feedback = Column(Text, default="", nullable=False)
    citation = Column(String(255), nullable=False)
    source_excerpt = Column(Text, default="", nullable=False)
    retrieval_trace_json = Column(Text, default="{}", nullable=False)

    attempt = relationship("QuizAttempt", back_populates="responses")
    topic = relationship("Topic", back_populates="quiz_responses")


class RevisionPlan(Base):
    """Adaptive time-bound revision schedule built from the student's gap report."""

    __tablename__ = "revision_plans"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    days_available = Column(Integer, default=5, nullable=False)
    hours_per_day = Column(Float, default=2.0, nullable=False)
    plan_json = Column(Text, default="{}", nullable=False)
    adaptation_note = Column(Text, default="", nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    user = relationship("User", back_populates="revision_plans")


def init_db() -> None:
    """Create all SQLite tables if they do not exist."""
    settings.ensure_directories()
    Base.metadata.create_all(bind=engine)


def get_db():
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
