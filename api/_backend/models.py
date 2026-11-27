"""Pydantic models for API payloads and Gemini structured JSON outputs."""

from __future__ import annotations

from typing import List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field


# --- Auth & Config Schemas ---

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class RegisterRequest(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    role: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ApiKeyConfigRequest(BaseModel):
    gemini_api_key: str = Field(default="")


# --- Structured LLM Output Schemas ---

class ExtractedTopicSchema(BaseModel):
    title: str = Field(description="Concise syllabus topic title.")
    description: str = Field(description="One-sentence summary of what this topic covers in the syllabus.")
    subtopics: List[str] = Field(description="List of specific subtopics listed under this topic.")


class SyllabusTopicsOutput(BaseModel):
    topics: List[ExtractedTopicSchema] = Field(description="Hierarchical list of syllabus topics and subtopics.")


class PastQuestionsOutput(BaseModel):
    questions: List[str] = Field(description="Individual exam questions extracted from past papers.")


class GeneratedQuestionSchema(BaseModel):
    question_text: str = Field(description="Diagnostic question grounded strictly in the provided context.")
    question_type: Literal["mcq", "short_answer"] = Field(description="Question type: mcq or short_answer.")
    options: List[str] = Field(
        description="4 distinct answer options if mcq, or empty list [] if short_answer."
    )
    correct_answer: str = Field(
        description="Exact text of the correct option for mcq, or model reference answer for short_answer."
    )
    explanation: str = Field(
        description="Grounded explanation of why the answer is right and why common misconceptions are wrong."
    )
    citation: str = Field(
        description="Exact source citation string from the context block, e.g. 'Thermodynamics_Notes.pdf, Page 3'."
    )


class GeneratedQuizOutput(BaseModel):
    questions: List[GeneratedQuestionSchema]


class AnswerEvaluationOutput(BaseModel):
    is_correct: bool = Field(description="Whether the student's answer demonstrates correct understanding.")
    score: float = Field(ge=0.0, le=1.0, description="Numeric score between 0.0 and 1.0.")
    feedback: str = Field(
        description="Explanation of why the student's answer is right or wrong, citing the retrieved source."
    )


class TopicGapReasonOutput(BaseModel):
    reason: str = Field(
        description="Concise medical-style diagnosis explaining specific concepts missed in this topic with citations."
    )


class RevisionSessionSchema(BaseModel):
    topic_title: str
    priority_status: Literal["Weak", "Medium", "Strong"]
    duration_minutes: int
    focus_subtopics: List[str]
    action_task: str
    citations: List[str]


class RevisionDaySchema(BaseModel):
    day: int
    theme: str
    total_hours: float
    sessions: List[RevisionSessionSchema]


class RevisionScheduleOutput(BaseModel):
    summary: str
    schedule: List[RevisionDaySchema]


# --- API Request / Response Schemas ---

class TopicsBuildRequest(BaseModel):
    document_ids: Optional[List[int]] = None


class DocumentCategoryUpdateRequest(BaseModel):
    document_ids: List[int] = Field(min_length=1)
    doc_type: Literal["notes", "syllabus", "past_paper"]


class ParsedPageItem(BaseModel):
    page_number: int = Field(ge=1)
    text: str
    headings: List[str] = Field(default_factory=list)


class ParsedDocumentItem(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    pages: List[ParsedPageItem] = Field(min_length=1)


class IngestParsedDocumentsRequest(BaseModel):
    doc_type: Literal["notes", "syllabus", "past_paper"]
    documents: List[ParsedDocumentItem] = Field(min_length=1)


class QuizGenerateRequest(BaseModel):
    topic_ids: Optional[List[int]] = None
    document_ids: Optional[List[int]] = None
    questions_per_topic: int = Field(default=2, ge=1, le=4)
    include_short_answer: bool = True
    mode: Literal["diagnostic", "weak_focus"] = "diagnostic"


class QuizAnswerItem(BaseModel):
    question_id: int
    answer: str


class QuizSubmitRequest(BaseModel):
    answers: List[QuizAnswerItem]


class RevisionPlanRequest(BaseModel):
    days_available: int = Field(default=5, ge=1, le=60)
    hours_per_day: float = Field(default=2.0, ge=0.5, le=12.0)


class TopicChatRequest(BaseModel):
    topic_id: Optional[int] = None
    topic_title: Optional[str] = None
    question: str = Field(min_length=2, max_length=1500)
