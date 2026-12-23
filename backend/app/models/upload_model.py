from typing import Literal
from pydantic import BaseModel


class UploadResponse(BaseModel):
    project_id: str
    document_id: str
    status: Literal["pending"]

    filename: str | None = None
    byte_size: int | None = None
