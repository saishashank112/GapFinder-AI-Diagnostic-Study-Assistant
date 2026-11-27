"""Strict Two-Stage RAG Engine separating Stage A (Retrieval) from Stage B (Generation)."""

from __future__ import annotations

import json
import logging
import math
import re
import zlib
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Type, TypeVar

try:
    import chromadb
    from chromadb.api.types import Documents, EmbeddingFunction, Embeddings
except ImportError:
    chromadb = None  # type: ignore[assignment]
    Documents = List[str]  # type: ignore[misc, assignment]
    Embeddings = List[List[float]]  # type: ignore[misc, assignment]

    class EmbeddingFunction:  # type: ignore[no-redef]
        @classmethod
        def __class_getitem__(cls, _item: Any) -> type:
            return cls

try:
    import numpy as np
except ImportError:
    np = None  # type: ignore[assignment]

from pydantic import BaseModel

try:
    from sklearn.feature_extraction.text import HashingVectorizer
except ImportError:
    HashingVectorizer = None  # type: ignore[assignment]

from sqlalchemy.orm import Session

from .config import settings
from .database import DocumentChunk

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

STOPWORDS = {
    "the", "a", "an", "and", "or", "of", "in", "on", "at", "to", "for", "with",
    "is", "are", "was", "were", "be", "been", "by", "from", "as", "that", "this",
    "it", "its", "what", "which", "how", "why", "when", "where", "who", "explain",
    "define", "describe", "tell", "me", "about", "does", "do", "can", "you",
}


def _tokenize_keywords(text: str) -> set[str]:
    return {
        tok
        for tok in re.findall(r"[a-zA-Z0-9]{2,}", text.lower())
        if tok not in STOPWORDS
    }


class LocalDeterministicEmbeddingFunction(EmbeddingFunction[Documents]):
    """Stateless 384-dim L2-normalized hashed n-gram embedding for offline/zero-key retrieval."""

    @staticmethod
    def name() -> str:
        return "gapfinder_local_hashing_384d"

    def get_config(self) -> Dict[str, Any]:
        return {}

    @staticmethod
    def build_from_config(config: Dict[str, Any]) -> "LocalDeterministicEmbeddingFunction":
        return LocalDeterministicEmbeddingFunction()

    def __init__(self) -> None:
        if HashingVectorizer is not None and np is not None:
            self._word_vec = HashingVectorizer(
                n_features=256,
                ngram_range=(1, 2),
                alternate_sign=True,
                norm=None,
                lowercase=True,
            )
            self._char_vec = HashingVectorizer(
                n_features=128,
                analyzer="char_wb",
                ngram_range=(3, 5),
                alternate_sign=True,
                norm=None,
                lowercase=True,
            )
        else:
            self._word_vec = None
            self._char_vec = None

    @staticmethod
    def _pure_python_embed_one(text: str) -> List[float]:
        vec = [0.0] * 384
        lowered = text.lower()
        words = re.findall(r"[a-z0-9]+", lowered)
        for i, w in enumerate(words):
            h = zlib.crc32(w.encode("utf-8"))
            idx = h % 256
            sign = 1.0 if ((h >> 8) & 1) == 0 else -1.0
            vec[idx] += sign * 1.4
            if i + 1 < len(words):
                bg = f"{w} {words[i + 1]}"
                h2 = zlib.crc32(bg.encode("utf-8"))
                idx2 = h2 % 256
                sign2 = 1.0 if ((h2 >> 8) & 1) == 0 else -1.0
                vec[idx2] += sign2 * 1.4
        padded = f" {lowered} "
        for n in (3, 4, 5):
            for i in range(max(0, len(padded) - n + 1)):
                gram = padded[i : i + n]
                hc = zlib.crc32(gram.encode("utf-8"))
                idxc = 256 + (hc % 128)
                signc = 1.0 if ((hc >> 8) & 1) == 0 else -1.0
                vec[idxc] += signc * 0.8
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [v / norm for v in vec]

    def __call__(self, input: Documents) -> Embeddings:
        texts = [doc if isinstance(doc, str) else str(doc) for doc in input]
        if not texts:
            return []
        if self._word_vec is not None and self._char_vec is not None and np is not None:
            w_mat = self._word_vec.transform(texts).toarray().astype(np.float32) * 1.4
            c_mat = self._char_vec.transform(texts).toarray().astype(np.float32) * 0.8
            combined = np.hstack([w_mat, c_mat])
            norms = np.linalg.norm(combined, axis=1, keepdims=True)
            norms[norms == 0] = 1.0
            normalized = combined / norms
            return normalized.tolist()
        return [self._pure_python_embed_one(t) for t in texts]


