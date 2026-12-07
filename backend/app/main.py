"""FastAPI entry point for auth, case files, and Gemma requests."""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import ACCESS_COOKIE, FRONTEND_ORIGINS, MAX_UPLOAD_BYTES
from . import analysis, documents
from .routers import auth, cases

app = FastAPI(title="Suits × AI API", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(FRONTEND_ORIGINS),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def check_browser_origin(request: Request, call_next):
    if request.method == "POST" and request.url.path.endswith("/documents"):
        content_length = request.headers.get("content-length")
        if content_length and content_length.isdigit() and int(content_length) > MAX_UPLOAD_BYTES + 1_048_576:
            return JSONResponse(status_code=413, content={"detail": "Files must be smaller than 15 MB."})
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        authenticated_request = request.cookies.get(ACCESS_COOKIE) is not None
        if authenticated_request and not origin:
            return JSONResponse(status_code=403, content={"detail": "Authenticated requests must include an origin."})
        if origin and origin.rstrip("/") not in FRONTEND_ORIGINS:
            return JSONResponse(status_code=403, content={"detail": "Request origin is not allowed."})
    return await call_next(request)


@app.get("/api/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(cases.router)
app.include_router(documents.router)
app.include_router(analysis.router)
