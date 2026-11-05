"""Demo workspace content.

Seeded requests go through the real classifier, so everything the demo shows is
something the product can actually produce. Only status and timing are staged.
Run `python -m app.seed` from backend/ to refresh the frontend's offline snapshot.
"""
import json
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path

from .classification import ClassificationResult, classify_request
from .models import CreateRequest

SNAPSHOT_PATH = Path(__file__).resolve().parents[2] / "src" / "demoSnapshot.json"
SNAPSHOT_REFERENCE = datetime(2026, 11, 5, 9, 0, tzinfo=UTC)


@dataclass(frozen=True)
class SeedRequest:
    number: int
    title: str
    requester: str
    source: str
    content: str
    status: str
    minutes_ago: int
    reviewed_minutes_ago: int | None = None
    corrected_category: str | None = None


def seed_requests(now: datetime) -> list[SeedRequest]:
    def date(days: int) -> str:
        return (now + timedelta(days=days)).strftime("%B %d").replace(" 0", " ")

    return [
        SeedRequest(1050, "Reimbursement for venue deposit", "Mara Santos", "Upload", f"Attached is official receipt OR-88142 for the venue reservation deposit of ₱12,500.00. Kindly reimburse the amount to the account on file before {date(7)}.", "Needs review", 8),
        SeedRequest(1049, "Member portal access issue", "Ana Reyes", "Form", "My old university email was deactivated, so the password reset for the portal keeps going there. I am locked out of my account and registration closes tonight. Reach me at ana.reyes@example.edu.", "In progress", 51, 38),
        SeedRequest(1048, "Speaker confirmation for DevWeek", "Luis Mendoza", "Email", f"I am happy to confirm I will be a speaker at the DevWeek event on {date(14)}. Please send the final program and venue map, and let me know which adapters will be available.", "Ready to route", 94),
        SeedRequest(1047, "Sponsor booth fee for career fair", "Bea Lim", "Email", f"Northwind sent invoice INV-20418 for ₱8,000 covering their sponsor booth at the career fair. Should this go through partnerships since they are a sponsor, or is it a payment for finance? They need an answer by {date(3)}.", "Needs review", 126),
        SeedRequest(1046, "Partnership proposal from PixelForge", "PixelForge Studio", "Email", "We would love to support your next event as a partner through in-kind design services. In return we hope to explore a sponsorship with category exclusivity and brand placement. Our proposal is attached.", "Ready to route", 205, 171),
        SeedRequest(1045, "Keys for the org room", "Jo Tan", "Form", "Who currently has the spare keys to the org room? The cabinet needs to be opened for inventory next week.", "Needs review", 340),
        SeedRequest(1044, "Volunteer shift change", "Noel Garcia", "Form", "Can I swap my 8 AM registration shift with the 2 PM logistics slot? Jamie already agreed to trade, and the volunteer roster just needs updating.", "Resolved", 1460, 1422),
        SeedRequest(1043, "Receipt books for the registration desk", "Carla Dizon", "Form", "The registration desk at the career fair ran out of receipt books. Could someone bring two more pads tomorrow morning?", "Resolved", 2890, 2810, "Events"),
    ]


def classification_for(seed: SeedRequest) -> ClassificationResult:
    return classify_request(CreateRequest(title=seed.title, requester=seed.requester, source=seed.source, content=seed.content))  # type: ignore[arg-type]


def initials_for(name: str) -> str:
    return "".join(part[0].upper() for part in name.split()[:2])


def build_snapshot(now: datetime = SNAPSHOT_REFERENCE) -> list[dict[str, object]]:
    from .classification import OWNER_BY_CATEGORY

    snapshot: list[dict[str, object]] = []
    for seed in seed_requests(now):
        result = classification_for(seed)
        category = seed.corrected_category or result.category
        snapshot.append({
            "id": f"REQ-{seed.number}", "title": seed.title, "requester": seed.requester, "requesterInitials": initials_for(seed.requester), "source": seed.source,
            "category": category, "priority": result.priority, "status": seed.status, "confidence": result.confidence, "minutesAgo": seed.minutes_ago, "reviewedMinutesAgo": seed.reviewed_minutes_ago,
            "summary": result.summary, "documentExcerpt": " ".join(seed.content.split()), "suggestedCategory": result.category, "suggestedOwner": OWNER_BY_CATEGORY[category], "corrected": category != result.category,
            "matchedSignals": result.matched_signals, "rationale": result.rationale, "classifier": result.classifier, "fields": [field.model_dump() for field in result.fields],
        })
    return snapshot


def render_snapshot() -> str:
    return json.dumps(build_snapshot(), ensure_ascii=False, indent=2) + "\n"


if __name__ == "__main__":
    SNAPSHOT_PATH.write_text(render_snapshot(), encoding="utf-8")
    print(f"Wrote {SNAPSHOT_PATH}")
