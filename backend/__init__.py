"""Expose backend package backed by api/_backend for local and Vercel parity."""

from pathlib import Path

__path__ = [str(Path(__file__).resolve().parent.parent / "api" / "_backend")]
