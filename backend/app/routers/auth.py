"""Supabase Auth endpoints with session tokens kept in HttpOnly cookies."""

import re

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from ..config import ACCESS_COOKIE, REFRESH_COOKIE
from ..supabase import (
    LawyerSession,
    clear_cookies,
    get_lawyer_session,
    start_session,
    supabase_request,
    user_payload,
)

router = APIRouter(prefix="/api/auth", tags=["authentication"])


class LoginForm(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)


class SignupForm(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=14, max_length=256)


class PasswordForm(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=14, max_length=256)


@router.post("/register")
def register(form: SignupForm, response: Response) -> dict:
    email = form.email.strip().lower()
    name = form.name.strip()
    if len(name) < 2 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        raise HTTPException(status_code=400, detail="Enter a valid name and email.")

    try:
        result = supabase_request(
            "POST",
            "/auth/v1/signup",
            body={"email": email, "password": form.password, "data": {"full_name": name}},
        )
    except HTTPException as error:
        if error.status_code in (400, 422):
            raise HTTPException(status_code=400, detail="Could not create account. Check the email and password.") from error
        raise

    if result.get("access_token"):
        user = start_session(response, result)
        return {"user": user, "confirmation_required": False}
    return {"user": user_payload(result.get("user") or result), "confirmation_required": True}


@router.post("/login")
def login(form: LoginForm, response: Response) -> dict:
    try:
        session = supabase_request(
            "POST",
            "/auth/v1/token",
            params={"grant_type": "password"},
            body={"email": form.email.strip().lower(), "password": form.password},
        )
    except HTTPException as error:
        if error.status_code in (400, 401, 422):
            raise HTTPException(status_code=401, detail="Email or password is incorrect.") from error
        raise
    return {"user": start_session(response, session)}


@router.get("/me")
def current_user(session: LawyerSession = Depends(get_lawyer_session)) -> dict:
    return {"user": user_payload(session.user)}


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response) -> Response:
    token = request.cookies.get(ACCESS_COOKIE)
    if token:
        try:
            supabase_request("POST", "/auth/v1/logout", token=token)
        except HTTPException:
            # Expired sessions still need their browser cookies removed.
            pass
    clear_cookies(response)
    response.status_code = 204
    return response


@router.post("/change-password")
def change_password(
    form: PasswordForm,
    response: Response,
    session: LawyerSession = Depends(get_lawyer_session),
) -> dict:
    if form.current_password == form.new_password:
        raise HTTPException(status_code=400, detail="Choose a different password.")

    # Confirm the current password with Supabase before changing it.
    verified = supabase_request(
        "POST",
        "/auth/v1/token",
        params={"grant_type": "password"},
        body={"email": session.user["email"], "password": form.current_password},
    )
    updated = supabase_request(
        "PUT", "/auth/v1/user", token=verified["access_token"], body={"password": form.new_password}
    )
    start_session(response, verified)
    return {"user": user_payload(updated)}
