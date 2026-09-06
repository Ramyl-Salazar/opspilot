import json
import os
import uuid
from collections.abc import Generator
from datetime import UTC, datetime

from sqlalchemy import DateTime, Integer, String, Text, create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker
from sqlalchemy.pool import StaticPool

from .classification import ClassificationResult
from .models import ActivityEvent, CreateRequest, OpsRequest, ReviewRequest

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./opspilot.db")
engine_kwargs: dict[str, object] = {"pool_pre_ping": True}
if DATABASE_URL.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}
if DATABASE_URL == "sqlite:///:memory:":
    engine_kwargs["poolclass"] = StaticPool

engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class RequestRecord(Base):
    __tablename__ = "requests"

    id: Mapped[str] = mapped_column(String(20), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(80), index=True)
    title: Mapped[str] = mapped_column(String(140))
    requester: Mapped[str] = mapped_column(String(100))
    requester_initials: Mapped[str] = mapped_column(String(8))
    source: Mapped[str] = mapped_column(String(20))
    category: Mapped[str] = mapped_column(String(60), index=True)
    priority: Mapped[str] = mapped_column(String(20), index=True)
    status: Mapped[str] = mapped_column(String(30), index=True)
    confidence: Mapped[int] = mapped_column(Integer)
    received_at: Mapped[str] = mapped_column(String(40))
    summary: Mapped[str] = mapped_column(Text)
    document_excerpt: Mapped[str] = mapped_column(Text)
    suggested_owner: Mapped[str] = mapped_column(String(100))
    fields_json: Mapped[str] = mapped_column(Text)
    classifier: Mapped[str] = mapped_column(String(80), default="seed")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), index=True)


class ActivityRecord(Base):
    __tablename__ = "activity_events"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(80), index=True)
    request_id: Mapped[str] = mapped_column(String(20), index=True)
    actor: Mapped[str] = mapped_column(String(100))
    action: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(UTC), index=True)


SEED_REQUESTS: list[dict[str, object]] = [
    {
        "id": "REQ-1048", "title": "Reimbursement for venue deposit", "requester": "Mara Santos", "requester_initials": "MS", "source": "Upload", "category": "Finance", "priority": "High", "status": "Needs review", "confidence": 76, "received_at": "8 min ago", "summary": "Reimbursement request for a ₱12,500 venue deposit paid for the September student leadership forum.", "document_excerpt": "Attached is the official receipt for the venue reservation. Kindly reimburse the amount to the account on file before September 12.", "suggested_owner": "Finance committee", "fields": [{"label": "Amount", "value": "₱12,500.00"}, {"label": "Due date", "value": "Sep 12, 2026"}, {"label": "Vendor", "value": "The Assembly Hall"}, {"label": "Reference", "value": "OR-88142"}],
    },
    {
        "id": "REQ-1047", "title": "Speaker confirmation for DevWeek", "requester": "Luis Mendoza", "requester_initials": "LM", "source": "Email", "category": "Events", "priority": "Normal", "status": "Ready to route", "confidence": 94, "received_at": "24 min ago", "summary": "Guest speaker confirmed availability and requested the final program, venue map, and technical requirements.", "document_excerpt": "I am happy to confirm my attendance for DevWeek. Please send the final program and let me know which adapters will be available.", "suggested_owner": "Programs team", "fields": [{"label": "Event", "value": "DevWeek 2026"}, {"label": "Response", "value": "Confirmed"}, {"label": "Needs", "value": "Program, map, AV details"}, {"label": "Event date", "value": "Sep 19, 2026"}],
    },
    {
        "id": "REQ-1046", "title": "Member portal access issue", "requester": "Ana Reyes", "requester_initials": "AR", "source": "Form", "category": "IT support", "priority": "Urgent", "status": "In progress", "confidence": 88, "received_at": "51 min ago", "summary": "Member cannot access the portal after changing their university email address and needs access before registration closes.", "document_excerpt": "My old university email was deactivated. The password reset keeps going there and registration closes tonight.", "suggested_owner": "Systems team", "fields": [{"label": "Issue", "value": "Account recovery"}, {"label": "Deadline", "value": "Today, 11:59 PM"}, {"label": "Old email", "value": "Account record available"}, {"label": "Risk", "value": "Registration blocked"}],
    },
    {
        "id": "REQ-1045", "title": "Partnership proposal from PixelForge", "requester": "PixelForge Studio", "requester_initials": "PF", "source": "Email", "category": "Partnerships", "priority": "Normal", "status": "Needs review", "confidence": 61, "received_at": "2 hr ago", "summary": "A local design studio proposed an in-kind partnership, but the exact deliverables and exclusivity terms are unclear.", "document_excerpt": "We would love to support your next event through design services. In return, we hope to explore category exclusivity and brand placement.", "suggested_owner": "External affairs", "fields": [{"label": "Partner", "value": "PixelForge Studio"}, {"label": "Offer", "value": "In-kind design services"}, {"label": "Requested", "value": "Brand placement"}, {"label": "Unclear term", "value": "Category exclusivity"}],
    },
    {
        "id": "REQ-1044", "title": "Volunteer shift change", "requester": "Noel Garcia", "requester_initials": "NG", "source": "Form", "category": "People", "priority": "Normal", "status": "Resolved", "confidence": 97, "received_at": "Yesterday", "summary": "Volunteer requested to exchange the morning registration shift for an afternoon logistics shift.", "document_excerpt": "Can I swap my 8 AM registration shift with the 2 PM logistics slot? Jamie already agreed to trade.", "suggested_owner": "Volunteer coordinator", "fields": [{"label": "Current shift", "value": "Registration · 8:00 AM"}, {"label": "Requested shift", "value": "Logistics · 2:00 PM"}, {"label": "Swap with", "value": "Jamie Cruz"}, {"label": "Consent", "value": "Confirmed in request"}],
    },
]