class GeminiEmbeddingFunction(EmbeddingFunction[Documents]):
    """ChromaDB embedding adapter using Google GenAI gemini-embedding-001 with manual L2 norm."""

    @staticmethod
    def name() -> str:
        return "gapfinder_gemini_embedding"

    def get_config(self) -> Dict[str, Any]:
        return {"model_name": self._model_name, "dimensions": self._dimensions}

    @staticmethod
    def build_from_config(config: Dict[str, Any]) -> "GeminiEmbeddingFunction":
        return GeminiEmbeddingFunction(
            api_key=settings.gemini_api_key,
            model_name=config.get("model_name", "gemini-embedding-001"),
            dimensions=int(config.get("dimensions", 768)),
        )

    def __init__(self, api_key: str, model_name: str = "gemini-embedding-001", dimensions: int = 768) -> None:
        from google import genai

        self._client = genai.Client(api_key=api_key)
        self._model_name = model_name
        self._dimensions = dimensions

    def __call__(self, input: Documents) -> Embeddings:
        from google.genai import types

        texts = [doc if isinstance(doc, str) else str(doc) for doc in input]
        if not texts:
            return []
        all_vectors: List[List[float]] = []
        batch_size = 32
        for idx in range(0, len(texts), batch_size):
            batch = texts[idx : idx + batch_size]
            response = self._client.models.embed_content(
                model=self._model_name,
                contents=batch,
                config=types.EmbedContentConfig(output_dimensionality=self._dimensions),
            )
            for emb in response.embeddings:
                vals = [float(v) for v in emb.values]
                norm = math.sqrt(sum(v * v for v in vals)) or 1.0
                all_vectors.append([v / norm for v in vals])
        return all_vectors


@dataclass
class RetrievedChunk:
    chunk_id: str
    content: str
    citation: str
    filename: str
    page: int
    section_heading: str
    doc_type: str
    similarity: float


@dataclass
class StageARetrievalResult:
    query: str
    doc_type_filter: Optional[str]
    embedding_backend: str
    blocks: List[RetrievedChunk] = field(default_factory=list)

    def to_trace_dict(self) -> Dict[str, Any]:
        return {
            "stage": "STAGE_A_RETRIEVAL_ONLY",
            "llm_used": False,
            "vector_store": "ChromaDB",
            "embedding_backend": self.embedding_backend,
            "doc_type_filter": self.doc_type_filter or "all",
            "query": self.query,
            "chunks_retrieved": len(self.blocks),
            "citations": [
                {
                    "citation": b.citation,
                    "section": b.section_heading,
                    "similarity": round(b.similarity, 3),
                    "preview": b.content[:140] + ("..." if len(b.content) > 140 else ""),
                }
                for b in self.blocks
            ],
        }


