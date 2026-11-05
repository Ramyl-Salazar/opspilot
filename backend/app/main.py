import json
import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .auth import demo_user, get_token_user, hash_client, issue_demo_token
from .classification import GENERAL_CATEGORY, GENERAL_OWNER, OWNER_BY_CATEGORY, RULES, classify_request
from .models import ActivityEvent, AuthResponse, CorrectRequest, CreateRequest, CurrentUser, OpsRequest, ReviewRequest, RoutingRule
from .repository import (
    InvalidTransitionError,
    WorkspaceLimitError,
    check_database,
    correct_request,
    create_demo_workspace,
    create_request,
    get_session,
    initialize_repository,
    list_activity,
    list_requests,
    review_request,
    workspace_exists,
)

logger = logging.getLogger("opspilot")
EVALUATION_PATH = Path(__file__).resolve().parent / "evaluation_results.json"


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    initialize_repository()
    yield


app = FastAPI(title="OpsPilot API", version="1.1.0", description="Organization-scoped, human-reviewed request routing API.", lifespan=lifespan, docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_methods=["GET", "POST"], allow_headers=["Content-Type", "Authorization"])

SessionDependency = Annotated[Session, Depends(get_session)]


def get_current_user(user: Annotated[CurrentUser, Depends(get_token_user)], session: SessionDependency) -> CurrentUser:
    # Sandboxes are purged after a day, so a saved token can outlive its workspace.
    if not workspace_exists(session, user.organizationId):
        raise HTTPException(status_code=401, detail="Workspace expired", headers={"WWW-Authenticate": "Bearer"})
    return user


UserDependency = Annotated[CurrentUser, Depends(get_current_user)]


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/health")
def api_health(response: Response) -> dict[str, str]:
    try:
        check_database()
    except SQLAlchemyError:
        logger.exception("Database health check failed")
        response.status_code = 503
        return {"status": "degraded", "database": "unavailable"}
    return {"status": "ok", "database": "ok"}


@app.post("/api/auth/demo", response_model=AuthResponse)
def demo_session(request: Request, session: SessionDependency) -> AuthResponse:
    limit = int(os.getenv("OPSPILOT_DEMO_SESSIONS_PER_HOUR", "20"))
    organization_id = create_demo_workspace(session, hash_client(_client_ip(request)), limit)
    if organization_id is None:
        raise HTTPException(status_code=429, detail="Too many demo workspaces from this network. Try again later.")
    return AuthResponse(token=issue_demo_token(organization_id), user=demo_user(organization_id))


@app.get("/api/requests", response_model=list[OpsRequest])
def requests_index(session: SessionDependency, user: UserDependency) -> list[OpsRequest]:
    return list_requests(session, user.organizationId)


@app.post("/api/requests", response_model=OpsRequest, status_code=201)
def requests_create(request: CreateRequest, session: SessionDependency, user: UserDependency) -> OpsRequest:
    try:
        return create_request(session, user.organizationId, user.name, request, classify_request(request))
    except WorkspaceLimitError as error:
        raise HTTPException(status_code=429, detail="This demo workspace is full. Start a fresh one to continue.") from error


@app.post("/api/requests/{request_id}/review", response_model=OpsRequest)
def requests_review(request_id: str, review: ReviewRequest, session: SessionDependency, user: UserDependency) -> OpsRequest:
    try:
        updated = review_request(session, user.organizationId, user.name, request_id, review.status)
    except InvalidTransitionError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    if updated is None:
        raise HTTPException(status_code=404, detail="Request not found")
    return updated


@app.post("/api/requests/{request_id}/correct", response_model=OpsRequest)
def requests_correct(request_id: str, correction: CorrectRequest, session: SessionDependency, user: UserDependency) -> OpsRequest:
    if correction.category not in OWNER_BY_CATEGORY:
        raise HTTPException(status_code=422, detail="Unknown category")
    try:
        updated = correct_request(session, user.organizationId, user.name, request_id, correction.category)
    except InvalidTransitionError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    if updated is None:
        raise HTTPException(status_code=404, detail="Request not found")
    return updated


@app.get("/api/activity", response_model=list[ActivityEvent])
def activity_index(session: SessionDependency, user: UserDependency) -> list[ActivityEvent]:
    return list_activity(session, user.organizationId)


@app.get("/api/rules", response_model=list[RoutingRule])
def rules_index() -> list[RoutingRule]:
    rules = [RoutingRule(category=rule.category, owner=rule.owner, signals=list(rule.signals)) for rule in RULES]
    return [*rules, RoutingRule(category=GENERAL_CATEGORY, owner=GENERAL_OWNER, signals=[])]


@app.get("/api/evaluation")
def evaluation() -> dict[str, Any]:
    return json.loads(EVALUATION_PATH.read_text(encoding="utf-8"))
