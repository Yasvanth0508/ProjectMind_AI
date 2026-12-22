from pydantic import BaseModel, Field, ConfigDict


class ChatTitle(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=120)


class CreateChatRequest(ChatTitle):
    project_id: str


class UpdateChatTitleRequest(ChatTitle):
    chat_id: str


class ChatResponse(ChatTitle):
    id: str
    project_id: str