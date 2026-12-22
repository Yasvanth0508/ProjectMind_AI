from fastapi.responses import JSONResponse
from postgrest.exceptions import APIError
from fastapi import Depends, FastAPI
from app.auth import current_user
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routes.project_routes import router as project_router
from app.routes.test_routes import router as test_router
from app.routes.upload_routes import router as upload_router
from app.routes.chat_routes import router as chat_router
from app.routes.chat_session_routes import router as chat_session_router
from app.routes.message_routes import router as message_router
from app.routes.stream_chat_routes import (
    router as stream_chat_router
)

app = FastAPI()

# CORS Configuration
app.add_middleware(
    CORSMiddleware,

    allow_origins=settings.cors_origins,

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"],
)


app.include_router(test_router)


@app.get("/me")
def profile(user=Depends(current_user)):
    return {"id": user.id, "email": user.email}


for router in (
    upload_router, chat_router, project_router, chat_session_router,
    message_router, stream_chat_router,
):
    app.include_router(router, dependencies=[Depends(current_user)])


@app.exception_handler(APIError)
async def database_error(request, exc: APIError):
    if exc.code in {"PGRST205", "PGRST204", "PGRST202", "PGRST200", "42P01"}:
        detail = "Supabase workspace setup is incomplete. Apply the ProjectMind migrations, then retry."
    else:
        detail = "Database request failed. Check Supabase access and retry."
    return JSONResponse(status_code=503, content={"detail": detail})
