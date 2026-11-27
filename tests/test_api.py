"""End-to-end API and RAG pipeline tests for GapFinder AI (clean non-sample workspace)."""

from __future__ import annotations

import io
import uuid
import pytest
from fastapi.testclient import TestClient
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

from backend.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def _make_pdf_with_headings(sections: list[tuple[str, list[str]]]) -> bytes:
    """Create a realistic PDF with bold/larger headings and body paragraphs."""
    buf = io.BytesIO()
    pdf = canvas.Canvas(buf, pagesize=letter)
    for title, paragraphs in sections:
        y = 740
        pdf.setFont("Helvetica-Bold", 15)
        pdf.drawString(50, y, title)
        y -= 26
        pdf.setFont("Helvetica", 10.5)
        for line in paragraphs:
            pdf.drawString(50, y, line)
            y -= 18
        pdf.showPage()
    pdf.save()
    return buf.getvalue()


def test_clean_demo_account_and_validation_errors(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    bad = client.post("/api/auth/login", json={"email": "student@demo.com", "password": "wrong"})
    assert bad.status_code == 401

    # Password too short returns structured 422
    short_pw = client.post(
        "/api/auth/register",
        json={"name": "User", "email": "shortpw@test.edu", "password": "123"},
    )
    assert short_pw.status_code == 422

    # Demo account logs in cleanly and returns valid lists (persisting any user uploads)
    login = client.post("/api/auth/login", json={"email": "student@demo.com", "password": "demo123"})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    docs = client.get("/api/documents", headers=headers).json()
    assert isinstance(docs["documents"], list)

    topics = client.get("/api/topics", headers=headers).json()
    assert isinstance(topics["topics"], list)

    # Newly registered student starts completely clean with zero sample data
    fresh_email = f"fresh_{uuid.uuid4().hex[:8]}@test.edu"
    reg = client.post(
        "/api/auth/register",
        json={"name": "Fresh Student", "email": fresh_email, "password": "Password123"},
    )
    assert reg.status_code == 201
    fresh_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    assert client.get("/api/documents", headers=fresh_headers).json()["documents"] == []
    assert client.get("/api/topics", headers=fresh_headers).json()["topics"] == []


def test_any_pdf_auto_topics_and_full_closed_loop(client: TestClient):
    email = f"student_{uuid.uuid4().hex[:8]}@test.edu"
    reg = client.post(
        "/api/auth/register",
        json={"name": "Test Student", "email": email, "password": "Password123"},
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # 1. Upload ONLY a Notes PDF first (no separate syllabus!) -> topics must auto-generate!
    ml_pdf = _make_pdf_with_headings([
        (
            "Supervised Learning and Gradient Descent",
            [
                "Supervised learning trains models using labeled input-output pairs.",
                "Gradient descent updates model weights iteratively opposite the loss gradient.",
                "Overfitting occurs when a model memorizes training noise and fails on unseen validation data.",
            ],
        ),
        (
            "Convolutional Neural Networks",
            [
                "Convolutional layers apply learnable spatial filters across input feature maps.",
                "Max pooling reduces spatial resolution while preserving dominant feature activations.",
                "Batch normalization stabilizes internal layer distributions during backpropagation.",
            ],
        ),
    ])

    up_ml = client.post(
        "/api/documents/upload",
        data={"doc_type": "notes"},
        files={"files": ("deep_learning_notes.pdf", ml_pdf, "application/pdf")},
        headers=headers,
    )
    assert up_ml.status_code == 200
    auto_topics = up_ml.json()["topics"]
    assert len(auto_topics) >= 2
    titles_joined = " ".join(t["title"] for t in auto_topics)
    assert "Supervised Learning" in titles_joined or "Convolutional" in titles_joined

    # 2. Upload Past Exam Paper to map exam weightage automatically
    past_txt = (
        "1. Explain how gradient descent updates weights and why overfitting happens.\n"
        "2. How do convolutional layers and max pooling extract spatial features?\n"
    ).encode("utf-8")
    up_pp = client.post(
        "/api/documents/upload",
        data={"doc_type": "past_paper"},
        files={"files": ("dl_past_exam.txt", past_txt, "text/plain")},
        headers=headers,
    )
    assert up_pp.status_code == 200
    assert sum(t["past_paper_frequency"] for t in up_pp.json()["topics"]) >= 2

    # 3. Generate Diagnostic Quiz strictly grounded in deep_learning_notes.pdf
    quiz_res = client.post(
        "/api/quiz/generate",
        json={"questions_per_topic": 2, "include_short_answer": True, "mode": "diagnostic"},
        headers=headers,
    )
    assert quiz_res.status_code == 200
    quiz = quiz_res.json()
    assert quiz["total_questions"] >= 2
    for q in quiz["questions"]:
        assert "deep_learning_notes.pdf" in q["citation"]
        assert q["retrieval_trace"]["stage"] == "STAGE_A_RETRIEVAL_ONLY"
        assert q["retrieval_trace"]["llm_used"] is False

    # 4. Submit deliberately wrong answers -> Weak gap report
    wrong_answers = [{"question_id": q["id"], "answer": "wrong answer"} for q in quiz["questions"]]
    sub1 = client.post(f"/api/quiz/attempts/{quiz['id']}/submit", json={"answers": wrong_answers}, headers=headers)
    assert sub1.status_code == 200
    assert sub1.json()["score_pct"] == 0.0

    gap1 = client.get("/api/gap-report", headers=headers).json()
    assert gap1["summary_counts"]["Weak"] >= 2

    # 5. Generate Initial Revision Plan
    plan1 = client.post(
        "/api/revision-plan/generate",
        json={"days_available": 4, "hours_per_day": 2.0},
        headers=headers,
    )
    assert plan1.status_code == 200
    assert len(plan1.json()["schedule"]) == 4

    # 6. Re-test first topic correctly -> Gap Report & Revision Plan adapt
    first_topic_id = up_pp.json()["topics"][0]["id"]
    retest = client.post(
        "/api/quiz/generate",
        json={
            "topic_ids": [first_topic_id],
            "questions_per_topic": 2,
            "include_short_answer": False,
            "mode": "weak_focus",
        },
        headers=headers,
    ).json()

    from backend.database import QuizResponse, SessionLocal

    db = SessionLocal()
    try:
        good_answers = []
        for q in retest["questions"]:
            row = db.query(QuizResponse).filter(QuizResponse.id == q["id"]).first()
            good_answers.append({"question_id": q["id"], "answer": row.correct_answer})
    finally:
        db.close()

    sub2 = client.post(f"/api/quiz/attempts/{retest['id']}/submit", json={"answers": good_answers}, headers=headers)
    assert sub2.status_code == 200
    assert sub2.json()["score_pct"] >= 50.0

    plan2 = client.post(
        "/api/revision-plan/generate",
        json={"days_available": 4, "hours_per_day": 2.0},
        headers=headers,
    ).json()
    assert "adapted" in plan2["adaptation_note"].lower() or "improved" in plan2["adaptation_note"].lower()

    # 7. Grounded "Explain this topic" answers strictly from the uploaded PDF
    chat_ok = client.post(
        "/api/chat/explain",
        json={"topic_id": first_topic_id, "question": "Explain gradient descent and overfitting from my PDF."},
        headers=headers,
    )
    assert chat_ok.status_code == 200
    assert chat_ok.json()["covered_in_material"] is True
    assert any("deep_learning_notes.pdf" in c for c in chat_ok.json()["citations"])

    chat_oob = client.post(
        "/api/chat/explain",
        json={"question": "Who won the 1998 FIFA World Cup in Paris?"},
        headers=headers,
    )
    assert chat_oob.status_code == 200
    assert chat_oob.json()["covered_in_material"] is False

    # 7b. Convert an uploaded syllabus document to Study Material ("notes") via category endpoint
    syl_doc_id = up_pp.json()["uploaded"][0]["id"]
    cat_res = client.patch(
        "/api/documents/category",
        json={"document_ids": [syl_doc_id], "doc_type": "notes"},
        headers=headers,
    )
    assert cat_res.status_code == 200
    assert cat_res.json()["doc_type"] == "notes"
    assert syl_doc_id in cat_res.json()["updated_ids"]
    docs_after = client.get("/api/documents", headers=headers).json()["documents"]
    assert any(d["id"] == syl_doc_id and d["doc_type"] == "notes" for d in docs_after)

    # 7c. Client-extracted pages ingestion endpoint (handles large PDFs on serverless hosts)
    ingest_pages_res = client.post(
        "/api/documents/ingest-pages",
        json={
            "doc_type": "notes",
            "documents": [
                {
                    "filename": "large_client_extracted.pdf",
                    "pages": [
                        {
                            "page_number": 1,
                            "text": "Attention Mechanisms\nScaled dot-product attention computes query-key similarity weights.",
                            "headings": ["Attention Mechanisms"],
                        }
                    ],
                }
            ],
        },
        headers=headers,
    )
    assert ingest_pages_res.status_code == 200
    assert ingest_pages_res.json()["uploaded"][0]["filename"] == "large_client_extracted.pdf"

    # 8. Reset workspace clears all docs, topics, and attempts cleanly
    reset_res = client.delete("/api/documents/reset/all", headers=headers)
    assert reset_res.status_code == 200
    assert client.get("/api/documents", headers=headers).json()["documents"] == []
    assert client.get("/api/topics", headers=headers).json()["topics"] == []
