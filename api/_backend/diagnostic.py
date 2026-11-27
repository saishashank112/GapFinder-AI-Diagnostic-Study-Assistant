"""Diagnostic workflow: universal PDF topic mapping, past-paper weightage, quiz generation/grading, gap report, revision plan, and grounded tutor."""

from __future__ import annotations

import json
import math
import re
from typing import Any, Dict, List, Optional, Tuple

from collections import Counter

try:
    import numpy as np
except ImportError:
    np = None  # type: ignore[assignment]

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
except ImportError:
    TfidfVectorizer = None  # type: ignore[assignment]

from sqlalchemy.orm import Session

from .database import (
    Document,
    DocumentChunk,
    QuizAttempt,
    QuizResponse,
    RevisionPlan,
    Topic,
    utc_now,
)
from .models import (
    AnswerEvaluationOutput,
    ExtractedTopicSchema,
    GeneratedQuestionSchema,
    GeneratedQuizOutput,
    PastQuestionsOutput,
    QuizGenerateRequest,
    RevisionDaySchema,
    RevisionScheduleOutput,
    RevisionSessionSchema,
    SyllabusTopicsOutput,
    TopicGapReasonOutput,
)
from .rag_engine import (
    LocalDeterministicEmbeddingFunction,
    RetrievedChunk,
    StageARetrievalResult,
    _tokenize_keywords,
    rag_engine,
)


def classify_topic_gap(correct: float, total: int, exam_frequency: int) -> Dict[str, Any]:
    """
    Convert quiz accuracy and past-paper frequency into Gap status & priority score.
    Thresholds:
      - Weak (red): accuracy < 50% (or unattempted high-weightage topics)
      - Medium (yellow): 50% <= accuracy < 80%
      - Strong (green): accuracy >= 80%
    """
    if total == 0:
        accuracy = 0.0
        status = "Weak"
        badge_color = "red"
    else:
        accuracy = max(0.0, min(1.0, correct / total))
        if accuracy < 0.50:
            status = "Weak"
            badge_color = "red"
        elif accuracy < 0.80:
            status = "Medium"
            badge_color = "yellow"
        else:
            status = "Strong"
            badge_color = "green"

    priority_score = round((1.0 - accuracy) * (1.0 + exam_frequency * 0.2), 2)
    return {
        "accuracy_pct": round(accuracy * 100, 1),
        "status": status,
        "badge_color": badge_color,
        "priority_score": priority_score,
    }


# ---------------------------------------------------------------------------
# Universal Grounded Local Fallbacks (Zero Hardcoded Domain Assumptions)
# ---------------------------------------------------------------------------

def _dot(v1: List[float], v2: List[float]) -> float:
    return sum(float(a) * float(b) for a, b in zip(v1, v2))


