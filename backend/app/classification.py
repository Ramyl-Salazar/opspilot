"""Transparent rules-based classifier.

This is a deterministic baseline, not a trained model. Its confidence score is a
heuristic built from signal strength and category margin, not a calibrated
probability. A model can replace `classify_request` as long as it returns a
`ClassificationResult`.
"""
import re
from dataclasses import dataclass

from .models import CreateRequest, ExtractedField, RequestPriority

CLASSIFIER_VERSION = "opspilot-rules-v2"
AUTO_READY_THRESHOLD = 85
GENERAL_CATEGORY = "General"
GENERAL_OWNER = "Operations lead"


@dataclass(frozen=True)
class Rule:
    category: str
    owner: str
    signals: tuple[str, ...]


# A trailing * matches word variants (reimburs* -> reimbursement). Everything else
# matches on whole words, so "event" no longer fires on "prevent".
RULES: tuple[Rule, ...] = (
    Rule("Finance", "Finance committee", ("reimburs*", "receipt*", "invoice*", "payment*", "paid", "budget*", "liquidat*", "cash advance", "refund*", "petty cash", "₱", "php")),
    Rule("IT support", "Systems team", ("password*", "login*", "log in", "locked out", "portal", "account", "error*", "wifi", "wi-fi", "laptop*", "printer*", "2fa", "email address")),
    Rule("Events", "Programs team", ("event*", "speaker*", "venue*", "program", "attendance", "catering", "seminar*", "workshop*", "webinar*", "emcee", "devweek")),
    Rule("Partnerships", "External affairs", ("partner*", "sponsor*", "proposal*", "brand*", "exclusivity", "memorandum", "moa", "collaborat*", "in-kind")),
    Rule("People", "Volunteer coordinator", ("volunteer*", "shift*", "swap*", "onboard*", "recruit*", "resign*", "leave of absence", "membership", "new member*", "roster")),
)

URGENT_TERMS = ("urgent*", "asap", "today", "tonight", "immediately", "blocked", "emergency", "right now", "overdue", "locked out")
HIGH_TERMS = ("due", "deadline*", "tomorrow", "this week", "before", "confirm by", "by friday", "by monday", "soon", "payment*")

MONTHS = r"Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?"
AMOUNT_PATTERN = re.compile(r"(?:₱\s?|\bPHP\s?|\bP(?=\d)|\$\s?|\bUSD\s?)\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:pesos|php)\b", re.IGNORECASE)
DATE_PATTERN = re.compile(rf"\b(?:(?:{MONTHS})\.?\s+\d{{1,2}}(?:st|nd|rd|th)?(?:,?\s*\d{{4}})?|\d{{1,2}}(?:st|nd|rd|th)?\s+(?:{MONTHS})(?:,?\s*\d{{4}})?|\d{{4}}-\d{{2}}-\d{{2}})\b", re.IGNORECASE)
REFERENCE_PATTERN = re.compile(r"\b(?:OR|INV|PO|REF|SI|TKT)[-#\s]?\d{3,}\b", re.IGNORECASE)
EMAIL_PATTERN = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")


def _compile(term: str) -> re.Pattern[str]:
    if term.endswith("*"):
        return re.compile(rf"(?<!\w){re.escape(term[:-1])}\w*", re.IGNORECASE)
    if term == "₱":
        return re.compile("₱")
    return re.compile(rf"(?<!\w){re.escape(term)}(?!\w)", re.IGNORECASE)


_RULE_PATTERNS = [(rule, [(signal, _compile(signal)) for signal in rule.signals]) for rule in RULES]
_URGENT_PATTERNS = [(term, _compile(term)) for term in URGENT_TERMS]
_HIGH_PATTERNS = [(term, _compile(term)) for term in HIGH_TERMS]
OWNER_BY_CATEGORY = {rule.category: rule.owner for rule in RULES} | {GENERAL_CATEGORY: GENERAL_OWNER}


@dataclass(frozen=True)
class ClassificationResult:
    category: str
    priority: RequestPriority
    confidence: int
    summary: str
    suggested_owner: str
    fields: list[ExtractedField]
    matched_signals: list[str]
    rationale: str
    auto_ready: bool = False
    classifier: str = CLASSIFIER_VERSION


def _display(term: str) -> str:
    return term.removesuffix("*")


def _first_match(patterns: list[tuple[str, re.Pattern[str]]], text: str) -> str | None:
    return next((term for term, pattern in patterns if pattern.search(text)), None)


def classify_request(request: CreateRequest) -> ClassificationResult:
    text = f"{request.title} {request.content}"
    scored: list[tuple[int, Rule, list[str]]] = []
    for rule, patterns in _RULE_PATTERNS:
        hits = [match.group(0).lower() for _, pattern in patterns if (match := pattern.search(text))]
        # A signal in the title says more about intent than one in passing, so it counts double.
        title_hits = sum(1 for _, pattern in patterns if pattern.search(request.title))
        scored.append((len(hits) + title_hits, rule, hits))
    scored.sort(key=lambda row: row[0], reverse=True)
    (top_score, top_rule, top_hits), (runner_up, runner_rule, _) = scored[0], scored[1]

    if top_score == 0:
        category, owner, signals, confidence = GENERAL_CATEGORY, GENERAL_OWNER, [], 25
        rationale = "No routing signal matched, so this needs a person to decide where it goes."
    elif top_score == runner_up:
        category, owner, signals, confidence = top_rule.category, top_rule.owner, top_hits, 50
        rationale = f"Signals tie between {top_rule.category} and {runner_rule.category}, so this is held for a person to decide."
    else:
        margin = top_score - runner_up
        category, owner, signals = top_rule.category, top_rule.owner, top_hits
        confidence = min(96, 52 + 10 * min(len(top_hits), 3) + 7 * min(margin, 3))
        rationale = f"Matched {len(top_hits)} {category} signal{'s' if len(top_hits) != 1 else ''}" + (f"; the next closest category was {runner_rule.category}." if runner_up else "; no other category matched.")

    urgent = _first_match(_URGENT_PATTERNS, text)
    high = _first_match(_HIGH_PATTERNS, text)
    priority: RequestPriority = "Urgent" if urgent else "High" if high else "Normal"
    if urgent or high:
        rationale += f' Priority set by "{_display(urgent or high or "")}".'

    normalized = " ".join(request.content.split())
    summary = normalized if len(normalized) <= 180 else f"{normalized[:177].rstrip()}…"
    fields = [ExtractedField(label="Requester", value=request.requester), ExtractedField(label="Source", value=request.source)]
    for label, pattern in (("Amount", AMOUNT_PATTERN), ("Detected date", DATE_PATTERN), ("Reference", REFERENCE_PATTERN), ("Contact", EMAIL_PATTERN)):
        match = pattern.search(text if label == "Amount" else request.content)
        if match:
            fields.append(ExtractedField(label=label, value=match.group(0).strip()))

    # Money always gets a human sign-off, however sure the rules are about the category.
    involves_money = any(field.label == "Amount" for field in fields)
    auto_ready = confidence >= AUTO_READY_THRESHOLD and not involves_money
    if confidence >= AUTO_READY_THRESHOLD and involves_money:
        rationale += " An amount was detected, so a person signs off before routing."

    return ClassificationResult(auto_ready=auto_ready, category=category, priority=priority, confidence=confidence, summary=summary, suggested_owner=owner, fields=fields, matched_signals=list(dict.fromkeys(signals)), rationale=rationale)
