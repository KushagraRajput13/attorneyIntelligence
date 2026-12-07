"""Settings read from backend/.env."""

import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", os.getenv("SUPABASE_ANON_KEY", ""))
SUPABASE_BUCKET = os.getenv("SUPABASE_BUCKET", "case-files")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
GEMMA_MODEL = os.getenv("GEMMA_MODEL", "gemma3:4b")
IS_PRODUCTION = os.getenv("APP_ENV", "development").strip().lower() == "production"
FRONTEND_ORIGINS = tuple(
    value.strip().rstrip("/")
    for value in os.getenv(
        "FRONTEND_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if value.strip()
)
COOKIE_SECURE = os.getenv("COOKIE_SECURE", str(IS_PRODUCTION)).lower() in {"1", "true", "yes"}
ACCESS_COOKIE = "__Host-suits_access" if COOKIE_SECURE else "suits_access"
REFRESH_COOKIE = "__Host-suits_refresh" if COOKIE_SECURE else "suits_refresh"
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
