import importlib
import os
import sys
import io
import types
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from uuid import uuid4

import tempfile


# Ensure both backend directory and project root are on sys.path
_BACKEND_DIR = Path(__file__).resolve().parent
_PROJECT_ROOT = _BACKEND_DIR.parent
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))
# When deployed as an isolated Vercel service (root: "backend"), alias the "backend" package
# to _BACKEND_DIR so internal `from backend.*` imports resolve without modifying submodules.
if "backend" not in sys.modules and not (_PROJECT_ROOT / "backend" / "__init__.py").exists():
    _backend_pkg = types.ModuleType("backend")
    _backend_pkg.__path__ = [str(_BACKEND_DIR)]
    _backend_pkg.__file__ = str(_BACKEND_DIR / "__init__.py")
    sys.modules["backend"] = _backend_pkg

from typing import Optional

from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.audit_persistence import persist_audit_response
from backend.database import Base, engine as database_engine
from backend.security import enforce_ai_endpoint_guard

try:
    from backend.vector_store.search_service import SemanticSearchService
except ImportError:
    from vector_store.search_service import SemanticSearchService

from ingestion.pdf_parser import extract_text_from_pdf
from ingestion.cleaner import clean_text
from ingestion.chunker import create_chunks
from indicators.indicator_engine import IndicatorEngine
from agents.tcam_metrics import compute_automated_tcam_metrics
from agents.tcam_router import TCAMRouter
import re


# =========================================================
# INITIALIZE INDICATOR ENGINE
# =========================================================

engine = IndicatorEngine()
semantic_search = SemanticSearchService()
_tcam_router = TCAMRouter()


def extract_policy_metadata(indicators: list, filename: str, cleaned_text: str = "") -> dict:
    """Extract key document metadata from evidence passages and document text where available."""
    meta = {
        "policy_name": filename,
        "organization": "Unknown Organization",
        "version": "Not Specified",
        "effective_date": "Not Specified",
        "last_updated": "Not Specified",
    }
    for ind in indicators:
        if not ind.get("matched") or not ind.get("evidence"):
            continue
        ev = ind["evidence"][0].get("text", "")
        ind_id = ind.get("id")
        if ind_id == "B1" and meta["policy_name"] == filename:
            m = re.search(r"(?:privacy policy name|document title|policy name)[:\s]+([^.\n\r]+)", ev, re.IGNORECASE)
            if m:
                meta["policy_name"] = m.group(1).strip()
        elif ind_id == "B5" and meta["organization"] == "Unknown Organization":
            m = re.search(r"(?:data controller|company|organization|entity)[:\s]+([^.\n\r]+)", ev, re.IGNORECASE)
            if m:
                meta["organization"] = m.group(1).strip()
        elif ind_id == "B2" and meta["version"] == "Not Specified":
            m = re.search(r"(?:version(?:\s*number)?|v)[:\s]+([0-9a-zA-Z._-]+)", ev, re.IGNORECASE)
            if m:
                meta["version"] = m.group(1).strip()
        elif ind_id == "B3" and meta["effective_date"] == "Not Specified":
            m = re.search(r"(?:effective date|effective from)[:\s]+([^.\n\r]+)", ev, re.IGNORECASE)
            if m:
                meta["effective_date"] = m.group(1).strip()
        elif ind_id == "B4" and meta["last_updated"] == "Not Specified":
            m = re.search(r"(?:last updated|update date|revision date)[:\s]+([^.\n\r]+)", ev, re.IGNORECASE)
            if m:
                meta["last_updated"] = m.group(1).strip()

    # If not found in indicator evidence, inspect policy preamble text
    if cleaned_text:
        preamble = cleaned_text[:2500]
        if meta["organization"] == "Unknown Organization":
            m = re.search(r"(?:data controller|company|organization|entity)[:\s]+([^\n\r.]+)", preamble, re.IGNORECASE)
            if m:
                meta["organization"] = m.group(1).strip()
        if meta["version"] == "Not Specified":
            m = re.search(r"(?:policy\s*version|version(?:\s*number)?|v)[:\s]+([0-9a-zA-Z._-]+)", preamble, re.IGNORECASE)
            if m:
                meta["version"] = m.group(1).strip()
        if meta["effective_date"] == "Not Specified":
            m = re.search(r"(?:effective(?:\s*date)?|effective\s*from)[:\s]+([^\n\r.]+)", preamble, re.IGNORECASE)
            if m:
                meta["effective_date"] = m.group(1).strip()
        if meta["last_updated"] == "Not Specified":
            m = re.search(r"(?:last\s*updated|revision\s*date)[:\s]+([^\n\r.]+)", preamble, re.IGNORECASE)
            if m:
                meta["last_updated"] = m.group(1).strip()

    return meta


