import json
import os
import uuid
from collections.abc import Generator
from datetime import UTC, datetime, timedelta

from sqlalchemy import DateTime, Integer, String, Text, create_engine, delete, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker
from sqlalchemy.pool import NullPool, StaticPool

from .auth import DEMO_USER_NAME
from .classification import OWNER_BY_CATEGORY, ClassificationResult
from .models import ActivityEvent, CreateRequest, OpsRequest, RequestStatus
from .seed import classification_for, initials_for, seed_requests

SYSTEM_ACTOR = "OpsPilot rules"
FIRST_REQUEST_NUMBER = 1044
WORKSPACE_RETENTION = timedelta(hours=24)
MAX_REQUESTS_PER_WORKSPACE = 200

# The lifecycle a reviewer can actually move through. Anything else is a conflict.
ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "Needs review": {"Ready to route"},
    "Ready to route": {"In progress", "Needs review"},
    "In progress": {"Resolved", "Ready to route"},
    "Resolved": {"Needs review"},
}


def _engine_config(url: str) -> tuple[str, dict[str, object]]:
    if url.startswith("sqlite"):
        kwargs: dict[str, object] = {"connect_args": {"check_same_thread": False}, "pool_pre_ping": True}
        if url == "sqlite:///:memory:":
            kwargs["poolclass"] = StaticPool
        return url, kwargs
    # Serverless instances come and go, so the external pooler owns connections.
    # Transaction-mode poolers cannot share prepared statements.
    normalized = url.replace("postgres://", "postgresql://", 1).replace("postgresql://", "postgresql+psycopg://", 1)
    return normalized, {"poolclass": NullPool, "connect_args": {"prepare_threshold": None}}


DATABASE_URL, _engine_kwargs = _engine_config(os.getenv("DATABASE_URL", "sqlite:///./opspilot.db"))
engine = create_engine(DATABASE_URL, **_engine_kwargs)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class WorkspaceRecord(Base):
    __tablename__ = "demo_workspaces"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    client_hash: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class RequestRecord(Base):
    __tablename__ = "requests"

    organization_id: Mapped[str] = mapped_column(String(80), primary_key=True)
    id: Mapped[str] = mapped_column(String(20), primary_key=True)
    title: Mapped[str] = mapped_column(String(140))
    requester: Mapped[str] = mapped_column(String(100))
    requester_initials: Mapped[str] = mapped_column(String(8))
    source: Mapped[str] = mapped_column(String(20))
    category: Mapped[str] = mapped_column(String(60), index=True)
    priority: Mapped[str] = mapped_column(String(20), index=True)
    status: Mapped[str] = mapped_column(String(30), index=True)
    confidence: Mapped[int] = mapped_column(Integer)
    summary: Mapped[str] = mapped_column(Text)
    document_excerpt: Mapped[str] = mapped_column(Text)
    suggested_owner: Mapped[str] = mapped_column(String(100))
    suggested_category: Mapped[str] = mapped_column(String(60))
    matched_signals_json: Mapped[str] = mapped_column(Text)
    rationale: Mapped[str] = mapped_column(Text)
    fields_json: Mapped[str] = mapped_column(Text)
    classifier: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ActivityRecord(Base):
    __tablename__ = "activity_events"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(80), index=True)
    request_id: Mapped[str] = mapped_column(String(20), index=True)
    actor: Mapped[str] = mapped_column(String(100))
    action: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class WorkspaceLimitError(Exception):
    pass


class InvalidTransitionError(Exception):
    pass


def initialize_repository() -> None:
    """SQLite gets a zero-setup schema. Hosted databases are managed by Alembic migrations."""
    if engine.dialect.name == "sqlite":
        Base.metadata.create_all(bind=engine)


def check_database() -> None:
    with SessionLocal() as session:
        session.execute(text("select 1"))


def get_session() -> Generator[Session, None, None]:
    with SessionLocal() as session:
        yield session


def _now() -> datetime:
    return datetime.now(UTC)


def _iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    return (value.replace(tzinfo=UTC) if value.tzinfo is None else value).isoformat()


