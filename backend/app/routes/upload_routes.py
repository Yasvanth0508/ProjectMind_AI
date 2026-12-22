from uuid import uuid4
from urllib.parse import quote

import fitz
from fastapi import APIRouter, BackgroundTasks, HTTPException, UploadFile, File, Form, Response

from app.db.supabase_client import WorkspaceDep, Workspace, checked_id
from app.models.upload_model import UploadResponse
from app.services.storage_service import (
    documents, get_document, reserve_document, read_original, run_index, delete_document,
)

router = APIRouter()
MAX_FILE_SIZE = 10 * 1024 * 1024


def validate_pdf(content: bytes):
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "PDF exceeds the 10 MB limit.")
    if not content.startswith(b"%PDF-"):
        raise HTTPException(422, "Cannot read this PDF.")
    try:
        with fitz.open(stream=content, filetype="pdf") as pdf:
            if not pdf.is_pdf or pdf.needs_pass or not pdf.page_count:
                raise HTTPException(422, "Choose a readable, unprotected PDF.")
    except (fitz.FileDataError, ValueError, RuntimeError) as exc:
        raise HTTPException(422, "Cannot read this PDF.") from exc


def enqueue(ws: Workspace, doc, tasks: BackgroundTasks):
    run = str(uuid4())
    claimed = ws.db.rpc("pm_claim_index", {"p_doc": doc["id"], "p_run": run}).execute().data
    if not claimed:
        raise HTTPException(409, "Indexing is active or already complete. Refresh Documents.")
    tasks.add_task(run_index, ws.owner, ws.authorization, doc["id"], run)
    return UploadResponse(project_id=doc["project_id"], document_id=doc["id"], status="pending")


@router.post("/upload", status_code=202)
def upload_pdf(ws: WorkspaceDep, tasks: BackgroundTasks, project_id: str = Form(...), file: UploadFile = File(...)):
    if file.content_type != "application/pdf":
        raise HTTPException(415, "Only PDF files are allowed.")
    ws.require_project(project_id)
    content = file.file.read(MAX_FILE_SIZE + 1)
    validate_pdf(content)
    filename = (file.filename or "document.pdf").replace("\\", "/").split("/")[-1][:240]
    doc = reserve_document(ws, checked_id(project_id), filename, content)
    return enqueue(ws, doc, tasks)


@router.get("/projects/{project_id}/documents")
def list_documents(ws: WorkspaceDep, project_id: str):
    ws.require_project(project_id)
    return {"documents": documents(ws, project_id)}


@router.get("/documents/{document_id}/file")
def original(ws: WorkspaceDep, document_id: str):
    doc = get_document(ws, document_id)
    return Response(read_original(ws, doc), media_type="application/pdf", headers={
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "attachment; filename*=UTF-8''" + quote(doc["filename"], safe=""),
    })


@router.post("/documents/{document_id}/retry", status_code=202)
def retry_document(ws: WorkspaceDep, document_id: str, tasks: BackgroundTasks):
    doc = get_document(ws, document_id)
    if doc["status"] == "ready":
        raise HTTPException(409, "Document already indexed.")
    return enqueue(ws, doc, tasks)


@router.delete("/documents/{document_id}")
def remove_document(ws: WorkspaceDep, document_id: str):
    delete_document(ws, get_document(ws, document_id))
    return {"deleted": document_id}
