# Privacy Compliance AI

Automated privacy-policy compliance auditing platform for mobile and IoT systems. It evaluates privacy policies against **40 statutory indicators (`B1`–`B40`)** across **7 primary categories (`A1`–`A7`)** aligned with China's **Personal Information Protection Law (PIPL)**, combining deterministic extraction, quote verification, FAISS semantic search, **Topic Complexity-Aware Multi-agent (TCAM)** routing, and live multi-LLM consensus.

---

## Architecture Overview

- **Backend (`backend/`):** FastAPI (`main.py`), `pdfplumber` / `.docx` / `.txt` / optional OCR ingestion, `IndicatorEngine`, `SemanticSearchService` (`sentence-transformers` + FAISS), TCAM routing & role-based workflow (`11` audit roles across `Policy Intake & Scope`, `7` category specialists `A1`–`A7`, `Evidence Verifier`, `Review Coordinator`, and `Risk & Report Reviewer`), PostgreSQL persistence (`SQLAlchemy`), and S3-compatible file storage (Neon Object Storage via `boto3`).
- **Frontend (`frontend/`):** React 19 + Vite (`vite.config.js` proxies `/api` to `http://127.0.0.1:8000`), featuring Overview, Indicator Explorer, Evidence Explorer, TCAM Routing, Agent Analysis, Aggregation & Consistency, Legal Mapping, Policy Library, Policy Compare, and Audit Reports (printable HTML & `jspdf` export).
- **Deployment Config:** [`vercel.json`](vercel.json) defines `backend` (FastAPI) and `frontend` (Vite) Vercel services; [`neon.ts`](neon.ts) declares the private `uploads` bucket (`auth: false`).

---

## Prerequisites

Verified in the local development environment:

- **Python:** `3.11` (`Python 3.11.0` verified)
- **Node.js & npm:** `Node v24.14.0`, `npm 11.9.0` verified
- **Database & Object Storage:** PostgreSQL (`DATABASE_URL`) and an S3-compatible bucket (`AWS_ENDPOINT_URL_S3`, e.g., Neon PostgreSQL & Neon Object Storage)
- **Optional (Image OCR):** System **Tesseract OCR** binary (required at runtime by `pytesseract` + `Pillow` for `.png`/`.jpg` uploads):
  - **Windows:** Install via `winget install UB-Mannheim.TesseractOCR` (or installer) and ensure `tesseract.exe` is on `PATH`
  - **macOS:** `brew install tesseract`
  - **Ubuntu/Debian:** `sudo apt-get install tesseract-ocr`

---

## Installation

### 1. Backend
```powershell
python -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
```

### 2. Frontend
```powershell
cd frontend
npm install
cd ..
```

*(Note: Fresh installation from scratch on a clean machine was **not verified** in this environment; existing `.venv` and `frontend/node_modules` were already present.)*

---

## Environment Variables

Copy `.env.example` to `.env` in the repository root and populate your own values (never commit `.env`):

```powershell
Copy-Item .env.example .env
```

| Variable | Purpose | Example / Placeholder |
| :--- | :--- | :--- |
| `DATABASE_URL` | Required PostgreSQL connection string (`postgres://` or `postgresql://`) | `postgresql://user:password@host/dbname?sslmode=require` |
| `DATABASE_URL_UNPOOLED` | Optional unpooled PostgreSQL connection string | `postgresql://user:password@host/dbname?sslmode=require` |
| `AWS_ENDPOINT_URL_S3` | S3-compatible object storage endpoint for uploaded policy files | `https://<branch>.storage.<region>.aws.neon.tech` |
| `AWS_ACCESS_KEY_ID` | Object storage access key ID | `your_aws_access_key_id` |
| `AWS_SECRET_ACCESS_KEY` | Object storage secret access key | `your_aws_secret_access_key` |
| `AWS_REGION` | Object storage region | `us-east-2` |
| `NEON_UPLOADS_BUCKET` | Target bucket name (defaults to `uploads`) | `uploads` |
| `GROQ_API_KEY` | Groq API key for `GroqEvaluator` | `your_groq_api_key_here` |
| `OPENROUTER_API_KEY` | OpenRouter API key for `OpenRouterEvaluator` | `your_openrouter_api_key_here` |
| `GEMINI_API_KEY` | Google Gemini API key for `GeminiEvaluator` | `your_gemini_api_key_here` |
| `ANTHROPIC_API_KEY` | Anthropic API key for `ClaudeEvaluator` | `your_anthropic_api_key_here` |
| `OPENAI_API_KEY` | OpenAI API key for `OpenAIEvaluator` | `your_openai_api_key_here` |
| `DEEPSEEK_API_KEY` | DeepSeek API key for `DeepSeekEvaluator` | `your_deepseek_api_key_here` |
| `GROQ_MODEL`, `OPENROUTER_MODEL`, `GEMINI_MODEL`, `CLAUDE_MODEL`, `OPENAI_MODEL`, `DEEPSEEK_MODEL` | Optional model overrides (see `.env.example`) | `openai/gpt-oss-20b`, `openai/gpt-4o-mini`, etc. |
| `API_ACCESS_TOKEN` | Optional API token; when set, requires `Authorization: Bearer <token>` or `X-API-Key` on AI endpoints (`401` otherwise) | *(leave empty for open demo)* |
| `RATE_LIMIT_AI_PER_MIN`, `RATE_LIMIT_PROBE_PER_MIN` | Optional per-IP rate limits (defaults: `10`/min on audits & evals, `6`/min on forced health probes) | `10`, `6` |

