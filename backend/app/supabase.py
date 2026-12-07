"""Small Supabase REST client; all user data calls use the user's JWT and RLS."""

from dataclasses import dataclass
from typing import Any
from urllib.parse import quote

import requests
from fastapi import Depends, HTTPException, Request, Response

from .config import ACCESS_COOKIE, REFRESH_COOKIE, SUPABASE_KEY, SUPABASE_URL


@dataclass
class LawyerSession:
    user: dict[str, Any]
    access_token: str


def _url(path: str) -> str:
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise HTTPException(status_code=503, detail="Set the Supabase URL and publishable key in backend/.env.")
    return f"{SUPABASE_URL}{path}"


def supabase_request(
    method: str,
    path: str,
    *,
    token: str | None = None,
    body: Any = None,
    params: dict[str, str] | None = None,
    headers: dict[str, str] | None = None,
    content: bytes | None = None,
    timeout: int = 30,
) -> Any:
    request_headers = {"apikey": SUPABASE_KEY}
    if token:
        request_headers["Authorization"] = f"Bearer {token}"
    if body is not None:
        request_headers["Content-Type"] = "application/json"
    request_headers.update(headers or {})

    try:
        result = requests.request(
            method,
            _url(path),
            json=body,
            params=params,
            data=content,
            headers=request_headers,
            timeout=timeout,
        )
    except requests.RequestException as error:
        raise HTTPException(status_code=503, detail="Supabase could not be reached.") from error

    if result.status_code >= 400:
        try:
            detail = result.json().get("msg") or result.json().get("message") or result.json().get("error_description")
        except ValueError:
            detail = None
        raise HTTPException(status_code=result.status_code, detail=detail or "Supabase rejected the request.")
    if result.status_code == 204 or not result.content:
        return None
    try:
        return result.json()
    except ValueError:
        return result.content


def _set_cookies(response: Response, session: dict) -> None:
    access_token = session.get("access_token")
    refresh_token = session.get("refresh_token")
    if not access_token or not refresh_token:
        return
    response.set_cookie(
        ACCESS_COOKIE, access_token, max_age=int(session.get("expires_in", 3600)),
        httponly=True, secure=ACCESS_COOKIE.startswith("__Host-"), samesite="strict", path="/",
    )
    response.set_cookie(
        REFRESH_COOKIE, refresh_token, max_age=60 * 60 * 24 * 30,
        httponly=True, secure=REFRESH_COOKIE.startswith("__Host-"), samesite="strict", path="/",
    )
    response.headers["Cache-Control"] = "private, no-store"


def clear_cookies(response: Response) -> None:
    for cookie in (ACCESS_COOKIE, REFRESH_COOKIE):
        response.delete_cookie(cookie, httponly=True, secure=cookie.startswith("__Host-"), samesite="strict", path="/")
    response.headers["Cache-Control"] = "private, no-store"


def start_session(response: Response, session: dict) -> dict:
    _set_cookies(response, session)
    return user_payload(session.get("user", {}))


def user_payload(user: dict) -> dict:
    metadata = user.get("user_metadata") or {}
    return {
        "id": user.get("id"),
        "email": user.get("email", ""),
        "name": metadata.get("full_name") or user.get("email", "Lawyer").split("@")[0],
    }


def get_lawyer_session(request: Request, response: Response) -> LawyerSession:
    access = request.cookies.get(ACCESS_COOKIE)
    refresh = request.cookies.get(REFRESH_COOKIE)
    if not access and not refresh:
        raise HTTPException(status_code=401, detail="Sign in to continue.")

    if access:
        try:
            user = supabase_request("GET", "/auth/v1/user", token=access)
            response.headers["Cache-Control"] = "private, no-store"
            return LawyerSession(user=user, access_token=access)
        except HTTPException as error:
            if error.status_code != 401:
                raise

    if not refresh:
        clear_cookies(response)
        raise HTTPException(status_code=401, detail="Your session expired. Sign in again.")
    try:
        renewed = supabase_request(
            "POST", "/auth/v1/token", params={"grant_type": "refresh_token"}, body={"refresh_token": refresh}
        )
    except HTTPException as error:
        clear_cookies(response)
        raise HTTPException(status_code=401, detail="Your session expired. Sign in again.") from error
    _set_cookies(response, renewed)
    return LawyerSession(user=renewed["user"], access_token=renewed["access_token"])


def require_lawyer(session: LawyerSession = Depends(get_lawyer_session)) -> LawyerSession:
    return session


def storage_path(path: str) -> str:
    return quote(path, safe="/")
