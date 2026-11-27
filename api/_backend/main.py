"""FastAPI entry point and REST API routes for GapFinder AI."""

from __future__ import annotations

import os
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import List

from fastapi import Body, Depends, FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from .auth import create_access_token, get_current_user, hash_password, verify_password
from .config import settings
from .database import Document, DocumentChunk, QuizAttempt, RevisionPlan, SessionLocal, Topic, User, get_db, init_db
from .diagnostic import (
    answer_topic_question,
    build_topic_map_and_weightage,
    compute_gap_report,
    generate_diagnostic_quiz,
    generate_revision_plan,
    get_progress_dashboard,
    serialize_quiz_attempt,
    serialize_revision_plan,
    serialize_topics,
    submit_and_evaluate_quiz,
)
from .ingestion import (
    ALLOWED_DOC_TYPES,
    clear_user_workspace,
    ingest_document_file,
    ingest_parsed_document,
)
from .models import (
    ApiKeyConfigRequest,
    AuthResponse,
    DocumentCategoryUpdateRequest,
    IngestParsedDocumentsRequest,
    LoginRequest,
    QuizGenerateRequest,
    QuizSubmitRequest,
    RegisterRequest,
    RevisionPlanRequest,
    TopicChatRequest,
    TopicsBuildRequest,
    UserOut,
)
from .rag_engine import rag_engine
from .seed_demo import seed_demo_data


import threading

_BOOTSTRAPPED = False
_BOOTSTRAP_LOCK = threading.Lock()


