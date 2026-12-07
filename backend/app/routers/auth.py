"""Login, current-session, logout, and first-login password routes."""

import re

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field

from ..config import COOKIE_NAME, COOKIE_SECURE, SESSION_TTL_SECONDS
from ..database import database
from ..security import (
    assert_login_allowed,
    burn_dummy_password_check,
    clear_login_failures,
    get_current_user,
    hash_password,
    issue_session,
    record_login_failure,
    revoke_session,
    revoke_user_sessions,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["authentication"])


class LoginInput(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)


class PasswordChangeInput(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=14, max_length=256)


def _user_payload(user: dict) -> dict:
    return {
        "id": user["id"],
        "firm_id": user["firm_id"],
        "email": user["email"],
        "name": user["full_name"],
        "role": user["role"],
        "password_change_required": bool(user["password_change_required"]),
    }


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=SESSION_TTL_SECONDS,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="strict",
        path="/",
    )


@router.post("/login")
def login(payload: LoginInput, request: Request, response: Response) -> dict:
    client_address = request.client.host if request.client else "unknown"
    email = payload.email.strip().lower()
    assert_login_allowed(client_address, email)
    with database() as connection:
        row = connection.execute(
            "SELECT * FROM users WHERE email = ? COLLATE NOCASE AND is_active = 1 LIMIT 1",
            (email,),
        ).fetchone()
    if row is None:
        burn_dummy_password_check(payload.password)
        record_login_failure(client_address, email)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect.")
    if not verify_password(payload.password, row["password_hash"]):
        record_login_failure(client_address, email)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect.")

    clear_login_failures(email)
    token, _ = issue_session(row["id"], SESSION_TTL_SECONDS)
    _set_session_cookie(response, token)
    return {"user": _user_payload(dict(row))}


@router.get("/me")
def current_session(user: dict = Depends(get_current_user)) -> dict:
    return {"user": _user_payload(user)}


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response) -> Response:
    revoke_session(request.cookies.get(COOKIE_NAME))
    response.delete_cookie(key=COOKIE_NAME, path="/", httponly=True, secure=COOKIE_SECURE, samesite="strict")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post("/change-password")
def change_password(
    payload: PasswordChangeInput,
    request: Request,
    response: Response,
    user: dict = Depends(get_current_user),
) -> dict:
    with database() as connection:
        row = connection.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
    if row is None or not verify_password(payload.current_password, row["password_hash"]):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")
    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Choose a new password different from your temporary password.")

    with database() as connection:
        connection.execute(
            "UPDATE users SET password_hash = ?, password_change_required = 0 WHERE id = ?",
            (hash_password(payload.new_password), user["id"]),
        )
    # Password changes revoke every prior browser session, then issue this device a fresh session.
    revoke_user_sessions(user["id"])
    token, _ = issue_session(user["id"], SESSION_TTL_SECONDS)
    _set_session_cookie(response, token)
    updated = {**user, "password_change_required": 0}
    return {"user": _user_payload(updated)}


def validate_invite_password(password: str) -> None:
    if len(password) < 14:
        raise HTTPException(status_code=400, detail="Password must be at least 14 characters.")
    if not re.search(r"[A-Za-z]", password) or not re.search(r"[0-9]", password):
        raise HTTPException(status_code=400, detail="Password must include letters and numbers.")
