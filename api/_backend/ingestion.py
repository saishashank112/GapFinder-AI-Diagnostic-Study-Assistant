"""Document parsing, PDF layout/font-aware heading detection, chunking, and vector indexing."""

from __future__ import annotations

import re
import statistics
import uuid
from pathlib import Path
from typing import Any, Dict, List, Tuple

try:
    import pymupdf
except ImportError:
    pymupdf = None
from pypdf import PdfReader
from sqlalchemy.orm import Session

from .config import settings
from .database import Document, DocumentChunk, QuizAttempt, RevisionPlan, Topic
from .rag_engine import rag_engine

ALLOWED_DOC_TYPES = {"syllabus", "notes", "past_paper"}

HEADING_PATTERN = re.compile(
    r"^(?:#{1,4}\s+.+|(?:chapter|unit|module|section|topic|part|lesson|lecture|week)\s*\d*[\.: \-–].+|(?:\d+(?:\.\d+)*)\s+[A-Z][^\n]{3,90})$",
    re.IGNORECASE,
)


def _detect_section_heading(text: str, current_heading: str) -> str:
    """Heuristically extract the most prominent section or chapter heading from page/chunk text."""
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or len(line) > 100:
            continue
        if HEADING_PATTERN.match(line):
            return re.sub(r"^#+\s*", "", line).strip()
        if line.isupper() and 4 <= len(line) <= 75 and any(ch.isalpha() for ch in line):
            return line.title()
    return current_heading


def _extract_pdf_pages(file_path: Path) -> List[Tuple[int, str, List[str]]]:
    """
    Extract clean page-by-page text AND font/bold-detected headings from a PDF using PyMuPDF,
    falling back to pypdf if needed.
    Returns list of (page_number, page_text, detected_headings_on_page).
    """
    try:
        if pymupdf is None:
            raise RuntimeError("PyMuPDF not installed; using pypdf fallback.")
        with pymupdf.open(file_path) as doc:
            raw_page_lines: List[Tuple[int, List[Tuple[str, float, bool]]]] = []
            all_sizes: List[float] = []

            for page_idx in range(len(doc)):
                page = doc[page_idx]
                page_dict = page.get_text("dict")
                lines_info: List[Tuple[str, float, bool]] = []

                for block in page_dict.get("blocks", []):
                    if block.get("type") != 0:
                        continue
                    for line in block.get("lines", []):
                        spans = line.get("spans", [])
                        if not spans:
                            continue
                        text_parts = []
                        sizes = []
                        bold_chars = 0
                        total_chars = 0
                        for sp in spans:
                            t = sp.get("text", "")
                            if t.strip():
                                text_parts.append(t)
                                sz = float(sp.get("size", 11.0))
                                sizes.append(sz)
                                all_sizes.append(sz)
                                total_chars += len(t.strip())
                                # PyMuPDF bit 4 (16) indicates bold font; also check font name
                                is_bold_span = bool(sp.get("flags", 0) & 16) or (
                                    "bold" in str(sp.get("font", "")).lower()
                                )
                                if is_bold_span:
                                    bold_chars += len(t.strip())
                        joined = re.sub(r"[ \t]+", " ", "".join(text_parts)).strip()
                        if joined:
                            avg_sz = sum(sizes) / len(sizes) if sizes else 11.0
                            mostly_bold = total_chars > 0 and (bold_chars / total_chars) >= 0.7
                            lines_info.append((joined, avg_sz, mostly_bold))

                if lines_info:
                    raw_page_lines.append((page_idx + 1, lines_info))
                else:
                    plain = re.sub(r"[ \t]+", " ", page.get_text("text") or "").strip()
                    if plain:
                        fallback_lines = [(ln.strip(), 11.0, False) for ln in plain.splitlines() if ln.strip()]
                        raw_page_lines.append((page_idx + 1, fallback_lines))

            if raw_page_lines:
                median_size = statistics.median(all_sizes) if all_sizes else 11.0
                pages: List[Tuple[int, str, List[str]]] = []
                for pnum, linfo in raw_page_lines:
                    headings: List[str] = []
                    text_lines: List[str] = []
                    for line_txt, sz, is_bold in linfo:
                        text_lines.append(line_txt)
                        word_count = len(line_txt.split())
                        is_heading_candidate = (
                            3 <= len(line_txt) <= 95
                            and word_count <= 14
                            and not line_txt.endswith((".", ",", ";"))
                            and any(ch.isalpha() for ch in line_txt)
                            and not re.match(r"^(?:page\s*\d+|\d+)$", line_txt, re.IGNORECASE)
                        )
                        if is_heading_candidate and (
                            sz >= median_size * 1.14
                            or (is_bold and word_count <= 10)
                            or HEADING_PATTERN.match(line_txt)
                        ):
                            clean_h = re.sub(r"^#+\s*", "", line_txt).strip()
                            if clean_h not in headings:
                                headings.append(clean_h)
                    pages.append((pnum, "\n".join(text_lines), headings))
                return pages
    except Exception:
        pass

    reader = PdfReader(str(file_path))
    pages_fb: List[Tuple[int, str, List[str]]] = []
    for page_idx, page in enumerate(reader.pages):
        raw = page.extract_text() or ""
        cleaned = re.sub(r"[ \t]+", " ", raw).strip()
        if cleaned:
            headings = [
                ln.strip()
                for ln in cleaned.splitlines()
                if HEADING_PATTERN.match(ln.strip())
            ]
            pages_fb.append((page_idx + 1, cleaned, headings))
    return pages_fb