def _attach_app_name(response_data: dict, app_name: Optional[str]) -> Optional[str]:
    """Attach the user-entered app name exactly as entered without guessing from policy text."""
    entered = app_name.strip() if isinstance(app_name, str) and app_name.strip() else None
    doc = response_data.setdefault("document", {})
    meta = doc.get("metadata")
    if not isinstance(meta, dict):
        meta = {}
        doc["metadata"] = meta
    meta["app_name"] = entered
    return entered


def _attach_role_based_agent_workflow(
    response_data: dict,
    cleaned_text: str,
    execute_live_ai: bool = True,
) -> dict:
    """Attach role-based multi-agent audit workflow state and per-indicator consensus reviews."""
    from backend.agents.audit_workflow import run_role_based_audit_workflow
    from backend.agents.provider_health import global_health_service

    doc = response_data.get("document", {})
    workflow = run_role_based_audit_workflow(
        indicators=response_data.get("indicators", []),
        cleaned_text=cleaned_text,
        chunks=response_data.get("chunks", []),
        document_meta=doc.get("metadata") or {},
        filename=doc.get("filename", "Policy Document"),
        total_pages=int(doc.get("total_pages") or 0),
        compliance_summary=response_data.get("compliance_summary", {}),
        health_service=global_health_service,
        run_live_ai=execute_live_ai,
    )
    response_data["agent_workflow"] = workflow
    return workflow


def enrich_analysis_with_tcam(indicators: list, chunks: list, filename: str, cleaned_text: str = "") -> tuple[dict, dict, dict]:
    """Calculate benchmark-calibrated TCAM metrics and evidence quality for all indicators."""
    meta = extract_policy_metadata(indicators, filename, cleaned_text)
    quality_counts = {"Strong": 0, "Medium": 0, "Weak": 0, "Missing": 0}
    budget_counts = {"1": 0, "3": 0, "5": 0}

    total_doc_chunks = len(chunks) if chunks else 10

    for ind in indicators:
        ev_text = ind["evidence"][0]["text"] if ind.get("evidence") else ""
        metrics = compute_automated_tcam_metrics(
            indicator_id=ind["id"],
            indicator_description=ind["name"],
            primary_indicator_id=ind.get("primary", "A1"),
            evidence_text=ev_text,
            retrieved_chunks=None,
            total_document_chunks=total_doc_chunks,
        )
        tcam_res = _tcam_router.route(
            primary_indicator_id=ind.get("primary", "A1"),
            inherent_difficulty=metrics.inherent_difficulty,
            evidence_recall=metrics.evidence_recall,
            evidence_dispersion=metrics.evidence_dispersion,
            semantic_ambiguity=metrics.semantic_ambiguity,
            explanation=metrics.to_dict(),
            referenced_chunks=metrics.referenced_chunks,
        )

        if not ind.get("matched") or not ev_text:
            quality = "Missing"
        elif metrics.evidence_recall >= 0.70 and metrics.semantic_ambiguity <= 0.35:
            quality = "Strong"
        elif metrics.evidence_recall >= 0.40:
            quality = "Medium"
        else:
            quality = "Weak"

        ind["tcam"] = tcam_res.to_dict()
        ind["evidence_quality"] = quality
        quality_counts[quality] += 1
        budget_counts[str(tcam_res.evaluator_count)] += 1

    return meta, quality_counts, budget_counts


# =========================================================
# INITIALIZE FASTAPI APPLICATION
# =========================================================

app = FastAPI(
    title="Privacy Compliance AI",
    description=(
        "Multi-AI Agent Oriented Privacy Policy Compliance "
        "Checking for Mobile IoT Systems"
    ),
    version="0.1.0"
)


@app.on_event("startup")
def create_database_tables():
    Base.metadata.create_all(bind=database_engine)


# =========================================================
# CORS CONFIGURATION
# =========================================================

def _get_cors_origins() -> list[str]:
    """Build allowed CORS origins for local dev servers, Vercel previews, and production."""
    origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://privacy-compliance-ai.vercel.app",
    ]
    for env_var in ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
        host = os.getenv(env_var, "").strip()
        if host:
            url = host if host.startswith(("http://", "https://")) else f"https://{host}"
            if url not in origins:
                origins.append(url)
    extra = os.getenv("CORS_ALLOWED_ORIGINS", "")
    for origin in extra.split(","):
        cleaned = origin.strip().rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)
    return origins


app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


# =========================================================
# ROOT ENDPOINT
# =========================================================

@app.get("/")
def read_root():
    return {
        "message": (
            "Welcome to Privacy Compliance AI API. "
            "Visit /docs for the API documentation."
        )
    }


# =========================================================
# HEALTH CHECK ENDPOINT
# =========================================================

@app.get("/api/health")
def health_check():
    return {
        "status": "online",
        "project": "Privacy Compliance AI",
        "version": "0.1.0"
    }


