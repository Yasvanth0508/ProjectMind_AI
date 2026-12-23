import json
from itertools import chain
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from app.db.supabase_client import WorkspaceDep
from app.models.chat_model import ChatRequest
from app.services.retrieval_service import prepare_turn
from app.services.message_service import save_turn
from app.services.streaming_llm_service import stream_rag_response

router = APIRouter()


@router.post("/stream-chat")
def stream_chat(ws: WorkspaceDep, request: ChatRequest):
    chunks, history, empty_message = prepare_turn(ws, request)
    # Start generation before committing a successful HTTP status.
    try:
        stream = iter(stream_rag_response(request.question, chunks, history, empty_message, mode=request.mode))
        first = next(stream)
    except Exception as exc:
        raise HTTPException(503, "Answer generation unavailable. Please retry.") from exc

    def event(kind, **payload):
        return json.dumps({"type": kind, **payload}) + "\n"

    def generate():
        parts = []
        try:
            for text in chain([first], stream):
                parts.append(text)
                yield event("text", text=text)
        except Exception:
            try:
                save_turn(ws, request, "".join(parts), [], "interrupted")
            except HTTPException:
                pass
            yield event("error", message="Reply interrupted. Retry this turn.")
            return
        try:
            saved = save_turn(ws, request, "".join(parts), chunks)
        except HTTPException as exc:
            yield event("error", message=exc.detail)
            return
        yield event("sources", sources=saved["sources"])
        yield event("complete", id=saved["id"], content=saved["content"])

    return StreamingResponse(generate(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})
