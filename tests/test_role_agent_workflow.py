"""Tests for role-based privacy audit workflow, failure isolation, and disagreements."""

from __future__ import annotations

from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

from backend.agents.audit_workflow import (
    CATEGORY_SPECIALIST_SPECS,
    MAX_EXCERPT_CHARS_FOR_LLM,
    build_agent_roster,
    run_role_based_audit_workflow,
    verify_indicator_evidence,
)
from backend.agents.llm_evaluator import EvaluationResult
from backend.agents.mock_evaluator import MockPrivacyEvaluator
from backend.main import app


class _StubRealEvaluator:
    """Deterministic fake non-mock evaluator simulating a real operational provider."""

    def __init__(
        self,
        agent_name: str,
        decision: str = "compliant",
        confidence: float = 0.9,
        fail_with: Exception | None = None,
    ) -> None:
        self._agent_name = agent_name
        self.provider_name = agent_name.split("-")[0].lower()
        self._decision = decision
        self._confidence = confidence
        self._fail_with = fail_with
        self.seen_evidences: list[str] = []

    @property
    def agent_name(self) -> str:
        return self._agent_name

    def evaluate(
        self,
        evidence: str,
        indicator_id: str,
        indicator_description: str = "",
    ) -> EvaluationResult:
        del indicator_description
        self.seen_evidences.append(evidence)
        if self._fail_with is not None:
            raise self._fail_with
        return EvaluationResult(
            agent_name=self._agent_name,
            indicator_id=indicator_id,
            decision=self._decision,
            confidence=self._confidence,
            rationale=f"{self._agent_name} evaluated {indicator_id} as {self._decision}.",
            evidence=[evidence[:100]],
        )


def _sample_status_payload(ready: bool = True) -> dict:
    return {
        "status": "online",
        "providers": {
            "groq": {
                "provider": "groq",
                "name": "Groq LPU Engine",
                "model": "openai/gpt-oss-20b",
                "configured": True,
                "status": "READY" if ready else "NETWORK_ERROR",
                "status_label": "Ready" if ready else "Connection Error",
                "is_available": ready,
                "error": None if ready else "Network unreachable",
            },
            "openrouter": {
                "provider": "openrouter",
                "name": "OpenRouter",
                "model": "openai/gpt-4o-mini",
                "configured": True,
                "status": "READY" if ready else "AUTH_ERROR",
                "status_label": "Ready" if ready else "Authentication Failed",
                "is_available": ready,
                "error": None if ready else "Invalid API key",
            },
            "gemini": {
                "provider": "gemini",
                "name": "Google Gemini",
                "model": "gemini-flash-latest",
                "configured": True,
                "status": "MODEL_UNAVAILABLE",
                "status_label": "Model Unavailable",
                "is_available": False,
                "error": "Model gemini-flash-latest is unavailable",
            },
        },
    }


def _sample_indicators() -> list[dict]:
    return [
        {
            "id": "B1",
            "name": "Privacy Policy Title",
            "primary": "A1",
            "matched": True,
            "evidence": [
                {
                    "text": "Official User Privacy Policy for SmartHome App.",
                    "page": 1,
                    "source": "Uploaded File",
                }
            ],
            "tcam": {"complexity_score": 0.35, "inherent_difficulty": 0.25},
        },
        {
            "id": "B7",
            "name": "Purpose of Processing",
            "primary": "A2",
            "matched": True,
            "evidence": [
                {
                    "text": "We collect your email address solely to authenticate your SmartHome account. " + ("X" * 900),
                    "page": 2,
                    "source": "Uploaded File",
                }
            ],
            "tcam": {"complexity_score": 0.55, "inherent_difficulty": 0.45},
        },
        {
            "id": "B36",
            "name": "Children's Privacy Rules",
            "primary": "A7",
            "matched": False,
            "evidence": [],
            "tcam": {"complexity_score": 0.4, "inherent_difficulty": 0.4},
        },
    ]


def test_roster_covers_all_seven_categories_and_forty_indicators():
    roster = build_agent_roster(status_payload=_sample_status_payload(ready=True))
    role_ids = [r["id"] for r in roster]
    assert "policy_intake_scope" in role_ids
    assert "evidence_verifier" in role_ids
    assert "review_coordinator" in role_ids
    assert "risk_report_reviewer" in role_ids

    specialists = [r for r in roster if r["role_group"] == "specialist"]
    assert len(specialists) == 7
    covered_inds = [iid for sp in specialists for iid in sp["indicator_ids"]]
    assert len(covered_inds) == 40
    assert len(set(covered_inds)) == 40
    assert [sp["category_id"] for sp in specialists] == [c["category_id"] for c in CATEGORY_SPECIALIST_SPECS]