def ensure_bootstrapped() -> None:
    """Initialize SQLite schema and seed demo credentials once (safe for serverless cold starts)."""
    global _BOOTSTRAPPED
    if _BOOTSTRAPPED:
        return
    with _BOOTSTRAP_LOCK:
        if _BOOTSTRAPPED:
            return
        init_db()
        db = SessionLocal()
        try:
            seed_demo_data(db)
        finally:
            db.close()
        _BOOTSTRAPPED = True


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite schema and ensure clean demo login account exists."""
    ensure_bootstrapped()
    yield


app = FastAPI(
    title="GapFinder AI — Diagnostic Study Assistant",
    version="1.0.0",
    description="RAG-powered diagnostic assessment, gap report, adaptive revision planner, and grounded study tutor.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def bootstrap_on_request(request, call_next):
    ensure_bootstrapped()
    return await call_next(request)


def _user_out(user: User) -> UserOut:
    return UserOut(id=user.id, email=user.email, name=user.name, role=user.role)


# ---------------------------------------------------------------------------
# Health & RAG Architecture
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "gemini_configured": bool(settings.gemini_api_key),
        "model": settings.gemini_model if settings.gemini_api_key else "grounded_local_fallback",
    }


@app.get("/api/rag/status")
def get_rag_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return rag_engine.get_architecture_status(db, current_user.id)


@app.post("/api/rag/config")
def update_rag_config(
    payload: ApiKeyConfigRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    key = payload.gemini_api_key.strip()
    settings.set_runtime_gemini_api_key(key if key else None)
    return rag_engine.get_architecture_status(db, current_user.id)


# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------

@app.post("/api/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password. Try demo account student@demo.com / demo123.",
        )
    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=_user_out(user))


@app.post("/api/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email_norm = payload.email.lower().strip()
    existing = db.query(User).filter(User.email == email_norm).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    user = User(
        email=email_norm,
        name=payload.name.strip(),
        password_hash=hash_password(payload.password),
        role="student",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=_user_out(user))


@app.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return _user_out(current_user)


# ---------------------------------------------------------------------------
# Documents & Ingestion Pipeline
# ---------------------------------------------------------------------------

@app.get("/api/documents")
def list_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    docs = (
        db.query(Document)
        .filter(Document.user_id == current_user.id)
        .order_by(Document.uploaded_at.desc(), Document.id.desc())
        .all()
    )
    return {
        "documents": [
            {
                "id": d.id,
                "filename": d.filename,
                "doc_type": d.doc_type,
                "page_count": d.page_count,
                "chunk_count": d.chunk_count,
                "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
            }
            for d in docs
        ]
    }


@app.post("/api/documents/upload")
async def upload_document(
    doc_type: str = Form(...),
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if doc_type not in ALLOWED_DOC_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"doc_type must be one of {sorted(ALLOWED_DOC_TYPES)}.",
        )

    ingested = []
    for file in files:
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail=f"Uploaded file '{file.filename}' is empty.")
        try:
            doc = ingest_document_file(
                db=db,
                user_id=current_user.id,
                filename=file.filename or "upload.txt",
                doc_type=doc_type,
                file_bytes=content,
            )
            ingested.append(
                {
                    "id": doc.id,
                    "filename": doc.filename,
                    "doc_type": doc.doc_type,
                    "page_count": doc.page_count,
                    "chunk_count": doc.chunk_count,
                }
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    # Automatically rebuild the Topic Map from the user's uploaded PDFs/documents
    topics = []
    try:
        topics = build_topic_map_and_weightage(db, current_user.id)
    except ValueError:
        topics = []

    return {"uploaded": ingested, "topics": topics}


@app.post("/api/documents/ingest-pages")
def ingest_parsed_documents_endpoint(
    payload: IngestParsedDocumentsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ingested = []
    for doc_item in payload.documents:
        page_tuples = [
            (p.page_number, p.text, list(p.headings or []))
            for p in doc_item.pages
        ]
        try:
            doc = ingest_parsed_document(
                db=db,
                user_id=current_user.id,
                filename=doc_item.filename,
                doc_type=payload.doc_type,
                pages=page_tuples,
            )
            ingested.append(
                {
                    "id": doc.id,
                    "filename": doc.filename,
                    "doc_type": doc.doc_type,
                    "page_count": doc.page_count,
                    "chunk_count": doc.chunk_count,
                }
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    topics = []
    try:
        topics = build_topic_map_and_weightage(db, current_user.id)
    except ValueError:
        topics = []

    return {"uploaded": ingested, "topics": topics}


@app.get("/api/documents/{doc_id}/chunks")
def get_document_chunks(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == doc.id)
        .order_by(DocumentChunk.chunk_index)
        .all()
    )
    return {
        "document": {"id": doc.id, "filename": doc.filename, "doc_type": doc.doc_type},
        "chunks": [
            {
                "id": c.id,
                "page_number": c.page_number,
                "section_heading": c.section_heading,
                "chunk_index": c.chunk_index,
                "text": c.text,
            }
            for c in chunks
        ],
    }


@app.patch("/api/documents/category")
def update_documents_category(
    payload: DocumentCategoryUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    docs = (
        db.query(Document)
        .filter(Document.user_id == current_user.id, Document.id.in_(payload.document_ids))
        .all()
    )
    if not docs:
        raise HTTPException(status_code=404, detail="No matching documents found.")

    doc_ids = [d.id for d in docs]
    for doc in docs:
        doc.doc_type = payload.doc_type

    chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.user_id == current_user.id, DocumentChunk.document_id.in_(doc_ids))
        .all()
    )
    for chunk in chunks:
        chunk.doc_type = payload.doc_type
    db.commit()

    rag_engine.update_chunks_doc_type(chunks, payload.doc_type)

    topics = []
    try:
        topics = build_topic_map_and_weightage(db, current_user.id, document_ids=doc_ids)
    except ValueError:
        topics = []

    return {
        "updated_ids": doc_ids,
        "doc_type": payload.doc_type,
        "topics": topics,
    }


@app.delete("/api/documents/reset/all")
def reset_workspace(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clear_user_workspace(db, current_user.id)
    return {"status": "cleared"}


@app.delete("/api/documents/{doc_id}")
def delete_document(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    chroma_ids = [c.chroma_id for c in doc.chunks]
    rag_engine.delete_document_chunks(chroma_ids)
    try:
        Path(doc.file_path).unlink(missing_ok=True)
    except Exception:
        pass
    db.delete(doc)
    db.commit()

    # Rebuild or clear topics to match remaining documents
    remaining_docs = db.query(Document).filter(Document.user_id == current_user.id).count()
    if remaining_docs > 0:
        try:
            build_topic_map_and_weightage(db, current_user.id)
        except ValueError:
            pass
    else:
        db.query(Topic).filter(Topic.user_id == current_user.id).delete()
        db.commit()

    return {"deleted_id": doc_id}


# ---------------------------------------------------------------------------
# Topic Map & Past Paper Weightage
# ---------------------------------------------------------------------------

@app.post("/api/topics/build")
def build_topics(
    payload: TopicsBuildRequest = Body(default=TopicsBuildRequest()),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        topics = build_topic_map_and_weightage(db, current_user.id, document_ids=payload.document_ids)
        return {"topics": topics}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/topics")
def list_topics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    topics = (
        db.query(Topic)
        .filter(Topic.user_id == current_user.id)
        .order_by(Topic.order_index)
        .all()
    )
    return {"topics": serialize_topics(topics)}


# ---------------------------------------------------------------------------
# Diagnostic Quiz & Evaluator
# ---------------------------------------------------------------------------

@app.post("/api/quiz/generate")
def create_quiz(
    payload: QuizGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return generate_diagnostic_quiz(db, current_user.id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/quiz/attempts")
def list_quiz_attempts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id)
        .order_by(QuizAttempt.created_at.desc(), QuizAttempt.id.desc())
        .all()
    )
    return {
        "attempts": [
            {
                "id": a.id,
                "title": a.title,
                "mode": a.mode,
                "status": a.status,
                "total_questions": a.total_questions,
                "correct_count": a.correct_count,
                "score_pct": a.score_pct,
                "created_at": a.created_at.isoformat() if a.created_at else None,
                "completed_at": a.completed_at.isoformat() if a.completed_at else None,
            }
            for a in attempts
        ]
    }


@app.get("/api/quiz/attempts/{attempt_id}")
def get_quiz_attempt(
    attempt_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.id == attempt_id, QuizAttempt.user_id == current_user.id)
        .first()
    )
    if not attempt:
        raise HTTPException(status_code=404, detail="Quiz attempt not found.")
    return serialize_quiz_attempt(attempt)


@app.post("/api/quiz/attempts/{attempt_id}/submit")
def submit_quiz(
    attempt_id: int,
    payload: QuizSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return submit_and_evaluate_quiz(
            db,
            current_user.id,
            attempt_id,
            [a.model_dump() for a in payload.answers],
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ---------------------------------------------------------------------------
# Gap Report (Core Output), Adaptive Revision Plan, Chat & Dashboard
# ---------------------------------------------------------------------------

@app.get("/api/gap-report")
def get_gap_report(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return compute_gap_report(db, current_user.id)


@app.post("/api/revision-plan/generate")
def create_revision_plan(
    payload: RevisionPlanRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return generate_revision_plan(
            db,
            current_user.id,
            days_available=payload.days_available,
            hours_per_day=payload.hours_per_day,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/revision-plan/latest")
def get_latest_revision_plan(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    plan = (
        db.query(RevisionPlan)
        .filter(RevisionPlan.user_id == current_user.id)
        .order_by(RevisionPlan.created_at.desc(), RevisionPlan.id.desc())
        .first()
    )
    if not plan:
        return {"plan": None}
    return {"plan": serialize_revision_plan(plan)}


@app.post("/api/chat/explain")
def explain_topic(
    payload: TopicChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return answer_topic_question(
        db=db,
        user_id=current_user.id,
        topic_id=payload.topic_id,
        topic_title=payload.topic_title,
        question=payload.question,
    )


@app.get("/api/dashboard")
def dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_progress_dashboard(db, current_user.id)


# ---------------------------------------------------------------------------
# Serve Compiled React SPA (local/non-Vercel hosting when frontend/dist exists)
# ---------------------------------------------------------------------------

if not os.getenv("VERCEL") and settings.frontend_dist_dir.exists():
    assets_dir = settings.frontend_dist_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found.")
        candidate = settings.frontend_dist_dir / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        index_file = settings.frontend_dist_dir / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
        raise HTTPException(status_code=404, detail="Frontend build not found.")
