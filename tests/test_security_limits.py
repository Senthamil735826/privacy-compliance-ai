"""Tests for Option A rate limiting (429), optional API_ACCESS_TOKEN auth (401), and size bounds."""

from __future__ import annotations

from unittest.mock import patch

from fastapi.testclient import TestClient
import pytest

from backend.main import app
from backend.security import rate_limiter


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    rate_limiter.reset()
    yield
    rate_limiter.reset()


def test_rate_limit_allows_within_budget_and_blocks_with_429(monkeypatch):
    monkeypatch.delenv("API_ACCESS_TOKEN", raising=False)
    monkeypatch.setenv("RATE_LIMIT_AI_PER_MIN", "2")
    client = TestClient(app)

    with patch("backend.main.persist_audit_response", side_effect=lambda payload, **_: payload):
        for i in range(2):
            res = client.post(
                "/api/policy/analyze-text",
                json={"text": f"We collect email addresses ({i}).", "app_name": "QA App"},
                headers={"X-Forwarded-For": "203.0.113.10"},
            )
            assert res.status_code == 200

        blocked = client.post(
            "/api/policy/analyze-text",
            json={"text": "We collect email addresses (3).", "app_name": "QA App"},
            headers={"X-Forwarded-For": "203.0.113.10"},
        )
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
        assert "Rate limit exceeded" in blocked.json()["detail"]

        # Different IP remains allowed
        other_ip = client.post(
            "/api/policy/analyze-text",
            json={"text": "We collect email addresses.", "app_name": "QA App"},
            headers={"X-Forwarded-For": "203.0.113.11"},
        )
        assert other_ip.status_code == 200


def test_probe_rate_limit_blocks_excess_check_calls(monkeypatch):
    monkeypatch.delenv("API_ACCESS_TOKEN", raising=False)
    monkeypatch.setenv("RATE_LIMIT_PROBE_PER_MIN", "1")
    client = TestClient(app)

    res1 = client.post(
        "/api/agents/check",
        json={"provider": "groq"},
        headers={"X-Forwarded-For": "203.0.113.20"},
    )
    assert res1.status_code == 200

    res2 = client.post(
        "/api/agents/check",
        json={"provider": "groq"},
        headers={"X-Forwarded-For": "203.0.113.20"},
    )
    assert res2.status_code == 429
    assert "Retry-After" in res2.headers


def test_optional_api_access_token_enforces_401_when_configured(monkeypatch):
    monkeypatch.setenv("API_ACCESS_TOKEN", "test-secret-token-value")
    client = TestClient(app)

    unauth = client.post(
        "/api/policy/analyze-text",
        json={"text": "We collect email addresses.", "app_name": "QA App"},
    )
    assert unauth.status_code == 401
    assert unauth.headers.get("www-authenticate") == "Bearer"

    wrong = client.post(
        "/api/agents/status",
    )
    assert wrong.status_code != 200  # GET route, check GET /api/agents/status without token
    unauth_status = client.get("/api/agents/status")
    assert unauth_status.status_code == 401

    with patch("backend.main.persist_audit_response", side_effect=lambda payload, **_: payload):
        bearer_ok = client.post(
            "/api/policy/analyze-text",
            json={"text": "We collect email addresses.", "app_name": "QA App"},
            headers={"Authorization": "Bearer test-secret-token-value"},
        )
        assert bearer_ok.status_code == 200

        apikey_ok = client.get(
            "/api/agents/status",
            headers={"X-API-Key": "test-secret-token-value"},
        )
        assert apikey_ok.status_code == 200


def test_request_text_and_evidence_size_limits(monkeypatch):
    monkeypatch.delenv("API_ACCESS_TOKEN", raising=False)
    client = TestClient(app)

    res_long_text = client.post(
        "/api/policy/analyze-text",
        json={"text": "a" * 150001, "app_name": "QA App"},
    )
    assert res_long_text.status_code == 422

    res_long_evidence = client.post(
        "/api/agents/evaluate",
        json={
            "primary_indicator_id": "A1",
            "indicator_id": "B1",
            "indicator_description": "Policy title",
            "evidence": "x" * 4001,
        },
    )
    assert res_long_evidence.status_code == 422
