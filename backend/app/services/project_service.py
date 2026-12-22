from app.db.supabase_client import Workspace


def create_project(ws: Workspace, project_id, project_name, description):

    response = ws.db.table("pm_projects").insert({
        "id": project_id,
        "owner_id": ws.owner,
        "name": project_name,
        "description": description
    }).execute()

    return response.data


def get_all_projects(ws: Workspace):

    response = ws.db.table("pm_projects") \
        .select("*,pm_chats(id,title,created_at)").eq("owner_id", ws.owner) \
        .order("created_at", desc=True) \
        .execute()

    return response.data


def edit_project(ws: Workspace, project_id, details):
    return (ws.db.table("pm_projects").update(details)
            .eq("id", project_id).eq("owner_id", ws.owner).execute().data)


def delete_project(ws: Workspace, project_id):
    return (ws.db.table("pm_projects").delete()
            .eq("id", project_id).eq("owner_id", ws.owner).execute().data)
