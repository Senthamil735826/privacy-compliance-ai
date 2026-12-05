"""Tests for image OCR preprocessing, error handling, and upload-document workflow."""

from __future__ import annotations

import io
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFilter
import pytesseract

from backend.main import app


def _png_bytes(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_text_image(blur: bool = False, rotate_deg: int = 0) -> bytes:
    img = Image.new("RGB", (480, 120), color="white")
    draw = ImageDraw.Draw(img)
    draw.text((20, 45), "Privacy Policy: We collect email for login.", fill="black")
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(radius=2))
    if rotate_deg:
        img = img.rotate(rotate_deg, expand=True, fillcolor="white")
    return _png_bytes(img)


def test_image_ocr_missing_tesseract_binary_returns_readable_400():
    client = TestClient(app)
    clear_png = _make_text_image()

    with patch(
        "pytesseract.image_to_string",
        side_effect=pytesseract.TesseractNotFoundError(),
    ):
        res = client.post(
            "/api/policy/upload-document",
            files={"file": ("clear.png", io.BytesIO(clear_png), "image/png")},
            data={"app_name": "OCR Test App"},
        )
        assert res.status_code == 400
        assert "Tesseract OCR binary is not installed" in res.json()["detail"]


def test_image_ocr_clear_blurry_rotated_and_blank_images():
    client = TestClient(app)
    clear_png = _make_text_image()
    blurry_png = _make_text_image(blur=True)
    rotated_png = _make_text_image(rotate_deg=90)
    blank_png = _png_bytes(Image.new("RGB", (120, 60), color="white"))

    def _fake_ocr(pil_img: Image.Image) -> str:
        # Preprocessing converts to grayscale ("L")
        assert pil_img.mode == "L"
        # Blank pure-white image returns empty OCR text
        if pil_img.getextrema() == (255, 255):
            return "   "
        return "Official Privacy Policy. We collect your email address solely for login."

    with (
        patch("pytesseract.image_to_string", side_effect=_fake_ocr),
        patch("backend.main.persist_audit_response", side_effect=lambda payload, **_: payload),
    ):
        for fname, raw in (
            ("clear.png", clear_png),
            ("blurry.png", blurry_png),
            ("rotated.png", rotated_png),
        ):
            res = client.post(
                "/api/policy/upload-document?enrich_tcam=true",
                files={"file": (fname, io.BytesIO(raw), "image/png")},
                data={"app_name": "OCR App"},
            )
            assert res.status_code == 200, f"{fname} failed: {res.text}"
            body = res.json()
            assert body["document"]["metadata"]["app_name"] == "OCR App"
            assert body["compliance_summary"]["matched"] >= 1

        res_blank = client.post(
            "/api/policy/upload-document",
            files={"file": ("blank.png", io.BytesIO(blank_png), "image/png")},
            data={"app_name": "OCR App"},
        )
        assert res_blank.status_code == 422
        assert "No readable text" in res_blank.json()["detail"]