def _extract_tfidf_keyphrases(texts: List[str], top_n: int = 5) -> List[List[str]]:
    """Extract top distinctive keyphrases per document/page segment using TF-IDF."""
    if not texts:
        return []
    if TfidfVectorizer is not None and np is not None:
        try:
            vec = TfidfVectorizer(
                stop_words="english",
                ngram_range=(1, 2),
                max_features=400,
                token_pattern=r"(?u)\b[A-Za-z][A-Za-z0-9\-]{2,}\b",
            )
            mat = vec.fit_transform(texts)
            names = np.array(vec.get_feature_names_out())
            results: List[List[str]] = []
            for row_idx in range(mat.shape[0]):
                scores = mat[row_idx].toarray().ravel()
                top_indices = scores.argsort()[::-1]
                chosen: List[str] = []
                for idx in top_indices:
                    if scores[idx] <= 0:
                        break
                    term = names[idx].strip()
                    if not any(term in existing or existing in term for existing in chosen):
                        chosen.append(term.title())
                    if len(chosen) >= top_n:
                        break
                results.append(chosen)
            return results
        except Exception:
            pass

    # Pure-Python TF-IDF fallback (used in lean serverless deployments)
    doc_terms: List[Counter] = []
    df: Counter = Counter()
    for txt in texts:
        words = [
            w.lower()
            for w in re.findall(r"\b[A-Za-z][A-Za-z0-9\-]{2,}\b", txt)
            if w.lower() not in {"the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "have", "has", "not", "but", "can", "all", "one", "two", "use", "using"}
        ]
        terms = list(words) + [f"{words[i]} {words[i + 1]}" for i in range(len(words) - 1)]
        c = Counter(terms)
        doc_terms.append(c)
        for k in c:
            df[k] += 1

    n_docs = len(texts)
    fallback_results: List[List[str]] = []
    for c in doc_terms:
        total = sum(c.values()) or 1
        scored = [
            (term, (cnt / total) * (math.log((1 + n_docs) / (1 + df[term])) + 1.0))
            for term, cnt in c.items()
        ]
        scored.sort(key=lambda x: x[1], reverse=True)
        chosen: List[str] = []
        for term, _sc in scored:
            if not any(term in existing or existing in term for existing in chosen):
                chosen.append(term.title())
            if len(chosen) >= top_n:
                break
        fallback_results.append(chosen)
    return fallback_results


def _fallback_extract_topics(blocks: List[RetrievedChunk]) -> SyllabusTopicsOutput:
    """
    Universal deterministic topic extractor for ANY PDF or text document (syllabus, textbook, slides, or notes):
    1. Attempts structured syllabus/outline line parsing (numbered units, bullets, markdown headers).
    2. Supplements or falls back cleanly to PyMuPDF layout-detected headings + TF-IDF keyphrases per page/section.
    """
    # Step 1: Parse explicit structured headings & subtopics
    full_lines: List[str] = []
    seen_line_window: List[str] = []
    for b in blocks:
        for ln in b.content.splitlines():
            clean = ln.strip()
            if not clean:
                continue
            # Skip duplicated lines from overlapping chunk boundaries
            if clean in seen_line_window[-10:]:
                continue
            seen_line_window.append(clean)
            full_lines.append(clean)

    topics: List[ExtractedTopicSchema] = []
    current_title: Optional[str] = None
    current_desc: List[str] = []
    current_subs: List[str] = []

    skip_headers = {
        "course syllabus",
        "syllabus",
        "course outline",
        "learning outcomes",
        "exam blueprint",
        "table of contents",
        "contents",
    }
    topic_header_re = re.compile(
        r"^(?:(?:unit|module|topic|chapter|part|lesson|week)\s*\d*[:.\-–]?\s*|\d{1,2}[\.)]\s+)([A-Z][^\n]{2,90})$",
        re.IGNORECASE,
    )
    subtopic_re = re.compile(r"^(?:[-•*]|\d+\.\d+\.?|[a-z]\))\s+(.+)$")

    def flush_current() -> None:
        nonlocal current_title, current_desc, current_subs
        if current_title:
            dedup_subs = list(dict.fromkeys(s.strip(" .;") for s in current_subs if len(s.strip()) > 2))
            desc_text = " ".join(current_desc).strip()
            if not desc_text:
                desc_text = (
                    f"Covers {', '.join(dedup_subs[:3])}."
                    if dedup_subs
                    else f"Key concepts and details for {current_title}."
                )
            topics.append(
                ExtractedTopicSchema(
                    title=current_title[:100],
                    description=desc_text[:240],
                    subtopics=dedup_subs[:8] if dedup_subs else [current_title],
                )
            )
        current_title = None
        current_desc = []
        current_subs = []

    for line in full_lines:
        clean_lower = line.lower().strip(":# ")
        if clean_lower in skip_headers:
            continue

        if line.lower().startswith("subtopics:"):
            raw_list = line.split(":", 1)[1]
            for item in re.split(r"[;,]", raw_list):
                if item.strip():
                    current_subs.append(item.strip())
            continue

        m_topic = topic_header_re.match(re.sub(r"^#+\s*", "", line))
        if m_topic and not re.match(r"^\d+\.\d+", line):
            # Avoid treating normal prose starting with a number like "1995 was..." as a topic header
            candidate = m_topic.group(1).strip()
            if len(candidate.split()) <= 14:
                flush_current()
                if ":" in candidate and len(candidate.split(":", 1)[0]) < 60:
                    t_part, d_part = candidate.split(":", 1)
                    current_title = t_part.strip()
                    if d_part.strip():
                        current_desc.append(d_part.strip())
                else:
                    current_title = candidate
                continue

        m_sub = subtopic_re.match(line)
        if m_sub and current_title:
            current_subs.append(m_sub.group(1).strip())
            continue

        if current_title and len(current_desc) < 2 and not line.lower().startswith("weight"):
            current_desc.append(line)

    flush_current()

    # Step 2: If structured outline didn't find >= 2 topics (e.g., textbook, slide deck, or arbitrary PDF),
    # group chunks by PyMuPDF-detected section_heading or page segments and enrich with TF-IDF keyphrases!
    if len(topics) < 2:
        section_groups: Dict[str, List[RetrievedChunk]] = {}
        section_order: List[str] = []
        for b in blocks:
            sec = b.section_heading.strip()
            # Ignore generic filename-only fallback if multiple pages exist; label by page or heading
            key = sec if (sec and sec.lower() != "general") else f"{b.filename} — Page {b.page}"
            if key not in section_groups:
                section_groups[key] = []
                section_order.append(key)
            section_groups[key].append(b)

        # If entire multi-page PDF collapsed into 1 single heading, split cleanly by page/segment
        if len(section_order) == 1 and len(blocks) >= 2:
            section_groups = {}
            section_order = []
            for b in blocks:
                key = f"{b.section_heading} (Page {b.page})" if b.section_heading != "General" else f"Page {b.page}"
                if key not in section_groups:
                    section_groups[key] = []
                    section_order.append(key)
                section_groups[key].append(b)

        group_texts = [" ".join(c.content for c in section_groups[k]) for k in section_order]
        keyphrases_per_group = _extract_tfidf_keyphrases(group_texts, top_n=5)

        topics_from_sections: List[ExtractedTopicSchema] = []
        for idx, key in enumerate(section_order[:12]):
            grp_text = group_texts[idx]
            kps = keyphrases_per_group[idx] if idx < len(keyphrases_per_group) else []
            # If key is generic like "Page 1", promote top keyphrases into a meaningful topic title
            if re.match(r"^(?:Page\s+\d+|General)", key, re.IGNORECASE) and kps:
                title = f"{key}: {' & '.join(kps[:2])}"
            else:
                title = key[:100]

            sentences = [
                s.strip()
                for s in re.split(r"(?<=[.!?])\s+", re.sub(r"\s+", " ", grp_text))
                if len(s.strip()) >= 30
            ]
            desc = sentences[0][:220] if sentences else f"Concepts from {key}: {', '.join(kps[:3])}."
            subs = kps if kps else [key]
            topics_from_sections.append(
                ExtractedTopicSchema(
                    title=title,
                    description=desc,
                    subtopics=subs[:6],
                )
            )
        if len(topics_from_sections) >= len(topics):
            topics = topics_from_sections

    return SyllabusTopicsOutput(topics=topics[:14])


def _fallback_extract_past_questions(blocks: List[RetrievedChunk]) -> PastQuestionsOutput:
    """Extract individual past-paper questions deterministically from Stage A chunks."""
    combined = "\n".join(b.content for b in blocks)
    lines = combined.splitlines()
    questions: List[str] = []
    current_q: List[str] = []

    q_start_re = re.compile(r"^(?:Q(?:uestion)?\s*\d+[\.:)]|\d+[\.)])\s+(.+)$", re.IGNORECASE)

    for raw in lines:
        line = raw.strip()
        if not line:
            if current_q:
                questions.append(" ".join(current_q))
                current_q = []
            continue
        m = q_start_re.match(line)
        if m:
            if current_q:
                questions.append(" ".join(current_q))
            current_q = [m.group(1).strip()]
        elif current_q and not re.match(r"^(?:[A-D][\.)]|Marks:|Year:|Section\s)", line, re.IGNORECASE):
            current_q.append(line)
        elif "?" in line and len(line) > 20 and not current_q:
            questions.append(line)

    if current_q:
        questions.append(" ".join(current_q))

    deduped = [q.strip() for q in dict.fromkeys(questions) if len(q.strip()) > 12]
    return PastQuestionsOutput(questions=deduped[:40])


def _extract_candidate_sentences(blocks: List[RetrievedChunk]) -> List[Tuple[str, RetrievedChunk]]:
    """Collect informative, factual sentences or bullet statements paired with their originating Stage A chunk."""
    pairs: List[Tuple[str, RetrievedChunk]] = []
    seen_sent = set()
    for block in blocks:
        clean_text = re.sub(r"[ \t]+", " ", block.content).strip()
        raw_pieces = re.split(r"(?<=[.!?])\s+|\n+", clean_text)
        for sent in raw_pieces:
            s = re.sub(r"^[-•*]\s*", "", sent).strip()
            if len(s) < 30 or len(s) > 360:
                continue
            if s.lower() == block.section_heading.lower():
                continue
            if re.match(r"^(?:chapter|section|page|note:|figure|table)\b", s, re.IGNORECASE):
                continue
            # Skip short title-like headings without verbs/punctuation
            if len(s.split()) < 6 and not s.endswith("."):
                continue
            if s not in seen_sent:
                seen_sent.add(s)
                pairs.append((s, block))
    return pairs


def _build_distractors(
    correct_phrase: str,
    corpus_pool: List[str],
    forbidden_text: str = "",
) -> List[str]:
    """Select 3 plausible distractors that do NOT appear verbatim as true statements in the active excerpt."""
    correct_norm = correct_phrase.strip().lower()
    forbidden_lower = forbidden_text.lower()
    distractors: List[str] = []
    for p in corpus_pool:
        cand = p.strip(" .,;:")
        if not cand or len(cand) < 12:
            continue
        c_low = cand.lower()
        if c_low == correct_norm or c_low in correct_norm or correct_norm in c_low:
            continue
        # Never pick another true sentence from the same source excerpt as a distractor
        if forbidden_lower and c_low in forbidden_lower:
            continue
        if cand not in distractors:
            distractors.append(cand[:130])
        if len(distractors) == 3:
            break

    domain_neutral_fallbacks = [
        "None of the mechanisms or relationships stated in the cited section",
        "The exact opposite relationship under all conditions described in the material",
        "A property explicitly excluded by the uploaded source passage",
    ]
    for fb in domain_neutral_fallbacks:
        if len(distractors) >= 3:
            break
        if fb.lower() != correct_norm and fb not in distractors:
            distractors.append(fb)
    return distractors[:3]


def _make_cloze_question(sent: str, block: RetrievedChunk, topic_title: str, keyphrases: List[str]) -> Optional[GeneratedQuestionSchema]:
    """Build an unambiguous fill-in-the-blank MCQ from a factual sentence and corpus keyphrases."""
    words = re.findall(r"\b[A-Za-z][A-Za-z0-9\-]{3,}\b", sent)
    candidates = [
        w
        for w in words
        if w.lower() not in _tokenize_keywords(topic_title)
        and w.lower() not in {"which", "where", "when", "that", "this", "from", "with", "into", "using", "occurs", "trains", "reduces", "applies", "updates"}
    ]
    if not candidates:
        return None
    target = max(candidates, key=len)
    # Match case-sensitively once inside sentence
    blanked = re.sub(rf"\b{re.escape(target)}\b", "________", sent, count=1)
    if blanked == sent:
        return None

    other_terms = [
        kp
        for kp in keyphrases
        if kp.lower() != target.lower() and kp.lower() not in sent.lower()
    ]
    distractors: List[str] = []
    for t in other_terms:
        if t not in distractors:
            distractors.append(t)
        if len(distractors) == 3:
            break
    fallback_terms = ["random noise", "constant baseline", "unbounded state", "static threshold"]
    for fb in fallback_terms:
        if len(distractors) >= 3:
            break
        if fb.lower() != target.lower() and fb.lower() not in sent.lower():
            distractors.append(fb)

    options = [target] + distractors[:3]
    shift = (len(target) + len(topic_title)) % 4
    options = options[shift:] + options[:shift]
    return GeneratedQuestionSchema(
        question_text=f"Complete the concept from {block.section_heading} ({block.citation}): \"{blanked}\"",
        question_type="mcq",
        options=options,
        correct_answer=target,
        explanation=f"Verified in {block.citation} ({block.section_heading}): \"{sent}\"",
        citation=block.citation,
    )


def _fallback_generate_quiz(
    topic_title: str,
    blocks: List[RetrievedChunk],
    num_questions: int,
    include_short_answer: bool,
    extra_corpus_sentences: Optional[List[str]] = None,
) -> GeneratedQuizOutput:
    """Deterministic grounded quiz generator producing unambiguous MCQs & short-answer questions."""
    if not blocks:
        return GeneratedQuizOutput(questions=[])

    sent_pairs = _extract_candidate_sentences(blocks)
    if not sent_pairs:
        sent_pairs = [(blocks[0].content[:220], blocks[0])]

    all_block_text = " ".join(b.content for b in blocks)
    all_keyphrases = _extract_tfidf_keyphrases([all_block_text + " " + " ".join(extra_corpus_sentences or [])], top_n=18)
    kp_pool = all_keyphrases[0] if all_keyphrases else []

    external_pool: List[str] = []
    if extra_corpus_sentences:
        for es in extra_corpus_sentences:
            clean_es = es.strip(" .")[:125]
            if clean_es and clean_es.lower() not in all_block_text.lower() and clean_es not in external_pool:
                external_pool.append(clean_es)

    def_pattern = re.compile(
        r"^([A-Z][A-Za-z0-9\-\s\(\)]{2,55}?)\s+(?:is defined as|states that|is the|refers to|occurs when|means|equals|uses|provides|enables)\s+(.+)$"
    )

    generated: List[GeneratedQuestionSchema] = []
    for idx in range(num_questions):
        sent, block = sent_pairs[idx % len(sent_pairs)]
        want_short = include_short_answer and (idx == num_questions - 1) and num_questions >= 2

        if want_short:
            m_def = def_pattern.match(sent)
            if m_def:
                concept = m_def.group(1).strip()
                q_text = (
                    f"Based on {block.section_heading} ({block.citation}), explain '{concept}' "
                    f"and its key mechanism or role."
                )
            else:
                q_text = (
                    f"Using your uploaded material on {topic_title} ({block.section_heading}), "
                    f"summarize the key point explained in {block.citation}."
                )
            generated.append(
                GeneratedQuestionSchema(
                    question_text=q_text,
                    question_type="short_answer",
                    options=[],
                    correct_answer=sent,
                    explanation=f"According to {block.citation} ({block.section_heading}): {sent}",
                    citation=block.citation,
                )
            )
            continue

        # Alternate between definition/statement MCQ (with strictly non-overlapping distractors) and cloze MCQ
        m_def = def_pattern.match(sent)
        if m_def and len(m_def.group(2)) > 16:
            subject_term = m_def.group(1).strip()
            predicate = m_def.group(2).strip(" .")
            if len(predicate) > 125:
                predicate = predicate[:122].rstrip() + "..."
            distractors = _build_distractors(predicate, external_pool, forbidden_text=block.content)
            options = [predicate] + distractors
            shift = (idx + len(topic_title)) % 4
            options = options[shift:] + options[:shift]
            generated.append(
                GeneratedQuestionSchema(
                    question_text=f"According to {block.section_heading} ({block.citation}), what accurately describes {subject_term}?",
                    question_type="mcq",
                    options=options,
                    correct_answer=predicate,
                    explanation=f"Verified in {block.citation}: \"{sent}\"",
                    citation=block.citation,
                )
            )
        elif idx % 2 == 1:
            cloze = _make_cloze_question(sent, block, topic_title, kp_pool)
            if cloze is not None:
                generated.append(cloze)
                continue

        if len(generated) <= idx:
            clean_stmt = sent.rstrip(".")
            if len(clean_stmt) > 130:
                clean_stmt = clean_stmt[:127].rstrip() + "..."
            distractors = _build_distractors(clean_stmt, external_pool, forbidden_text=block.content)
            options = [clean_stmt] + distractors
            shift = (idx + len(block.section_heading)) % 4
            options = options[shift:] + options[:shift]
            generated.append(
                GeneratedQuestionSchema(
                    question_text=f"Which statement about {topic_title} is directly supported by {block.section_heading} ({block.citation})?",
                    question_type="mcq",
                    options=options,
                    correct_answer=clean_stmt,
                    explanation=f"Directly stated in {block.citation} ({block.section_heading}): \"{sent}\"",
                    citation=block.citation,
                )
            )

    return GeneratedQuizOutput(questions=generated)


def _fallback_evaluate_short_answer(
    student_answer: str,
    correct_answer: str,
    blocks: List[RetrievedChunk],
) -> AnswerEvaluationOutput:
    """Evaluate short-answer response strictly against reference answer + Stage A excerpt."""
    student_clean = (student_answer or "").strip()
    citation = blocks[0].citation if blocks else "Uploaded Material"
    if len(student_clean) < 4:
        return AnswerEvaluationOutput(
            is_correct=False,
            score=0.0,
            feedback=f"No substantive answer provided. Reference from {citation}: {correct_answer}",
        )

    ref_text = f"{correct_answer} {' '.join(b.content for b in blocks)}"
    ref_tokens = _tokenize_keywords(correct_answer)
    ans_tokens = _tokenize_keywords(student_clean)
    all_source_tokens = _tokenize_keywords(ref_text)

    if not ref_tokens:
        ref_tokens = all_source_tokens

    recall = len(ans_tokens & ref_tokens) / max(1, len(ref_tokens))
    source_precision = len(ans_tokens & all_source_tokens) / max(1, len(ans_tokens))

    if recall == 0.0 and len(ans_tokens & all_source_tokens) == 0:
        return AnswerEvaluationOutput(
            is_correct=False,
            score=0.0,
            feedback=f"Incorrect (0% concept match). None of the key terms from {citation} were covered. Model reference: {correct_answer}",
        )

    ef = LocalDeterministicEmbeddingFunction()
    vecs = ef([student_clean, correct_answer])
    cos_sim = _dot(vecs[0], vecs[1])
    combined = max(0.0, min(1.0, recall * 0.55 + cos_sim * 0.30 + source_precision * 0.15))

    is_correct = combined >= 0.42
    missing_terms = sorted(list(ref_tokens - ans_tokens))[:5]
    matched_terms = sorted(list(ans_tokens & ref_tokens))[:5]

    if is_correct:
        feedback = (
            f"Correct ({round(combined * 100)}% concept match). Your response correctly covers key concepts "
            f"({', '.join(matched_terms) or 'core mechanism'}) supported by {citation}. "
            f"Model reference: {correct_answer}"
        )
    else:
        missing_str = f" Missing key terms: {', '.join(missing_terms)}." if missing_terms else ""
        feedback = (
            f"Needs revision ({round(combined * 100)}% concept match).{missing_str} "
            f"Per {citation}: {correct_answer}"
        )
    return AnswerEvaluationOutput(is_correct=is_correct, score=round(combined, 2), feedback=feedback)


def _fallback_topic_chat(
    question: str,
    topic_title: Optional[str],
    blocks: List[RetrievedChunk],
) -> str:
    """Grounded extractive synthesis strictly from Stage A retrieved excerpts."""
    if not blocks:
        return (
            "Your uploaded study materials do not cover this topic or question. "
            "Please upload relevant notes or textbook chapters first."
        )

    q_tokens = _tokenize_keywords(f"{topic_title or ''} {question}")
    ranked_sentences: List[Tuple[float, str, RetrievedChunk]] = []
    for sent, block in _extract_candidate_sentences(blocks):
        s_tokens = _tokenize_keywords(sent)
        overlap = len(q_tokens & s_tokens) / max(1, len(q_tokens)) if q_tokens else 0.0
        score = overlap * 0.6 + block.similarity * 0.4
        ranked_sentences.append((score, sent, block))

    ranked_sentences.sort(key=lambda item: item[0], reverse=True)
    top_items = ranked_sentences[:4]

    if not top_items:
        b0 = blocks[0]
        return f"From your uploaded material ({b0.citation}, {b0.section_heading}):\n\n{b0.content}"

    bullets = "\n".join(
        f"- **{block.section_heading}** [{block.citation}]: {sent}"
        for _, sent, block in top_items
    )
    heading = topic_title or top_items[0][2].section_heading
    return (
        f"Based strictly on your uploaded study materials for **{heading}**:\n\n"
        f"{bullets}\n\n"
        f"_All points above are grounded directly in the retrieved excerpts shown in the Sources panel._"
    )


# ---------------------------------------------------------------------------
# Core Orchestration Workflows
# ---------------------------------------------------------------------------

def build_topic_map_and_weightage(
    db: Session,
    user_id: int,
    document_ids: Optional[List[int]] = None,
) -> List[Dict[str, Any]]:
    """
    Build Topic Map from uploaded Syllabus (and/or Study Material if no separate syllabus is uploaded,
    or combine topics if user uploaded both syllabus and notes covering distinct documents).
    Optionally scopes extraction to specific document_ids.
    """
    def _chunks_for(dtype: str):
        q = db.query(DocumentChunk).filter(DocumentChunk.user_id == user_id, DocumentChunk.doc_type == dtype)
        if document_ids:
            q = q.filter(DocumentChunk.document_id.in_([int(d) for d in document_ids]))
        return q.order_by(DocumentChunk.document_id, DocumentChunk.chunk_index).all()

    syllabus_chunks = _chunks_for("syllabus")
    notes_chunks = _chunks_for("notes")
    past_chunks = _chunks_for("past_paper")

    # Use syllabus if present; otherwise extract directly from uploaded Study Material (notes),
    # or past_paper if user only uploaded a past paper!
    source_chunks = syllabus_chunks or notes_chunks or past_chunks
    if not source_chunks:
        raise ValueError("Upload a PDF or text file before generating the Topic Map.")

    stage_a_blocks = [
        RetrievedChunk(
            chunk_id=c.chroma_id,
            content=c.text,
            citation=f"{c.filename}, Page {c.page_number}",
            filename=c.filename,
            page=c.page_number,
            section_heading=c.section_heading,
            doc_type=c.doc_type,
            similarity=1.0,
        )
        for c in source_chunks
    ]

    extracted, _ = rag_engine.generate_structured(
        system_instruction=(
            "You are a curriculum parser. Extract a clean hierarchical topic map (Topics and Subtopics) "
            "using ONLY the provided document chunks. Do not invent topics not listed."
        ),
        user_prompt="Extract all main topics, a brief one-sentence description, and their subtopics as JSON.",
        retrieved_blocks=stage_a_blocks[:24],
        schema_cls=SyllabusTopicsOutput,
        fallback_fn=_fallback_extract_topics,
    )

    # If user has BOTH syllabus AND notes, check if notes introduce any additional files/chapters not covered at all
    # (common when a student uploads a syllabus first and later uploads an unrelated extra PDF chapter!)
    if syllabus_chunks and notes_chunks:
        syllabus_text_lower = " ".join(c.text.lower() for c in syllabus_chunks)
        extra_notes_blocks: List[RetrievedChunk] = []
        for c in notes_chunks:
            # Check if note chunk shares meaningful overlap with syllabus; if completely unrelated file, include its topics too
            note_tokens = _tokenize_keywords(c.text)
            syl_tokens = _tokenize_keywords(syllabus_text_lower)
            overlap_ratio = len(note_tokens & syl_tokens) / max(1, min(len(note_tokens), 12))
            if overlap_ratio < 0.12:
                extra_notes_blocks.append(
                    RetrievedChunk(
                        chunk_id=c.chroma_id,
                        content=c.text,
                        citation=f"{c.filename}, Page {c.page_number}",
                        filename=c.filename,
                        page=c.page_number,
                        section_heading=c.section_heading,
                        doc_type=c.doc_type,
                        similarity=1.0,
                    )
                )
        if extra_notes_blocks:
            extra_extracted, _ = rag_engine.generate_structured(
                system_instruction="Extract main study topics and subtopics from these study material excerpts.",
                user_prompt="Extract all main topics, descriptions, and subtopics as JSON.",
                retrieved_blocks=extra_notes_blocks[:16],
                schema_cls=SyllabusTopicsOutput,
                fallback_fn=_fallback_extract_topics,
            )
            extracted.topics.extend(extra_extracted.topics)

    # Deduplicate topics that span overlapping chunk boundaries
    deduped_topics: List[ExtractedTopicSchema] = []
    seen_topic_map: Dict[str, ExtractedTopicSchema] = {}
    for t_item in extracted.topics:
        norm_key = re.sub(r"\s+", " ", t_item.title.strip().lower())
        if norm_key in seen_topic_map:
            existing_t = seen_topic_map[norm_key]
            existing_t.subtopics = list(dict.fromkeys([*existing_t.subtopics, *t_item.subtopics]))[:10]
            if len(t_item.description) > len(existing_t.description):
                existing_t.description = t_item.description
        else:
            seen_topic_map[norm_key] = t_item
            deduped_topics.append(t_item)
    extracted = SyllabusTopicsOutput(topics=deduped_topics[:16])

    past_questions_with_citation: List[Tuple[str, str]] = []
    if past_chunks:
        pp_blocks = [
            RetrievedChunk(
                chunk_id=c.chroma_id,
                content=c.text,
                citation=f"{c.filename}, Page {c.page_number}",
                filename=c.filename,
                page=c.page_number,
                section_heading=c.section_heading,
                doc_type=c.doc_type,
                similarity=1.0,
            )
            for c in past_chunks
        ]
        for block in pp_blocks:
            parsed_q, _ = rag_engine.generate_structured(
                system_instruction="Extract individual exam questions verbatim from the provided past paper excerpt.",
                user_prompt="List every distinct exam question found in this past paper excerpt.",
                retrieved_blocks=[block],
                schema_cls=PastQuestionsOutput,
                fallback_fn=_fallback_extract_past_questions,
            )
            for q in parsed_q.questions:
                past_questions_with_citation.append((q, block.citation))

    topic_match_buckets: List[List[Dict[str, Any]]] = [[] for _ in extracted.topics]
    if extracted.topics and past_questions_with_citation:
        ef = LocalDeterministicEmbeddingFunction()
        topic_texts = [
            f"{t.title}. {t.description}. {' '.join(t.subtopics)}"
            for t in extracted.topics
        ]
        q_texts = [q for q, _ in past_questions_with_citation]
        t_vecs = ef(topic_texts)
        q_vecs = ef(q_texts)

        for q_idx, (q_text, q_citation) in enumerate(past_questions_with_citation):
            q_tokens = _tokenize_keywords(q_text)
            best_idx = 0
            best_score = -1.0
            for t_idx, _t_obj in enumerate(extracted.topics):
                vec_sim = _dot(q_vecs[q_idx], t_vecs[t_idx])
                t_tokens = _tokenize_keywords(topic_texts[t_idx])
                lex = len(q_tokens & t_tokens) / max(1, len(q_tokens)) if q_tokens else 0.0
                score = vec_sim * 0.72 + lex * 0.28
                if score > best_score:
                    best_score = score
                    best_idx = t_idx

            if best_score >= 0.05:
                existing_qs = {m["question"] for m in topic_match_buckets[best_idx]}
                if q_text not in existing_qs:
                    topic_match_buckets[best_idx].append(
                        {
                            "question": q_text,
                            "citation": q_citation,
                            "similarity": round(best_score, 3),
                        }
                    )

    old_topics = db.query(Topic).filter(Topic.user_id == user_id).all()
    for ot in old_topics:
        db.delete(ot)
    db.flush()

    created_topics: List[Topic] = []
    for idx, t_item in enumerate(extracted.topics):
        matched = topic_match_buckets[idx]
        topic_row = Topic(
            user_id=user_id,
            title=t_item.title,
            description=t_item.description,
            subtopics_json=json.dumps(t_item.subtopics),
            past_paper_frequency=len(matched),
            matched_questions_json=json.dumps(matched),
            order_index=idx,
        )
        db.add(topic_row)
        created_topics.append(topic_row)

    db.commit()
    for t in created_topics:
        db.refresh(t)

    return serialize_topics(created_topics)


def serialize_topics(topics: List[Topic]) -> List[Dict[str, Any]]:
    """Serialize Topic ORM rows with exam weightage tier."""
    max_freq = max((t.past_paper_frequency for t in topics), default=0)
    output: List[Dict[str, Any]] = []
    for t in topics:
        freq = t.past_paper_frequency
        if freq == 0:
            weight_tier = "Standard"
        elif freq >= max(2, math.ceil(max_freq * 0.65)):
            weight_tier = "High"
        else:
            weight_tier = "Medium"

        output.append(
            {
                "id": t.id,
                "title": t.title,
                "description": t.description,
                "subtopics": json.loads(t.subtopics_json or "[]"),
                "past_paper_frequency": freq,
                "weight_tier": weight_tier,
                "matched_questions": json.loads(t.matched_questions_json or "[]"),
                "order_index": t.order_index,
            }
        )
    return output


def generate_diagnostic_quiz(
    db: Session,
    user_id: int,
    req: QuizGenerateRequest,
) -> Dict[str, Any]:
    """
    Step 5:
    For each target topic:
      - Stage A: Retrieve top chunks strictly from user's uploaded study notes (or all uploaded docs if notes not separately uploaded)
      - Stage B: Generate diagnostic questions with exact citations and source excerpts
    """
    all_topics = (
        db.query(Topic)
        .filter(Topic.user_id == user_id)
        .order_by(Topic.order_index)
        .all()
    )
    if not all_topics:
        raise ValueError("No topics found. Upload a PDF or text file first.")

    notes_count = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.user_id == user_id, DocumentChunk.doc_type == "notes")
        .count()
    )
    total_chunks = db.query(DocumentChunk).filter(DocumentChunk.user_id == user_id).count()
    if total_chunks == 0:
        raise ValueError("Please upload your study material PDF or text file first.")

    search_doc_type: Optional[str] = "notes" if notes_count > 0 else None

    if req.topic_ids:
        target_topics = [t for t in all_topics if t.id in set(req.topic_ids)]
        if not target_topics:
            raise ValueError("Selected topic IDs were not found.")
    elif req.mode == "weak_focus":
        gap_data = compute_gap_report(db, user_id)
        weak_ids = [
            item["topic_id"]
            for item in gap_data["topics"]
            if item["status"] in ("Weak", "Medium")
        ]
        target_topics = [t for t in all_topics if t.id in set(weak_ids)] or all_topics
        target_topics = target_topics[:5]
    else:
        target_topics = all_topics[:6]

    attempt_title = (
        f"Weak-Spot Re-Test ({', '.join(t.title for t in target_topics[:2])})"
        if req.mode == "weak_focus" or req.topic_ids
        else "Full Diagnostic Assessment"
    )

    # Gather cross-corpus sentences for realistic distractors in fallback mode
    corpus_rows = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.user_id == user_id)
        .limit(30)
        .all()
    )
    corpus_sentences = [
        s.strip()
        for row in corpus_rows
        for s in re.split(r"(?<=[.!?])\s+|\n+", row.text)
        if 30 <= len(s.strip()) <= 160
        and s.strip().lower() != row.section_heading.lower()
        and (len(s.strip().split()) >= 6 or s.strip().endswith("."))
    ][:40]

    attempt = QuizAttempt(
        user_id=user_id,
        title=attempt_title,
        mode=req.mode,
        status="in_progress",
    )
    db.add(attempt)
    db.flush()

    created_responses: List[QuizResponse] = []
    for topic in target_topics:
        subtopics = json.loads(topic.subtopics_json or "[]")
        query = f"{topic.title} {' '.join(subtopics[:4])}"

        # STAGE A: RETRIEVAL ONLY
        retrieval: StageARetrievalResult = rag_engine.retrieve_context(
            db=db,
            user_id=user_id,
            query_text=query,
            doc_type=search_doc_type,
            top_k=4,
            document_ids=req.document_ids,
        )
        if not retrieval.blocks and search_doc_type is not None:
            retrieval = rag_engine.retrieve_context(
                db=db,
                user_id=user_id,
                query_text=query,
                doc_type=None,
                top_k=4,
                document_ids=req.document_ids,
            )
        if not retrieval.blocks:
            continue

        # STAGE B: GROUNDED GENERATION ONLY
        quiz_out, engine_used = rag_engine.generate_structured(
            system_instruction=(
                "You are a diagnostic exam generator. STRICT RULES: "
                "1. Generate questions ONLY from the provided retrieved context. Never use outside knowledge. "
                "2. Cite the exact filename and page number provided in each chunk header. "
                "3. Provide clear explanations citing why the correct answer is right."
            ),
            user_prompt=(
                f"Generate {req.questions_per_topic} diagnostic questions testing understanding of '{topic.title}' "
                f"(subtopics: {', '.join(subtopics)}). "
                f"{'Include 1 short_answer question and the rest mcq.' if req.include_short_answer and req.questions_per_topic >= 2 else 'Make all questions mcq with 4 options.'}"
            ),
            retrieved_blocks=retrieval.blocks,
            schema_cls=GeneratedQuizOutput,
            fallback_fn=lambda blocks, t=topic.title: _fallback_generate_quiz(
                t, blocks, req.questions_per_topic, req.include_short_answer, corpus_sentences
            ),
        )

        trace_payload = retrieval.to_trace_dict()
        trace_payload["stage_b_engine"] = engine_used

        for q in quiz_out.questions[: req.questions_per_topic]:
            matched_block = next(
                (b for b in retrieval.blocks if b.citation.lower() in q.citation.lower()),
                retrieval.blocks[0],
            )
            citation_str = q.citation.strip() or matched_block.citation

            resp_row = QuizResponse(
                attempt_id=attempt.id,
                user_id=user_id,
                topic_id=topic.id,
                topic_title=topic.title,
                question_text=q.question_text,
                question_type=q.question_type,
                options_json=json.dumps(q.options if q.question_type == "mcq" else []),
                correct_answer=q.correct_answer,
                explanation=q.explanation,
                citation=citation_str,
                source_excerpt=matched_block.content,
                retrieval_trace_json=json.dumps(trace_payload),
            )
            db.add(resp_row)
            created_responses.append(resp_row)

    if not created_responses:
        db.rollback()
        raise ValueError("Could not generate grounded questions from your uploaded documents.")

    attempt.total_questions = len(created_responses)
    db.commit()
    db.refresh(attempt)
    return serialize_quiz_attempt(attempt)