# =========================================================
# PDF UPLOAD AND COMPLIANCE ANALYSIS
# =========================================================

@app.post("/api/policy/upload")
async def upload_policy(
    file: UploadFile = File(...),
    app_name: Optional[str] = Form(default=None),
    enrich_tcam: bool = False,
    run_agents: bool = True,
    request: Request = None,
):
    enforce_ai_endpoint_guard(
        request,
        bucket="ai_audit",
        default_limit=10,
        env_var="RATE_LIMIT_AI_PER_MIN",
    )

    # STEP 1: Validate uploaded file
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed."
        )

    if file.content_type not in (
        "application/pdf",
        "application/octet-stream"
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid file content type. Please upload a PDF."
        )

    temp_file_path = None

    try:
        # STEP 2: Read uploaded PDF with size limit
        file_content = await _read_upload_with_limit(file)

        if not file_content:
            raise HTTPException(
                status_code=400,
                detail="The uploaded PDF is empty."
            )

        # STEP 3: Save PDF temporarily
        with tempfile.NamedTemporaryFile(
            delete=False,
            suffix=".pdf"
        ) as temp_file:
            temp_file.write(file_content)
            temp_file_path = temp_file.name

        # STEP 4: Extract text from PDF
        result = extract_text_from_pdf(temp_file_path)

        extracted_text = result.get("text", "")

        if not extracted_text or not extracted_text.strip():
            raise HTTPException(
                status_code=422,
                detail=(
                    "No readable text was extracted from the PDF. "
                    "Please upload a text-based PDF."
                )
            )

        # STEP 5: Clean extracted text
        cleaned_text = clean_text(extracted_text)

        # STEP 6: Create overlapping text chunks
        chunks = create_chunks(
            cleaned_text,
            chunk_size=200,
            overlap=30
        )

        # STEP 7: Index chunks for semantic search
        document_id = str(uuid4())
        indexed_chunks = 0
        if chunks:
            try:
                indexed_chunks = semantic_search.index_document(document_id, chunks)
            except Exception as index_err:
                print("Semantic indexing error:", repr(index_err))

        # STEP 8: DEBUG INFORMATION
        print("\n" + "=" * 60)
        print("PDF COMPLIANCE ANALYSIS DEBUG")
        print("=" * 60)

        print("Filename:", file.filename)
        print("Document ID:", document_id)
        print("Indexed chunks:", indexed_chunks)
        print("Extracted characters:", len(extracted_text))
        print("Cleaned characters:", len(cleaned_text))
        print("Total pages:", result.get("total_pages"))
        print("Total chunks:", len(chunks))

        print("\nFirst 500 characters of cleaned text:")
        print(cleaned_text[:500])

        # STEP 9: Analyze the complete cleaned document
        analysis = engine.analyze_policy(cleaned_text)

        print("\nIndicator analysis results:")
        print("Total indicators:", analysis["total_indicators"])
        print("Found:", analysis["found"])
        print("Not found:", analysis["not_found"])
        print("Coverage:", analysis["coverage"])

        # Print every matched indicator for debugging
        print("\nMatched indicator IDs:")

        matched_indicators = [
            item["id"]
            for item in analysis["results"]
            if item.get("matched", False)
        ]

        print(matched_indicators)
        print("=" * 60 + "\n")

        # STEP 10: Return analysis results and persist the audit
        if enrich_tcam:
            policy_meta, quality_counts, budget_counts = enrich_analysis_with_tcam(
                analysis["results"],
                chunks,
                file.filename,
                cleaned_text
            )
            response_data = {
                "status": "success",
                "document_id": document_id,
                "indexed_chunks": indexed_chunks,
                "document": {
                    "document_id": document_id,
                    "filename": file.filename,
                    "total_pages": result.get("total_pages", 0),
                    "total_characters": len(cleaned_text),
                    "total_chunks": len(chunks),
                    "indexed_chunks": indexed_chunks,
                    "metadata": policy_meta,
                },
                "compliance_summary": {
                    "total_indicators": analysis["total_indicators"],
                    "matched": analysis["found"],
                    "not_matched": analysis["not_found"],
                    "coverage": analysis["coverage"],
                    "quality_distribution": quality_counts,
                    "tcam_budget_distribution": budget_counts,
                },
                "indicators": analysis["results"],
                "chunks": chunks,
            }
        else:
            response_data = {
                "status": "success",
                "document_id": document_id,
                "indexed_chunks": indexed_chunks,
                "document": {
                    "document_id": document_id,
                    "filename": file.filename,
                    "total_pages": result.get("total_pages", 0),
                    "total_characters": len(cleaned_text),
                    "total_chunks": len(chunks),
                    "indexed_chunks": indexed_chunks,
                },
                "compliance_summary": {
                    "total_indicators": analysis["total_indicators"],
                    "matched": analysis["found"],
                    "not_matched": analysis["not_found"],
                    "coverage": analysis["coverage"],
                },
                "indicators": analysis["results"],
                "chunks": chunks,
            }

        _attach_app_name(response_data, app_name)
        if enrich_tcam:
            _attach_role_based_agent_workflow(
                response_data,
                cleaned_text,
                execute_live_ai=run_agents,
            )

        return persist_audit_response(
            response_data,
            audit_name=file.filename,
            source_type="pdf",
            policy_text=cleaned_text,
            file_content=file_content,
            filename=file.filename,
            content_type=file.content_type or "application/pdf",
        )

    except HTTPException:
        # Preserve intentional HTTP errors
        raise

    except Exception as exc:
        # Log the error for debugging
        print("PDF analysis error:", repr(exc))

        raise HTTPException(
            status_code=500,
            detail="An error occurred while processing the PDF."
        ) from exc

    finally:
        # STEP 11: Remove temporary PDF
        if temp_file_path:
            Path(temp_file_path).unlink(missing_ok=True)

        await file.close()


