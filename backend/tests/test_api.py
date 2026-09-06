import os

os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["OPSPILOT_TOKEN_SECRET"] = "test-secret"

from fastapi.testclient import TestClient

from app.main import app


def auth_headers(client: TestClient) -> dict[str, str]:
    response = client.post("/api/auth/demo")
    return {"Authorization": f"Bearer {response.json()['token']}"}


def test_health() -> None:
    with TestClient(app) as client:
        response = client.get("/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}


def test_requests_require_authentication() -> None:
    with TestClient(app) as client:
        assert client.get("/api/requests").status_code == 401


def test_list_create_review_and_audit_flow() -> None:
    with TestClient(app) as client:
        headers = auth_headers(client)
        existing = client.get("/api/requests", headers=headers)
        assert existing.status_code == 200
        assert len(existing.json()) == 5

        created = client.post("/api/requests", headers=headers, json={"title": "Urgent portal access request", "requester": "Test Member", "source": "Form", "content": "My account login is blocked and registration closes tonight."})
        assert created.status_code == 201
        body = created.json()
        assert body["category"] == "IT support"
        assert body["priority"] == "Urgent"

        reviewed = client.post(f"/api/requests/{body['id']}/review", headers=headers, json={"status": "Needs review"})
        assert reviewed.status_code == 200
        assert reviewed.json()["status"] == "Needs review"

        activity = client.get("/api/activity", headers=headers)
        assert activity.status_code == 200
        assert {event["action"] for event in activity.json()} >= {"Request created", "Review updated"}

        activity_count = len(activity.json())
        duplicate = client.post(f"/api/requests/{body['id']}/review", headers=headers, json={"status": "Needs review"})
        assert duplicate.status_code == 200
        assert len(client.get("/api/activity", headers=headers).json()) == activity_count


def test_rejects_invalid_request() -> None:
    with TestClient(app) as client:
        response = client.post("/api/requests", headers=auth_headers(client), json={"title": "No", "requester": "X", "source": "Form", "content": "short"})
        assert response.status_code == 422
