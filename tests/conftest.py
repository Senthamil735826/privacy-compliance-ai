"""Pytest configuration for fast, isolated backend tests.

Uses lightweight deterministic mocked embeddings in test runs (unless
PRIVACY_AI_REAL_EMBEDDINGS=1) and safe SQLite/S3 test fallbacks when cloud
credentials are absent (such as in GitHub Actions CI), without altering real
production audit behavior.
"""

import hashlib
import os
import re
import tempfile
from pathlib import Path
from unittest.mock import patch

import numpy as np
import pytest

_TEST_DB_PATH: Path | None = None

# Ensure regular test runs always use an isolated SQLite DB (even when local .env exists),
# unless PRIVACY_AI_REAL_DB_TESTS=1 is explicitly enabled for staging verification.
if os.getenv("PRIVACY_AI_REAL_DB_TESTS") != "1":
    _tmp_dir = Path(tempfile.mkdtemp(prefix="privacy_ai_test_db_"))
    _TEST_DB_PATH = _tmp_dir / "test_audits.sqlite"
    os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH.as_posix()}"


class _MockSentenceTransformer:
    """Lightweight deterministic 384-d unit-normalized encoder for tests."""

    def __init__(self, dimension: int = 384) -> None:
        self.dimension = dimension

    def encode(
        self,
        texts: list[str],
        convert_to_numpy: bool = True,
        normalize_embeddings: bool = True,
        show_progress_bar: bool = False,
    ) -> np.ndarray:
        del convert_to_numpy, show_progress_bar
        vectors = np.zeros((len(texts), self.dimension), dtype=np.float32)

        for row_idx, raw_text in enumerate(texts):
            tokens = re.findall(r"[a-z0-9]+", raw_text.lower())
            if not tokens:
                tokens = [raw_text.lower()]

            for token in tokens:
                digest = hashlib.sha256(token.encode("utf-8")).digest()
                bucket = int.from_bytes(digest[:4], "little") % self.dimension
                sign = 1.0 if (digest[4] % 2 == 0) else -1.0
                vectors[row_idx, bucket] += sign

            norm = float(np.linalg.norm(vectors[row_idx]))
            if norm == 0.0:
                vectors[row_idx, 0] = 1.0
            elif normalize_embeddings:
                vectors[row_idx] /= norm

        return vectors


@pytest.fixture(scope="session", autouse=True)
def _configure_test_environment():
    """Patch heavy embedding downloads and missing S3/DB persistence for tests."""
    use_real_embeddings = os.getenv("PRIVACY_AI_REAL_EMBEDDINGS") == "1"
    use_mock_embeddings = (
        not use_real_embeddings
        and os.getenv("PRIVACY_AI_MOCK_EMBEDDINGS", "1") == "1"
    )

    patches = []
    if use_mock_embeddings:
        mock_model = _MockSentenceTransformer()
        patches.append(
            patch(
                "backend.vector_store.embeddings.get_embedding_model",
                return_value=mock_model,
            )
        )

    # Create SQLite schema tables whenever running against a SQLite test database.
    if os.getenv("DATABASE_URL", "").startswith("sqlite"):
        from backend.database import Base, engine as database_engine
        import backend.models  # noqa: F401

        Base.metadata.create_all(bind=database_engine)

    # Always mock Neon Object Storage in regular tests (even when .env has credentials),
    # unless PRIVACY_AI_REAL_STORAGE_TESTS=1 is explicitly set for opt-in staging checks.
    if os.getenv("PRIVACY_AI_REAL_STORAGE_TESTS") != "1":
        def _mock_upload(_content, filename, _ct, audit_id):
            return f"test-mock/{audit_id}/{filename}"

        def _block_real_s3_client():
            raise AssertionError("Real Neon Object Storage calls are blocked in regular test runs.")

        patches.extend([
            patch("backend.object_storage._s3_client", side_effect=_block_real_s3_client),
            patch("backend.object_storage.upload_policy_file", side_effect=_mock_upload),
            patch("backend.object_storage.delete_policy_file", return_value=None),
            patch("backend.audit_persistence.upload_policy_file", side_effect=_mock_upload),
            patch("backend.audit_persistence.delete_policy_file", return_value=None),
        ])

    # Prevent accidental live paid LLM API calls during automated test suites unless explicitly enabled.
    if os.getenv("PRIVACY_AI_LIVE_AGENT_TESTS") != "1":
        patches.append(
            patch(
                "backend.agents.provider_health.global_health_service.get_available_evaluators",
                return_value=[],
            )
        )

    for p in patches:
        p.start()

    try:
        yield
    finally:
        for p in reversed(patches):
            p.stop()
        if _TEST_DB_PATH is not None:
            try:
                _TEST_DB_PATH.unlink(missing_ok=True)
                _TEST_DB_PATH.parent.rmdir()
            except OSError:
                pass


@pytest.fixture(autouse=True)
def _reset_rate_limiter_between_tests():
    """Ensure per-IP rate-limit buckets do not leak across independent tests."""
    from backend.security import rate_limiter

    rate_limiter.reset()
    yield
    rate_limiter.reset()