def submit_and_evaluate_quiz(
    db: Session,
    user_id: int,
    attempt_id: int,
    answers: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Evaluate submitted student answers against grounded source chunks and update QuizAttempt."""
    attempt = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.id == attempt_id, QuizAttempt.user_id == user_id)
        .first()
    )
    if not attempt:
        raise ValueError("Quiz attempt not found.")

    answer_map = {int(a["question_id"]): str(a["answer"]) for a in answers}
    correct_count = 0
    total_score = 0.0

    for resp in attempt.responses:
        student_ans = answer_map.get(resp.id, "").strip()
        resp.student_answer = student_ans

        if resp.question_type == "mcq":
            is_right = student_ans.lower() == resp.correct_answer.strip().lower()
            resp.is_correct = is_right
            resp.score = 1.0 if is_right else 0.0
            if is_right:
                resp.evaluation_feedback = (
                    f"Correct! Your selection '{student_ans}' matches the source material ({resp.citation}). "
                    f"{resp.explanation}"
                )
            else:
                chosen_label = student_ans if student_ans else "(No answer selected)"
                resp.evaluation_feedback = (
                    f"Incorrect. You selected '{chosen_label}', but the correct answer is '{resp.correct_answer}' "
                    f"per {resp.citation}. {resp.explanation}"
                )
        else:
            source_block = RetrievedChunk(
                chunk_id=f"resp_{resp.id}",
                content=resp.source_excerpt or resp.explanation,
                citation=resp.citation,
                filename=resp.citation.split(",")[0].strip(),
                page=1,
                section_heading=resp.topic_title,
                doc_type="notes",
                similarity=1.0,
            )
            eval_out, _ = rag_engine.generate_structured(
                system_instruction=(
                    "You are a diagnostic grader. Evaluate the student's short answer ONLY against "
                    "the provided source excerpt and model answer. Cite the exact source string."
                ),
                user_prompt=(
                    f"Question: {resp.question_text}\n"
                    f"Reference Answer: {resp.correct_answer}\n"
                    f"Student Answer: {student_ans}\n"
                    f"Grade correctness (is_correct, score 0-1) and explain why the student's answer is right or wrong."
                ),
                retrieved_blocks=[source_block],
                schema_cls=AnswerEvaluationOutput,
                fallback_fn=lambda blks, sa=student_ans, ca=resp.correct_answer: _fallback_evaluate_short_answer(
                    sa, ca, blks
                ),
            )
            resp.is_correct = eval_out.is_correct
            resp.score = float(eval_out.score)
            resp.evaluation_feedback = eval_out.feedback

        if resp.is_correct:
            correct_count += 1
        total_score += float(resp.score)

    total_q = len(attempt.responses)
    attempt.correct_count = correct_count
    attempt.score_pct = round((total_score / total_q) * 100, 1) if total_q > 0 else 0.0
    attempt.status = "completed"
    attempt.completed_at = utc_now()

    db.commit()
    db.refresh(attempt)
    return serialize_quiz_attempt(attempt)


def serialize_quiz_attempt(attempt: QuizAttempt) -> Dict[str, Any]:
    """Serialize a QuizAttempt and all its questions/evaluations."""
    questions = []
    for r in attempt.responses:
        questions.append(
            {
                "id": r.id,
                "topic_id": r.topic_id,
                "topic_title": r.topic_title,
                "question_text": r.question_text,
                "question_type": r.question_type,
                "options": json.loads(r.options_json or "[]"),
                "correct_answer": r.correct_answer if attempt.status == "completed" else None,
                "student_answer": r.student_answer,
                "is_correct": r.is_correct,
                "score": r.score,
                "explanation": r.explanation if attempt.status == "completed" else None,
                "evaluation_feedback": r.evaluation_feedback if attempt.status == "completed" else None,
                "citation": r.citation,
                "source_excerpt": r.source_excerpt,
                "retrieval_trace": json.loads(r.retrieval_trace_json or "{}"),
            }
        )

    return {
        "id": attempt.id,
        "title": attempt.title,
        "mode": attempt.mode,
        "status": attempt.status,
        "total_questions": attempt.total_questions,
        "correct_count": attempt.correct_count,
        "score_pct": attempt.score_pct,
        "created_at": attempt.created_at.isoformat() if attempt.created_at else None,
        "completed_at": attempt.completed_at.isoformat() if attempt.completed_at else None,
        "questions": questions,
    }


def _synthesize_topic_reason(
    topic_title: str,
    status: str,
    correct: int,
    total: int,
    exam_freq: int,
    topic_responses: List[QuizResponse],
) -> str:
    """Produce a medical-style diagnostic reason grounded in actual missed questions & citations."""
    if total == 0:
        if exam_freq > 0:
            return (
                f"Not yet tested in a diagnostic quiz, and appears {exam_freq} time(s) in uploaded past papers. "
                f"Flagged as Weak until verified through assessment."
            )
        return "Not yet tested in a diagnostic quiz. Take a diagnostic quiz to establish mastery."

    wrong_items = [r for r in topic_responses if not r.is_correct]
    right_items = [r for r in topic_responses if r.is_correct]

    if not wrong_items:
        cites = sorted(list({r.citation for r in right_items}))[:2]
        return (
            f"Answered {correct}/{total} questions accurately on {topic_title}, "
            f"demonstrating solid mastery across {', '.join(cites)}."
        )

    missed_focus_blocks = [
        RetrievedChunk(
            chunk_id=f"gap_{r.id}",
            content=f"Missed Q: {r.question_text} | Student answered: {r.student_answer or 'blank'} | Correct: {r.correct_answer}",
            citation=r.citation,
            filename=r.citation.split(",")[0].strip(),
            page=1,
            section_heading=topic_title,
            doc_type="notes",
            similarity=1.0,
        )
        for r in wrong_items
    ]

    def fallback_reason(_blocks: List[RetrievedChunk]) -> TopicGapReasonOutput:
        snippets = []
        for r in wrong_items[:2]:
            clean_q = re.sub(r"^(?:According to [^,]+,\s*|Which statement about [^ ]+ is )", "", r.question_text)
            snippets.append(f"'{clean_q[:95].rstrip('?.')}' [{r.citation}]")
        return TopicGapReasonOutput(
            reason=(
                f"Missed {len(wrong_items)} of {total} questions on {topic_title}, "
                f"particularly struggling with {' and '.join(snippets)}."
            )
        )

    out, _ = rag_engine.generate_structured(
        system_instruction=(
            "You are an academic diagnostic doctor. Write a single crisp sentence diagnosing WHY the student "
            "struggled in this topic, citing the specific concepts missed and exact citations provided."
        ),
        user_prompt=f"Summarize the student's diagnostic gap for '{topic_title}' ({correct}/{total} correct, status: {status}).",
        retrieved_blocks=missed_focus_blocks,
        schema_cls=TopicGapReasonOutput,
        fallback_fn=fallback_reason,
    )
    return out.reason


def compute_gap_report(db: Session, user_id: int) -> Dict[str, Any]:
    """Compute topic-level Weak / Medium / Strong classification using the latest completed assessment per topic."""
    topics = (
        db.query(Topic)
        .filter(Topic.user_id == user_id)
        .order_by(Topic.order_index)
        .all()
    )
    completed_attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user_id, QuizAttempt.status == "completed")
        .order_by(QuizAttempt.completed_at.asc(), QuizAttempt.id.asc())
        .all()
    )

    latest_by_topic: Dict[int, List[QuizResponse]] = {}
    history_by_topic: Dict[int, List[Dict[str, Any]]] = {}

    for attempt in completed_attempts:
        per_attempt_topic: Dict[int, List[QuizResponse]] = {}
        for resp in attempt.responses:
            key = resp.topic_id if resp.topic_id is not None else -1
            per_attempt_topic.setdefault(key, []).append(resp)

        for tid, resps in per_attempt_topic.items():
            if tid == -1:
                matched_topic = next((t for t in topics if t.title.lower() == resps[0].topic_title.lower()), None)
                if matched_topic:
                    tid = matched_topic.id
                else:
                    continue
            latest_by_topic[tid] = resps
            corr = sum(1 for r in resps if r.is_correct)
            tot = len(resps)
            history_by_topic.setdefault(tid, []).append(
                {
                    "attempt_id": attempt.id,
                    "attempt_title": attempt.title,
                    "accuracy_pct": round((corr / tot) * 100, 1) if tot else 0.0,
                    "correct": corr,
                    "total": tot,
                    "date": attempt.completed_at.isoformat() if attempt.completed_at else None,
                }
            )

    topic_reports: List[Dict[str, Any]] = []
    for topic in topics:
        latest_resps = latest_by_topic.get(topic.id, [])
        correct = sum(1 for r in latest_resps if r.is_correct)
        total = len(latest_resps)
        metrics = classify_topic_gap(correct, total, topic.past_paper_frequency)
        reason = _synthesize_topic_reason(
            topic.title,
            metrics["status"],
            correct,
            total,
            topic.past_paper_frequency,
            latest_resps,
        )
        citations = sorted(list({r.citation for r in latest_resps}))
        subtopics = json.loads(topic.subtopics_json or "[]")
        hist = history_by_topic.get(topic.id, [])

        topic_reports.append(
            {
                "topic_id": topic.id,
                "topic_title": topic.title,
                "description": topic.description,
                "subtopics": subtopics,
                "correct": correct,
                "total": total,
                "attempted": total > 0,
                "past_paper_frequency": topic.past_paper_frequency,
                "accuracy_pct": metrics["accuracy_pct"],
                "status": metrics["status"],
                "badge_color": metrics["badge_color"],
                "priority_score": metrics["priority_score"],
                "reason": reason,
                "citations": citations,
                "history": hist,
            }
        )

    status_rank = {"Weak": 0, "Medium": 1, "Strong": 2}
    topic_reports.sort(
        key=lambda x: (status_rank.get(x["status"], 3), -x["priority_score"], -x["past_paper_frequency"])
    )

    counts = {
        "Weak": sum(1 for t in topic_reports if t["status"] == "Weak"),
        "Medium": sum(1 for t in topic_reports if t["status"] == "Medium"),
        "Strong": sum(1 for t in topic_reports if t["status"] == "Strong"),
    }
    attempted_topics = [t for t in topic_reports if t["attempted"]]
    overall_accuracy = (
        round(sum(t["accuracy_pct"] for t in attempted_topics) / len(attempted_topics), 1)
        if attempted_topics
        else 0.0
    )

    return {
        "has_attempts": len(completed_attempts) > 0,
        "total_completed_attempts": len(completed_attempts),
        "overall_readiness_pct": overall_accuracy,
        "summary_counts": counts,
        "topics": topic_reports,
    }


def generate_revision_plan(
    db: Session,
    user_id: int,
    days_available: int,
    hours_per_day: float,
) -> Dict[str, Any]:
    """Build an adaptive, time-bound daily study schedule prioritized by gap & past-paper weightage."""
    gap_report = compute_gap_report(db, user_id)
    topics_sorted = sorted(
        gap_report["topics"],
        key=lambda t: (-t["priority_score"], -t["past_paper_frequency"]),
    )
    if not topics_sorted:
        raise ValueError("Upload materials and generate your Topic Map before creating a Revision Plan.")

    topic_citations: Dict[int, List[str]] = {}
    for t in topics_sorted:
        ret = rag_engine.retrieve_context(db, user_id, t["topic_title"], doc_type=None, top_k=2)
        cites = list(dict.fromkeys([b.citation for b in ret.blocks] + t.get("citations", [])))
        topic_citations[t["topic_id"]] = cites[:3] if cites else ["Uploaded Material"]

    prev_plan = (
        db.query(RevisionPlan)
        .filter(RevisionPlan.user_id == user_id)
        .order_by(RevisionPlan.created_at.desc(), RevisionPlan.id.desc())
        .first()
    )
    adaptation_note = "Initial personalized revision schedule prioritized by knowledge gaps and past-paper frequency."
    if prev_plan:
        try:
            prev_json = json.loads(prev_plan.plan_json or "{}")
            prev_scores = {
                item["topic_title"]: item
                for item in prev_json.get("priority_ranking", [])
            }
            improvements = []
            for cur in topics_sorted:
                old = prev_scores.get(cur["topic_title"])
                if old and cur["accuracy_pct"] > old.get("accuracy_pct", 0):
                    improvements.append(
                        f"{cur['topic_title']} improved {old.get('accuracy_pct', 0)}% → {cur['accuracy_pct']}% ({cur['status']})"
                    )
            if improvements:
                adaptation_note = (
                    "Plan adapted after re-test: "
                    + "; ".join(improvements[:3])
                    + ". Weakest remaining topics were automatically moved to earlier days."
                )
            else:
                adaptation_note = f"Schedule recalibrated for {days_available} day(s) × {hours_per_day}h/day based on current gap report."
        except Exception:
            pass

    def fallback_schedule(_blocks: List[RetrievedChunk]) -> RevisionScheduleOutput:
        total_minutes = int(round(days_available * hours_per_day * 60))
        daily_cap = int(round(hours_per_day * 60))

        focus_topics = [t for t in topics_sorted if t["status"] != "Strong"]
        if not focus_topics:
            focus_topics = topics_sorted

        weights = [max(0.25, t["priority_score"] + (0.4 if t["status"] == "Weak" else 0.15)) for t in focus_topics]
        weight_sum = sum(weights) or 1.0

        allocations: List[Tuple[Dict[str, Any], int]] = []
        for t, w in zip(focus_topics, weights):
            mins = max(30, int(round((w / weight_sum) * total_minutes / 15.0) * 15))
            allocations.append((t, mins))

        days: List[RevisionDaySchema] = []
        queue = list(allocations)
        for day_idx in range(1, days_available + 1):
            remaining_day_mins = daily_cap
            day_sessions: List[RevisionSessionSchema] = []

            while remaining_day_mins >= 25 and queue:
                t, mins_left = queue[0]
                take = min(remaining_day_mins, mins_left, max(45, daily_cap // 2 if daily_cap >= 90 else daily_cap))
                if take < 25:
                    break
                cites = topic_citations.get(t["topic_id"], ["Study Notes"])
                subs = t.get("subtopics") or [t["topic_title"]]
                if t["status"] == "Weak":
                    task = (
                        f"Deep study of {', '.join(subs[:2])} using {', '.join(cites[:2])}, "
                        f"then complete a targeted Weak-Spot Re-Test."
                    )
                elif t["status"] == "Medium":
                    task = (
                        f"Review missed subtopics ({', '.join(subs[:2])}) in {', '.join(cites[:2])} "
                        f"and solve past-paper practice problems."
                    )
                else:
                    task = f"Quick spaced-repetition checkpoint over {', '.join(subs[:2])} ({cites[0]})."

                day_sessions.append(
                    RevisionSessionSchema(
                        topic_title=t["topic_title"],
                        priority_status=t["status"],
                        duration_minutes=take,
                        focus_subtopics=subs[:3],
                        action_task=task,
                        citations=cites[:2],
                    )
                )
                remaining_day_mins -= take
                if mins_left - take <= 10:
                    queue.pop(0)
                else:
                    queue[0] = (t, mins_left - take)

            if remaining_day_mins >= 20 or not day_sessions:
                if day_idx == days_available and topics_sorted:
                    weak_names = [t["topic_title"] for t in focus_topics[:2]]
                    day_sessions.append(
                        RevisionSessionSchema(
                            topic_title="Cumulative Mock & Re-Test Checkpoint",
                            priority_status="Weak" if gap_report["summary_counts"]["Weak"] > 0 else "Strong",
                            duration_minutes=max(20, remaining_day_mins),
                            focus_subtopics=weak_names,
                            action_task="Run a full diagnostic re-test in GapFinder AI to verify Weak topics moved to Medium/Strong.",
                            citations=["GapFinder Diagnostic Quiz"],
                        )
                    )
                elif not day_sessions:
                    top_t = topics_sorted[day_idx % len(topics_sorted)]
                    day_sessions.append(
                        RevisionSessionSchema(
                            topic_title=top_t["topic_title"],
                            priority_status=top_t["status"],
                            duration_minutes=daily_cap,
                            focus_subtopics=top_t.get("subtopics", [])[:2],
                            action_task=f"Consolidate key concepts from {topic_citations[top_t['topic_id']][0]}.",
                            citations=topic_citations[top_t["topic_id"]][:2],
                        )
                    )

            used_hours = round(sum(s.duration_minutes for s in day_sessions) / 60.0, 2)
            primary_focus = day_sessions[0].topic_title if day_sessions else "Review"
            days.append(
                RevisionDaySchema(
                    day=day_idx,
                    theme=f"Priority Focus: {primary_focus}" if day_idx < days_available else "Final Consolidation & Re-Test",
                    total_hours=used_hours,
                    sessions=day_sessions,
                )
            )

        weak_cnt = gap_report["summary_counts"]["Weak"]
        med_cnt = gap_report["summary_counts"]["Medium"]
        summary = (
            f"{days_available}-day adaptive plan ({hours_per_day} hrs/day) prioritizing "
            f"{weak_cnt} Weak and {med_cnt} Medium topics weighted by past-paper frequency."
        )
        return RevisionScheduleOutput(summary=summary, schedule=days)

    gap_context_blocks = [
        RetrievedChunk(
            chunk_id=f"plan_topic_{t['topic_id']}",
            content=(
                f"Topic: {t['topic_title']} | Status: {t['status']} | Accuracy: {t['accuracy_pct']}% | "
                f"Exam Frequency: {t['past_paper_frequency']} | Priority Score: {t['priority_score']} | "
                f"Subtopics: {', '.join(t['subtopics'])} | Gap Reason: {t['reason']} | "
                f"Citations: {', '.join(topic_citations[t['topic_id']])}"
            ),
            citation=", ".join(topic_citations[t["topic_id"]]),
            filename="GapReport",
            page=1,
            section_heading=t["topic_title"],
            doc_type="notes",
            similarity=1.0,
        )
        for t in topics_sorted
    ]

    schedule_out, engine_used = rag_engine.generate_structured(
        system_instruction=(
            "You are an adaptive study planner. Build a realistic day-by-day revision schedule "
            "using ONLY the provided topic gap data and citations. Weak topics with higher exam frequency "
            "must be scheduled first; Strong topics get minimal or zero slots unless time permits."
        ),
        user_prompt=(
            f"Create a {days_available}-day revision plan with {hours_per_day} hours per day "
            f"({int(hours_per_day * 60)} minutes/day). Include exact citations in every session."
        ),
        retrieved_blocks=gap_context_blocks,
        schema_cls=RevisionScheduleOutput,
        fallback_fn=fallback_schedule,
    )

    plan_payload = {
        "summary": schedule_out.summary,
        "engine_used": engine_used,
        "days_available": days_available,
        "hours_per_day": hours_per_day,
        "priority_ranking": [
            {
                "topic_id": t["topic_id"],
                "topic_title": t["topic_title"],
                "status": t["status"],
                "accuracy_pct": t["accuracy_pct"],
                "past_paper_frequency": t["past_paper_frequency"],
                "priority_score": t["priority_score"],
            }
            for t in topics_sorted
        ],
        "schedule": [d.model_dump() for d in schedule_out.schedule],
    }

    plan_row = RevisionPlan(
        user_id=user_id,
        days_available=days_available,
        hours_per_day=hours_per_day,
        plan_json=json.dumps(plan_payload),
        adaptation_note=adaptation_note,
    )
    db.add(plan_row)
    db.commit()
    db.refresh(plan_row)

    return serialize_revision_plan(plan_row)


def serialize_revision_plan(plan: RevisionPlan) -> Dict[str, Any]:
    """Serialize a RevisionPlan ORM record."""
    data = json.loads(plan.plan_json or "{}")
    return {
        "id": plan.id,
        "days_available": plan.days_available,
        "hours_per_day": plan.hours_per_day,
        "adaptation_note": plan.adaptation_note,
        "created_at": plan.created_at.isoformat() if plan.created_at else None,
        **data,
    }


def answer_topic_question(
    db: Session,
    user_id: int,
    topic_id: Optional[int],
    topic_title: Optional[str],
    question: str,
) -> Dict[str, Any]:
    """
    Grounded 'Explain this topic' RAG assistant:
    Stage A searches the user's Study Material (or all uploaded documents if no notes doc_type was chosen).
    If no relevant chunks match, explicitly declines using outside knowledge.
    """
    resolved_title = topic_title
    if topic_id is not None and not resolved_title:
        topic_row = db.query(Topic).filter(Topic.id == topic_id, Topic.user_id == user_id).first()
        if topic_row:
            resolved_title = topic_row.title

    query = f"{resolved_title} {question}".strip() if resolved_title else question.strip()

    notes_count = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.user_id == user_id, DocumentChunk.doc_type == "notes")
        .count()
    )
    search_doc_type: Optional[str] = "notes" if notes_count > 0 else None

    # STAGE A: RETRIEVAL ONLY
    retrieval = rag_engine.retrieve_context(
        db=db,
        user_id=user_id,
        query_text=query,
        doc_type=search_doc_type,
        top_k=4,
    )

    q_keywords = _tokenize_keywords(query)
    max_sim = max((b.similarity for b in retrieval.blocks), default=0.0)
    any_keyword_hit = any(
        len(q_keywords & _tokenize_keywords(f"{b.section_heading} {b.content}")) > 0
        for b in retrieval.blocks
    )

    # If notes yielded weak hits while user has other uploaded PDFs (e.g. syllabus), check across all user uploads
    if search_doc_type == "notes" and (not retrieval.blocks or (not any_keyword_hit and max_sim < 0.45)):
        fallback_ret = rag_engine.retrieve_context(
            db=db,
            user_id=user_id,
            query_text=query,
            doc_type=None,
            top_k=4,
        )
        fb_sim = max((b.similarity for b in fallback_ret.blocks), default=0.0)
        fb_kw = any(
            len(q_keywords & _tokenize_keywords(f"{b.section_heading} {b.content}")) > 0
            for b in fallback_ret.blocks
        )
        if fb_kw or fb_sim > max_sim:
            retrieval = fallback_ret
            max_sim = fb_sim
            any_keyword_hit = fb_kw

    # Strict anti-hallucination guardrail: refuse if uploaded material does not cover the query
    if not retrieval.blocks or (not any_keyword_hit and max_sim < 0.45) or max_sim < 0.12:
        return {
            "topic_title": resolved_title or "General",
            "covered_in_material": False,
            "answer": (
                "Your uploaded study materials do not cover this topic or question. "
                "To keep explanations strictly grounded without outside internet knowledge, "
                "please upload PDFs or notes covering this concept first."
            ),
            "citations": [],
            "sources": [],
            "engine_used": "strict_grounding_guardrail",
            "retrieval_trace": retrieval.to_trace_dict(),
        }

    # STAGE B: CONSTRAINED GENERATION
    answer_text, engine_used = rag_engine.generate_text(
        system_instruction=(
            "You are the GapFinder 'Explain This Topic' tutor. "
            "STRICT RULES: Use ONLY the verified retrieved study context provided below. "
            "Do NOT use outside knowledge. If the context does not fully answer a part of the question, "
            "explicitly say the uploaded material does not cover that part. "
            "Cite sources inline using [Filename, Page X]."
        ),
        user_prompt=(
            f"Topic focus: {resolved_title or 'Student Question'}\n"
            f"Student question: {question}\n"
            "Explain clearly, concisely, and cite exact source pages."
        ),
        retrieved_blocks=retrieval.blocks,
        fallback_fn=lambda blocks: _fallback_topic_chat(question, resolved_title, blocks),
    )

    sources = [
        {
            "citation": b.citation,
            "filename": b.filename,
            "page": b.page,
            "section_heading": b.section_heading,
            "similarity": round(b.similarity, 3),
            "excerpt": b.content,
        }
        for b in retrieval.blocks
    ]
    trace = retrieval.to_trace_dict()
    trace["stage_b_engine"] = engine_used

    return {
        "topic_title": resolved_title or retrieval.blocks[0].section_heading,
        "covered_in_material": True,
        "answer": answer_text,
        "citations": list(dict.fromkeys(b.citation for b in retrieval.blocks)),
        "sources": sources,
        "engine_used": engine_used,
        "retrieval_trace": trace,
    }


def get_progress_dashboard(db: Session, user_id: int) -> Dict[str, Any]:
    """Aggregate attempt-over-attempt scores and per-topic improvement history."""
    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user_id, QuizAttempt.status == "completed")
        .order_by(QuizAttempt.completed_at.asc(), QuizAttempt.id.asc())
        .all()
    )
    gap_report = compute_gap_report(db, user_id)
    docs_count = db.query(Document).filter(Document.user_id == user_id).count()
    latest_plan = (
        db.query(RevisionPlan)
        .filter(RevisionPlan.user_id == user_id)
        .order_by(RevisionPlan.created_at.desc(), RevisionPlan.id.desc())
        .first()
    )

    attempt_timeline = [
        {
            "attempt_number": idx + 1,
            "attempt_id": a.id,
            "title": a.title,
            "mode": a.mode,
            "score_pct": a.score_pct,
            "correct_count": a.correct_count,
            "total_questions": a.total_questions,
            "completed_at": a.completed_at.isoformat() if a.completed_at else None,
        }
        for idx, a in enumerate(attempts)
    ]

    topic_progress = []
    for t in gap_report["topics"]:
        hist = t["history"]
        first_pct = hist[0]["accuracy_pct"] if hist else None
        latest_pct = hist[-1]["accuracy_pct"] if hist else None
        delta = round(latest_pct - first_pct, 1) if (first_pct is not None and latest_pct is not None and len(hist) > 1) else 0.0
        topic_progress.append(
            {
                "topic_id": t["topic_id"],
                "topic_title": t["topic_title"],
                "status": t["status"],
                "first_pct": first_pct,
                "latest_pct": latest_pct,
                "delta_pct": delta,
                "attempts_count": len(hist),
                "history": hist,
            }
        )

    return {
        "documents_count": docs_count,
        "topics_count": len(gap_report["topics"]),
        "overall_readiness_pct": gap_report["overall_readiness_pct"],
        "summary_counts": gap_report["summary_counts"],
        "attempt_timeline": attempt_timeline,
        "topic_progress": topic_progress,
        "has_revision_plan": latest_plan is not None,
        "revision_plan_summary": serialize_revision_plan(latest_plan) if latest_plan else None,
    }
