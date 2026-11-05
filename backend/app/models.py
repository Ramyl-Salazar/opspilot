from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

RequestStatus = Literal["Needs review", "Ready to route", "In progress", "Resolved"]
RequestPriority = Literal["Urgent", "High", "Normal"]
Trimmed = StringConstraints(strip_whitespace=True)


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
    reviewedAt: str | None
    summary: str
    documentExcerpt: str
    suggestedOwner: str
    suggestedCategory: str
    corrected: bool
    matchedSignals: list[str]
    rationale: str
    classifier: str
    fields: list[ExtractedField]


class ReviewRequest(BaseModel):
    status: RequestStatus


class CorrectRequest(BaseModel):
    category: str = Field(min_length=2, max_length=60)


class CreateRequest(BaseModel):
    title: Annotated[str, Trimmed, Field(min_length=4, max_length=140)]
    requester: Annotated[str, Trimmed, Field(min_length=2, max_length=100)]
    source: Literal["Form", "Email", "Upload"]
    content: Annotated[str, Trimmed, Field(min_length=12, max_length=5000)]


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


class RoutingRule(BaseModel):
    category: str
    owner: str
    signals: list[str]
