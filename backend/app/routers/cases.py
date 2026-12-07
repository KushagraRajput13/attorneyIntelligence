"""Case list and CRUD. Supabase RLS adds a second owner check."""

from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..config import SUPABASE_BUCKET
from ..supabase import LawyerSession, require_lawyer, supabase_request

router = APIRouter(prefix="/api/cases", tags=["cases"])


class CaseForm(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    client_name: str = Field(min_length=2, max_length=120)
    matter_type: str = Field(min_length=2, max_length=80)
    jurisdiction: str = Field(default="", max_length=80)


class CaseUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    client_name: str | None = Field(default=None, min_length=2, max_length=120)
    matter_type: str | None = Field(default=None, min_length=2, max_length=80)
    status: Literal["Active", "Review", "Closed"] | None = None
    client_context: str | None = Field(default=None, max_length=20_000)
    lawyer_notes: str | None = Field(default=None, max_length=20_000)


def _case_filter(case_id: UUID, user_id: str) -> dict[str, str]:
    return {"id": f"eq.{case_id}", "owner_id": f"eq.{user_id}", "select": "*"}


def get_owned_case(case_id: UUID, session: LawyerSession) -> dict:
    rows = supabase_request(
        "GET",
        "/rest/v1/cases",
        token=session.access_token,
        params=_case_filter(case_id, session.user["id"]),
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Case not found.")
    return rows[0]


@router.get("")
def list_cases(session: LawyerSession = Depends(require_lawyer)) -> dict:
    cases = supabase_request(
        "GET",
        "/rest/v1/cases",
        token=session.access_token,
        params={"select": "*", "order": "updated_at.desc"},
    )
    return {"cases": cases}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_case(form: CaseForm, session: LawyerSession = Depends(require_lawyer)) -> dict:
    case = supabase_request(
        "POST",
        "/rest/v1/cases",
        token=session.access_token,
        body={
            "id": str(uuid4()),
            "owner_id": session.user["id"],
            "title": form.title.strip(),
            "client_name": form.client_name.strip(),
            "matter_type": form.matter_type.strip(),
            "jurisdiction": form.jurisdiction.strip(),
            "status": "Active",
        },
        headers={"Prefer": "return=representation"},
    )
    return {"case": case[0]}


@router.get("/{case_id}")
def read_case(case_id: UUID, session: LawyerSession = Depends(require_lawyer)) -> dict:
    return {"case": get_owned_case(case_id, session)}


@router.patch("/{case_id}")
def update_case(
    case_id: UUID,
    form: CaseUpdate,
    session: LawyerSession = Depends(require_lawyer),
) -> dict:
    updates = form.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="Provide a case field to update.")
    if "title" in updates and updates["title"] is not None:
        updates["title"] = updates["title"].strip()
    if "client_name" in updates and updates["client_name"] is not None:
        updates["client_name"] = updates["client_name"].strip()
    if "matter_type" in updates and updates["matter_type"] is not None:
        updates["matter_type"] = updates["matter_type"].strip()
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    case = supabase_request(
        "PATCH",
        "/rest/v1/cases",
        token=session.access_token,
        params=_case_filter(case_id, session.user["id"]),
        body=updates,
        headers={"Prefer": "return=representation"},
    )
    if not case:
        raise HTTPException(status_code=404, detail="Case not found.")
    return {"case": case[0]}


@router.delete("/{case_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_case(case_id: UUID, session: LawyerSession = Depends(require_lawyer)) -> None:
    get_owned_case(case_id, session)
    files = supabase_request(
        "GET", "/rest/v1/case_documents", token=session.access_token,
        params={"case_id": f"eq.{case_id}", "owner_id": f"eq.{session.user['id']}", "select": "storage_path"},
    )
    if files:
        supabase_request(
            "DELETE", f"/storage/v1/object/{SUPABASE_BUCKET}", token=session.access_token,
            body={"prefixes": [item["storage_path"] for item in files]},
        )
    supabase_request(
        "DELETE",
        "/rest/v1/cases",
        token=session.access_token,
        params={"id": f"eq.{case_id}", "owner_id": f"eq.{session.user['id']}"},
    )
