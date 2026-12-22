import re
from fastapi import HTTPException
from app.db.supabase_client import Workspace


FIELDS = ("id,chat_id,role,content,status,turn_id,created_at,"
          "pm_message_sources(citation,chunk_id,pm_document_chunks("
          "content,page_number,pm_documents(id,filename,byte_size)))")


def format_message(row):
    passages = {}
    links = row.pop("pm_message_sources", [])
    for link in sorted(links, key=lambda item: item["citation"] or 0):
        chunk = link.get("pm_document_chunks") or {}
        doc = chunk.get("pm_documents")
        if doc and doc.get("byte_size") and chunk.get("page_number"):
            excerpt = (chunk.get("content") or "").strip()
            key = " ".join(excerpt.casefold().split()) or link["chunk_id"]
            if key in passages:
                existing = passages[key]
                if link["citation"] != existing["citation"]:
                    aliases = existing.setdefault("aliases", [])
                    if link["citation"] not in aliases:
                        aliases.append(link["citation"])
                continue
            passages[key] = {
                "excerpt": excerpt,
                "document_id": doc["id"], "filename": doc["filename"],
                "page": chunk["page_number"], "chunk_id": link["chunk_id"],
                "citation": link["citation"],
            }
    return {**row, "sources": list(passages.values())}


def get_chat_messages(ws: Workspace, chat_id):
    rows = (ws.db.table("pm_messages").select(FIELDS).eq("chat_id", chat_id)
            .order("created_at").execute().data)
    return [format_message(row) for row in rows]


def save_turn(ws, request, answer, chunks, status="complete"):
    groups = re.findall(r"\[(\d{1,4}(?:\s*,\s*\d{1,4})*)\]", answer)
    cited = {int(n) for group in groups for n in group.split(",")}
    links = [{"citation": i, "chunk_id": row["id"]}
             for i, row in enumerate(chunks, 1) if i in cited]
    try:
        saved_id = ws.db.rpc("pm_save_turn", {
            "p_chat": request.chat_id, "p_turn": str(request.turn_id),
            "p_question": request.question, "p_answer": answer,
            "p_sources": links, "p_status": status,
        }).execute().data
        rows = (ws.db.table("pm_messages").select(FIELDS).eq("id", saved_id)
                .eq("chat_id", request.chat_id).execute().data)
        return format_message(rows[0])
    except Exception as exc:
        raise HTTPException(503, "Could not confirm the saved reply. Retry this turn.") from exc