@app.get("/api/policy/sample")
def get_sample_policy():
    """Load, index, and analyze the canonical sample IoT privacy policy."""
    sample_pdf_path = next(
        (
            candidate
            for candidate in (
                _BACKEND_DIR / "dataset" / "sample_privacy_policy.pdf",
                _PROJECT_ROOT / "dataset" / "sample_privacy_policy.pdf",
            )
            if candidate.exists()
        ),
        None,
    )
    if sample_pdf_path is None:
        raise HTTPException(
            status_code=404,
            detail="Sample privacy policy PDF not found in dataset directory."
        )

    try:
        result = extract_text_from_pdf(str(sample_pdf_path))
        extracted_text = result.get("text", "")
        cleaned_text = clean_text(extracted_text)
        chunks = create_chunks(cleaned_text, chunk_size=200, overlap=30)
        document_id = "sample_smart_services_policy"

        indexed_chunks = 0
        if chunks:
            try:
                indexed_chunks = semantic_search.index_document(document_id, chunks)
            except Exception as index_err:
                print("Sample semantic indexing warning:", repr(index_err))

        analysis = engine.analyze_policy(cleaned_text)
        policy_meta, quality_counts, budget_counts = enrich_analysis_with_tcam(
            analysis["results"],
            chunks,
            "sample_privacy_policy.pdf",
            cleaned_text
        )

        sample_response = {
            "status": "success",
            "document_id": document_id,
            "indexed_chunks": indexed_chunks,
            "document": {
                "document_id": document_id,
                "filename": "sample_privacy_policy.pdf",
                "total_pages": result.get("total_pages", 0),
                "total_characters": len(cleaned_text),
                "total_chunks": len(chunks),
                "indexed_chunks": indexed_chunks,
                "metadata": policy_meta,
            },
            "compliance_summary": {
                "total_indicators": analysis["total_indicators"],
                "matched": analysis["found"],
                "not_matched": analysis["not_found"],
                "coverage": analysis["coverage"],
                "quality_distribution": quality_counts,
                "tcam_budget_distribution": budget_counts,
            },
            "indicators": analysis["results"],
            "chunks": chunks,
        }
        _attach_role_based_agent_workflow(
            sample_response,
            cleaned_text,
            execute_live_ai=False,
        )
        return sample_response
    except Exception as exc:
        print("Sample policy load error:", repr(exc))
        raise HTTPException(
            status_code=500,
            detail=f"Failed to load sample policy: {exc}"
        ) from exc


# =========================================================
# MULTI-FORMAT & PASTED TEXT POLICY ANALYSIS ENDPOINTS
# =========================================================

SUPPORTED_DOCUMENT_EXTENSIONS = (".pdf", ".docx", ".txt", ".png", ".jpg", ".jpeg")
MAX_PASTED_WORDS = 10000
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB upload cap


async def _read_upload_with_limit(upload_file: UploadFile, max_bytes: int = MAX_UPLOAD_BYTES) -> bytes:
    """Read an uploaded file in chunks while enforcing a hard maximum byte limit."""
    chunks: list[bytes] = []
    total_read = 0
    while True:
        chunk = await upload_file.read(1024 * 1024)
        if not chunk:
            break
        total_read += len(chunk)
        if total_read > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"Uploaded file exceeds the {max_bytes // (1024 * 1024)} MB size limit.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


def _count_words(text: str) -> int:
    return len(text.split()) if text and text.strip() else 0


def _validate_pasted_word_limit(text: str) -> None:
    if _count_words(text) > MAX_PASTED_WORDS:
        raise HTTPException(
            status_code=400,
            detail=f"Pasted text exceeds the {MAX_PASTED_WORDS:,}-word limit. Please shorten it to {MAX_PASTED_WORDS:,} words or fewer.",
        )


