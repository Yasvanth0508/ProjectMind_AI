from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, Request
from postgrest import SyncPostgrestClient
from supabase import create_client

from app.config import settings

# Authentication only. All database reads and writes use a per-request client.
supabase = create_client(settings.supabase_url, settings.supabase_key)


def checked_id(value: str) -> str:
    try:
        return str(UUID(value))
    except ValueError as exc:
        raise HTTPException(422, "Invalid workspace identifier.") from exc


@dataclass
class Workspace:
    db: SyncPostgrestClient
    owner: str
    authorization: str

    def require_project(self, project_id: str):
        rows = (
            self.db.table("pm_projects").select("id")
            .eq("id", checked_id(project_id)).eq("owner_id", self.owner).execute().data
        )
        if not rows:
            raise HTTPException(404, "Project not found.")

    def require_chat(self, chat_id: str, project_id: str | None = None):
        query = self.db.table("pm_chats").select("project_id").eq("id", checked_id(chat_id))
        if project_id is not None:
            query = query.eq("project_id", checked_id(project_id))
        rows = query.execute().data
        if not rows:
            raise HTTPException(404, "Chat not found.")
        self.require_project(rows[0]["project_id"])


def workspace(request: Request):
    # Protected routers run current_user before endpoint dependencies.
    headers = {"apikey": settings.supabase_key, "Authorization": request.state.authorization}
    with SyncPostgrestClient(settings.supabase_url.rstrip("/") + "/rest/v1", headers=headers) as client:
        yield Workspace(client, str(request.state.user.id), request.state.authorization)


WorkspaceDep = Annotated[Workspace, Depends(workspace)]