def test_evidence_verifier_checks_source_and_retains_page_chunk():
    cleaned = "Official User Privacy Policy for SmartHome App. We collect email addresses only for login."
    chunks = [
        {"chunk_id": 0, "page": 1, "text": "Official User Privacy Policy for SmartHome App."},
        {"chunk_id": 1, "page": 2, "text": "We collect email addresses only for login."},
    ]
    indicators = [
        {
            "id": "B1",
            "matched": True,
            "evidence": [
                {"text": "Official User Privacy Policy for SmartHome App.", "page": 1},
                {"text": "Invented sentence never written in source.", "page": None},
            ],
        }
    ]
    stats = verify_indicator_evidence(indicators, cleaned, chunks)
    assert stats["total_quotes"] == 2
    assert stats["verified_quotes"] == 1
    assert stats["unverified_quotes"] == 1
    assert indicators[0]["evidence"][0]["verified_in_source"] is True
    assert indicators[0]["evidence"][0]["chunk_index"] == 0
    assert indicators[0]["evidence"][0]["page"] == 1
    assert indicators[0]["evidence"][1]["verified_in_source"] is False


def test_workflow_never_counts_mock_evaluators_as_real_reviewers():
    indicators = _sample_indicators()
    cleaned = (
        "Official User Privacy Policy for SmartHome App. "
        "We collect your email address solely to authenticate your SmartHome account."
    )

    health_svc = MagicMock()
    health_svc.get_status_payload.return_value = _sample_status_payload(ready=False)
    health_svc.get_available_evaluators.return_value = [
        MockPrivacyEvaluator("Simulated-1"),
        MockPrivacyEvaluator("Simulated-2"),
    ]

    wf = run_role_based_audit_workflow(
        indicators=indicators,
        cleaned_text=cleaned,
        chunks=[{"chunk_id": 0, "page": 1, "text": cleaned}],
        document_meta={"app_name": "SmartHome"},
        filename="policy.pdf",
        total_pages=2,
        compliance_summary={"matched": 2, "total_indicators": 40, "coverage": "5%"},
        health_service=health_svc,
        run_live_ai=True,
    )

    assert wf["mock_agents_used"] is False
    assert wf["status"] == "unavailable"
    assert wf["reviewed_indicator_ids"] == []
    assert wf["reviewed_categories"] == []
    assert all("agent_review" not in ind or ind["agent_review"] is None for ind in indicators)
    assert len(wf["unavailable_providers"]) == 3


def test_workflow_handles_partial_provider_failure_and_bounds_excerpts():
    indicators = _sample_indicators()
    cleaned = (
        "Official User Privacy Policy for SmartHome App. "
        "We collect your email address solely to authenticate your SmartHome account."
    )

    good_eval = _StubRealEvaluator("groq-gpt-oss-20b", decision="compliant", confidence=0.92)
    failing_eval = _StubRealEvaluator(
        "openrouter-gpt-4o-mini",
        fail_with=RuntimeError("429 Too Many Requests"),
    )

    health_svc = MagicMock()
    health_svc.get_status_payload.return_value = _sample_status_payload(ready=True)
    health_svc.get_available_evaluators.return_value = [good_eval, failing_eval]

    wf = run_role_based_audit_workflow(
        indicators=indicators,
        cleaned_text=cleaned,
        chunks=[{"chunk_id": 0, "page": 1, "text": cleaned}],
        document_meta={"app_name": "SmartHome"},
        filename="policy.pdf",
        total_pages=2,
        compliance_summary={"matched": 2, "total_indicators": 40, "coverage": "5%"},
        health_service=health_svc,
        run_live_ai=True,
    )

    assert wf["mock_agents_used"] is False
    assert wf["status"] == "partial"
    assert set(wf["reviewed_indicator_ids"]) == {"B1", "B7"}
    assert set(wf["reviewed_categories"]) == {"A1", "A2"}
    assert "B36" not in wf["reviewed_indicator_ids"]
    assert len(wf["failed_evaluations"]) >= 1
    assert all(len(ev_text) <= MAX_EXCERPT_CHARS_FOR_LLM for ev_text in good_eval.seen_evidences)
    assert indicators[2].get("agent_review") is None


