from app.classification import classify_request
from app.models import CreateRequest
from app.seed import SNAPSHOT_PATH, render_snapshot
from eval.run import RESULTS_PATH, render_results


def classify(title: str, content: str):
    return classify_request(CreateRequest(title=title, requester="Test Person", source="Email", content=content))


def field(result, label: str) -> str | None:
    return next((item.value for item in result.fields if item.label == label), None)


def test_matches_whole_words_only() -> None:
    result = classify("Prevent the terror", "Please remember that the residue in the sink needs cleaning.")
    assert result.category == "General"
    assert result.priority == "Normal"
    assert result.matched_signals == []


def test_word_variants_match() -> None:
    assert classify("Reimbursement please", "I need reimbursing for my receipts.").category == "Finance"


def test_no_signal_abstains_with_low_confidence() -> None:
    result = classify("Keys for the room", "Who has the spare keys to the org room?")
    assert result.category == "General" and result.confidence < 50
    assert "person" in result.rationale


def test_tied_signals_are_held_for_a_person() -> None:
    result = classify("A question for you", "Is this an invoice or a sponsor thing?")
    assert result.confidence == 50
    assert "tie" in result.rationale


def test_strong_signals_score_high() -> None:
    result = classify("Reimbursement for receipt", "Reimburse this receipt and invoice for payment.")
    assert result.category == "Finance" and result.confidence >= 85
    assert {"reimbursement", "receipt", "invoice"} <= set(result.matched_signals)


def test_money_always_needs_human_sign_off() -> None:
    with_money = classify("Reimbursement for receipt", "Reimburse this receipt and invoice for ₱900.")
    assert with_money.confidence >= 85 and with_money.auto_ready is False
    without_money = classify("Reimbursement for receipt", "Reimburse this receipt and invoice for payment.")
    assert without_money.auto_ready is True


def test_amount_in_title_needs_human_sign_off() -> None:
    result = classify("Reimbursement for ₱900 receipt", "Reimburse this receipt and invoice for payment.")
    assert result.confidence >= 85
    assert field(result, "Amount") == "₱900"
    assert result.auto_ready is False
    assert "person signs off" in result.rationale


def test_extracts_fields() -> None:
    result = classify("Invoice", "Pay invoice INV-20418 for ₱8,000.50 by December 3, 2026. Contact bea@example.org.")
    assert field(result, "Amount") == "₱8,000.50"
    assert field(result, "Detected date") == "December 3, 2026"
    assert field(result, "Reference") == "INV-20418"
    assert field(result, "Contact") == "bea@example.org"


def test_does_not_invent_fields() -> None:
    result = classify("Quick question", "Is the office open on holidays this year?")
    assert {item.label for item in result.fields} == {"Requester", "Source"}


def test_offline_snapshot_matches_classifier() -> None:
    assert SNAPSHOT_PATH.read_text(encoding="utf-8") == render_snapshot(), "Run: python -m app.seed"


def test_published_evaluation_is_reproducible() -> None:
    assert RESULTS_PATH.read_text(encoding="utf-8") == render_results(), "Run: python -m eval.run"
