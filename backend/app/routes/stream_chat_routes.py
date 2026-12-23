from app.services.metrics import Run, elapsed
from fastapi import BackgroundTasks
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
def stream_chat(ws: WorkspaceDep, request: ChatRequest, tasks: BackgroundTasks):
    run = Run(request)
    try:
        chunks, history, empty_message = prepare_turn(ws, request, run.metrics)
        run.retrieved(chunks)
    except Exception:
        run.persist(ws.authorization)
        raise
    # Start generation before committing a successful HTTP status.
    try:
        stream = iter(stream_rag_response(request.question, chunks, history, empty_message, mode=request.mode))
        first = next(stream)
        run.metrics['first_ms'] = elapsed(run.started)
    except Exception as exc:
        run.persist(ws.authorization)
        raise HTTPException(503, "Answer generation unavailable. Please retry.") from exc

    def event(kind, **payload):
        return json.dumps({"type": kind, **payload}) + "\n"

    tasks.add_task(run.persist, ws.authorization)

    def generate():
        run.record['outcome'] = 'interrupted'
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
            run.record['outcome'] = 'failed'
            saved = save_turn(ws, request, "".join(parts), chunks)
            run.complete(saved)
        except HTTPException as exc:
            yield event("error", message=exc.detail)
            return
        yield event("sources", sources=saved["sources"])
        yield event("complete", id=saved["id"], content=saved["content"])

    return StreamingResponse(generate(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})