def initialize_repository() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        if session.scalar(select(RequestRecord.id).limit(1)):
            return
        for item in SEED_REQUESTS:
            payload = {key: value for key, value in item.items() if key != "fields"}
            session.add(RequestRecord(organization_id="acm-student-chapter", fields_json=json.dumps(item["fields"], ensure_ascii=False), classifier="seed-v1", **payload))
        session.add(ActivityRecord(id=str(uuid.uuid4()), organization_id="acm-student-chapter", request_id="REQ-1048", actor="OpsPilot", action="Request classified", detail="Detected Finance with 76% confidence and queued it for human review."))
        session.commit()


def get_session() -> Generator[Session, None, None]:
    with SessionLocal() as session:
        yield session


def _to_model(record: RequestRecord) -> OpsRequest:
    return OpsRequest(id=record.id, title=record.title, requester=record.requester, requesterInitials=record.requester_initials, source=record.source, category=record.category, priority=record.priority, status=record.status, confidence=record.confidence, receivedAt=record.received_at, summary=record.summary, documentExcerpt=record.document_excerpt, suggestedOwner=record.suggested_owner, fields=json.loads(record.fields_json))


def list_requests(session: Session, organization_id: str) -> list[OpsRequest]:
    records = session.scalars(select(RequestRecord).where(RequestRecord.organization_id == organization_id).order_by(RequestRecord.created_at.desc(), RequestRecord.id.desc())).all()
    return [_to_model(record) for record in records]


def create_request(session: Session, organization_id: str, actor: str, request: CreateRequest, result: ClassificationResult) -> OpsRequest:
    identifiers = session.scalars(select(RequestRecord.id).where(RequestRecord.organization_id == organization_id)).all()
    next_number = max((int(identifier.split("-")[-1]) for identifier in identifiers), default=1043) + 1
    initials = "".join(part[0].upper() for part in request.requester.split()[:2])
    status = "Ready to route" if result.confidence >= 85 else "Needs review"
    record = RequestRecord(id=f"REQ-{next_number}", organization_id=organization_id, title=request.title, requester=request.requester, requester_initials=initials, source=request.source, category=result.category, priority=result.priority, status=status, confidence=result.confidence, received_at="Just now", summary=result.summary, document_excerpt=result.summary, suggested_owner=result.suggested_owner, fields_json=json.dumps([field.model_dump() for field in result.fields], ensure_ascii=False), classifier=result.classifier)
    session.add(record)
    session.add(ActivityRecord(id=str(uuid.uuid4()), organization_id=organization_id, request_id=record.id, actor=actor, action="Request created", detail=f"{result.classifier} suggested {result.category} with {result.confidence}% confidence."))
    session.commit()
    session.refresh(record)
    return _to_model(record)


def review_request(session: Session, organization_id: str, actor: str, request_id: str, review: ReviewRequest) -> OpsRequest | None:
    record = session.scalar(select(RequestRecord).where(RequestRecord.id == request_id, RequestRecord.organization_id == organization_id))
    if record is None:
        return None
    previous = record.status
    if previous == review.status:
        return _to_model(record)
    record.status = review.status
    session.add(ActivityRecord(id=str(uuid.uuid4()), organization_id=organization_id, request_id=request_id, actor=actor, action="Review updated", detail=f"Changed status from {previous} to {review.status}."))
    session.commit()
    session.refresh(record)
    return _to_model(record)


def list_activity(session: Session, organization_id: str) -> list[ActivityEvent]:
    records = session.scalars(select(ActivityRecord).where(ActivityRecord.organization_id == organization_id).order_by(ActivityRecord.created_at.desc()).limit(50)).all()
    return [ActivityEvent(id=record.id, requestId=record.request_id, actor=record.actor, action=record.action, detail=record.detail, createdAt=record.created_at.replace(tzinfo=UTC).isoformat() if record.created_at.tzinfo is None else record.created_at.isoformat()) for record in records]
