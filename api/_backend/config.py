"""Application configuration and runtime settings."""

from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    """Central configuration loaded from environment variables with runtime override support."""

    def __init__(self) -> None:
        self.base_dir: Path = BASE_DIR
        is_serverless = bool(os.getenv("VERCEL") or os.getenv("NOW_REGION") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
        default_storage = "/tmp/gapfinder_storage" if is_serverless else str(BASE_DIR / "storage")
        self.storage_dir: Path = Path(os.getenv("STORAGE_DIR", default_storage))
        if not self.storage_dir.is_absolute():
            self.storage_dir = (BASE_DIR / self.storage_dir).resolve()

        self.uploads_dir: Path = self.storage_dir / "uploads"
        self.chroma_dir: Path = self.storage_dir / "chroma_db"
        self.db_path: Path = self.storage_dir / "study_app.db"
        self.frontend_dist_dir: Path = BASE_DIR / "frontend" / "dist"

        self.gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen")
        self.gemini_embedding_model: str = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")
        self.jwt_secret: str = os.getenv("JWT_SECRET", "gapfinder-ai-local-dev-secret-2026")
        self.jwt_algorithm: str = "HS256"
        self.jwt_expire_hours: int = 72
        self._runtime_gemini_api_key: str | None = None

        self.ensure_directories()

    def ensure_directories(self) -> None:
        """Create required persistent storage folders, falling back to /tmp on read-only hosts."""
        try:
            self.storage_dir.mkdir(parents=True, exist_ok=True)
            self.uploads_dir.mkdir(parents=True, exist_ok=True)
            self.chroma_dir.mkdir(parents=True, exist_ok=True)
        except OSError:
            self.storage_dir = Path("/tmp/gapfinder_storage")
            self.uploads_dir = self.storage_dir / "uploads"
            self.chroma_dir = self.storage_dir / "chroma_db"
            self.db_path = self.storage_dir / "study_app.db"
            self.storage_dir.mkdir(parents=True, exist_ok=True)
            self.uploads_dir.mkdir(parents=True, exist_ok=True)
            self.chroma_dir.mkdir(parents=True, exist_ok=True)

    @property
    def gemini_api_key(self) -> str:
        """Return runtime-configured Gemini API key or environment key."""
        if self._runtime_gemini_api_key is not None:
            return self._runtime_gemini_api_key.strip()
        return (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()

    def set_runtime_gemini_api_key(self, api_key: str | None) -> None:
        """Update or clear the in-memory Gemini API key override."""
        self._runtime_gemini_api_key = (api_key or "").strip() if api_key is not None else None


settings = Settings()
