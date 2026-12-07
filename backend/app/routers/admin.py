"""Firm administrator controls for provisioning lawyer accounts."""

import re
import secrets
import time
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..database import database
from ..security import hash_password, require_admin, revoke_user_sessions
from .auth import validate_invite_password

router = APIRouter(prefix="/api/admin", tags=["firm administration"])


class LawyerCreateInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=3, max_length=254)


class AccessUpdateInput(BaseModel):
    is_active: bool


def _temporary_password() -> str:
    # 192 bits from the system CSPRNG; shown once to the creating administrator.
    return f"Case-{secrets.token_urlsafe(24)}-7"


def _record_audit(connection, admin: dict, target_user_id: str | None, action: str) -> None:
    connection.execute(
        "INSERT INTO audit_events (id, firm_id, actor_user_id, target_user_id, action, occurred_at) VALUES (?, ?, ?, ?, ?, ?)",
        (str(uuid.uuid4()), admin["firm_id"], admin["id"], target_user_id, action, int(time.time())),
    )


@router.get("/lawyers")
def list_lawyers(admin: dict = Depends(require_admin)) -> dict:
    with database() as connection:
        rows = connection.execute(
            """SELECT id, email, full_name, is_active, password_change_required, created_at
               FROM users WHERE firm_id = ? AND role = 'lawyer' ORDER BY full_name COLLATE NOCASE""",
            (admin["firm_id"],),
        ).fetchall()
    return {"lawyers": [dict(row) for row in rows]}


@router.post("/lawyers", status_code=status.HTTP_201_CREATED)
def create_lawyer(payload: LawyerCreateInput, admin: dict = Depends(require_admin)) -> dict:
    email = payload.email.strip().lower()
    full_name = payload.name.strip()
    if len(full_name) < 2:
        raise HTTPException(status_code=400, detail="Enter the lawyer's full name.")
    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=400, detail="Enter a valid email address.")

    temporary_password = _temporary_password()
    validate_invite_password(temporary_password)
    user_id = str(uuid.uuid4())
    now = int(time.time())
    try:
        with database() as connection:
            connection.execute(
                """INSERT INTO users
                   (id, firm_id, email, full_name, password_hash, role, password_change_required, created_at)
                   VALUES (?, ?, ?, ?, ?, 'lawyer', 1, ?)""",
                (user_id, admin["firm_id"], email, full_name, hash_password(temporary_password), now),
            )
            _record_audit(connection, admin, user_id, "lawyer.created")
    except Exception as error:
        if "UNIQUE constraint failed" in str(error):
            raise HTTPException(status_code=409, detail="A user with this email already exists in your firm.") from error
        raise

    return {
        "id": user_id,
        "name": full_name,
        "email": email,
        "role": "lawyer",
        "temporary_password": temporary_password,
        "must_change_password_at_first_login": True,
        "message": "Copy this temporary password now. It is returned only once.",
    }


@router.post("/lawyers/{lawyer_id}/reset-password")
def reset_lawyer_password(lawyer_id: str, admin: dict = Depends(require_admin)) -> dict:
    temporary_password = _temporary_password()
    now = int(time.time())
    with database() as connection:
        lawyer = connection.execute(
            "SELECT id FROM users WHERE id = ? AND firm_id = ? AND role = 'lawyer'",
            (lawyer_id, admin["firm_id"]),
        ).fetchone()
        if lawyer is None:
            raise HTTPException(status_code=404, detail="Lawyer account not found in this firm.")
        connection.execute(
            "UPDATE users SET password_hash = ?, password_change_required = 1 WHERE id = ?",
            (hash_password(temporary_password), lawyer_id),
        )
        _record_audit(connection, admin, lawyer_id, "lawyer.password_reset")
    revoke_user_sessions(lawyer_id)
    return {"temporary_password": temporary_password, "must_change_password_at_first_login": True}


@router.patch("/lawyers/{lawyer_id}/access")
def update_lawyer_access(
    lawyer_id: str,
    payload: AccessUpdateInput,
    admin: dict = Depends(require_admin),
) -> dict:
    with database() as connection:
        lawyer = connection.execute(
            "SELECT id FROM users WHERE id = ? AND firm_id = ? AND role = 'lawyer'",
            (lawyer_id, admin["firm_id"]),
        ).fetchone()
        if lawyer is None:
            raise HTTPException(status_code=404, detail="Lawyer account not found in this firm.")
        connection.execute("UPDATE users SET is_active = ? WHERE id = ?", (int(payload.is_active), lawyer_id))
        _record_audit(connection, admin, lawyer_id, "lawyer.access_enabled" if payload.is_active else "lawyer.access_revoked")
    if not payload.is_active:
        revoke_user_sessions(lawyer_id)
    return {"id": lawyer_id, "is_active": payload.is_active}
