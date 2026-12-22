from app.db.supabase_client import WorkspaceDep
from fastapi import APIRouter

from app.services.message_service import (
    get_chat_messages
)

router = APIRouter()


@router.get("/messages/{chat_id}")
def fetch_chat_messages(ws: WorkspaceDep, chat_id: str):
    ws.require_chat(chat_id)

    messages = get_chat_messages(ws, chat_id)

    return {
        "messages": messages
    }
