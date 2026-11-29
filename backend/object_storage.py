import os
from pathlib import Path, PurePosixPath
from uuid import uuid4

import boto3
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(PROJECT_ROOT / ".env", override=False)

BUCKET_NAME = os.getenv("NEON_UPLOADS_BUCKET", "uploads")


def _s3_client():
    endpoint_url = os.getenv("AWS_ENDPOINT_URL_S3")
    access_key = os.getenv("AWS_ACCESS_KEY_ID")
    secret_key = os.getenv("AWS_SECRET_ACCESS_KEY")
    region = os.getenv("AWS_REGION")

    missing = [
        name
        for name, value in (
            ("AWS_ENDPOINT_URL_S3", endpoint_url),
            ("AWS_ACCESS_KEY_ID", access_key),
            ("AWS_SECRET_ACCESS_KEY", secret_key),
            ("AWS_REGION", region),
        )
        if not value
    ]
    if missing:
        raise RuntimeError(
            "Neon Object Storage is missing required environment settings: "
            + ", ".join(missing)
        )

    return boto3.client(
        "s3",
        endpoint_url=endpoint_url,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name=region,
    )


def upload_policy_file(content: bytes, filename: str, content_type: str, audit_id: str) -> str:
    safe_name = PurePosixPath(filename.replace("\\", "/")).name or "policy-document"
    object_key = f"audits/{audit_id}/{uuid4().hex}-{safe_name}"
    _s3_client().put_object(
        Bucket=BUCKET_NAME,
        Key=object_key,
        Body=content,
        ContentType=content_type or "application/octet-stream",
    )
    return object_key


def delete_policy_file(object_key: str) -> None:
    _s3_client().delete_object(Bucket=BUCKET_NAME, Key=object_key)
