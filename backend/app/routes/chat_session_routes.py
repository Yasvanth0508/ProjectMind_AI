from app.db.supabase_client import WorkspaceDep
from fastapi import APIRouter, HTTPException

from app.models.chat_session_model import (
    CreateChatRequest,
    UpdateChatTitleRequest
)

from app.services.chat_session_service import (
    create_chat,
    get_project_chats,
    update_chat_title
)

router = APIRouter()


@router.post("/chats")
def create_new_chat(ws: WorkspaceDep, request: CreateChatRequest):
    ws.require_project(request.project_id)

    created_chat = create_chat(
        ws,
        project_id=request.project_id,
        title=request.title
    )

    return {
        "message": "Chat created successfully",
        "chat": created_chat
    }


@router.patch("/chats")
def rename_chat(ws: WorkspaceDep, request: UpdateChatTitleRequest):
    ws.require_chat(request.chat_id)

    updated_chat = update_chat_title(
        ws,
        chat_id=request.chat_id,
        title=request.title
    )

    if not updated_chat:
        raise HTTPException(404, "Chat not found.")
    return {
        "message": "Chat title updated successfully",
        "chat": updated_chat
    }


@router.get("/chats/{project_id}")
def fetch_project_chats(ws: WorkspaceDep, project_id: str):
    ws.require_project(project_id)

    chats = get_project_chats(ws, project_id)

    return {
        "chats": chats
    }


@router.delete("/chats/{chat_id}")
def remove_chat(ws: WorkspaceDep, chat_id: str):
    ws.require_chat(chat_id)
    if not ws.db.table("pm_chats").delete().eq("id", chat_id).execute().data:
        raise HTTPException(404, "Chat not found.")
    return {"deleted": chat_id}
