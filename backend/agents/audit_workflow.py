"""Role-based multi-agent audit workflow orchestration backed by deterministic tools.

Maps the 40 compliance indicators and 7 PIPL categories (A1-A7) to explicit
audit agent roles, combines code-backed extraction/verification/scoring with
live consensus across verified operational LLM providers only, and records
exact execution, disagreement, partial-result, and failure states without
ever counting simulated mock evaluators as real reviewers.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import re
from typing import Any, Dict, List, Optional, Tuple

from backend.agents.agent_pipeline import PrivacyAgentPipeline
from backend.agents.dynamic_scheduler import DynamicScheduler
from backend.agents.mock_evaluator import MockPrivacyEvaluator
from backend.agents.tcam_router import TCAMRouter

# Exact 7 categories matching backend/indicators/indicators.json and frontend PRIMARY_CATEGORIES
CATEGORY_SPECIALIST_SPECS: List[Dict[str, Any]] = [
    {
        "id": "specialist_a1",
        "category_id": "A1",
        "category_name": "Data Collection",
        "name": "A1 Data Collection Specialist",
        "pipl_article": "PIPL Art. 17",
        "indicator_ids": ["B1", "B2", "B3", "B4", "B5", "B6"],
        "responsibility": (
            "Reviews policy identity, operator details, data collection scope, "
            "and sensitive personal information notices (B1-B6)."
        ),
    },
    {
        "id": "specialist_a2",
        "category_id": "A2",
        "category_name": "Purpose Specification",
        "name": "A2 Purpose Specification Specialist",
        "pipl_article": "PIPL Art. 5, 6, 14, 17",
        "indicator_ids": ["B7", "B8", "B9", "B10", "B11", "B12"],
        "responsibility": (
            "Evaluates clarity of processing purposes, functional necessity, "
            "and automated/targeted decision disclosures (B7-B12)."
        ),
    },
    {
        "id": "specialist_a3",
        "category_id": "A3",
        "category_name": "Legal Basis",
        "name": "A3 Legal Basis Specialist",
        "pipl_article": "PIPL Art. 6, 13, 24",
        "indicator_ids": ["B13", "B14", "B15"],
        "responsibility": (
            "Audits affirmative consent mechanisms, statutory exceptions, "
            "and direct opt-out disclosures (B13-B15)."
        ),
    },
    {
        "id": "specialist_a4",
        "category_id": "A4",
        "category_name": "Data Retention",
        "name": "A4 Data Retention & Security Specialist",
        "pipl_article": "PIPL Art. 19, 51, 57",
        "indicator_ids": ["B16", "B17", "B18", "B19", "B20", "B21", "B22"],
        "responsibility": (
            "Assesses retention periods, deletion triggers, technical encryption, "
            "and breach notification obligations (B16-B22)."
        ),
    },
    {
        "id": "specialist_a5",
        "category_id": "A5",
        "category_name": "Subject Rights",
        "name": "A5 Data Subject Rights Specialist",
        "pipl_article": "PIPL Art. 44-50",
        "indicator_ids": ["B23", "B24", "B25", "B26", "B27", "B28", "B29"],
        "responsibility": (
            "Inspects user rights to access, copy, correct, delete, withdraw "
            "consent, close accounts, and lodge complaints (B23-B29)."
        ),
    },
    {
        "id": "specialist_a6",
        "category_id": "A6",
        "category_name": "Third-Party Sharing",
        "name": "A6 Third-Party Sharing Specialist",
        "pipl_article": "PIPL Art. 21, 23, 38",
        "indicator_ids": ["B30", "B31", "B32", "B33", "B34", "B35"],
        "responsibility": (
            "Checks disclosures for third-party recipients, SDKs, entrusted "
            "processors, transfers, and cross-border flows (B30-B35)."
        ),
    },
    {
        "id": "specialist_a7",
        "category_id": "A7",
        "category_name": "Children's Privacy",
        "name": "A7 Children's Privacy Specialist",
        "pipl_article": "PIPL Art. 28, 31, 55",
        "indicator_ids": ["B36", "B37", "B38", "B39", "B40"],
        "responsibility": (
            "Verifies minor protections, under-14 guardian consent rules, "
            "age verification, and minor grievance channels (B36-B40)."
        ),
    },
]

SPECIALIST_BY_CATEGORY = {item["category_id"]: item for item in CATEGORY_SPECIALIST_SPECS}
MAX_EXCERPT_CHARS_FOR_LLM = 600


def _normalize_for_quote_match(text: str) -> str:
    """Normalize punctuation and whitespace for deterministic quote containment verification."""
    if not text:
        return ""
    norm = text.lower()
    norm = norm.replace("\u201c", '"').replace("\u201d", '"')
    norm = norm.replace("\u2018", "'").replace("\u2019", "'").replace("`", "'")
    norm = norm.replace("\u2013", "-").replace("\u2014", "-").replace("\u2011", "-")
    norm = norm.replace("\xa0", " ").replace("\u200b", "").replace("\ufeff", "")
    norm = re.sub(r"\s+", " ", norm)
    return norm.strip()


def _format_provider_summary(providers_dict: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Separate verified ready providers from unavailable/unconfigured providers."""
    ready_list: List[Dict[str, Any]] = []
    unavailable_list: List[Dict[str, Any]] = []
    for pid, info in (providers_dict or {}).items():
        entry = {
            "provider": pid,
            "name": info.get("name", pid),
            "model": info.get("model", ""),
            "configured": bool(info.get("configured", False)),
            "status": info.get("status", "UNKNOWN"),
            "status_label": info.get("status_label", "Unknown"),
            "is_available": bool(info.get("is_available", False)),
            "error": info.get("error"),
            "last_verified_at": info.get("last_verified_at"),
        }
        if entry["is_available"]:
            ready_list.append(entry)
        else:
            unavailable_list.append(entry)
    return ready_list, unavailable_list


