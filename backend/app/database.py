"""SQLite connection helpers and auth/access-control schema."""

import sqlite3
from contextlib import contextmanager

from .config import DATABASE_PATH


def connect() -> sqlite3.Connection:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA journal_mode = WAL")
    return connection


@contextmanager
def database():
    connection = connect()
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def initialize_database() -> None:
    with database() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS firms (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                firm_id TEXT NOT NULL REFERENCES firms(id),
                email TEXT NOT NULL COLLATE NOCASE,
                full_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('admin', 'lawyer')),
                password_change_required INTEGER NOT NULL DEFAULT 0,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at INTEGER NOT NULL,
                UNIQUE (email)
            );

            CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at INTEGER NOT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
            CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

            CREATE TABLE IF NOT EXISTS login_attempts (
                client_key TEXT PRIMARY KEY,
                failure_count INTEGER NOT NULL,
                window_started_at INTEGER NOT NULL,
                blocked_until INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS cases (
                id TEXT PRIMARY KEY,
                firm_id TEXT NOT NULL REFERENCES firms(id),
                owner_user_id TEXT NOT NULL REFERENCES users(id),
                title TEXT NOT NULL,
                created_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS case_memberships (
                case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                permission TEXT NOT NULL CHECK (permission IN ('read', 'write', 'admin')),
                granted_by_user_id TEXT NOT NULL REFERENCES users(id),
                created_at INTEGER NOT NULL,
                PRIMARY KEY (case_id, user_id)
            );

            CREATE INDEX IF NOT EXISTS idx_case_memberships_user ON case_memberships(user_id, case_id);

            CREATE TABLE IF NOT EXISTS audit_events (
                id TEXT PRIMARY KEY,
                firm_id TEXT NOT NULL REFERENCES firms(id),
                actor_user_id TEXT NOT NULL REFERENCES users(id),
                target_user_id TEXT REFERENCES users(id),
                action TEXT NOT NULL,
                occurred_at INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_audit_firm_time ON audit_events(firm_id, occurred_at);
            """
        )
        connection.execute("DELETE FROM sessions WHERE expires_at <= strftime('%s', 'now')")
        connection.execute(
            "DELETE FROM login_attempts WHERE window_started_at < strftime('%s', 'now') - 900 AND blocked_until < strftime('%s', 'now')"
        )
