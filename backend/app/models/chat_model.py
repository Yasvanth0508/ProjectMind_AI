from typing import Literal
from uuid import UUID, uuid4
from pydantic import BaseModel, Field, ConfigDict


class ChatRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    mode: Literal["ask", "summary", "study"] = "ask"
    question: str = Field(min_length=1, max_length=4000)
    project_id: str
    chat_id: str
    turn_id: UUID = Field(default_factory=uuid4)
