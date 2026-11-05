"""Evaluate the classifier against the labelled synthetic dataset.

Usage, from backend/:  python -m eval.run         (print and refresh results)
                       python -m eval.run --check (fail if results are stale)

Rules were tuned against the `dev` split only. `holdout` is the figure to quote.
"""
import json
import sys
from pathlib import Path

from app.classification import AUTO_READY_THRESHOLD, CLASSIFIER_VERSION, GENERAL_CATEGORY, classify_request
from app.models import CreateRequest

BACKEND = Path(__file__).resolve().parent.parent
DATASET_PATH = BACKEND / "eval" / "dataset.jsonl"
RESULTS_PATH = BACKEND / "app" / "evaluation_results.json"


def load_dataset() -> list[dict[str, str]]:
    return [json.loads(line) for line in DATASET_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]


def _rate(numerator: int, denominator: int) -> float | None:
    return round(numerator / denominator, 3) if denominator else None


def score(rows: list[dict[str, str]]) -> dict[str, object]:
    category_hits = priority_hits = auto_total = auto_hits = held = held_for_good_reason = 0
    amount_total = amount_hits = date_total = date_hits = 0
    misses: list[str] = []
    for row in rows:
        result = classify_request(CreateRequest(title=row["title"], requester="Eval", source="Form", content=row["content"]))
        fields = {field.label: field.value for field in result.fields}
        correct = result.category == row["category"]
        category_hits += correct
        priority_hits += result.priority == row["priority"]
        if result.auto_ready:
            auto_total += 1
            auto_hits += correct
        else:
            held += 1
            held_for_good_reason += not correct or row["category"] == GENERAL_CATEGORY
        if "amount" in row:
            amount_total += 1
            amount_hits += fields.get("Amount") == row["amount"]
        if "date" in row:
            date_total += 1
            date_hits += fields.get("Detected date") == row["date"]
        if not correct:
            misses.append(f"{row['id']}: expected {row['category']}, got {result.category} ({result.confidence}%)")
    return {
        "examples": len(rows),
        "categoryAccuracy": _rate(category_hits, len(rows)),
        "priorityAccuracy": _rate(priority_hits, len(rows)),
        "amountExtraction": _rate(amount_hits, amount_total),
        "dateExtraction": _rate(date_hits, date_total),
        "autoReadyRate": _rate(auto_total, len(rows)),
        "autoReadyPrecision": _rate(auto_hits, auto_total),
        "heldForReviewRate": _rate(held, len(rows)),
        "wronglyAutoReadied": auto_total - auto_hits,
        "misses": misses,
    }


def build_results() -> dict[str, object]:
    rows = load_dataset()
    return {
        "classifier": CLASSIFIER_VERSION,
        "dataset": "Synthetic, written and labelled by the developer. Not real user data.",
        "autoReadyThreshold": AUTO_READY_THRESHOLD,
        "dev": score([row for row in rows if row["split"] == "dev"]),
        "holdout": score([row for row in rows if row["split"] == "holdout"]),
    }


def render_results() -> str:
    return json.dumps(build_results(), ensure_ascii=False, indent=2) + "\n"


if __name__ == "__main__":
    rendered = render_results()
    if "--check" in sys.argv:
        sys.exit(0 if RESULTS_PATH.read_text(encoding="utf-8") == rendered else "evaluation_results.json is stale: run python -m eval.run")
    RESULTS_PATH.write_text(rendered, encoding="utf-8")
    print(rendered)