def _annotate_evidence_sources(
    result: dict,
    file_text: str | None,
    pasted_text: str | None,
    filename: str,
) -> None:
    """Tag each evidence passage and indicator with its origin (file, pasted text, or both)."""
    norm_file = " ".join((file_text or "").split()).lower()
    norm_pasted = " ".join((pasted_text or "").split()).lower()

    for ind in result.get("results", []):
        ind_sources = []
        for ev in ind.get("evidence", []):
            ev_norm = " ".join((ev.get("text") or "").split()).lower()
            in_file = bool(norm_file and ev_norm and ev_norm in norm_file)
            in_pasted = bool(norm_pasted and ev_norm and ev_norm in norm_pasted)

            if in_file and in_pasted:
                src = "Uploaded File & Pasted Text"
            elif in_pasted:
                src = "Pasted Text"
            elif in_file or file_text is not None:
                src = f"Uploaded File ({filename})"
            else:
                src = "Pasted Text"

            ev["source"] = src
            if src not in ind_sources:
                ind_sources.append(src)

        if ind_sources:
            ind["sources"] = ind_sources


def _extract_text_from_docx_bytes(content: bytes) -> str:
    """Extract paragraph text from a .docx Word archive using stdlib zipfile + XML."""
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as zf:
            if "word/document.xml" not in zf.namelist():
                raise ValueError("Missing word/document.xml")
            xml_bytes = zf.read("word/document.xml")
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail="Could not read this Word (.docx) file. Please verify it is a valid .docx document."
        ) from exc

    try:
        root = ET.fromstring(xml_bytes)
        ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        paragraphs = []
        for p in root.findall(".//w:p", ns):
            runs = [t.text for t in p.findall(".//w:t", ns) if t.text]
            if runs:
                paragraphs.append("".join(runs))
        return "\n".join(paragraphs)
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail="Failed to parse text from this Word (.docx) document."
        ) from exc


def _extract_text_from_image_bytes(content: bytes) -> str:
    """Extract text from an image using OCR with EXIF rotation & grayscale normalization."""
    try:
        image_mod = importlib.import_module("PIL.Image")
        image_ops_mod = importlib.import_module("PIL.ImageOps")
        pytesseract = importlib.import_module("pytesseract")
    except ImportError as exc:
        raise HTTPException(
            status_code=400,
            detail=(
                "Image OCR is not available on this server (pytesseract/Pillow not installed). "
                "Please upload a PDF, Word (.docx), or text (.txt) file, or paste the policy text directly."
            ),
        ) from exc

    try:
        img = image_mod.open(io.BytesIO(content))
        img = image_ops_mod.exif_transpose(img).convert("L")
        return pytesseract.image_to_string(img)
    except HTTPException:
        raise
    except Exception as exc:
        if type(exc).__name__ == "TesseractNotFoundError":
            raise HTTPException(
                status_code=400,
                detail=(
                    "Tesseract OCR binary is not installed on this server. "
                    "Please install Tesseract OCR or upload a PDF, Word (.docx), or text (.txt) file."
                ),
            ) from exc
        raise HTTPException(
            status_code=400,
            detail=(
                "Unable to extract readable text from this image via OCR. "
                "Please upload a clearer image, a PDF/DOCX/TXT file, or paste the policy text."
            ),
        ) from exc


def _run_policy_analysis_pipeline(
    extracted_text: str,
    filename: str,
    total_pages: int = 0,
    enrich_tcam: bool = False,
    file_text: str | None = None,
    pasted_text: str | None = None,
) -> dict:
    """Run the standard cleaning, chunking, indexing, and indicator evaluation pipeline."""
    cleaned_text = clean_text(extracted_text)
    if not cleaned_text or not cleaned_text.strip():
        raise HTTPException(
            status_code=422,
            detail="No readable policy text was found after processing the input."
        )

    chunks = create_chunks(cleaned_text, chunk_size=200, overlap=30)
    document_id = str(uuid4())
    indexed_chunks = 0
    if chunks:
        try:
            indexed_chunks = semantic_search.index_document(document_id, chunks)
        except Exception as index_err:
            print("Semantic indexing error:", repr(index_err))

    analysis = engine.analyze_policy(cleaned_text)
    if file_text is not None or pasted_text is not None:
        _annotate_evidence_sources(analysis, file_text, pasted_text, filename)

    if enrich_tcam:
        policy_meta, quality_counts, budget_counts = enrich_analysis_with_tcam(
            analysis["results"],
            chunks,
            filename,
            cleaned_text,
        )
        return {
            "status": "success",
            "document_id": document_id,
            "indexed_chunks": indexed_chunks,
            "document": {
                "document_id": document_id,
                "filename": filename,
                "total_pages": total_pages,
                "total_characters": len(cleaned_text),
                "total_chunks": len(chunks),
                "indexed_chunks": indexed_chunks,
                "metadata": policy_meta,
            },
            "compliance_summary": {
                "total_indicators": analysis["total_indicators"],
                "matched": analysis["found"],
                "not_matched": analysis["not_found"],
                "coverage": analysis["coverage"],
                "quality_distribution": quality_counts,
                "tcam_budget_distribution": budget_counts,
            },
            "indicators": analysis["results"],
            "chunks": chunks,
        }

    return {
        "status": "success",
        "document_id": document_id,
        "indexed_chunks": indexed_chunks,
        "document": {
            "document_id": document_id,
            "filename": filename,
            "total_pages": total_pages,
            "total_characters": len(cleaned_text),
            "total_chunks": len(chunks),
            "indexed_chunks": indexed_chunks,
        },
        "compliance_summary": {
            "total_indicators": analysis["total_indicators"],
            "matched": analysis["found"],
            "not_matched": analysis["not_found"],
            "coverage": analysis["coverage"],
        },
        "indicators": analysis["results"],
        "chunks": chunks,
    }


