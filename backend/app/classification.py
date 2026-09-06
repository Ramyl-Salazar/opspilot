import re
from dataclasses import dataclass

from .models import CreateRequest, ExtractedField, RequestPriority


@dataclass(frozen=True)
class ClassificationResult:
    category: str
    priority: RequestPriority
    confidence: int
    summary: str
    suggested_owner: str
    fields: list[ExtractedField]
    classifier: str = "opspilot-rules-v1"


CATEGORY_RULES: list[tuple[str, tuple[str, ...], str]] = [
    ("Finance", ("reimburse", "receipt", "invoice", "payment", "budget", "₱", "php"), "Finance committee"),
    ("IT support", ("password", "login", "access", "portal", "account", "error"), "Systems team"),
    ("Events", ("event", "speaker", "venue", "program", "attendance"), "Programs team"),
    ("Partnerships", ("partner", "sponsor", "proposal", "brand", "exclusivity"), "External affairs"),
    ("People", ("volunteer", "shift", "member", "schedule", "swap"), "Volunteer coordinator"),
]


def classify_request(request: CreateRequest) -> ClassificationResult:
    text = f"{request.title} {request.content}".lower()
    scored = [(sum(keyword in text for keyword in keywords), category, owner) for category, keywords, owner in CATEGORY_RULES]
    hits, category, owner = max(scored, key=lambda row: row[0])
    if hits == 0:
        category, owner = "General", "Operations lead"

    urgent_terms = ("urgent", "today", "tonight", "blocked", "immediately", "deadline")
    high_terms = ("due", "before", "confirm", "payment")
    priority: RequestPriority = "Urgent" if any(term in text for term in urgent_terms) else "High" if any(term in text for term in high_terms) else "Normal"
    confidence = min(96, 58 + hits * 9 + (5 if priority != "Normal" else 0))
    normalized = " ".join(request.content.split())
    summary = normalized if len(normalized) <= 180 else f"{normalized[:177].rstrip()}…"
    fields = [ExtractedField(label="Requester", value=request.requester), ExtractedField(label="Source", value=request.source)]
    amount = re.search(r"(?:₱|PHP\s*)[\d,]+(?:\.\d{2})?", request.content, re.IGNORECASE)
    if amount:
        fields.append(ExtractedField(label="Amount", value=amount.group(0)))
    date = re.search(r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,\s*\d{4})?", request.content, re.IGNORECASE)
    if date:
        fields.append(ExtractedField(label="Detected date", value=date.group(0)))

    return ClassificationResult(category=category, priority=priority, confidence=confidence, summary=summary, suggested_owner=owner, fields=fields)
