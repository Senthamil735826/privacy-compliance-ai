import os
from pathlib import Path, PurePosixPath
from uuid import uuid4

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(PROJECT_ROOT / ".env", override=False)

BUCKET_NAME = os.getenv("NEON_UPLOADS_BUCKET", "uploads")


class ObjectStorageError(RuntimeError):
    """Raised when Neon Object Storage operations fail without exposing credentials."""


def _strip_expect_header(request, **_kwargs) -> None:
    """Prevent botocore PutObject Expect: 100-continue stalls against S3 gateways/proxies."""
    if getattr(request, "headers", None):
        request.headers.pop("Expect", None)


def _s3_client():
    endpoint_url = (os.getenv("AWS_ENDPOINT_URL_S3") or "").strip()
    access_key = (os.getenv("AWS_ACCESS_KEY_ID") or "").strip()
    secret_key = (os.getenv("AWS_SECRET_ACCESS_KEY") or "").strip()
    region = (os.getenv("AWS_REGION") or "").strip()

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
        raise ObjectStorageError(
            "Neon Object Storage is missing required environment settings: "
            + ", ".join(missing)
        )

    client_config = Config(
        signature_version="s3v4",
        s3={"addressing_style": "path"},
        request_checksum_calculation="when_required",
        response_checksum_validation="when_required",
        connect_timeout=5,
        read_timeout=15,
        retries={"max_attempts": 2, "mode": "standard"},
    )

    client = boto3.client(
        "s3",
        endpoint_url=endpoint_url,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name=region,
        config=client_config,
    )
    client.meta.events.register("before-send.s3.*", _strip_expect_header)
    return client


def upload_policy_file(content: bytes, filename: str, content_type: str, audit_id: str) -> str:
    safe_name = PurePosixPath(filename.replace("\\", "/")).name or "policy-document"
    object_key = f"audits/{audit_id}/{uuid4().hex}-{safe_name}"
    try:
        _s3_client().put_object(
            Bucket=BUCKET_NAME,
            Key=object_key,
            Body=content,
            ContentType=content_type or "application/octet-stream",
        )
    except (BotoCoreError, ClientError) as exc:
        raise ObjectStorageError(
            f"Failed to upload '{safe_name}' to Neon Object Storage bucket '{BUCKET_NAME}': {type(exc).__name__}"
        ) from exc
    return object_key


def download_policy_file(object_key: str) -> bytes:
    try:
        resp = _s3_client().get_object(Bucket=BUCKET_NAME, Key=object_key)
        return resp["Body"].read()
    except (BotoCoreError, ClientError, KeyError) as exc:
        raise ObjectStorageError(
            f"Failed to download '{object_key}' from Neon Object Storage bucket '{BUCKET_NAME}': {type(exc).__name__}"
        ) from exc


def list_policy_files(prefix: str = "audits/", max_keys: int = 100) -> list[dict]:
    try:
        resp = _s3_client().list_objects_v2(
            Bucket=BUCKET_NAME,
            Prefix=prefix,
            MaxKeys=max_keys,
        )
        return [
            {
                "key": item.get("Key"),
                "size": item.get("Size"),
                "last_modified": item["LastModified"].isoformat() if item.get("LastModified") else None,
            }
            for item in (resp.get("Contents") or [])
        ]
    except (BotoCoreError, ClientError) as exc:
        raise ObjectStorageError(
            f"Failed to list objects in Neon Object Storage bucket '{BUCKET_NAME}': {type(exc).__name__}"
        ) from exc


def delete_policy_file(object_key: str) -> None:
    try:
        _s3_client().delete_object(Bucket=BUCKET_NAME, Key=object_key)
    except (BotoCoreError, ClientError) as exc:
        raise ObjectStorageError(
            f"Failed to delete '{object_key}' from Neon Object Storage bucket '{BUCKET_NAME}': {type(exc).__name__}"
        ) from exc
