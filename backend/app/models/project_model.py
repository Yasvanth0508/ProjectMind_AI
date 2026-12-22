from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict


class ProjectDetails(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(max_length=2000)


class CreateProjectRequest(ProjectDetails):
    id: UUID
    description: str = Field(default="", max_length=2000)
