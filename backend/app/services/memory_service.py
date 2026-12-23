from app.db.supabase_client import Workspace


def get_recent_chat_history(ws: Workspace, chat_id, limit=6):

    response = ws.db.table("pm_messages") \
        .select("role,content") \
        .eq("chat_id", chat_id).eq("status", "complete") \
        .order("created_at", desc=True) \
        .limit(limit) \
        .execute()

    messages = response.data

    # Reverse to maintain conversation order
    messages.reverse()

    return messages
