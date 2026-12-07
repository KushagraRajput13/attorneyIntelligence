"""Password hashing and opaque, server-side sessions."""

import hashlib
import hmac
import secrets
import time

from fastapi import HTTPException, Request, status

from .config import COOKIE_NAME, SESSION_SECRET_KEY
from .database import database

PBKDF2_ITERATIONS = 600_000
_DUMMY_HASH = "pbkdf2_sha256$600000$9e6b5cae8247d819b3f6e65a1cb60112$8d0851de9573278da0c43b01b85ca5c68bb2e8606327df91f75b37e402f66d4f"


def _session_digest(token: str) -> str:
    return hmac.new(SESSION_SECRET_KEY.encode("utf-8"), token.encode("utf-8"), hashlib.sha256).hexdigest()


def _client_key(client_address: str) -> str:
    return hmac.new(SESSION_SECRET_KEY.encode("utf-8"), client_address.encode("utf-8"), hashlib.sha256).hexdigest()


def assert_login_allowed(client_address: str, email: str) -> None:
    now = int(time.time())
    with database() as connection:
        rows = (
            (connection.execute("SELECT blocked_until FROM login_attempts WHERE client_key = ?", (_client_key(f"email:{email}"),)).fetchone(), 10),
            (connection.execute("SELECT blocked_until FROM login_attempts WHERE client_key = ?", (_client_key(f"ip:{client_address}"),)).fetchone(), 100),
        )
    for row, _limit in rows:
        if row and row["blocked_until"] > now:
            retry_after = row["blocked_until"] - now
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many unsuccessful sign-in attempts. Try again later.",
                headers={"Retry-After": str(retry_after)},
            )


def _record_failure_key(key: str, now: int, limit: int) -> None:
    with database() as connection:
        row = connection.execute(
            "SELECT failure_count, window_started_at FROM login_attempts WHERE client_key = ?", (key,)
        ).fetchone()
        if row is None or now - row["window_started_at"] >= 900:
            failures = 1
            window_started = now
        else:
            failures = row["failure_count"] + 1
            window_started = row["window_started_at"]
        blocked_until = now + 900 if failures >= limit else 0
        connection.execute(
            """INSERT INTO login_attempts (client_key, failure_count, window_started_at, blocked_until)
               VALUES (?, ?, ?, ?)
               ON CONFLICT(client_key) DO UPDATE SET failure_count = excluded.failure_count,
                 window_started_at = excluded.window_started_at, blocked_until = excluded.blocked_until""",
            (key, failures, window_started, blocked_until),
        )


def record_login_failure(client_address: str, email: str) -> None:
    now = int(time.time())
    _record_failure_key(_client_key(f"email:{email}"), now, 10)
    _record_failure_key(_client_key(f"ip:{client_address}"), now, 100)


def clear_login_failures(email: str) -> None:
    with database() as connection:
        connection.execute("DELETE FROM login_attempts WHERE client_key = ?", (_client_key(f"email:{email}"),))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt_hex, digest_hex = encoded.split("$", maxsplit=3)
        if algorithm != "pbkdf2_sha256":
            return False
        candidate = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations)
        ).hex()
        return hmac.compare_digest(candidate, digest_hex)
    except (ValueError, TypeError):
        return False


def burn_dummy_password_check(password: str) -> None:
    verify_password(password, _DUMMY_HASH)


def issue_session(user_id: str, ttl_seconds: int) -> tuple[str, int]:
    token = secrets.token_urlsafe(48)
    token_hash = _session_digest(token)
    now = int(time.time())
    expires_at = now + ttl_seconds
    with database() as connection:
        connection.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (token_hash, user_id, expires_at, now),
        )
    return token, expires_at


def revoke_session(token: str | None) -> None:
    if not token:
        return
    token_hash = _session_digest(token)
    with database() as connection:
        connection.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))


def revoke_user_sessions(user_id: str) -> None:
    with database() as connection:
        connection.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))


def get_current_user(request: Request) -> dict:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in to continue.")
    token_hash = _session_digest(token)
    now = int(time.time())
    with database() as connection:
        row = connection.execute(
            """SELECT users.id, users.firm_id, users.email, users.full_name, users.role,
                      users.password_change_required
               FROM sessions JOIN users ON users.id = sessions.user_id
               WHERE sessions.token_hash = ? AND sessions.expires_at > ? AND users.is_active = 1""",
            (token_hash, now),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your session expired. Sign in again.")
    return dict(row)


def require_user(request: Request) -> dict:
    user = get_current_user(request)
    if user["password_change_required"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Finish password setup before using this feature.")
    return user


def require_admin(request: Request) -> dict:
    user = require_user(request)
    if user["role"] != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator access is required.")
    return user