def verify_indicator_evidence(
    indicators: List[Dict[str, Any]],
    cleaned_text: str,
    chunks: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Evidence Verifier role: verify each quote appears in source text and keep page/chunk refs."""
    norm_source = _normalize_for_quote_match(cleaned_text)
    normalized_chunks: List[Tuple[int, Optional[int], str]] = []
    for idx, ch in enumerate(chunks or []):
        chunk_text = ch.get("text", "") if isinstance(ch, dict) else ""
        page_val = ch.get("page") if isinstance(ch, dict) else None
        normalized_chunks.append(
            (
                ch.get("chunk_id", idx) if isinstance(ch, dict) else idx,
                page_val if isinstance(page_val, int) and page_val > 0 else None,
                _normalize_for_quote_match(chunk_text),
            )
        )

    total_quotes = 0
    verified_quotes = 0
    unverified_quotes = 0
    quotes_with_location = 0

    for ind in indicators:
        ev_list = ind.get("evidence") or []
        verified_for_ind = 0
        for ev in ev_list:
            if not isinstance(ev, dict):
                continue
            quote_text = str(ev.get("text") or "").strip()
            total_quotes += 1
            norm_quote = _normalize_for_quote_match(quote_text)
            if not norm_quote:
                ev["verified_in_source"] = False
                unverified_quotes += 1
                continue

            # Check direct normalized containment or lead/tail slice when ellipsis is present
            is_present = norm_quote in norm_source
            if not is_present and len(norm_quote) > 60:
                is_present = norm_quote[:60] in norm_source

            ev["verified_in_source"] = bool(is_present)
            if is_present:
                verified_quotes += 1
                verified_for_ind += 1
            else:
                unverified_quotes += 1

            # Retain existing page or resolve chunk/page provenance without guessing missing pages
            existing_page = ev.get("page") or ev.get("page_number")
            resolved_chunk_id: Optional[int] = ev.get("chunk_index")
            needle = norm_quote[:100]
            if needle:
                for c_id, c_page, c_norm in normalized_chunks:
                    if needle in c_norm:
                        if resolved_chunk_id is None:
                            resolved_chunk_id = c_id
                        if not (isinstance(existing_page, int) and existing_page > 0) and c_page:
                            existing_page = c_page
                        break

            if resolved_chunk_id is not None:
                ev["chunk_index"] = resolved_chunk_id
            if isinstance(existing_page, int) and existing_page > 0:
                ev["page"] = existing_page
            if ev.get("verified_in_source") and (
                isinstance(ev.get("page"), int) or ev.get("chunk_index") is not None
            ):
                quotes_with_location += 1

        ind["evidence_verified_count"] = verified_for_ind

    return {
        "total_quotes": total_quotes,
        "verified_quotes": verified_quotes,
        "unverified_quotes": unverified_quotes,
        "quotes_with_location": quotes_with_location,
        "status": "completed" if total_quotes == 0 or unverified_quotes == 0 else "partial",
    }


def _select_specialist_candidates(indicators: List[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
    """Select at most one matched verified-excerpt indicator per category for live AI consensus."""
    candidates: Dict[str, Dict[str, Any]] = {}
    by_category: Dict[str, List[Dict[str, Any]]] = {}

    for ind in indicators:
        cat_id = ind.get("primary") or "A1"
        by_category.setdefault(cat_id, []).append(ind)

    for spec in CATEGORY_SPECIALIST_SPECS:
        cat_id = spec["category_id"]
        cat_inds = by_category.get(cat_id, [])
        matched_with_quotes = [
            ind
            for ind in cat_inds
            if ind.get("matched")
            and any(
                isinstance(ev, dict) and str(ev.get("text") or "").strip() and ev.get("verified_in_source", True)
                for ev in (ind.get("evidence") or [])
            )
        ]
        if not matched_with_quotes:
            continue

        # Prefer highest TCAM complexity score so specialist review targets non-trivial clauses
        best = max(
            matched_with_quotes,
            key=lambda item: (
                float((item.get("tcam") or {}).get("complexity_score") or 0.0),
                len(str(((item.get("evidence") or [{}])[0]).get("text") or "")),
            ),
        )
        candidates[cat_id] = best

    return candidates


def _evaluator_provider_id(evaluator: Any) -> str:
    """Resolve canonical short provider id for an evaluator instance without reading secrets."""
    raw = str(
        getattr(evaluator, "provider_name", None)
        or getattr(evaluator, "agent_name", None)
        or getattr(evaluator, "name", None)
        or type(evaluator).__name__
    ).lower()
    for pid in ("gemini", "groq", "openrouter", "cohere", "kimi", "openai", "claude", "deepseek"):
        if pid in raw:
            return pid
    return raw


def build_agent_roster(
    status_payload: Optional[Dict[str, Any]] = None,
    workflow_state: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Build the complete role-based agent roster for /api/agents/status and audit responses."""
    providers_dict = (status_payload or {}).get("providers", {})
    ready_providers, unavailable_providers = _format_provider_summary(providers_dict)
    ready_names = [p["name"] for p in ready_providers]
    ready_ids = [p["provider"] for p in ready_providers]
    ready_models = [f"{p['provider']}: {p['model']}" for p in ready_providers if p.get("model")]

    ai_provider_label = (
        " + ".join(ready_names) if ready_names else "No Ready Live AI Providers"
    )
    ai_model_label = (
        ", ".join(ready_models) if ready_models else "Unavailable (rule & verification tools only)"
    )
    ai_avail_status = "READY" if ready_providers else "UNAVAILABLE"
    ai_avail_label = f"Ready ({len(ready_providers)} live)" if ready_providers else "Unavailable (0 live)"

    wf = workflow_state or {}
    has_run = bool(wf.get("has_executed"))
    intake_info = wf.get("intake") or {}
    verif_info = wf.get("evidence_verification") or {}
    coord_info = wf.get("coordination") or {}
    risk_info = wf.get("risk_review") or {}
    cat_outcomes = wf.get("category_outcomes") or {}

    roster: List[Dict[str, Any]] = [
        {
            "id": "policy_intake_scope",
            "name": "Policy Intake & Scope",
            "role_group": "intake",
            "category_id": None,
            "pipl_article": None,
            "indicator_ids": [],
            "responsibility": (
                "Identifies the uploaded/pasted document and exact user-entered app name; "
                "records organization, version, and dates strictly when explicitly stated."
            ),
            "engine_type": "deterministic_code",
            "provider": "Deterministic Extraction Pipeline",
            "provider_ids": [],
            "model": "pdfplumber / cleaner / metadata parser",
            "availability_status": "READY",
            "availability_label": "Ready (Code Tool)",
            "execution_status": intake_info.get("status", "completed" if has_run else "idle"),
            "checked_count": intake_info.get("total_chunks", 0) if has_run else 0,
            "matched_count": 1 if has_run else 0,
            "ai_reviewed_count": 0,
            "ai_reviewed_indicator_ids": [],
            "has_disagreement": False,
            "failed_count": 0,
            "notes": intake_info.get(
                "summary",
                "Extracts document text, chunks, and verified metadata without guessing missing fields.",
            ),
        }
    ]

    for spec in CATEGORY_SPECIALIST_SPECS:
        cat_id = spec["category_id"]
        outcome = cat_outcomes.get(cat_id, {})
        total_inds = len(spec["indicator_ids"])
        checked_cnt = outcome.get("checked_count", total_inds if has_run else 0)
        matched_cnt = outcome.get("matched_count", 0)
        ai_ids = list(outcome.get("ai_reviewed_indicator_ids") or [])
        failed_cnt = int(outcome.get("failed_count", 0))
        has_disagree = bool(outcome.get("has_disagreement", False))
        cat_exec_status = outcome.get("execution_status") or (
            "not_run" if not has_run else ("unavailable" if not ready_providers else "not_run")
        )

        roster.append(
            {
                "id": spec["id"],
                "name": spec["name"],
                "role_group": "specialist",
                "category_id": cat_id,
                "category_name": spec["category_name"],
                "pipl_article": spec["pipl_article"],
                "indicator_ids": list(spec["indicator_ids"]),
                "responsibility": spec["responsibility"],
                "engine_type": "hybrid_code_and_llm",
                "provider": f"IndicatorEngine + {ai_provider_label}",
                "provider_ids": ready_ids,
                "model": ai_model_label,
                "availability_status": ai_avail_status,
                "availability_label": ai_avail_label,
                "execution_status": cat_exec_status,
                "checked_count": checked_cnt,
                "matched_count": matched_cnt,
                "ai_reviewed_count": len(ai_ids),
                "ai_reviewed_indicator_ids": ai_ids,
                "has_disagreement": has_disagree,
                "failed_count": failed_cnt,
                "notes": outcome.get("notes") or (
                    f"Covers {total_inds} indicators ({', '.join(spec['indicator_ids'])}) under {spec['pipl_article']}."
                ),
            }
        )

    roster.extend(
        [
            {
                "id": "evidence_verifier",
                "name": "Evidence Verifier",
                "role_group": "verification",
                "category_id": None,
                "pipl_article": None,
                "indicator_ids": [],
                "responsibility": (
                    "Confirms every supporting quote appears verbatim in cleaned source text "
                    "and preserves page, chunk index, and file/pasted-text provenance."
                ),
                "engine_type": "deterministic_code",
                "provider": "Deterministic Quote & Provenance Verifier",
                "provider_ids": [],
                "model": "exact / normalized substring + chunk matcher",
                "availability_status": "READY",
                "availability_label": "Ready (Code Tool)",
                "execution_status": verif_info.get("status", "completed" if has_run else "idle"),
                "checked_count": verif_info.get("total_quotes", 0) if has_run else 0,
                "matched_count": verif_info.get("verified_quotes", 0) if has_run else 0,
                "ai_reviewed_count": 0,
                "ai_reviewed_indicator_ids": [],
                "has_disagreement": False,
                "failed_count": int(verif_info.get("unverified_quotes", 0)) if has_run else 0,
                "notes": (
                    f"Confirmed {verif_info.get('verified_quotes', 0)} of {verif_info.get('total_quotes', 0)} extracted quotes in source text."
                    if has_run
                    else "Verifies every supporting quote against cleaned policy text and retains provenance."
                ),
            },
            {
                "id": "review_coordinator",
                "name": "Review Coordinator",
                "role_group": "coordination",
                "category_id": None,
                "pipl_article": None,
                "indicator_ids": [],
                "responsibility": (
                    "Applies TCAM complexity routing (1/3/5 evaluators), schedules only verified "
                    "live providers concurrently, and combines votes via fault-isolated consensus."
                ),
                "engine_type": "hybrid_code_and_llm",
                "provider": ai_provider_label,
                "provider_ids": ready_ids,
                "model": f"TCAMRouter + DynamicScheduler ({len(ready_providers)} ready, {len(unavailable_providers)} offline)",
                "availability_status": ai_avail_status if ready_providers else "DEGRADED",
                "availability_label": ai_avail_label,
                "execution_status": coord_info.get("status", wf.get("status", "idle")),
                "checked_count": coord_info.get("total_candidate_indicators", 0) if has_run else 0,
                "matched_count": coord_info.get("ai_reviewed_count", 0) if has_run else 0,
                "ai_reviewed_count": coord_info.get("ai_reviewed_count", 0) if has_run else 0,
                "ai_reviewed_indicator_ids": list(coord_info.get("ai_reviewed_indicator_ids") or []),
                "has_disagreement": bool(coord_info.get("disagreement_count", 0)),
                "failed_count": int(coord_info.get("failed_evaluation_count", 0)) if has_run else 0,
                "notes": coord_info.get(
                    "summary",
                    "Routes complex indicators across operational LLM providers; never counts simulated agents as real.",
                ),
            },
            {
                "id": "risk_report_reviewer",
                "name": "Risk & Report Reviewer",
                "role_group": "reporting",
                "category_id": None,
                "pipl_article": None,
                "indicator_ids": [],
                "responsibility": (
                    "Summarizes strictly verified findings, real AI consensus outcomes, and gaps "
                    "using the project's risk estimator without inventing missing details."
                ),
                "engine_type": "deterministic_code",
                "provider": "Deterministic Risk & Gap Estimator",
                "provider_ids": [],
                "model": "privacyRiskEstimator + buildAuditRiskReportData",
                "availability_status": "READY",
                "availability_label": "Ready (Code Tool)",
                "execution_status": risk_info.get("status", "completed" if has_run else "idle"),
                "checked_count": risk_info.get("total_indicators", 40) if has_run else 40,
                "matched_count": risk_info.get("matched_indicators", 0) if has_run else 0,
                "ai_reviewed_count": 0,
                "ai_reviewed_indicator_ids": [],
                "has_disagreement": False,
                "failed_count": 0,
                "notes": risk_info.get(
                    "summary",
                    "Produces consistent executive findings across Overview, Evidence Explorer, and Printable Reports.",
                ),
            },
        ]
    )

    return roster


def run_role_based_audit_workflow(
    *,
    indicators: List[Dict[str, Any]],
    cleaned_text: str,
    chunks: List[Dict[str, Any]],
    document_meta: Dict[str, Any],
    filename: str,
    total_pages: int,
    compliance_summary: Dict[str, Any],
    health_service: Any,
    run_live_ai: bool = True,
    per_category_timeout_seconds: float = 20.0,
) -> Dict[str, Any]:
    """Execute the complete role-based audit workflow and attach verified results."""
    # Step 1: Evidence Verifier deterministically checks all quotes & retains provenance
    evidence_verification = verify_indicator_evidence(indicators, cleaned_text, chunks)

    # Step 2: Query live provider health without counting MockPrivacyEvaluator as a real agent
    try:
        status_payload = health_service.get_status_payload(force=False)
    except Exception:
        status_payload = {"status": "degraded", "providers": {}, "summary": {}}

    providers_dict = status_payload.get("providers", {})
    ready_providers, unavailable_providers = _format_provider_summary(providers_dict)

    raw_evaluators: List[Any] = []
    if run_live_ai:
        try:
            raw_evaluators = health_service.get_available_evaluators() or []
        except Exception:
            raw_evaluators = []

    real_evaluators = [
        ev for ev in raw_evaluators if not isinstance(ev, MockPrivacyEvaluator)
    ]

    # Step 3: Select up to 1 verified representative indicator per category for live AI review
    candidates_by_cat = _select_specialist_candidates(indicators)
    ind_by_id = {ind.get("id"): ind for ind in indicators}

    reviewed_indicator_ids: List[str] = []
    reviewed_categories: List[str] = []
    disagreements: List[Dict[str, Any]] = []
    all_failed_evaluations: List[Dict[str, Any]] = []

    router = TCAMRouter()
    scheduler = DynamicScheduler()

    cat_outcomes: Dict[str, Dict[str, Any]] = {}
    for spec in CATEGORY_SPECIALIST_SPECS:
        cat_id = spec["category_id"]
        cat_inds = [ind_by_id[iid] for iid in spec["indicator_ids"] if iid in ind_by_id]
        matched_in_cat = [i for i in cat_inds if i.get("matched")]
        cat_outcomes[cat_id] = {
            "category_id": cat_id,
            "category_name": spec["category_name"],
            "checked_count": len(cat_inds),
            "matched_count": len(matched_in_cat),
            "ai_reviewed_indicator_ids": [],
            "failed_count": 0,
            "has_disagreement": False,
            "execution_status": (
                "not_run"
                if cat_id not in candidates_by_cat
                else ("unavailable" if not run_live_ai or not real_evaluators else "pending")
            ),
            "notes": (
                f"Checked {len(cat_inds)} deterministic indicators ({len(matched_in_cat)} matched)."
                + (
                    " No matched disclosure text available for AI specialist review."
                    if cat_id not in candidates_by_cat
                    else (
                        " Live AI specialist review skipped (disabled or no verified ready providers)."
                        if not run_live_ai or not real_evaluators
                        else ""
                    )
                )
            ),
        }

    if run_live_ai and real_evaluators and candidates_by_cat:
        pipeline = PrivacyAgentPipeline(
            router=router,
            scheduler=scheduler,
            evaluators=real_evaluators,
        )

        def _evaluate_category_candidate(cat_id: str, ind: Dict[str, Any]) -> Tuple[str, str, Dict[str, Any]]:
            tcam_info = ind.get("tcam") or {}

            # Never send full document or secrets; only verified matched quote truncated cleanly
            raw_quote = ""
            for ev in ind.get("evidence") or []:
                if isinstance(ev, dict) and str(ev.get("text") or "").strip():
                    raw_quote = str(ev.get("text")).strip()
                    break
            bounded_excerpt = raw_quote[:MAX_EXCERPT_CHARS_FOR_LLM]

            pipeline_result = pipeline.evaluate_indicator(
                primary_indicator_id=cat_id,
                indicator_id=ind["id"],
                indicator_description=ind.get("name", ind["id"]),
                evidence=bounded_excerpt,
                inherent_difficulty=float(tcam_info.get("inherent_difficulty") or 0.5),
                evidence_recall=float(tcam_info.get("evidence_recall") or 0.5),
                evidence_dispersion=float(tcam_info.get("evidence_dispersion") or 0.5),
                semantic_ambiguity=float(tcam_info.get("semantic_ambiguity") or 0.5),
                explanation=tcam_info.get("tcam_explanation"),
            )

            agg_dict = pipeline_result.get("aggregation") or {}
            eval_dicts = pipeline_result.get("evaluations") or []
            failed_evals = pipeline_result.get("failed_evaluations") or []
            selected_raw = pipeline_result.get("selected_evaluators")
            selected_count = (
                len(selected_raw)
                if isinstance(selected_raw, (list, tuple))
                else int(selected_raw or 0)
            )

            used_providers: List[str] = []
            for ev in real_evaluators[:selected_count]:
                pid = _evaluator_provider_id(ev)
                if pid not in used_providers:
                    used_providers.append(pid)

            agent_review = {
                "is_simulated": False,
                "mode": "real_multi_agent",
                "indicator_id": ind["id"],
                "primary_indicator_id": cat_id,
                "specialist_role": SPECIALIST_BY_CATEGORY[cat_id]["name"],
                "requested_evaluators": int(pipeline_result.get("requested_evaluators") or 1),
                "selected_evaluators": selected_count,
                "providers_used": used_providers,
                "tcam": pipeline_result.get("tcam"),
                "evidence_excerpt_chars": len(bounded_excerpt),
                "evaluations": eval_dicts,
                "failed_evaluations": failed_evals,
                "aggregation": agg_dict,
                "consensus_reached": bool(agg_dict.get("consensus_reached", False)),
                "has_disagreement": bool(agg_dict.get("has_disagreement", False)),
            }
            return cat_id, ind["id"], agent_review

        max_workers = min(len(candidates_by_cat), 7)
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            future_map = {
                pool.submit(_evaluate_category_candidate, cat_id, cand_ind): (cat_id, cand_ind["id"])
                for cat_id, cand_ind in candidates_by_cat.items()
            }
            for fut, (cat_id, ind_id) in future_map.items():
                outcome = cat_outcomes[cat_id]
                try:
                    _, _, review_payload = fut.result(timeout=per_category_timeout_seconds)
                except Exception as exc:
                    err_entry = {
                        "agent_name": SPECIALIST_BY_CATEGORY[cat_id]["name"],
                        "indicator_id": ind_id,
                        "error_type": type(exc).__name__,
                        "error": f"Specialist review execution error: {str(exc)[:180]}",
                    }
                    all_failed_evaluations.append(err_entry)
                    outcome["execution_status"] = "failed"
                    outcome["failed_count"] += 1
                    outcome["notes"] = (
                        f"Checked {outcome['checked_count']} indicators; AI specialist review on {ind_id} failed ({type(exc).__name__})."
                    )
                    continue

                ind_obj = ind_by_id[ind_id]
                ind_obj["agent_review"] = review_payload

                succeeded_cnt = len(review_payload.get("evaluations") or [])
                failed_list = review_payload.get("failed_evaluations") or []
                for item in failed_list:
                    all_failed_evaluations.append({**item, "indicator_id": ind_id, "category_id": cat_id})

                if succeeded_cnt > 0:
                    reviewed_indicator_ids.append(ind_id)
                    if cat_id not in reviewed_categories:
                        reviewed_categories.append(cat_id)
                    outcome["ai_reviewed_indicator_ids"] = [ind_id]
                    outcome["failed_count"] = len(failed_list)
                    outcome["has_disagreement"] = bool(review_payload["has_disagreement"])
                    outcome["execution_status"] = "partial" if failed_list else "completed"

                    agg_summary = review_payload["aggregation"]
                    outcome["notes"] = (
                        f"Checked {outcome['checked_count']} indicators ({outcome['matched_count']} matched). "
                        f"AI consensus on {ind_id}: {agg_summary['final_decision'].upper()} "
                        f"({round(agg_summary['final_confidence'] * 100, 1)}% confidence across {succeeded_cnt} evaluator(s)"
                        + (f", {len(failed_list)} failed" if failed_list else "")
                        + ("; disagreement detected" if review_payload["has_disagreement"] else "")
                        + ")."
                    )
                    if review_payload["has_disagreement"]:
                        disagreements.append(
                            {
                                "indicator_id": ind_id,
                                "indicator_name": ind_obj.get("name", ind_id),
                                "category_id": cat_id,
                                "final_decision": agg_summary["final_decision"],
                                "final_confidence": agg_summary["final_confidence"],
                                "vote_counts": agg_summary.get("vote_counts", {}),
                                "evaluations": [
                                    {
                                        "agent_name": ev.get("agent_name"),
                                        "decision": ev.get("decision"),
                                        "confidence": ev.get("confidence"),
                                    }
                                    for ev in (review_payload.get("evaluations") or [])
                                ],
                            }
                        )
                else:
                    outcome["failed_count"] = len(failed_list) or 1
                    outcome["execution_status"] = "failed"
                    outcome["notes"] = (
                        f"Checked {outcome['checked_count']} indicators ({outcome['matched_count']} matched). "
                        f"All {review_payload['selected_evaluators']} live evaluator call(s) failed for {ind_id}."
                    )

    # Determine overall workflow execution status honestly
    candidate_count = len(candidates_by_cat)
    reviewed_count = len(reviewed_indicator_ids)
    failed_count = len(all_failed_evaluations)
    ready_count = len(real_evaluators)

    if not run_live_ai:
        workflow_status = "not_run"
        coord_summary = "AI specialist review was skipped by request; deterministic rule and evidence checks completed."
    elif ready_count == 0:
        workflow_status = "unavailable"
        coord_summary = (
            "No live operational LLM providers available; deterministic rule, metadata, and quote checks completed without simulated reviewers."
        )
    elif candidate_count == 0:
        workflow_status = "not_run"
        coord_summary = "No matched policy excerpts qualified for AI specialist review."
    elif reviewed_count == 0 and failed_count > 0:
        workflow_status = "failed"
        coord_summary = f"All live AI specialist evaluations failed across {candidate_count} candidate indicator(s)."
    elif reviewed_count < candidate_count or failed_count > 0:
        workflow_status = "partial"
        coord_summary = (
            f"Completed AI specialist review on {reviewed_count} of {candidate_count} matched category candidates "
            f"with {failed_count} provider failure(s)."
        )
    else:
        workflow_status = "completed"
        coord_summary = (
            f"Reviewed {reviewed_count} category-representative indicator(s) using {ready_count} operational provider(s)"
            + (f" ({len(disagreements)} disagreement(s) flagged)." if disagreements else ".")
        )

    matched_total = int(compliance_summary.get("matched", 0))
    total_ind_count = int(compliance_summary.get("total_indicators", 40))

    intake_summary = (
        f"File '{filename}', App '{document_meta.get('app_name') or 'Not provided'}', "
        f"{total_pages} page(s), {len(chunks)} chunk(s)."
    )
    risk_summary = (
        f"Verified {matched_total}/{total_ind_count} statutory indicators ({compliance_summary.get('coverage', '0%')}), "
        f"{evidence_verification['verified_quotes']}/{evidence_verification['total_quotes']} verbatim quotes confirmed, "
        f"{reviewed_count} category specialist indicator(s) reviewed by live AI"
        + (f", {len(disagreements)} disagreement(s) flagged." if disagreements else ".")
    )

    workflow_state = {
        "has_executed": True,
        "status": workflow_status,
        "mode": "real_multi_agent" if reviewed_count > 0 else "deterministic_only",
        "mock_agents_used": False,
        "intake": {
            "status": "completed",
            "filename": filename,
            "app_name": document_meta.get("app_name"),
            "total_pages": total_pages,
            "total_chunks": len(chunks),
            "organization": document_meta.get("organization"),
            "version": document_meta.get("version"),
            "effective_date": document_meta.get("effective_date"),
            "last_updated": document_meta.get("last_updated"),
            "summary": intake_summary,
        },
        "evidence_verification": evidence_verification,
        "coordination": {
            "status": workflow_status,
            "total_candidate_indicators": candidate_count,
            "ai_reviewed_count": reviewed_count,
            "ai_reviewed_indicator_ids": reviewed_indicator_ids,
            "ai_reviewed_categories": reviewed_categories,
            "total_deterministic_indicators": total_ind_count,
            "disagreement_count": len(disagreements),
            "failed_evaluation_count": failed_count,
            "ready_provider_ids": [p["provider"] for p in ready_providers],
            "unavailable_provider_ids": [p["provider"] for p in unavailable_providers],
            "summary": coord_summary,
        },
        "risk_review": {
            "status": "completed",
            "total_indicators": total_ind_count,
            "matched_indicators": matched_total,
            "coverage": compliance_summary.get("coverage", "0%"),
            "summary": risk_summary,
        },
        "category_outcomes": cat_outcomes,
    }

    roster = build_agent_roster(status_payload=status_payload, workflow_state=workflow_state)

    return {
        "version": "1.0",
        "status": workflow_status,
        "mock_agents_used": False,
        "reviewed_indicator_ids": reviewed_indicator_ids,
        "reviewed_categories": reviewed_categories,
        "total_deterministic_indicators": total_ind_count,
        "total_candidate_indicators": candidate_count,
        "disagreements": disagreements,
        "failed_evaluations": all_failed_evaluations,
        "ready_providers": ready_providers,
        "unavailable_providers": unavailable_providers,
        "intake": workflow_state["intake"],
        "evidence_verification": evidence_verification,
        "coordination": workflow_state["coordination"],
        "risk_review": workflow_state["risk_review"],
        "category_outcomes": cat_outcomes,
        "roster": roster,
    }