def _extract_text_pages(file_path: Path) -> List[Tuple[int, str, List[str]]]:
    """Read a .txt/.md file and divide it into logical pages (~2200 chars or explicit page breaks)."""
    raw_bytes = file_path.read_bytes()
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1", errors="replace")

    text = text.replace("\r\n", "\n").strip()
    if not text:
        return []

    def _headings_from(block: str) -> List[str]:
        found = []
        for ln in block.splitlines():
            s = ln.strip()
            if HEADING_PATTERN.match(s) or (s.isupper() and 4 <= len(s) <= 75 and any(c.isalpha() for c in s)):
                clean_h = re.sub(r"^#+\s*", "", s).strip()
                if clean_h not in found:
                    found.append(clean_h)
        return found

    if "\f" in text:
        raw_pages = [p.strip() for p in text.split("\f") if p.strip()]
        return [(idx + 1, p, _headings_from(p)) for idx, p in enumerate(raw_pages)]

    explicit_splits = re.split(r"\n\s*---\s*Page\s+\d+\s*---\s*\n", text, flags=re.IGNORECASE)
    if len(explicit_splits) > 1:
        return [(idx + 1, p.strip(), _headings_from(p.strip())) for idx, p in enumerate(explicit_splits) if p.strip()]

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    pages: List[Tuple[int, str, List[str]]] = []
    buffer: List[str] = []
    char_count = 0

    for para in paragraphs:
        if buffer and char_count + len(para) > 2200:
            joined = "\n\n".join(buffer)
            pages.append((len(pages) + 1, joined, _headings_from(joined)))
            buffer = [para]
            char_count = len(para)
        else:
            buffer.append(para)
            char_count += len(para) + 2

    if buffer:
        joined = "\n\n".join(buffer)
        pages.append((len(pages) + 1, joined, _headings_from(joined)))

    return pages


def chunk_extracted_pages(
    pages: List[Tuple[int, str, List[str]]],
    filename: str,
    doc_type: str,
    chunk_size: int = 620,
    step: int = 500,
) -> Tuple[int, List[Dict[str, Any]]]:
    """
    Split extracted (page_number, page_text, headings) tuples into overlapping chunks
    tagged with filename, doc_type, page_number, and section_heading.
    """
    chunks: List[Dict[str, Any]] = []
    current_heading = Path(filename).stem.replace("_", " ").replace("-", " ").strip() or "General"
    chunk_counter = 0

    for page_num, page_text, detected_headings in pages:
        clean_page_text = (page_text or "").strip()
        if not clean_page_text:
            continue
        if detected_headings:
            current_heading = detected_headings[0]
        else:
            current_heading = _detect_section_heading(clean_page_text, current_heading)

        if len(clean_page_text) <= chunk_size:
            chunks.append(
                {
                    "text": clean_page_text,
                    "filename": filename,
                    "doc_type": doc_type,
                    "page_number": page_num,
                    "section_heading": current_heading,
                    "chunk_index": chunk_counter,
                }
            )
            chunk_counter += 1
            continue

        start = 0
        text_len = len(clean_page_text)
        while start < text_len:
            end = min(text_len, start + chunk_size)
            if end < text_len:
                ws = clean_page_text.find(" ", end)
                if ws != -1 and ws - end <= 40:
                    end = ws
            piece = clean_page_text[start:end].strip()
            if piece:
                local_heading = current_heading
                for h in detected_headings:
                    if h in piece:
                        local_heading = h
                        break
                else:
                    local_heading = _detect_section_heading(piece, current_heading)

                chunks.append(
                    {
                        "text": piece,
                        "filename": filename,
                        "doc_type": doc_type,
                        "page_number": page_num,
                        "section_heading": local_heading,
                        "chunk_index": chunk_counter,
                    }
                )
                chunk_counter += 1
            if end >= text_len:
                break
            start += step

    return len(pages), chunks


def extract_chunks_with_metadata(
    file_path: Path,
    filename: str,
    doc_type: str,
    chunk_size: int = 620,
    step: int = 500,
) -> Tuple[int, List[Dict[str, Any]]]:
    """
    Extract page-level text and split into overlapping chunks (~620 chars, ~120 overlap)
    tagged with filename, doc_type, page_number, and section_heading.
    """
    ext = file_path.suffix.lower()
    if ext == ".pdf":
        pages = _extract_pdf_pages(file_path)
    else:
        pages = _extract_text_pages(file_path)
    return chunk_extracted_pages(pages, filename, doc_type, chunk_size=chunk_size, step=step)


