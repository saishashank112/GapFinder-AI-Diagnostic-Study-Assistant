import sys
import traceback
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import JSONResponse

_API_DIR = str(Path(__file__).resolve().parent)
if _API_DIR not in sys.path:
    sys.path.insert(0, _API_DIR)

app = FastAPI()

try:
    from _backend.main import app as _backend_app

    app = _backend_app
except Exception as exc:  # pragma: no cover - exposes cold-start diagnostic on serverless hosts
    _err = f"{type(exc).__name__}: {exc}"
    _tb = traceback.format_exc()

    @app.api_route("/{full_path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
    async def _startup_error_handler(full_path: str):
        return JSONResponse(
            status_code=500,
            content={"detail": f"Backend startup error: {_err}", "traceback": _tb},
        )