def _event(organization_id: str, request_id: str, actor: str, action: str, detail: str, created_at: datetime) -> ActivityRecord:
    return ActivityRecord(id=str(uuid.uuid4()), organization_id=organization_id, request_id=request_id, actor=actor, action=action, detail=detail, created_at=created_at)


def _purge_expired(session: Session, now: datetime) -> None:
    cutoff = now - WORKSPACE_RETENTION
    expired = select(WorkspaceRecord.id).where(WorkspaceRecord.created_at < cutoff)
    session.execute(delete(ActivityRecord).where(ActivityRecord.organization_id.in_(expired)))
    session.execute(delete(RequestRecord).where(RequestRecord.organization_id.in_(expired)))
    session.execute(delete(WorkspaceRecord).where(WorkspaceRecord.created_at < cutoff))


def _seed_workspace(session: Session, organization_id: str, now: datetime) -> None:
    for seed in seed_requests(now):
        result = classification_for(seed)
        request_id = f"REQ-{seed.number}"
        received = now - timedelta(minutes=seed.minutes_ago)
        reviewed = now - timedelta(minutes=seed.reviewed_minutes_ago) if seed.reviewed_minutes_ago is not None else None
        category = seed.corrected_category or result.category
        session.add(RequestRecord(
            organization_id=organization_id, id=request_id, title=seed.title, requester=seed.requester, requester_initials=initials_for(seed.requester), source=seed.source,
            category=category, priority=result.priority, status=seed.status, confidence=result.confidence, summary=result.summary, document_excerpt=" ".join(seed.content.split()),
            suggested_owner=OWNER_BY_CATEGORY[category], suggested_category=result.category, matched_signals_json=json.dumps(result.matched_signals, ensure_ascii=False), rationale=result.rationale,
            fields_json=json.dumps([field.model_dump() for field in result.fields], ensure_ascii=False), classifier=result.classifier, created_at=received, reviewed_at=reviewed,
        ))
        session.add(_event(organization_id, request_id, SYSTEM_ACTOR, "Request classified", f"Suggested {result.category} with {result.confidence}% confidence.", received))
        if reviewed is not None:
            if category != result.category:
                session.add(_event(organization_id, request_id, DEMO_USER_NAME, "Suggestion corrected", f"Changed category from {result.category} to {category}.", reviewed))
            session.add(_event(organization_id, request_id, DEMO_USER_NAME, "Review updated", f"Moved to {seed.status}.", reviewed + timedelta(seconds=1)))


def create_demo_workspace(session: Session, client_hash: str, sessions_per_hour: int) -> str | None:
    """Give a visitor a private, freshly seeded workspace. Returns None when rate limited."""
    now = _now()
    _purge_expired(session, now)
    recent = session.scalar(select(func.count()).select_from(WorkspaceRecord).where(WorkspaceRecord.client_hash == client_hash, WorkspaceRecord.created_at > now - timedelta(hours=1))) or 0
    if recent >= sessions_per_hour:
        session.commit()
        return None
    organization_id = f"demo-{uuid.uuid4().hex}"
    session.add(WorkspaceRecord(id=organization_id, client_hash=client_hash, created_at=now))
    _seed_workspace(session, organization_id, now)
    session.commit()
    return organization_id


def workspace_exists(session: Session, organization_id: str) -> bool:
    return session.get(WorkspaceRecord, organization_id) is not None


def _to_model(record: RequestRecord) -> OpsRequest:
    return OpsRequest(
        id=record.id, title=record.title, requester=record.requester, requesterInitials=record.requester_initials, source=record.source, category=record.category, priority=record.priority,
        status=record.status, confidence=record.confidence, receivedAt=_iso(record.created_at) or "", reviewedAt=_iso(record.reviewed_at), summary=record.summary, documentExcerpt=record.document_excerpt,
        suggestedOwner=record.suggested_owner, suggestedCategory=record.suggested_category, corrected=record.category != record.suggested_category, matchedSignals=json.loads(record.matched_signals_json),
        rationale=record.rationale, classifier=record.classifier, fields=json.loads(record.fields_json),
    )


