"""Optional one-time firm administrator bootstrap."""

import logging
import time
import uuid

from .config import (
    BOOTSTRAP_ADMIN_EMAIL,
    BOOTSTRAP_ADMIN_NAME,
    BOOTSTRAP_ADMIN_PASSWORD,
    BOOTSTRAP_FIRM_ID,
)
from .database import database
from .security import hash_password

logger = logging.getLogger(__name__)


def bootstrap_administrator() -> None:
    if not BOOTSTRAP_ADMIN_EMAIL and not BOOTSTRAP_ADMIN_PASSWORD:
        logger.warning("No bootstrap administrator configured; set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD.")
        return
    if not BOOTSTRAP_ADMIN_EMAIL or not BOOTSTRAP_ADMIN_PASSWORD:
        raise RuntimeError("Configure both BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD.")
    if len(BOOTSTRAP_ADMIN_PASSWORD) < 14:
        raise RuntimeError("BOOTSTRAP_ADMIN_PASSWORD must be at least 14 characters.")
    if not BOOTSTRAP_ADMIN_PASSWORD.strip():
        raise RuntimeError("BOOTSTRAP_ADMIN_PASSWORD cannot be blank.")

    now = int(time.time())
    with database() as connection:
        connection.execute(
            "INSERT OR IGNORE INTO firms (id, name, created_at) VALUES (?, ?, ?)",
            (BOOTSTRAP_FIRM_ID, "Law Firm", now),
        )
        existing = connection.execute(
            "SELECT id FROM users WHERE email = ? COLLATE NOCASE", (BOOTSTRAP_ADMIN_EMAIL,)
        ).fetchone()
        if existing:
            return
        connection.execute(
            """INSERT INTO users
               (id, firm_id, email, full_name, password_hash, role, password_change_required, created_at)
               VALUES (?, ?, ?, ?, ?, 'admin', 0, ?)""",
            (
                str(uuid.uuid4()),
                BOOTSTRAP_FIRM_ID,
                BOOTSTRAP_ADMIN_EMAIL,
                BOOTSTRAP_ADMIN_NAME,
                hash_password(BOOTSTRAP_ADMIN_PASSWORD),
                now,
            ),
        )
        logger.info("Created the initial firm administrator account.")