def _extract_text_from_document_bytes(filename: str, file_content: bytes) -> tuple[str, int]:
    """Extract readable text and page count from supported uploaded policy bytes."""
    lower_name = filename.lower()
    if lower_name.endswith(".pdf"):
        temp_file_path = None
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=".pdf") as temp_file:
                temp_file.write(file_content)
                temp_file_path = temp_file.name
            result = extract_text_from_pdf(temp_file_path)
            return result.get("text", ""), result.get("total_pages", 0)
        finally:
            if temp_file_path:
                Path(temp_file_path).unlink(missing_ok=True)
    if lower_name.endswith(".docx"):
        return _extract_text_from_docx_bytes(file_content), 0
    if lower_name.endswith(".txt"):
        try:
            return file_content.decode("utf-8"), 0
        except UnicodeDecodeError:
            return file_content.decode("latin-1", errors="replace"), 0
    return _extract_text_from_image_bytes(file_content), 0


@app.post("/api/policy/upload-document")
async def upload_policy_document(
    request: Request,
    file: UploadFile = File(...),
    additional_text: Optional[str] = Form(default=None),
    app_name: Optional[str] = Form(default=None),
    enrich_tcam: bool = False,
    run_agents: bool = True,
):
    """Upload a PDF, Word (.docx), text (.txt), or image (.png/.jpg) policy, optionally with pasted text, and audit it."""
    enforce_ai_endpoint_guard(
        request,
        bucket="ai_audit",
        default_limit=10,
        env_var="RATE_LIMIT_AI_PER_MIN",
    )
    filename = file.filename or ""
    lower_name = filename.lower()
    if not lower_name.endswith(SUPPORTED_DOCUMENT_EXTENSIONS):
        raise HTTPException(
            status_code=400,
            detail="Unsupported file format. Please upload a PDF, Word (.docx), text (.txt), or image (.png, .jpg) file.",
        )

    if additional_text and additional_text.strip():
        _validate_pasted_word_limit(additional_text)

    try:
        file_content = await _read_upload_with_limit(file)
        if not file_content:
            raise HTTPException(status_code=400, detail="The uploaded file is empty.")

        extracted_text, total_pages = _extract_text_from_document_bytes(filename, file_content)

        if not extracted_text or not extracted_text.strip():
            detail_msg = (
                "No readable text was extracted from the PDF. Please upload a text-based PDF."
                if lower_name.endswith(".pdf")
                else "No readable text could be extracted from this file."
            )
            raise HTTPException(status_code=422, detail=detail_msg)

        clean_file_text = clean_text(extracted_text)
        clean_pasted = clean_text(additional_text) if additional_text and additional_text.strip() else None
        combined_text = f"{clean_file_text}\n\n{clean_pasted}" if clean_pasted else clean_file_text

        response_data = _run_policy_analysis_pipeline(
            extracted_text=combined_text,
            filename=filename,
            total_pages=total_pages,
            enrich_tcam=enrich_tcam,
            file_text=clean_file_text,
            pasted_text=clean_pasted,
        )
        _attach_app_name(response_data, app_name)
        if enrich_tcam:
            _attach_role_based_agent_workflow(
                response_data,
                combined_text,
                execute_live_ai=run_agents,
            )

        return persist_audit_response(
            response_data,
            audit_name=filename,
            source_type=lower_name.rsplit(".", 1)[-1],
            policy_text=combined_text,
            file_content=file_content,
            filename=filename,
            content_type=file.content_type or "application/octet-stream",
        )
    except HTTPException:
        raise
    except Exception as exc:
        print("Document analysis error:", repr(exc))
        raise HTTPException(
            status_code=500,
            detail="An error occurred while processing the uploaded document.",
        ) from exc
    finally:
        await file.close()


class PolicyTextRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=150000, description="Pasted privacy policy text")
    filename: str = Field(default="Pasted Policy Text", max_length=255, description="Display label for the pasted policy")
    app_name: Optional[str] = Field(default=None, max_length=120, description="User-entered app name")


@app.post("/api/policy/analyze-text")
def analyze_policy_text(
    http_request: Request,
    request: PolicyTextRequest,
    enrich_tcam: bool = False,
    run_agents: bool = True,
):
    """Audit pasted privacy policy text using the same compliance pipeline."""
    enforce_ai_endpoint_guard(
        http_request,
        bucket="ai_audit",
        default_limit=10,
        env_var="RATE_LIMIT_AI_PER_MIN",
    )
    if not request.text or not request.text.strip():
        raise HTTPException(status_code=400, detail="Please paste privacy policy text before starting the audit.")
    _validate_pasted_word_limit(request.text)
    clean_pasted = clean_text(request.text)
    response_data = _run_policy_analysis_pipeline(
        extracted_text=clean_pasted,
        filename=request.filename.strip() or "Pasted Policy Text",
        total_pages=0,
        enrich_tcam=enrich_tcam,
        file_text=None,
        pasted_text=clean_pasted,
    )
    _attach_app_name(response_data, request.app_name)
    if enrich_tcam:
        _attach_role_based_agent_workflow(
            response_data,
            clean_pasted,
            execute_live_ai=run_agents,
        )
    return persist_audit_response(
        response_data,
        audit_name=request.filename.strip() or "Pasted Policy Text",
        source_type="text",
        policy_text=clean_pasted,
    )


# =========================================================
# SEMANTIC SEARCH ENDPOINT
# =========================================================

class PolicySearchRequest(BaseModel):
    document_id: str = Field(..., min_length=1, description="Unique ID of the uploaded document")
    query: str = Field(..., min_length=1, description="Search query text")
    top_k: int = Field(default=3, ge=1, le=50, description="Maximum number of passages to retrieve")


@app.post("/api/policy/search")
def search_policy(request: PolicySearchRequest):
    """Retrieve relevant policy passages using semantic search on document chunks."""
    clean_doc_id = request.document_id.strip()
    clean_query = request.query.strip()

    if not clean_doc_id:
        raise HTTPException(
            status_code=422,
            detail="document_id cannot be empty or whitespace only."
        )

    if not clean_query:
        raise HTTPException(
            status_code=422,
            detail="query cannot be empty or whitespace only."
        )

    if not semantic_search.has_document(clean_doc_id):
        raise HTTPException(
            status_code=404,
            detail=f"No indexed document found for ID: {clean_doc_id}"
        )

    try:
        results = semantic_search.search(
            document_id=clean_doc_id,
            query=clean_query,
            top_k=request.top_k,
        )

        return {
            "status": "success",
            "document_id": clean_doc_id,
            "query": clean_query,
            "results": results
        }

    except KeyError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        ) from exc

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc)
        ) from exc

    except Exception as exc:
        print("Semantic search error:", repr(exc))
        raise HTTPException(
            status_code=500,
            detail="An error occurred while executing semantic search."
        ) from exc


# =========================================================
# AGENT EVALUATION ENDPOINTS
# =========================================================

@app.get("/api/agents/status")
def get_agents_status(request: Request, force: bool = False):
    """Return verified health status of LLM providers and role-based agent roster."""
    enforce_ai_endpoint_guard(
        request,
        bucket="agent_probe" if force else "agent_status_read",
        default_limit=6 if force else 60,
        env_var="RATE_LIMIT_PROBE_PER_MIN" if force else "RATE_LIMIT_STATUS_PER_MIN",
    )
    from backend.agents.audit_workflow import build_agent_roster
    from backend.agents.provider_health import global_health_service

    payload = global_health_service.get_status_payload(force=force)
    payload["roster"] = build_agent_roster(status_payload=payload)
    return payload


class CheckProviderRequest(BaseModel):
    provider: Optional[str] = "all"


@app.post("/api/agents/check")
def check_provider_connection(http_request: Request, request: CheckProviderRequest):
    """Manually check connection to one or all providers, bypassing cache."""
    enforce_ai_endpoint_guard(
        http_request,
        bucket="agent_probe",
        default_limit=6,
        env_var="RATE_LIMIT_PROBE_PER_MIN",
    )
    from backend.agents.audit_workflow import build_agent_roster
    from backend.agents.provider_health import global_health_service

    if request.provider and request.provider != "all":
        res = global_health_service.check_provider(request.provider, force=True)
        return {"status": "success", "provider": res.to_dict()}
    payload = global_health_service.get_status_payload(force=True)
    payload["roster"] = build_agent_roster(status_payload=payload)
    return payload


