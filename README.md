# GapFinder AI — Diagnostic Study Assistant

> **Tagline:** *Find what the student doesn't know — Upload → Test → Diagnose Gaps → Adaptive Plan → Re-Test → Plan Updates.*

GapFinder AI is a full-stack diagnostic study assistant built with **FastAPI**, **SQLite (SQLAlchemy)**, **ChromaDB**, **PyMuPDF**, **Google GenAI SDK (`gemini-4-hydrogen` + `gemini-embedding-001`)**, and **React + Tailwind CSS**.

---

## Core Diagnostic Loop

1. **Material Upload & Ingestion (`POST /api/documents/upload`)**: Upload `.pdf`, `.txt`, or `.md` files tagged as *Syllabus*, *Study Material (Notes)*, or *Past Exam Papers*. Pages are parsed via `pymupdf`, tagged with `filename`, `doc_type`, `page_number`, and detected `section_heading`, chunked (~620 chars with overlap), stored in SQLite, and indexed in ChromaDB.
2. **Syllabus Topic Map & Past-Paper Weightage (`POST /api/topics/build`)**: Extracts a structured tree of `Topics` and `Subtopics`, extracts past-paper questions, and maps each past question to its nearest syllabus topic via vector similarity to compute `past_paper_frequency`.
3. **Diagnostic Quiz & Evaluator (`POST /api/quiz/generate`, `/submit`)**: Generates MCQs and Short-Answer questions strictly from Stage A retrieved excerpts, displaying explicit source citations (`YourNotes.pdf, Page 2`). Evaluates answers with detailed cited explanations.
4. **Gap Report — Core Output (`GET /api/gap-report`)**: Classifies every topic into **Weak (<50%)**, **Medium (50–79%)**, and **Strong (≥80%)**, computes `Priority = (1 - Accuracy) × (1 + 0.2 × ExamFrequency)`, and generates medical-style diagnostic reasons explaining *why* a topic is weak.
5. **Adaptive Revision Plan (`POST /api/revision-plan/generate`)**: Allocates study blocks day-by-day within the student's available time budget (`days_available` × `hours_per_day`) and visibly adapts when re-tests improve topic mastery.
6. **Explain This Topic Assistant (`POST /api/chat/explain`)**: Strictly grounded chat drawer answering only from uploaded study materials with verifiable Stage A excerpts and citations—declining out-of-scope questions.
7. **Progress Dashboard (`GET /api/dashboard`)**: Tracks attempt-over-attempt score progression and per-topic mastery deltas.

---

## How Retrieval & Generation Are Kept Strictly Separate

In `backend/rag_engine.py`:
- **Stage A — Retrieval Only (`RagEngine.retrieve_context`)**: Executes deterministic vector + lexical search over ChromaDB filtered strictly by `user_id` and `doc_type="notes"`. **Zero LLM calls happen inside Stage A.** Returns immutable `RetrievedChunk` blocks containing exact `filename`, `page`, `section_heading`, and similarity score.
- **Stage B — Constrained Generation (`RagEngine.generate_structured` / `generate_text`)**: Accepts *only* the `RetrievedChunk[]` list from Stage A. Has no database or document access. System instructions enforce using only provided excerpts and citing exact filenames/pages. If Stage A returns low-similarity or non-matching chunks, the guardrail declines to answer rather than relying on model memory.
- **Out-of-the-Box Local Grounded Mode & Live Gemini Mode**: When `GEMINI_API_KEY` is configured (in `.env` or via the in-app **Settings** modal), Stage A uses `gemini-embedding-001` and Stage B uses `gemini-4-hydrogen` via `client.interactions.create` with strict JSON Schema `response_format`. When no key is set, the app runs seamlessly with deterministic 384-dim hashed embeddings and grounded extractive fallbacks.

---

## Quick Start

### 1. Backend Setup
```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

*(Optional)* Copy `.env.example` to `.env` and set `GEMINI_API_KEY=...` to enable live Gemini 4 Hydrogen + Gemini Embedding 001 inference.

### 2. Frontend Build (Served directly by FastAPI or run via Vite dev server)
```powershell
cd frontend
npm install
npm run build
cd ..
```

### 3. Run the Application
```powershell
.venv\Scripts\uvicorn.exe backend.main:app --host 127.0.0.1 --port 8000
```
Open **http://127.0.0.1:8000** in your browser.

### Demo Credentials
- **Email:** `student@demo.com`
- **Password:** `demo123`
- Or click the one-click **Demo Login** button on the sign-in screen!

### Run Tests
```powershell
.venv\Scripts\pytest.exe -v
```
