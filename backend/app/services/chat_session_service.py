import uuid

from app.db.supabase_client import Workspace


def create_chat(ws: Workspace, project_id, title):

    chat_id = str(uuid.uuid4())

    response = ws.db.table("pm_chats").insert({
        "id": chat_id,
        "project_id": project_id,
        "title": title
    }).execute()

    return response.data


def update_chat_title(ws: Workspace, chat_id, title):

    response = ws.db.table("pm_chats") \
        .update({"title": title}) \
        .eq("id", chat_id) \
        .execute()

    return response.data


def get_project_chats(ws: Workspace, project_id):

    response = ws.db.table("pm_chats") \
        .select("*") \
        .eq("project_id", project_id) \
        .order("created_at", desc=True) \
        .execute()

    return response.data