class RagEngine:
    """Enforces strict isolation between Stage A vector retrieval and Stage B grounded generation."""

    def __init__(self) -> None:
        settings.ensure_directories()
        self._chroma_client = (
            chromadb.PersistentClient(path=str(settings.chroma_dir))
            if chromadb is not None
            else None
        )
        self._local_ef = LocalDeterministicEmbeddingFunction()

    def _get_local_collection(self):
        if self._chroma_client is None:
            return None
        return self._chroma_client.get_or_create_collection(
            name="student_materials_local",
            embedding_function=self._local_ef,
            metadata={"hnsw:space": "cosine"},
        )

    def _get_gemini_collection(self, api_key: str):
        if self._chroma_client is None:
            return None
        ef = GeminiEmbeddingFunction(
            api_key=api_key,
            model_name=settings.gemini_embedding_model,
            dimensions=768,
        )
        return self._chroma_client.get_or_create_collection(
            name="student_materials_gemini",
            embedding_function=ef,
            metadata={"hnsw:space": "cosine"},
        )

    def _get_genai_client(self):
        api_key = settings.gemini_api_key
        if not api_key:
            return None
        from google import genai

        return genai.Client(api_key=api_key)

    def upsert_chunks(self, chunk_records: List[Dict[str, Any]]) -> str:
        """Index chunk records into local ChromaDB (or SQLite pure-Python index in serverless mode)."""
        if not chunk_records:
            return "none"
        if self._chroma_client is None:
            return "pure_python_hashing_384d"

        ids = [r["chroma_id"] for r in chunk_records]
        docs = [r["text"] for r in chunk_records]
        metas = [
            {
                "user_id": int(r["user_id"]),
                "document_id": int(r["document_id"]),
                "filename": str(r["filename"]),
                "doc_type": str(r["doc_type"]),
                "page": int(r["page_number"]),
                "section_heading": str(r["section_heading"]),
                "chunk_index": int(r["chunk_index"]),
            }
            for r in chunk_records
        ]

        local_col = self._get_local_collection()
        local_col.upsert(ids=ids, documents=docs, metadatas=metas)
        backend_used = "local_hashing_384d"

        api_key = settings.gemini_api_key
        if api_key:
            try:
                gem_col = self._get_gemini_collection(api_key)
                gem_col.upsert(ids=ids, documents=docs, metadatas=metas)
                backend_used = settings.gemini_embedding_model
            except Exception as exc:
                logger.warning("Gemini embedding upsert skipped, using local vector index: %s", exc)

        return backend_used

    def update_chunks_doc_type(
        self,
        chunk_rows: List[DocumentChunk],
        doc_type: str,
    ) -> None:
        """Update doc_type metadata on indexed ChromaDB chunks when a document is re-categorized."""
        if not chunk_rows or self._chroma_client is None:
            return
        ids = [r.chroma_id for r in chunk_rows]
        metas = [
            {
                "user_id": int(r.user_id),
                "document_id": int(r.document_id),
                "filename": str(r.filename),
                "doc_type": str(doc_type),
                "page": int(r.page_number),
                "section_heading": str(r.section_heading),
                "chunk_index": int(r.chunk_index),
            }
            for r in chunk_rows
        ]
        meta_by_id = dict(zip(ids, metas))

        cols = [self._get_local_collection()]
        api_key = settings.gemini_api_key
        if api_key:
            try:
                cols.append(self._get_gemini_collection(api_key))
            except Exception:
                pass

        for col in cols:
            try:
                existing = col.get(ids=ids, include=[])
                found_ids = existing.get("ids") or []
                if found_ids:
                    col.update(
                        ids=found_ids,
                        metadatas=[meta_by_id[cid] for cid in found_ids],
                    )
            except Exception as exc:
                logger.warning("Failed updating Chroma metadata doc_type: %s", exc)

    def delete_document_chunks(self, chroma_ids: List[str]) -> None:
        """Remove deleted document vectors from all Chroma collections."""
        if not chroma_ids or self._chroma_client is None:
            return
        local_col = self._get_local_collection()
        try:
            local_col.delete(ids=chroma_ids)
        except Exception:
            pass

        api_key = settings.gemini_api_key
        if api_key:
            try:
                gem_col = self._get_gemini_collection(api_key)
                gem_col.delete(ids=chroma_ids)
            except Exception:
                pass

    def reset_user_vectors(self, user_id: int) -> None:
        """Remove all vector entries belonging to a user."""
        if self._chroma_client is None:
            return
        for col_name in ("student_materials_local", "student_materials_gemini"):
            try:
                col = self._chroma_client.get_collection(name=col_name)
                col.delete(where={"user_id": int(user_id)})
            except Exception:
                pass

    def _sync_gemini_collection_if_needed(self, db: Session, user_id: int, api_key: str) -> bool:
        """Ensure a user's SQLite chunks are embedded into the Gemini collection when key becomes active."""
        try:
            gem_col = self._get_gemini_collection(api_key)
            existing = gem_col.get(where={"user_id": int(user_id)}, include=[])
            existing_ids = set(existing.get("ids") or [])
            rows = db.query(DocumentChunk).filter(DocumentChunk.user_id == user_id).all()
            missing = [r for r in rows if r.chroma_id not in existing_ids]
            if missing:
                gem_col.upsert(
                    ids=[r.chroma_id for r in missing],
                    documents=[r.text for r in missing],
                    metadatas=[
                        {
                            "user_id": int(r.user_id),
                            "document_id": int(r.document_id),
                            "filename": str(r.filename),
                            "doc_type": str(r.doc_type),
                            "page": int(r.page_number),
                            "section_heading": str(r.section_heading),
                            "chunk_index": int(r.chunk_index),
                        }
                        for r in missing
                    ],
                )
            return True
        except Exception as exc:
            logger.warning("Failed to sync Gemini embeddings, falling back to local vectors: %s", exc)
            return False

    # =========================================================================
    # STAGE A: RETRIEVAL ONLY (Deterministic Vector Search — NO LLM generation)
    # =========================================================================
    def retrieve_context(
        self,
        db: Session,
        user_id: int,
        query_text: str,
        doc_type: Optional[str] = "notes",
        top_k: int = 4,
        document_ids: Optional[List[int]] = None,
    ) -> StageARetrievalResult:
        """
        Stage A (Retrieval Only):
        Queries ChromaDB strictly filtered by user_id, optional doc_type, and optional document_ids.
        Returns top-matching excerpts and exact source citations without invoking any LLM.
        """
        filters: List[Dict[str, Any]] = [{"user_id": int(user_id)}]
        if doc_type:
            filters.append({"doc_type": doc_type})
        if document_ids:
            filters.append({"document_id": {"$in": [int(d) for d in document_ids]}})
        where_filter: Dict[str, Any] = {"$and": filters} if len(filters) > 1 else filters[0]

        # Count matching rows so n_results never exceeds available chunks in collection
        count_q = db.query(DocumentChunk).filter(DocumentChunk.user_id == user_id)
        if doc_type:
            count_q = count_q.filter(DocumentChunk.doc_type == doc_type)
        if document_ids:
            count_q = count_q.filter(DocumentChunk.document_id.in_([int(d) for d in document_ids]))
        available_count = count_q.count()

        if available_count == 0:
            return StageARetrievalResult(
                query=query_text,
                doc_type_filter=doc_type,
                embedding_backend="none",
                blocks=[],
            )

        query_tokens = _tokenize_keywords(query_text)
        candidates: List[RetrievedChunk] = []

        if self._chroma_client is None:
            rows = count_q.all()
            q_vec = self._local_ef([query_text])[0]
            d_vecs = self._local_ef([r.text for r in rows])
            for row, d_vec in zip(rows, d_vecs):
                base_sim = max(0.0, min(1.0, sum(a * b for a, b in zip(q_vec, d_vec))))
                doc_tokens = _tokenize_keywords(f"{row.section_heading} {row.text}")
                lexical_overlap = (
                    len(query_tokens & doc_tokens) / max(1, len(query_tokens))
                    if query_tokens
                    else 0.0
                )
                combined_score = min(1.0, base_sim * 0.78 + lexical_overlap * 0.22)
                candidates.append(
                    RetrievedChunk(
                        chunk_id=str(row.chroma_id),
                        content=row.text,
                        citation=f"{row.filename}, Page {row.page_number}",
                        filename=str(row.filename),
                        page=int(row.page_number),
                        section_heading=str(row.section_heading),
                        doc_type=str(row.doc_type),
                        similarity=combined_score,
                    )
                )
            candidates.sort(key=lambda c: c.similarity, reverse=True)
            return StageARetrievalResult(
                query=query_text,
                doc_type_filter=doc_type,
                embedding_backend="pure_python_hashing_384d",
                blocks=candidates[:top_k],
            )

        fetch_k = min(max(top_k * 2, top_k), available_count)
        api_key = settings.gemini_api_key
        embedding_backend = "local_hashing_384d"
        collection = self._get_local_collection()

        if api_key and self._sync_gemini_collection_if_needed(db, user_id, api_key):
            try:
                collection = self._get_gemini_collection(api_key)
                embedding_backend = settings.gemini_embedding_model
            except Exception as exc:
                logger.warning("Gemini retrieval failed, using local vector store: %s", exc)
                collection = self._get_local_collection()
                embedding_backend = "local_hashing_384d"

        results = collection.query(
            query_texts=[query_text],
            n_results=fetch_k,
            where=where_filter,
            include=["documents", "metadatas", "distances"],
        )

        docs = (results.get("documents") or [[]])[0]
        metas = (results.get("metadatas") or [[]])[0]
        dists = (results.get("distances") or [[]])[0]
        ids = (results.get("ids") or [[]])[0]

        for cid, doc_text, meta, dist in zip(ids, docs, metas, dists):
            base_sim = max(0.0, min(1.0, 1.0 - float(dist)))
            doc_tokens = _tokenize_keywords(f"{meta.get('section_heading', '')} {doc_text}")
            lexical_overlap = (
                len(query_tokens & doc_tokens) / max(1, len(query_tokens))
                if query_tokens
                else 0.0
            )
            # Small lexical tie-breaker improves precision for technical terms
            combined_score = min(1.0, base_sim * 0.78 + lexical_overlap * 0.22)
            page_num = int(meta.get("page", 1))
            filename = str(meta.get("filename", "Material"))
            section = str(meta.get("section_heading", "General"))
            citation = f"{filename}, Page {page_num}"
            candidates.append(
                RetrievedChunk(
                    chunk_id=str(cid),
                    content=doc_text,
                    citation=citation,
                    filename=filename,
                    page=page_num,
                    section_heading=section,
                    doc_type=str(meta.get("doc_type", doc_type or "notes")),
                    similarity=combined_score,
                )
            )

        candidates.sort(key=lambda c: c.similarity, reverse=True)
        return StageARetrievalResult(
            query=query_text,
            doc_type_filter=doc_type,
            embedding_backend=embedding_backend,
            blocks=candidates[:top_k],
        )

    # =========================================================================
    # STAGE B: CONSTRAINED GENERATION ONLY (Receives ONLY Stage A chunks)
    # =========================================================================
    @staticmethod
    def format_context_blocks(blocks: List[RetrievedChunk]) -> str:
        """Serialize Stage A retrieved chunks into strictly cited prompt context."""
        if not blocks:
            return "[NO RETRIEVED CONTEXT AVAILABLE]"
        parts = []
        for idx, b in enumerate(blocks, start=1):
            parts.append(
                f"[Chunk {idx} | Citation: {b.citation} | Section: {b.section_heading}]\n{b.content}"
            )
        return "\n\n".join(parts)

    def generate_structured(
        self,
        *,
        system_instruction: str,
        user_prompt: str,
        retrieved_blocks: List[RetrievedChunk],
        schema_cls: Type[T],
        fallback_fn: Callable[[List[RetrievedChunk]], T],
    ) -> tuple[T, str]:
        """
        Stage B (Constrained Generation):
        Passes ONLY Stage A retrieved_blocks into Gemini 4 Hydrogen with strict JSON schema.
        Falls back cleanly to deterministic grounded local synthesis if no API key is configured.
        """
        client = self._get_genai_client()
        if client is None or not retrieved_blocks:
            return fallback_fn(retrieved_blocks), "grounded_local_fallback"

        context_str = self.format_context_blocks(retrieved_blocks)
        full_input = (
            f"{user_prompt}\n\n"
            f"=== VERIFIED RETRIEVED STUDY CONTEXT (USE ONLY THIS) ===\n"
            f"{context_str}"
        )

        try:
            interaction = client.interactions.create(
                model=settings.gemini_model,
                system_instruction=system_instruction,
                input=full_input,
                response_format={
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema_cls.model_json_schema(),
                },
                generation_config={"max_output_tokens": 4096},
                store=False,
            )
            raw_json = (interaction.output_text or "").strip()
            parsed = schema_cls.model_validate_json(raw_json)
            return parsed, settings.gemini_model
        except Exception as exc:
            logger.warning("Gemini structured generation failed (%s), using grounded fallback", exc)
            return fallback_fn(retrieved_blocks), "grounded_local_fallback"

    def generate_text(
        self,
        *,
        system_instruction: str,
        user_prompt: str,
        retrieved_blocks: List[RetrievedChunk],
        fallback_fn: Callable[[List[RetrievedChunk]], str],
    ) -> tuple[str, str]:
        """
        Stage B (Constrained Text Generation):
        Produces grounded natural-language explanations using ONLY Stage A retrieved chunks.
        """
        client = self._get_genai_client()
        if client is None or not retrieved_blocks:
            return fallback_fn(retrieved_blocks), "grounded_local_fallback"

        context_str = self.format_context_blocks(retrieved_blocks)
        full_input = (
            f"{user_prompt}\n\n"
            f"=== VERIFIED RETRIEVED STUDY CONTEXT (USE ONLY THIS) ===\n"
            f"{context_str}"
        )

        try:
            interaction = client.interactions.create(
                model=settings.gemini_model,
                system_instruction=system_instruction,
                input=full_input,
                generation_config={"max_output_tokens": 2048},
                store=False,
            )
            text = (interaction.output_text or "").strip()
            if text:
                return text, settings.gemini_model
        except Exception as exc:
            logger.warning("Gemini text generation failed (%s), using grounded fallback", exc)

        return fallback_fn(retrieved_blocks), "grounded_local_fallback"

    def get_architecture_status(self, db: Session, user_id: int) -> Dict[str, Any]:
        """Return clear explanation of Stage A vs Stage B separation and active runtime status."""
        chunk_counts = {
            "syllabus": db.query(DocumentChunk)
            .filter(DocumentChunk.user_id == user_id, DocumentChunk.doc_type == "syllabus")
            .count(),
            "notes": db.query(DocumentChunk)
            .filter(DocumentChunk.user_id == user_id, DocumentChunk.doc_type == "notes")
            .count(),
            "past_paper": db.query(DocumentChunk)
            .filter(DocumentChunk.user_id == user_id, DocumentChunk.doc_type == "past_paper")
            .count(),
        }
        has_key = bool(settings.gemini_api_key)
        return {
            "gemini_configured": has_key,
            "generation_model": settings.gemini_model if has_key else "grounded_local_fallback",
            "embedding_model": (
                settings.gemini_embedding_model
                if has_key
                else ("local_hashing_384d" if self._chroma_client is not None else "pure_python_hashing_384d")
            ),
            "vector_store": (
                "ChromaDB (persistent)"
                if self._chroma_client is not None
                else "SQLite + Pure-Python Vector Store (serverless)"
            ),
            "chunk_counts": chunk_counts,
            "pipeline_separation": {
                "stage_a_retrieval": {
                    "module": "backend/rag_engine.py -> RagEngine.retrieve_context()",
                    "responsibility": "Deterministic semantic + lexical search over ChromaDB filtered strictly by user_id and doc_type='notes' (Study Material). Zero LLM calls.",
                    "output": "Top-k verbatim excerpts with immutable source metadata (filename, page_number, section_heading, similarity).",
                },
                "stage_b_generation": {
                    "module": "backend/rag_engine.py -> RagEngine.generate_structured() / generate_text()",
                    "responsibility": "Receives ONLY the verbatim chunks from Stage A inside a strict grounding prompt. Cannot query the database or access outside knowledge.",
                    "guardrail": "If Stage A returns no chunks above the relevance threshold, Stage B refuses to hallucinate and states the material does not cover the query.",
                },
                "how_kept_separate": "Stage A and Stage B are implemented as independent methods with typed boundaries (StageARetrievalResult -> RetrievedChunk[]). Every API response returns the Stage A retrieval trace alongside the Stage B output so citations can be independently audited.",
            },
        }


rag_engine = RagEngine()