class AgentEvaluationRequest(BaseModel):
    primary_indicator_id: str = Field(..., min_length=1, max_length=16)
    indicator_id: str = Field(..., min_length=1, max_length=16)
    indicator_description: str = Field(..., min_length=1, max_length=1000)
    evidence: str = Field(..., min_length=1, max_length=4000)
    document_id: Optional[str] = Field(default=None, max_length=120)
    inherent_difficulty: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    evidence_recall: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    evidence_dispersion: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    semantic_ambiguity: Optional[float] = Field(default=None, ge=0.0, le=1.0)


@app.post("/api/agents/evaluate")
def evaluate_indicator_with_agents(http_request: Request, request: AgentEvaluationRequest):
    """Execute multi-agent compliance evaluation across active verified providers."""
    enforce_ai_endpoint_guard(
        http_request,
        bucket="ai_audit",
        default_limit=10,
        env_var="RATE_LIMIT_AI_PER_MIN",
    )
    from backend.agents import (
        DynamicScheduler,
        MockPrivacyEvaluator,
        PrivacyAgentPipeline,
        TCAMRouter,
        global_health_service,
    )
    from backend.agents.tcam_metrics import compute_automated_tcam_metrics

    # Retrieve chunks from semantic search if document_id is provided
    retrieved_chunks = None
    total_document_chunks = None
    if request.document_id and semantic_search.has_document(request.document_id):
        try:
            retrieved_chunks = semantic_search.search(
                document_id=request.document_id,
                query=f"{request.indicator_description} {request.evidence[:250]}",
                top_k=5,
            )
            store = semantic_search._stores.get(request.document_id.strip())
            if store and hasattr(store, "index") and store.index:
                total_document_chunks = store.index.ntotal
        except Exception as search_err:
            print(f"FAISS chunk retrieval warning: {search_err}")

    # Compute automated TCAM metrics from evidence and retrieval
    metric_explanation = compute_automated_tcam_metrics(
        indicator_id=request.indicator_id,
        indicator_description=request.indicator_description,
        primary_indicator_id=request.primary_indicator_id,
        evidence_text=request.evidence,
        retrieved_chunks=retrieved_chunks,
        total_document_chunks=total_document_chunks,
    )

    # Use automated metrics unless caller explicitly provides custom overrides
    has_custom_overrides = any(
        v is not None and v != 0.5
        for v in (
            request.inherent_difficulty,
            request.evidence_recall,
            request.evidence_dispersion,
            request.semantic_ambiguity,
        )
    )

    if has_custom_overrides:
        inh_diff = request.inherent_difficulty if request.inherent_difficulty is not None else metric_explanation.inherent_difficulty
        ev_rec = request.evidence_recall if request.evidence_recall is not None else metric_explanation.evidence_recall
        ev_disp = request.evidence_dispersion if request.evidence_dispersion is not None else metric_explanation.evidence_dispersion
        sem_amb = request.semantic_ambiguity if request.semantic_ambiguity is not None else metric_explanation.semantic_ambiguity
    else:
        inh_diff = metric_explanation.inherent_difficulty
        ev_rec = metric_explanation.evidence_recall
        ev_disp = metric_explanation.evidence_dispersion
        sem_amb = metric_explanation.semantic_ambiguity

    evaluators = global_health_service.get_available_evaluators()
    using_simulated = not evaluators or all(isinstance(ev, MockPrivacyEvaluator) for ev in evaluators)

    # If no live API evaluators are verified and operational, mark explicitly as simulated fallback
    if not evaluators:
        evaluators = [
            MockPrivacyEvaluator("Simulated-Audit-Agent-1"),
            MockPrivacyEvaluator("Simulated-Audit-Agent-2"),
            MockPrivacyEvaluator("Simulated-Audit-Agent-3"),
        ]

    pipeline = PrivacyAgentPipeline(
        router=TCAMRouter(),
        scheduler=DynamicScheduler(),
        evaluators=evaluators,
    )

    try:
        result = pipeline.evaluate_indicator(
            primary_indicator_id=request.primary_indicator_id,
            indicator_id=request.indicator_id,
            indicator_description=request.indicator_description,
            evidence=request.evidence,
            inherent_difficulty=inh_diff,
            evidence_recall=ev_rec,
            evidence_dispersion=ev_disp,
            semantic_ambiguity=sem_amb,
            explanation=metric_explanation.to_dict(),
            referenced_chunks=metric_explanation.referenced_chunks,
        )
        result["is_simulated"] = using_simulated
        result["real_evaluators_used"] = 0 if using_simulated else int(result.get("selected_evaluators") or 0)
        return {
            "status": "success",
            "result": result,
            "tcam_explanation": metric_explanation.to_dict(),
        }
    except Exception as exc:
        print("Agent evaluation endpoint error:", repr(exc))
        raise HTTPException(
            status_code=500,
            detail=f"Evaluation failed: {exc}"
        ) from exc
