from sqlalchemy.orm import Session

from backend.database import SessionLocal
from backend.models import AuditRecord
from backend.object_storage import ObjectStorageError, delete_policy_file, upload_policy_file


def persist_audit_response(
    response_data: dict,
    *,
    audit_name: str,
    source_type: str,
    policy_text: str,
    file_content: bytes | None = None,
    filename: str | None = None,
    content_type: str | None = None,
) -> dict:
    document = response_data.get("document") or {}
    audit_id = str(response_data.get("document_id") or document.get("document_id") or "")
    if not audit_id:
        raise RuntimeError("The audit response did not include a document ID.")

    storage_key = None
    storage_error = None
    if file_content is not None:
        try:
            storage_key = upload_policy_file(
                file_content,
                filename or document.get("filename") or "policy-document",
                content_type or "application/octet-stream",
                audit_id,
            )
        except ObjectStorageError as exc:
            storage_error = str(exc)
            print("Object storage upload warning:", storage_error)

    summary = response_data.get("compliance_summary") or {}
    coverage = summary.get("coverage")
    try:
        coverage_percent = float(str(coverage).strip().rstrip("%"))
    except (TypeError, ValueError):
        coverage_percent = None

    evidence_count = summary.get("matched")
    try:
        evidence_count = int(evidence_count) if evidence_count is not None else None
    except (TypeError, ValueError):
        evidence_count = None

    # Keep the full indicator evidence and scores; chunks are rebuilt from policy_text.
    saved_analysis = {
        key: value
        for key, value in response_data.items()
        if key not in {"chunks", "persistence"}
    }

    db: Session = SessionLocal()
    try:
        db.add(
            AuditRecord(
                id=audit_id,
                audit_name=audit_name[:255],
                document_name=(filename or audit_name)[:255],
                source_type=source_type[:20],
                file_storage_key=storage_key,
                policy_text=policy_text,
                coverage_percent=coverage_percent,
                evidence_count=evidence_count,
                analysis_json=saved_analysis,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        if storage_key:
            try:
                delete_policy_file(storage_key)
            except Exception:
                pass
        raise
    finally:
        db.close()

    response_data["persistence"] = {
        "saved": True,
        "database": "PostgreSQL",
        "file_saved": storage_key is not None,
    }
    if storage_error:
        response_data["persistence"]["file_storage_warning"] = storage_error
    return response_data
