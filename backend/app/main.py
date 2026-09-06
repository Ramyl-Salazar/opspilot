from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .auth import get_current_user, issue_demo_token
from .classification import classify_request
from .models import ActivityEvent, AuthResponse, CreateRequest, CurrentUser, OpsRequest, ReviewRequest
from .repository import create_request, get_session, initialize_repository, list_activity, list_requests, review_request


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    initialize_repository()
    yield


app = FastAPI(title="OpsPilot API", version="1.0.0", description="Organization-scoped, human-reviewed request routing API.", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_credentials=True, allow_methods=["GET", "POST"], allow_headers=["Content-Type", "Authorization"])

SessionDependency = Annotated[Session, Depends(get_session)]
UserDependency = Annotated[CurrentUser, Depends(get_current_user)]


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/demo", response_model=AuthResponse)
def demo_session() -> AuthResponse:
    user = CurrentUser(id="demo-admin", organizationId="acm-student-chapter", name="Rafael Javier", role="Administrator")
    return AuthResponse(token=issue_demo_token(), user=user)


@app.get("/api/requests", response_model=list[OpsRequest])
def requests_index(session: SessionDependency, user: UserDependency) -> list[OpsRequest]:
    return list_requests(session, user.organizationId)


@app.post("/api/requests", response_model=OpsRequest, status_code=201)
def requests_create(request: CreateRequest, session: SessionDependency, user: UserDependency) -> OpsRequest:
    return create_request(session, user.organizationId, user.name, request, classify_request(request))


@app.post("/api/requests/{request_id}/review", response_model=OpsRequest)
def requests_review(request_id: str, review: ReviewRequest, session: SessionDependency, user: UserDependency) -> OpsRequest:
    updated = review_request(session, user.organizationId, user.name, request_id, review)
    if updated is None:
        raise HTTPException(status_code=404, detail="Request not found")
    return updated


@app.get("/api/activity", response_model=list[ActivityEvent])
def activity_index(session: SessionDependency, user: UserDependency) -> list[ActivityEvent]:
    return list_activity(session, user.organizationId)
