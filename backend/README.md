# Backend

FastAPI app entry point: `app/main.py`. Authentication is implemented with the Python standard library and SQLite; no registration endpoint is exposed.

## Local setup

Run these commands from the repository root:

1. Create/activate the project's Python environment.
2. Install `backend/requirements.txt`.
3. Add the values from `backend/.env.example` to `backend/.env`. If that file already exists, merge the settings rather than replacing it. Use a unique administrator passphrase of at least 14 characters and a random session secret of at least 32 characters.
4. Start the API with `python -m uvicorn app.main:app --app-dir backend --reload`.
5. Start the frontend from `law-project` with `npm run dev`.

On first API startup, the configured firm administrator is created if the email does not already exist. The administrator creates lawyer accounts with `POST /api/admin/lawyers` while signed in. The response contains a random temporary password once; give it to the lawyer through a secure channel. The lawyer must change it on first sign-in. Interactive API documentation is available at `/docs` in local development.

The browser receives a persistent, `HttpOnly`, `SameSite=Strict` session cookie. It lasts up to 30 days or until logout; production uses the `__Host-` cookie prefix. Passwords are stored as salted PBKDF2-HMAC-SHA256 hashes at 600,000 iterations; session tokens are random and only their keyed digests are stored. Password changes revoke the user's existing sessions. Ten failed sign-ins for one email or 100 from one client address within 15 minutes trigger a 15-minute cooldown. The limiter stores keyed hashes, not raw email addresses or IP addresses.

## Current scope and production boundary

This is the authentication foundation. The frontend still uses clearly labeled demo cases and local-only file/message state; it does not yet send case records to the API. The database already has firm IDs, case owners, and explicit case memberships to support authorization when case endpoints are added. Future protected routes should depend on `require_user`, and every case/document query must enforce firm and owner/membership checks in the database query itself.

The default SQLite database is a local development store and is not encrypted at rest. Before using real legal matters, deploy behind HTTPS, set `APP_ENV=production`, `COOKIE_SECURE=true`, use a managed secret, configure trusted reverse-proxy client addresses for login throttling, move to a properly protected production database and encrypted object storage, add MFA, and establish backups/retention controls. Do not commit `.env` or real client material.

## Planned case memory

Past-case learnings should be retrieved as permission-scoped records, not silently taught into Gemma's model weights. Each memory should carry its source case/document/page, author and reviewer, date, and scope (`case`, `lawyer`, or explicitly shared `firm`). The current lawyer's case permissions must be checked before retrieval. Client-behaviour notes should be dated observations with provenance and a clear distinction between a client's report, a lawyer-verified fact, and an unverified interpretation; avoid turning inferred personality traits into case facts.
