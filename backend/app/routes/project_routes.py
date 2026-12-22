from app.db.supabase_client import WorkspaceDep
from app.services.storage_service import documents, delete_document
from fastapi import APIRouter, HTTPException

from app.models.project_model import (
    CreateProjectRequest,
    ProjectDetails
)

from app.services.project_service import (
    create_project,
    get_all_projects, edit_project, delete_project
)

router = APIRouter()


@router.post("/projects")
def create_new_project(ws: WorkspaceDep, request: CreateProjectRequest):

    created_project = create_project(
        ws,
        project_id=str(request.id),
        description=request.description,
        project_name=request.name
    )

    return {
        "message": "Project created successfully",
        "project": created_project
    }


@router.get("/projects")
def fetch_projects(ws: WorkspaceDep):

    projects = get_all_projects(ws)

    return {
        "projects": projects
    }


@router.patch("/projects/{project_id}")
def edit_workspace(ws: WorkspaceDep, project_id: str, details: ProjectDetails):
    ws.require_project(project_id)
    result = edit_project(ws, project_id, details.model_dump())
    if not result:
        raise HTTPException(404, "Project not found.")
    return {"project": result}


@router.delete("/projects/{project_id}")
def remove_workspace(ws: WorkspaceDep, project_id: str):
    ws.require_project(project_id)
    while batch := documents(ws, project_id):
        for doc in batch:
            delete_document(ws, doc)
    if not delete_project(ws, project_id):
        raise HTTPException(404, "Project not found.")
    return {"deleted": project_id}
