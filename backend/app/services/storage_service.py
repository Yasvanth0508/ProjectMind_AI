import hashlib
import json
import logging
from postgrest import SyncPostgrestClient
from app.services.chunk_service import page_chunks
from app.services.embedding_service import MODEL, embed_batch
from uuid import uuid4

import httpx
from fastapi import HTTPException
from postgrest.exceptions import APIError

from app.config import settings
from app.db.supabase_client import Workspace, checked_id


FIELDS = "id,project_id,filename,byte_size,status,created_at,total_chunks,stored_chunks,index_error,lease_until"


def documents(ws: Workspace, project_id):
    return (ws.db.table("pm_documents").select(FIELDS).eq("project_id", project_id)
            .order("created_at", desc=True).range(0, 999).execute().data)


def get_document(ws: Workspace, document_id):
    rows = (ws.db.table("pm_documents").select(FIELDS + ",file_hash,index_manifest")
            .eq("id", checked_id(document_id)).execute().data)
    if not rows:
        raise HTTPException(404, "Document not found.")
    ws.require_project(rows[0]["project_id"])
    return rows[0]


def storage_request(ws: Workspace, doc, method, content=None):
    key = f"{ws.owner}/{doc['project_id']}/{doc['id']}.pdf"
    url = settings.supabase_url.rstrip("/") + "/storage/v1/object/"
    headers = {"apikey": settings.supabase_key, "Authorization": ws.authorization}
    options = {}
    if method == "DELETE":
        url += "pm-private"
        options["json"] = {"prefixes": [key]}
    else:
        url += ("authenticated/" if method == "GET" else "") + "pm-private/" + key
    if method == "POST":
        headers["Content-Type"] = "application/pdf"
        options["content"] = content
    try:
        response = httpx.request(method, url, headers=headers, timeout=60, **options)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise HTTPException(503, "Private file storage unavailable. Please retry.") from exc
    return response.content


def reserve_document(ws, project_id, filename, content):
    row = {"id": str(uuid4()), "project_id": project_id, "filename": filename,
           "file_hash": hashlib.sha256(content).hexdigest(), "byte_size": len(content)}
    try:
        doc = ws.db.table("pm_documents").insert(row).execute().data[0]
    except APIError as exc:
        if exc.code == "23505":
            raise HTTPException(409, "This source is already in this project. Open Documents to manage it.") from exc
        raise HTTPException(503, "Could not register document.") from exc
    try:
        storage_request(ws, doc, "POST", content)
    except HTTPException:
        # A timeout can occur after storage accepts the file. Keep the row for cleanup.
        mark_failed(ws, doc["id"])
        raise
    return doc


def read_original(ws, doc):
    if not doc.get("byte_size"):
        raise HTTPException(404, "No original PDF was stored for this index.")
    content = storage_request(ws, doc, "GET")
    if hashlib.sha256(content).hexdigest() != doc["file_hash"]:
        raise HTTPException(502, "Stored PDF does not match the indexed document.")
    return content


def mark_failed(ws, document_id):
    (ws.db.table("pm_documents").update({"status": "failed"})
     .eq("id", document_id).eq("status", "pending").execute())


BATCH_SIZE = 8


def process_batches(ws, doc, run, content):
    chunks = page_chunks(content)
    manifest = hashlib.sha256(json.dumps([MODEL, chunks]).encode()).hexdigest()
    offset = doc["stored_chunks"] if doc["index_manifest"] == manifest else 0

    def save(batch):
        saved = ws.db.rpc("pm_save_batch", {
            "p_doc": doc["id"], "p_run": run, "p_manifest": manifest,
            "p_total": len(chunks), "p_start": offset, "p_batch": batch,
        }).execute().data
        if saved != offset + len(batch):
            raise RuntimeError("Batch was not confirmed")
        return saved

    save([])  # Persist total before the first provider call.
    while offset < len(chunks):
        batch = chunks[offset:offset + BATCH_SIZE]
        vectors = embed_batch([chunk["content"] for chunk in batch])
        offset = save([{**chunk, "embedding": vector}
                       for chunk, vector in zip(batch, vectors, strict=True)])


def run_index(owner, authorization, document_id, run):
    # The request client may already be closed. Never persist the session token.
    headers = {"apikey": settings.supabase_key, "Authorization": authorization}
    with SyncPostgrestClient(settings.supabase_url.rstrip("/") + "/rest/v1", headers=headers) as client:
        ws = Workspace(client, owner, authorization)
        try:
            doc = get_document(ws, document_id)
            process_batches(ws, doc, run, read_original(ws, doc))
            return
        except Exception as exc:
            reason = "Indexing interrupted. Retry from Documents."
            if isinstance(exc, ValueError) and str(exc).endswith("searchable text PDF."):
                reason = str(exc)
        try:
            (client.table("pm_documents").update({
                "status": "failed", "index_error": reason, "lease_until": None, "index_run": None,
            }).eq("id", document_id).eq("index_run", run).execute())
        except Exception:
            logging.warning("Could not persist index failure; retry after lease expiry.")


def delete_document(ws, doc):
    if doc.get("byte_size"):
        storage_request(ws, doc, "DELETE")
    if not ws.db.table("pm_documents").delete().eq("id", doc["id"]).execute().data:
        raise HTTPException(404, "Document not found.")
