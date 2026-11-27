import sys
import traceback
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

try:
    from backend.main import app  # noqa: E402, F401
except Exception as exc:  # pragma: no cover - defensive serverless diagnostic
    from fastapi import FastAPI
    from fastapi.responses import JSONResponse

    _startup_err = f"{type(exc).__name__}: {exc}"
    _startup_tb = traceback.format_exc()
    app = FastAPI()

    @app.api_route("/{full_path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
    async def startup_failure(full_path: str):
        return JSONResponse(
            status_code=500,
            content={"detail": f"Backend startup failed: {_startup_err}", "traceback": _startup_tb},
        )