def test_workflow_handles_total_provider_failure_gracefully():
    indicators = [_sample_indicators()[1]]  # B7 routes to 3 evaluators (capped to 2 failing stubs)
    cleaned = "We collect your email address solely to authenticate your SmartHome account."

    fail_1 = _StubRealEvaluator("groq-fail", fail_with=TimeoutError("Timed out"))
    fail_2 = _StubRealEvaluator("openrouter-fail", fail_with=RuntimeError("Service unavailable"))

    health_svc = MagicMock()
    health_svc.get_status_payload.return_value = _sample_status_payload(ready=True)
    health_svc.get_available_evaluators.return_value = [fail_1, fail_2]

    wf = run_role_based_audit_workflow(
        indicators=indicators,
        cleaned_text=cleaned,
        chunks=[{"chunk_id": 0, "page": 1, "text": cleaned}],
        document_meta={"app_name": "SmartHome"},
        filename="policy.pdf",
        total_pages=1,
        compliance_summary={"matched": 1, "total_indicators": 40, "coverage": "2.5%"},
        health_service=health_svc,
        run_live_ai=True,
    )

    assert wf["status"] == "failed"
    assert wf["reviewed_indicator_ids"] == []
    assert len(wf["failed_evaluations"]) >= 2


def test_workflow_detects_agent_disagreement_and_penalizes_confidence():
    indicators = [_sample_indicators()[1]]  # B7 complexity 0.55 -> routes to 3 evaluators
    cleaned = "We collect your email address solely to authenticate your SmartHome account."

    eval_yes = _StubRealEvaluator("groq-agent", decision="compliant", confidence=0.90)
    eval_no = _StubRealEvaluator("openrouter-agent", decision="non_compliant", confidence=0.80)

    health_svc = MagicMock()
    health_svc.get_status_payload.return_value = _sample_status_payload(ready=True)
    health_svc.get_available_evaluators.return_value = [eval_yes, eval_no]

    wf = run_role_based_audit_workflow(
        indicators=indicators,
        cleaned_text=cleaned,
        chunks=[{"chunk_id": 0, "page": 1, "text": cleaned}],
        document_meta={"app_name": "SmartHome"},
        filename="policy.pdf",
        total_pages=1,
        compliance_summary={"matched": 1, "total_indicators": 40, "coverage": "2.5%"},
        health_service=health_svc,
        run_live_ai=True,
    )

    assert wf["reviewed_indicator_ids"] == ["B7"]
    assert len(wf["disagreements"]) == 1
    disagree = wf["disagreements"][0]
    assert disagree["indicator_id"] == "B7"
    assert disagree["final_decision"] == "inconclusive"
    assert disagree["final_confidence"] < 0.5
    assert indicators[0]["agent_review"]["has_disagreement"] is True


def test_analyze_text_endpoint_includes_role_based_agent_workflow():
    client = TestClient(app)
    eval_a = _StubRealEvaluator("groq-agent", decision="compliant", confidence=0.88)
    eval_b = _StubRealEvaluator("openrouter-agent", decision="non_compliant", confidence=0.82)

    with (
        patch("backend.main.persist_audit_response", side_effect=lambda payload, **_: payload),
        patch(
            "backend.agents.provider_health.global_health_service.get_status_payload",
            return_value=_sample_status_payload(ready=True),
        ),
        patch(
            "backend.agents.provider_health.global_health_service.get_available_evaluators",
            return_value=[eval_a, eval_b],
        ),
    ):
        status_res = client.get("/api/agents/status")
        assert status_res.status_code == 200
        assert len(status_res.json()["roster"]) == 11

        res = client.post(
            "/api/policy/analyze-text?enrich_tcam=true",
            json={
                "text": "Data Controller: SmartHome Corp.\nWe collect your email address solely to verify your login.",
                "filename": "SmartHome Audit",
                "app_name": "SmartHome App",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert "agent_workflow" in body
        wf = body["agent_workflow"]
        assert wf["mock_agents_used"] is False
        assert wf["intake"]["app_name"] == "SmartHome App"
        assert len(wf["roster"]) == 11
        assert len(wf["reviewed_indicator_ids"]) >= 1
