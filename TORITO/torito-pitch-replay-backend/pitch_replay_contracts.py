"""Versioned TORITO contracts shared by the local Pitch Replay API."""
from typing import Any

SCHEMA_VERSION = 1
JOB_STATUSES = frozenset({"queued", "processing", "completed", "failed", "cancelled", "interrupted"})


def job_document(**values: Any) -> dict:
    status = values.get("status", "queued")
    if status not in JOB_STATUSES:
        raise ValueError(f"Estado de trabajo no válido: {status}")
    return {
        "schema_version": SCHEMA_VERSION,
        "id": values.get("id", ""),
        "owner_uid": values.get("owner_uid", ""),
        "video_id": values.get("video_id", ""),
        "category": values.get("category", ""),
        "filename": values.get("filename", ""),
        "folder": values.get("folder", ""),
        "calibration": values.get("calibration", {}),
        "status": status,
        "stage": values.get("stage", "En cola"),
        "progress": int(values.get("progress", 0)),
        "message": values.get("message", ""),
        "created_at": values.get("created_at"),
        "started_at": values.get("started_at"),
        "finished_at": values.get("finished_at"),
        "result": values.get("result"),
        "error": values.get("error"),
    }


def statistics_document(*, source: dict, calibration: dict, raw_engine_stats: Any,
                        limitations: list[str], tracking: dict | None = None) -> dict:
    raw = raw_engine_stats if isinstance(raw_engine_stats, dict) else {"value": raw_engine_stats}
    return {
        "schema_version": SCHEMA_VERSION,
        "source": source,
        "calibration": calibration,
        "metrics": raw.get("metrics", {}) if isinstance(raw.get("metrics", {}), dict) else {},
        "tracking": tracking or {},
        "limitations": limitations,
        "raw_engine_stats": raw,
    }
