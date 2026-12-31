"""Versioned, validated TORITO Pitch Replay v1 contracts."""
from typing import Any

SCHEMA_VERSION = 1
JOB_STATUSES = frozenset({"queued", "processing", "completed", "failed", "cancelled", "interrupted"})
TERMINAL_STATUSES = frozenset({"completed", "failed", "cancelled", "interrupted"})
ALLOWED_TRANSITIONS = {
    "queued": frozenset({"processing", "cancelled", "failed", "interrupted"}),
    "processing": frozenset({"completed", "failed", "cancelled", "interrupted"}),
    "completed": frozenset(),
    "failed": frozenset(),
    "cancelled": frozenset(),
    "interrupted": frozenset(),
}


def validate_schema_version(value: Any) -> int:
    if value != SCHEMA_VERSION:
        raise ValueError(f"Versión de esquema no compatible: {value!r}")
    return SCHEMA_VERSION


def validate_status(value: Any) -> str:
    if value not in JOB_STATUSES:
        raise ValueError(f"Estado de trabajo no válido: {value!r}")
    return value


def validate_transition(previous: str, new: str) -> str:
    validate_status(previous)
    validate_status(new)
    if new not in ALLOWED_TRANSITIONS[previous]:
        raise ValueError(f"Transición de estado no permitida: {previous} -> {new}")
    return new


def validate_statistics_document(document: Any) -> dict:
    if not isinstance(document, dict):
        raise ValueError("stats.json debe contener un objeto JSON.")
    validate_schema_version(document.get("schema_version"))
    for key in ("source", "calibration", "metrics", "tracking", "raw_engine_stats"):
        if not isinstance(document.get(key), dict):
            raise ValueError(f"stats.json: el campo {key} debe ser un objeto.")
    if not isinstance(document.get("limitations"), list) or not all(
        isinstance(item, str) for item in document["limitations"]
    ):
        raise ValueError("stats.json: limitations debe ser una lista de textos.")
    if not document["source"].get("video_id") or not document["source"].get("category"):
        raise ValueError("stats.json: faltan identificadores de origen.")
    return document


def job_document(**values: Any) -> dict:
    status = validate_status(values.get("status", "queued"))
    progress = values.get("progress", 0)
    if isinstance(progress, bool) or not isinstance(progress, (int, float)) or not 0 <= progress <= 100:
        raise ValueError("El progreso debe estar entre 0 y 100.")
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
        "progress": int(progress),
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
    return validate_statistics_document({
        "schema_version": SCHEMA_VERSION,
        "source": source,
        "calibration": calibration,
        "metrics": raw.get("metrics", {}) if isinstance(raw.get("metrics", {}), dict) else {},
        "tracking": tracking or {},
        "limitations": limitations,
        "raw_engine_stats": raw,
    })
