import os

os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["OPSPILOT_TOKEN_SECRET"] = "test-secret"
os.environ["OPSPILOT_DEMO_SESSIONS_PER_HOUR"] = "1000"

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import auth
from app.main import app
from app.repository import MAX_REQUESTS_PER_WORKSPACE, SessionLocal, WorkspaceRecord


def auth_headers(client: TestClient) -> dict[str, str]:
    response = client.post("/api/auth/demo")
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['token']}"}


def create(client: TestClient, headers: dict[str, str], **overrides: str) -> dict:
    payload = {"title": "Urgent portal access request", "requester": "Test Member", "source": "Form", "content": "My account login is blocked and registration closes tonight."} | overrides
    response = client.post("/api/requests", headers=headers, json=payload)
    assert response.status_code == 201
    return response.json()


def find(client: TestClient, headers: dict[str, str], request_id: str) -> dict:
    return next(item for item in client.get("/api/requests", headers=headers).json() if item["id"] == request_id)


def test_health() -> None:
    with TestClient(app) as client:
        response = client.get("/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}
        assert client.get("/api/health").json() == {"status": "ok", "database": "ok"}


def test_requests_require_authentication() -> None:
    with TestClient(app) as client:
        assert client.get("/api/requests").status_code == 401


def test_rejects_tampered_token() -> None:
    with TestClient(app) as client:
        token = client.post("/api/auth/demo").json()["token"]
        body, signature = token.split(".")
        tampered = f"{body[:-2]}xx.{signature}"
        assert client.get("/api/requests", headers={"Authorization": f"Bearer {tampered}"}).status_code == 401


def test_hosted_environment_requires_a_real_secret(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OPSPILOT_TOKEN_SECRET")
    monkeypatch.setenv("VERCEL", "1")
    with pytest.raises(RuntimeError):
        auth.issue_demo_token("demo-x")


def test_list_create_review_and_audit_flow() -> None:
    with TestClient(app) as client:
        headers = auth_headers(client)
        existing = client.get("/api/requests", headers=headers)
        assert existing.status_code == 200
        assert len(existing.json()) == 8

        body = create(client, headers)
        assert body["category"] == "IT support"
        assert body["priority"] == "Urgent"
        assert body["id"] == "REQ-1051"
        assert "login" in body["matchedSignals"]
        assert datetime.fromisoformat(body["receivedAt"]).tzinfo is not None
        assert body["documentExcerpt"] != "" and body["reviewedAt"] is None

        assert client.post(f"/api/requests/{body['id']}/review", headers=headers, json={"status": "Needs review"}).status_code == 200
        activity = client.get("/api/activity", headers=headers).json()
        assert {event["action"] for event in activity} >= {"Request created", "Request classified"}

        activity_count = len(activity)
        duplicate = client.post(f"/api/requests/{body['id']}/review", headers=headers, json={"status": find(client, headers, body["id"])["status"]})
        assert duplicate.status_code == 200
        assert len(client.get("/api/activity", headers=headers).json()) == activity_count


def test_full_lifecycle_and_invalid_transition() -> None:
    with TestClient(app) as client:
        headers = auth_headers(client)
        request_id = "REQ-1045"  # Seeded in Needs review.
        assert find(client, headers, request_id)["status"] == "Needs review"
        assert client.post(f"/api/requests/{request_id}/review", headers=headers, json={"status": "Resolved"}).status_code == 409
        for status in ("Ready to route", "In progress", "Resolved", "Needs review"):
            response = client.post(f"/api/requests/{request_id}/review", headers=headers, json={"status": status})
            assert response.status_code == 200
            assert response.json()["status"] == status
        assert find(client, headers, request_id)["reviewedAt"] is not None


def test_correction_changes_route_and_is_audited() -> None:
    with TestClient(app) as client:
        headers = auth_headers(client)
        body = create(client, headers)
        corrected = client.post(f"/api/requests/{body['id']}/correct", headers=headers, json={"category": "People"})
        assert corrected.status_code == 200
        payload = corrected.json()
        assert payload["category"] == "People" and payload["suggestedOwner"] == "Volunteer coordinator"
        assert payload["suggestedCategory"] == "IT support" and payload["corrected"] is True and payload["reviewedAt"]
        assert any(event["action"] == "Suggestion corrected" and event["requestId"] == body["id"] for event in client.get("/api/activity", headers=headers).json())
        assert client.post(f"/api/requests/{body['id']}/correct", headers=headers, json={"category": "Nonsense"}).status_code == 422
        assert client.post("/api/requests/REQ-9999/correct", headers=headers, json={"category": "People"}).status_code == 404


def test_workspaces_are_isolated() -> None:
    with TestClient(app) as client:
        first, second = auth_headers(client), auth_headers(client)
        body = create(client, first, title="Only in the first workspace")
        assert body["id"] not in {item["id"] for item in client.get("/api/requests", headers=second).json()}
        # Both workspaces share seeded ids, and acting on one must not touch the other.
        assert client.post("/api/requests/REQ-1050/review", headers=first, json={"status": "Ready to route"}).status_code == 200
        assert find(client, second, "REQ-1050")["status"] == "Needs review"
        assert client.post(f"/api/requests/{body['id']}/review", headers=second, json={"status": "Resolved"}).status_code == 404
        assert not [event for event in client.get("/api/activity", headers=second).json() if event["requestId"] == body["id"]]


def test_demo_sessions_are_rate_limited(monkeypatch: pytest.MonkeyPatch) -> None:
    with TestClient(app) as client:
        monkeypatch.setenv("OPSPILOT_DEMO_SESSIONS_PER_HOUR", "2")
        ip = {"x-forwarded-for": "203.0.113.77"}
        assert client.post("/api/auth/demo", headers=ip).status_code == 200
        assert client.post("/api/auth/demo", headers=ip).status_code == 200
        assert client.post("/api/auth/demo", headers=ip).status_code == 429
        assert client.post("/api/auth/demo", headers={"x-forwarded-for": "203.0.113.78"}).status_code == 200


def test_expired_workspace_is_purged_and_token_rejected() -> None:
    with TestClient(app) as client:
        token = client.post("/api/auth/demo").json()["token"]
        headers = {"Authorization": f"Bearer {token}"}
        organization_id = auth._decode_token(token).organizationId
        with SessionLocal() as session:
            session.get(WorkspaceRecord, organization_id).created_at = datetime.now(UTC) - timedelta(hours=25)
            session.commit()
        client.post("/api/auth/demo")  # Any new session sweeps expired sandboxes.
        assert client.get("/api/requests", headers=headers).status_code == 401


def test_workspace_size_is_capped(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.repository.MAX_REQUESTS_PER_WORKSPACE", 9)
    assert MAX_REQUESTS_PER_WORKSPACE > 9
    with TestClient(app) as client:
        headers = auth_headers(client)
        create(client, headers)
        payload = {"title": "One too many", "requester": "Test", "source": "Form", "content": "This goes past the sandbox limit."}
        assert client.post("/api/requests", headers=headers, json=payload).status_code == 429


def test_rejects_invalid_request() -> None:
    with TestClient(app) as client:
        headers = auth_headers(client)
        response = client.post("/api/requests", headers=headers, json={"title": "No", "requester": "X", "source": "Form", "content": "short"})
        assert response.status_code == 422
        blank = client.post("/api/requests", headers=headers, json={"title": "      ", "requester": "   ", "source": "Form", "content": "               "})
        assert blank.status_code == 422


def test_rules_and_evaluation_are_public() -> None:
    with TestClient(app) as client:
        rules = client.get("/api/rules").json()
        assert {rule["category"] for rule in rules} >= {"Finance", "General"}
        assert client.get("/api/evaluation").json()["holdout"]["examples"] == 24
