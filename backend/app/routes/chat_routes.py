from app.services.metrics import Run
from fastapi import BackgroundTasks
from fastapi import APIRouter
from app.db.supabase_client import WorkspaceDep
from app.models.chat_model import ChatRequest
from app.services.llm_service import generate_rag_response
from app.services.message_service import save_turn
from app.services.retrieval_service import prepare_turn

router = APIRouter()


@router.post("/chat")
def chat(ws: WorkspaceDep, request: ChatRequest, tasks: BackgroundTasks):
    run = Run(request)
    try:
        chunks, history, empty_message = prepare_turn(ws, request, run.metrics)
        run.retrieved(chunks)
        answer = generate_rag_response(request.question, chunks, history, empty_message, mode=request.mode)
        saved = save_turn(ws, request, answer, chunks)
        run.complete(saved)
    except Exception:
        run.persist(ws.authorization)
        raise
    tasks.add_task(run.persist, ws.authorization)
    return {"question": request.question, "answer": saved["content"],
            "retrieved_chunks": chunks, "sources": saved["sources"]}
