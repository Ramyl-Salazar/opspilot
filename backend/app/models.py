from typing import Literal

from pydantic import BaseModel, Field

RequestStatus = Literal["Needs review", "Ready to route", "In progress", "Resolved"]
RequestPriority = Literal["Urgent", "High", "Normal"]


class ExtractedField(BaseModel):
    label: str
    value: str


class OpsRequest(BaseModel):
    id: str
    title: str
    requester: str
    requesterInitials: str
    source: Literal["Form", "Email", "Upload"]
    category: str
    priority: RequestPriority
    status: RequestStatus
    confidence: int = Field(ge=0, le=100)
    receivedAt: str
    summary: str
    documentExcerpt: str
    suggestedOwner: str
    fields: list[ExtractedField]


class ReviewRequest(BaseModel):
    status: RequestStatus


class CreateRequest(BaseModel):
    title: str = Field(min_length=4, max_length=140)
    requester: str = Field(min_length=2, max_length=100)
    source: Literal["Form", "Email", "Upload"]
    content: str = Field(min_length=12, max_length=5000)


class CurrentUser(BaseModel):
    id: str
    organizationId: str
    name: str
    role: str


class AuthResponse(BaseModel):
    token: str
    user: CurrentUser


class ActivityEvent(BaseModel):
    id: str
    requestId: str
    actor: str
    action: str
    detail: str
    createdAt: str