def _persist_document_chunks(
    db: Session,
    user_id: int,
    clean_filename: str,
    doc_type: str,
    file_path_str: str,
    page_count: int,
    raw_chunks: List[Dict[str, Any]],
) -> Document:
    """Persist Document and DocumentChunk rows in SQLite and index vectors."""
    existing_docs = (
        db.query(Document)
        .filter(Document.user_id == user_id, Document.filename == clean_filename, Document.doc_type == doc_type)
        .all()
    )
    for old_doc in existing_docs:
        old_ids = [c.chroma_id for c in old_doc.chunks]
        rag_engine.delete_document_chunks(old_ids)
        if old_doc.file_path:
            try:
                Path(old_doc.file_path).unlink(missing_ok=True)
            except Exception:
                pass
        db.delete(old_doc)
    db.flush()

    doc_record = Document(
        user_id=user_id,
        filename=clean_filename,
        doc_type=doc_type,
        file_path=file_path_str,
        page_count=max(1, page_count),
        chunk_count=len(raw_chunks),
    )
    db.add(doc_record)
    db.flush()

    chroma_records: List[Dict[str, Any]] = []
    for item in raw_chunks:
        chroma_id = f"u{user_id}_d{doc_record.id}_c{item['chunk_index']}"
        chunk_row = DocumentChunk(
            chroma_id=chroma_id,
            user_id=user_id,
            document_id=doc_record.id,
            filename=item["filename"],
            doc_type=item["doc_type"],
            page_number=item["page_number"],
            section_heading=item["section_heading"],
            chunk_index=item["chunk_index"],
            text=item["text"],
        )
        db.add(chunk_row)
        chroma_records.append(
            {
                "chroma_id": chroma_id,
                "user_id": user_id,
                "document_id": doc_record.id,
                **item,
            }
        )

    db.commit()
    db.refresh(doc_record)
    rag_engine.upsert_chunks(chroma_records)
    return doc_record


def ingest_document_file(
    db: Session,
    user_id: int,
    filename: str,
    doc_type: str,
    file_bytes: bytes,
) -> Document:
    """Persist uploaded document to disk, extract chunks, save to SQLite, and index in ChromaDB."""
    if doc_type not in ALLOWED_DOC_TYPES:
        raise ValueError(f"Unsupported document type '{doc_type}'. Expected one of {sorted(ALLOWED_DOC_TYPES)}.")

    safe_name = Path(filename).name.replace(" ", "_")
    ext = Path(safe_name).suffix.lower()
    if ext not in {".pdf", ".txt", ".md"}:
        raise ValueError("Only .pdf, .txt, and .md files are supported.")

    user_upload_dir = settings.uploads_dir / f"user_{user_id}"
    user_upload_dir.mkdir(parents=True, exist_ok=True)
    unique_prefix = uuid.uuid4().hex[:8]
    saved_path = user_upload_dir / f"{unique_prefix}_{safe_name}"
    saved_path.write_bytes(file_bytes)

    clean_filename = Path(filename).name
    page_count, raw_chunks = extract_chunks_with_metadata(saved_path, clean_filename, doc_type)
    if not raw_chunks:
        saved_path.unlink(missing_ok=True)
        raise ValueError(
            f"No selectable text could be extracted from '{filename}'. If this is a scanned image PDF, please upload a text-searchable PDF or .txt file."
        )

    return _persist_document_chunks(
        db=db,
        user_id=user_id,
        clean_filename=clean_filename,
        doc_type=doc_type,
        file_path_str=str(saved_path),
        page_count=page_count,
        raw_chunks=raw_chunks,
    )


def ingest_parsed_document(
    db: Session,
    user_id: int,
    filename: str,
    doc_type: str,
    pages: List[Tuple[int, str, List[str]]],
) -> Document:
    """Ingest client-extracted document pages (bypasses binary upload size limits cleanly)."""
    if doc_type not in ALLOWED_DOC_TYPES:
        raise ValueError(f"Unsupported document type '{doc_type}'. Expected one of {sorted(ALLOWED_DOC_TYPES)}.")

    clean_filename = Path(filename).name
    page_count, raw_chunks = chunk_extracted_pages(pages, clean_filename, doc_type)
    if not raw_chunks:
        raise ValueError(
            f"No selectable text could be extracted from '{filename}'. If this is a scanned image PDF, please upload a text-searchable PDF or .txt file."
        )

    return _persist_document_chunks(
        db=db,
        user_id=user_id,
        clean_filename=clean_filename,
        doc_type=doc_type,
        file_path_str="",
        page_count=page_count,
        raw_chunks=raw_chunks,
    )


def clear_user_workspace(db: Session, user_id: int) -> None:
    """Remove all uploaded documents, vectors, topics, quizzes, and revision plans for a user."""
    docs = db.query(Document).filter(Document.user_id == user_id).all()
    for d in docs:
        try:
            Path(d.file_path).unlink(missing_ok=True)
        except Exception:
            pass
        db.delete(d)

    rag_engine.reset_user_vectors(user_id)
    db.query(RevisionPlan).filter(RevisionPlan.user_id == user_id).delete()
    db.query(QuizAttempt).filter(QuizAttempt.user_id == user_id).delete()
    db.query(Topic).filter(Topic.user_id == user_id).delete()
    db.commit()