*(Additional optional keys referenced in `backend/agents/provider_health.py` for Cohere and Moonshot/Kimi can also be configured if those providers are used.)*

---

## Database and Storage Setup

- **PostgreSQL:** On FastAPI startup (`@app.on_event("startup")` in `backend/main.py`), SQLAlchemy runs `Base.metadata.create_all(bind=database_engine)` to create the `audit_records` table defined in `backend/models.py`. Ensure `DATABASE_URL` is set before starting the backend.
- **Object Storage (Neon S3):** `backend/object_storage.py` uploads raw policy files (`audits/<audit_id>/<uuid>-<filename>`) to `NEON_UPLOADS_BUCKET` (`uploads` by default) using path-style addressing (`s3v4`), `when_required` checksums, bounded timeouts (`5s` connect / `15s` read), and stripped `Expect: 100-continue` headers. If object storage is temporarily unreachable, `backend/audit_persistence.py` still saves the audit record to PostgreSQL and records `file_saved: false` with `file_storage_warning`.

---

## Run, Build, and Test Commands

### Run Locally (Development)
1. **Start the Backend API** (from repository root):
   ```powershell
   backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
   Verify health: `http://127.0.0.1:8000/api/health`

2. **Start the Frontend Dev Server** (in a second terminal):
   ```powershell
   cd frontend
   npm run dev
   ```
   Opens at `http://localhost:5173` (or the next free port if `5173` is in use), proxying `/api/*` requests to `http://127.0.0.1:8000`.

### Build & Lint (Frontend)
```powershell
cd frontend
npm run build
npm run lint
```
*(Note: `npm run build` (`vite build`) passes. Full `npm run lint` across all files currently reports pre-existing lint errors in untouched view/component files.)*

### Run Tests (Backend)
`pytest.ini` configures `pythonpath = . backend` and `addopts = -m "not live"`, skipping `@pytest.mark.live` tests by default. `tests/conftest.py` isolates automated runs using mocked embeddings, a temporary SQLite `DATABASE_URL`, and mocked S3 storage (even when `.env` is present):

```powershell
backend\.venv\Scripts\python.exe -m pytest -v
```

Opt-in environment flags in `tests/conftest.py` (do **not** run against production data):
- `PRIVACY_AI_REAL_EMBEDDINGS=1` — use real `sentence-transformers` embeddings instead of test mock vectors
- `PRIVACY_AI_REAL_DB_TESTS=1` — test against `DATABASE_URL` instead of temporary SQLite
- `PRIVACY_AI_REAL_STORAGE_TESTS=1` — test against real object storage instead of mocked S3
- `PRIVACY_AI_LIVE_AGENT_TESTS=1` — allow live LLM provider calls in tests

---

## Troubleshooting

- **`502` JSON error (`Cannot reach the FastAPI backend at http://127.0.0.1:8000`):** Ensure the Uvicorn backend server is running on port `8000` before using the Vite dev server.
- **`DATABASE_URL is not configured for the application`:** Create `.env` from `.env.example` and set a valid PostgreSQL `DATABASE_URL`.
- **Uncached `/api/agents/status` takes ~6s on first load:** The initial uncached sweep probes configured LLM providers in parallel with a `6s` cap (`provider_health.py`), then caches results for `300s` (`~1–4ms` on cached reads).
- **Image upload OCR error (`pytesseract/Pillow not installed`):** Install `Pillow` and `pytesseract` plus system Tesseract OCR, or upload a `.pdf`, `.docx`, or `.txt` file instead.

---

## Verification Scope Notes

- **Verified:** Backend `pytest -v` (`326 passed, 7 deselected` with mocked test isolation), Vite production build (`npm run build`), Neon S3 `upload`/`list`/`download`/`delete` roundtrip, `/api/agents/status` uncached/cached timings, and local `/api/policy/*` endpoints through the Vite proxy.
- **Not Verified:** Interactive Chrome browser workflows (Policy Library refresh persistence, inline/modal PDF viewer rendering, downloaded jsPDF visual inspection, Topbar search keyboard shortcuts, mobile/tablet/desktop layout overflow), image OCR uploads (`.png`/`.jpg`), and clean-machine installation from scratch.
