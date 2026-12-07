"""Private Storage uploads and local Docling extraction."""

import re
import tempfile
from threading import Lock
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import Response

from .config import MAX_UPLOAD_BYTES, SUPABASE_BUCKET
from .routers.cases import get_owned_case
from .supabase import LawyerSession, require_lawyer, storage_path, supabase_request

router = APIRouter(tags=["documents"])
_converter = None
_conversion_lock = Lock()
ALLOWED_TYPES = {
    ".pdf": ("application/pdf", lambda data: data.startswith(b"%PDF-")),
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", lambda data: data.startswith(b"PK")),
    ".png": ("image/png", lambda data: data.startswith(b"\x89PNG\r\n\x1a\n")),
    ".jpg": ("image/jpeg", lambda data: data.startswith(b"\xff\xd8\xff")),
    ".jpeg": ("image/jpeg", lambda data: data.startswith(b"\xff\xd8\xff")),
}


def extract_text(content: bytes, filename: str) -> tuple[str, int]:
    """Docling handles PDF/DOCX layouts and OCR for scanned pages locally."""
    global _converter
    try:
        from docling.datamodel.base_models import InputFormat
        from docling.datamodel.pipeline_options import PdfPipelineOptions
        from docling.document_converter import DocumentConverter, PdfFormatOption
    except ImportError as error:
        raise HTTPException(status_code=503, detail="Install the backend requirements to enable document reading.") from error

    with _conversion_lock:
        if _converter is None:
            pdf_options = PdfPipelineOptions(do_ocr=True, generate_picture_images=True, document_timeout=90)
            _converter = DocumentConverter(
                format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=pdf_options)}
            )

    with tempfile.NamedTemporaryFile(suffix=Path(filename).suffix, delete=False) as temporary:
        temporary.write(content)
        path = temporary.name
    try:
        with _conversion_lock:
            document = _converter.convert(path).document
            text = document.export_to_markdown()
            picture_count = len(document.pictures)
        if Path(filename).suffix.lower() in {".png", ".jpg", ".jpeg"}:
            picture_count = max(picture_count, 1)
        return text[:120_000], picture_count
    except Exception as error:
        raise HTTPException(status_code=422, detail="Docling could not read this file. Keep the original for manual review.") from error
    finally:
        Path(path).unlink(missing_ok=True)


@router.get("/api/cases/{case_id}/documents")
def list_documents(case_id: UUID, session: LawyerSession = Depends(require_lawyer)) -> dict:
    get_owned_case(case_id, session)
    documents = supabase_request(
        "GET", "/rest/v1/case_documents", token=session.access_token,
        params={
            "case_id": f"eq.{case_id}", "owner_id": f"eq.{session.user['id']}",
            "select": "id,case_id,original_filename,content_type,size_bytes,image_count,created_at",
            "order": "created_at.asc",
        },
    )
    return {"documents": documents}


@router.post("/api/cases/{case_id}/documents", status_code=status.HTTP_201_CREATED)
def upload_document(
    case_id: UUID,
    file: UploadFile = File(...),
    session: LawyerSession = Depends(require_lawyer),
) -> dict:
    get_owned_case(case_id, session)
    filename = Path(file.filename or "document").name
    suffix = Path(filename).suffix.lower()
    if suffix not in ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Upload a PDF, DOCX, PNG, or JPG file.")
    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    if not content or len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Files must be smaller than 15 MB.")
    mime_type, signature_check = ALLOWED_TYPES[suffix]
    if not signature_check(content):
        raise HTTPException(status_code=415, detail="The file content does not match its extension.")

    safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", filename)[:120] or "document"
    object_path = f"{session.user['id']}/{case_id}/{uuid4()}_{safe_name}"
    extracted_text, image_count = extract_text(content, filename)
    supabase_request(
        "POST", f"/storage/v1/object/{SUPABASE_BUCKET}/{storage_path(object_path)}",
        token=session.access_token, content=content,
        headers={"Content-Type": mime_type, "x-upsert": "false"}, timeout=120,
    )
    try:
        rows = supabase_request(
            "POST", "/rest/v1/case_documents", token=session.access_token,
            body={
                "id": str(uuid4()), "case_id": str(case_id), "owner_id": session.user["id"],
                "original_filename": safe_name, "storage_path": object_path,
                "content_type": mime_type, "size_bytes": len(content),
                "image_count": image_count, "extracted_text": extracted_text,
            },
            headers={"Prefer": "return=representation"},
        )
    except HTTPException:
        try:
            supabase_request(
                "DELETE", f"/storage/v1/object/{SUPABASE_BUCKET}", token=session.access_token,
                body={"prefixes": [object_path]},
            )
        finally:
            raise
    saved = rows[0]
    return {
        "document": {
            "id": saved["id"], "case_id": saved["case_id"],
            "original_filename": saved["original_filename"],
            "content_type": saved["content_type"], "size_bytes": saved["size_bytes"],
            "image_count": saved["image_count"], "created_at": saved["created_at"],
        }
    }


@router.get("/api/documents/{document_id}/file")
def download_document(document_id: UUID, session: LawyerSession = Depends(require_lawyer)) -> Response:
    rows = supabase_request(
        "GET", "/rest/v1/case_documents", token=session.access_token,
        params={"id": f"eq.{document_id}", "owner_id": f"eq.{session.user['id']}", "select": "*"},
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Document not found.")
    document = rows[0]
    content = supabase_request(
        "GET", f"/storage/v1/object/authenticated/{SUPABASE_BUCKET}/{storage_path(document['storage_path'])}",
        token=session.access_token, timeout=60,
    )
    return Response(
        content=content, media_type=document["content_type"],
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{storage_path(document['original_filename'])}",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/api/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(document_id: UUID, session: LawyerSession = Depends(require_lawyer)) -> None:
    rows = supabase_request(
        "GET", "/rest/v1/case_documents", token=session.access_token,
        params={"id": f"eq.{document_id}", "owner_id": f"eq.{session.user['id']}", "select": "storage_path"},
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Document not found.")
    supabase_request(
        "DELETE", f"/storage/v1/object/{SUPABASE_BUCKET}", token=session.access_token,
        body={"prefixes": [rows[0]["storage_path"]]},
    )
    supabase_request(
        "DELETE", "/rest/v1/case_documents", token=session.access_token,
        params={"id": f"eq.{document_id}", "owner_id": f"eq.{session.user['id']}"},
    )