def list_requests(session: Session, organization_id: str) -> list[OpsRequest]:
    records = session.scalars(select(RequestRecord).where(RequestRecord.organization_id == organization_id).order_by(RequestRecord.created_at.desc(), RequestRecord.id.desc())).all()
    return [_to_model(record) for record in records]


def create_request(session: Session, organization_id: str, actor: str, request: CreateRequest, result: ClassificationResult) -> OpsRequest:
    existing = session.scalars(select(RequestRecord.id).where(RequestRecord.organization_id == organization_id)).all()
    if len(existing) >= MAX_REQUESTS_PER_WORKSPACE:
        raise WorkspaceLimitError
    next_number = max((int(identifier.split("-")[-1]) for identifier in existing), default=FIRST_REQUEST_NUMBER - 1) + 1
    status = "Ready to route" if result.auto_ready else "Needs review"
    normalized = " ".join(request.content.split())
    for attempt in range(3):
        now = _now()
        record = RequestRecord(
            organization_id=organization_id, id=f"REQ-{next_number + attempt}", title=request.title, requester=request.requester, requester_initials=initials_for(request.requester), source=request.source,
            category=result.category, priority=result.priority, status=status, confidence=result.confidence, summary=result.summary, document_excerpt=normalized, suggested_owner=result.suggested_owner,
            suggested_category=result.category, matched_signals_json=json.dumps(result.matched_signals, ensure_ascii=False), rationale=result.rationale,
            fields_json=json.dumps([field.model_dump() for field in result.fields], ensure_ascii=False), classifier=result.classifier, created_at=now, reviewed_at=None,
        )
        session.add(record)
        session.add(_event(organization_id, record.id, actor, "Request created", f"{result.classifier} suggested {result.category} with {result.confidence}% confidence.", now))
        try:
            session.commit()
        except IntegrityError:  # Two tabs creating at once can pick the same number.
            session.rollback()
            continue
        return _to_model(record)
    raise WorkspaceLimitError


def _find(session: Session, organization_id: str, request_id: str) -> RequestRecord | None:
    return session.scalar(select(RequestRecord).where(RequestRecord.id == request_id, RequestRecord.organization_id == organization_id))


def review_request(session: Session, organization_id: str, actor: str, request_id: str, status: RequestStatus) -> OpsRequest | None:
    record = _find(session, organization_id, request_id)
    if record is None:
        return None
    previous = record.status
    if previous == status:
        return _to_model(record)
    if status not in ALLOWED_TRANSITIONS[previous]:
        raise InvalidTransitionError(f"A request cannot move from {previous} to {status}.")
    now = _now()
    record.status = status
    record.reviewed_at = record.reviewed_at or now
    session.add(_event(organization_id, request_id, actor, "Review updated", f"Changed status from {previous} to {status}.", now))
    session.commit()
    return _to_model(record)


def correct_request(session: Session, organization_id: str, actor: str, request_id: str, category: str) -> OpsRequest | None:
    record = _find(session, organization_id, request_id)
    if record is None:
        return None
    if record.category == category:
        return _to_model(record)
    if record.status == "Resolved":
        raise InvalidTransitionError("Reopen this request before correcting it.")
    now = _now()
    previous = record.category
    record.category = category
    record.suggested_owner = OWNER_BY_CATEGORY[category]
    record.reviewed_at = record.reviewed_at or now
    session.add(_event(organization_id, request_id, actor, "Suggestion corrected", f"Changed category from {previous} to {category}, routing to {record.suggested_owner}.", now))
    session.commit()
    return _to_model(record)


def list_activity(session: Session, organization_id: str) -> list[ActivityEvent]:
    records = session.scalars(select(ActivityRecord).where(ActivityRecord.organization_id == organization_id).order_by(ActivityRecord.created_at.desc()).limit(100)).all()
    return [ActivityEvent(id=record.id, requestId=record.request_id, actor=record.actor, action=record.action, detail=record.detail, createdAt=_iso(record.created_at) or "") for record in records]
