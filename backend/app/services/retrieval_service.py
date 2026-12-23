import re
from fastapi import HTTPException

from app.config import settings
from app.db.supabase_client import Workspace
from app.models.chat_model import ChatRequest
from app.services.embedding_service import generate_embedding
from app.services.memory_service import get_recent_chat_history

MAX_SOURCES = 6
MAX_CONTEXT_CHARS = 7000
# Scores are ranked relative to the best match: this embedding model puts unrelated text near 0.5
# and relevant text roughly 0.6-0.85, so a single fixed cutoff rejects valid answers.
RELATIVE_WINDOW = 0.1
KEYWORD_WEIGHT = 0.08
FOLLOW_UP = re.compile(
    r"\b(it|its|they|their|this|these|those|that|them|he|she|his|her)\b"
    r"|^(and |what about |how about |why\??$|tell me more|explain in more detail|more detail|elaborate|continue|go on)",
    re.I,
)
OVERVIEW = re.compile(
    r"\b(summar\w*|overview|key points|main points|outline|tl;?dr|what (is|are) (this|these|the) (document|pdf|file)s?"
    r"( about)?|what does (this|the) (document|pdf|file) (say|cover|contain)|describe (this|the) (document|pdf|file))\b",
    re.I,
)
STOPWORDS = set("""a an and are as at be but by can do does for from has have how i in is it me my of on or
please show tell that the their them there these they this to was what when where which who why will with
you your about give list find explain""".split())
NO_DOCUMENTS = "This project has no fully indexed sources yet. Add a source or wait for indexing to finish in Documents, then ask again."


def search_text(question, history):
    if len(question) < 180 and FOLLOW_UP.search(question):
        for message in reversed(history):
            if message["role"] == "user" and message["content"] != question:
                return f"{message['content'][:400]}\nFollow-up: {question}"
    return question


def keywords(text):
    return {word for word in re.findall(r"[\w'-]{3,}", text.casefold()) if word not in STOPWORDS}


def select_evidence(rows, floor, query=""):
    terms = keywords(query)
    scored = []
    for row in rows:
        similarity = row.get("similarity")
        if similarity is None or not -1 <= similarity <= 1.00001:
            continue
        overlap = len(terms & keywords(row["content"])) / len(terms) if terms else 0
        scored.append((similarity + KEYWORD_WEIGHT * overlap, row))
    if not scored:
        return []
    scored.sort(key=lambda item: item[0], reverse=True)
    cutoff = max(floor, scored[0][0] - RELATIVE_WINDOW)
    return dedupe(row for score, row in scored if score >= cutoff)


def dedupe(rows):
    seen = set()
    results = []
    remaining = MAX_CONTEXT_CHARS
    for row in rows:
        content = row["content"].strip()
        key = " ".join(content.casefold().split())
        if not key or key in seen:
            continue
        seen.add(key)
        results.append({**row, "content": content[:remaining]})
        remaining -= len(results[-1]["content"])
        if len(results) == MAX_SOURCES or remaining < 150:
            break
    return results


def overview_chunks(ws: Workspace, project_id):
    rows = (ws.db.table("pm_document_chunks")
            .select("id,content,page_number,chunk_index,pm_documents!inner(id,filename,project_id,status)")
            .eq("pm_documents.project_id", project_id)
            .eq("pm_documents.status", "ready")
            .lt("chunk_index", 3)
            .order("chunk_index")
            .limit(12).execute().data)
    return dedupe({
        "id": row["id"], "content": row["content"], "similarity": None,
        "metadata": {"filename": row["pm_documents"]["filename"], "document_id": row["pm_documents"]["id"],
                     "page": row["page_number"]},
    } for row in rows)


def has_ready_documents(ws: Workspace, project_id):
    return bool(ws.db.table("pm_documents").select("id").eq("project_id", project_id)
                .eq("status", "ready").limit(1).execute().data)


def prepare_turn(ws: Workspace, request: ChatRequest):
    """Return (evidence, history, message used when evidence is empty)."""
    ws.require_chat(request.chat_id, request.project_id)
    try:
        history = get_recent_chat_history(ws, request.chat_id)
    except Exception as exc:
        raise HTTPException(503, "Chat history unavailable. Please retry.") from exc
    query = search_text(request.question, history)
    vector = generate_embedding(query)
    if not vector:
        raise HTTPException(503, "Question embedding unavailable. Please retry.")
    try:
        rows = ws.db.rpc("pm_match_documents", {
            "query_embedding": vector,
            "match_count": 30,
            "filter_project_id": request.project_id,
        }).execute().data
        if not rows:
            if not has_ready_documents(ws, request.project_id):
                return [], history, NO_DOCUMENTS
            return [], history, None
        evidence = select_evidence(rows, settings.rag_min_similarity, query)
        if OVERVIEW.search(request.question):
            try:
                evidence = dedupe([*overview_chunks(ws, request.project_id), *evidence])
            except Exception:
                pass  # Fall back to similarity results rather than failing the turn.
        return evidence, history, None
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(503, "Document search unavailable. Please retry.") from exc
