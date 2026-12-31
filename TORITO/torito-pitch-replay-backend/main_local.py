import json
import logging
import os
import re
import shutil
import subprocess
import tempfile
import threading
import uuid
import zipfile
import time
from concurrent.futures import ThreadPoolExecutor
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import quote
from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from pitch_replay_contracts import (
    SCHEMA_VERSION,
    JOB_STATUSES,
    job_document,
    statistics_document,
    validate_schema_version,
    validate_status,
    validate_transition,
)

ROOT = Path(os.getenv("TORITO_LOCAL_DATA", Path.home() / "TORITO-Pitch-Replay"))
ROOT.mkdir(parents=True, exist_ok=True)
MAX_BYTES = int(os.getenv("TORITO_MAX_VIDEO_BYTES", str(2 * 1024 * 1024 * 1024)))
MAX_SECONDS = int(os.getenv("TORITO_MAX_VIDEO_SECONDS", "7200"))
ALLOWED_CATEGORIES = {"Sub 10", "Sub 12", "Sub 14", "Sub 16", "Primera"}
JOBS = {}
LOCK = threading.RLock()
CANCEL_EVENTS = {}
ACTIVE_PROCESSES = {}
WORKERS = ThreadPoolExecutor(max_workers=1, thread_name_prefix='torito-pitch-replay')
MAX_JOBS = 20
RETENTION_DAYS = 14
app = FastAPI(title="TORITO Pitch Replay Local", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://torito-futbol.web.app",
        "https://torito-futbol.firebaseapp.com",
        "http://localhost:5000",
        "http://127.0.0.1:5000",
        "http://localhost:5500",
        "http://127.0.0.1:5500",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

@app.middleware("http")
async def private_network_preflight_header(request, call_next):
    response = await call_next(request)
    response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response

PROJECT_ID = os.getenv("TORITO_FIREBASE_PROJECT_ID", "torito-56078")


def _firestore_value(fields, key):
    value = (fields or {}).get(key, {})
    if "booleanValue" in value:
        return value["booleanValue"]
    if "stringValue" in value:
        return value["stringValue"]
    return None


def require_local_session(authorization: Optional[str]) -> str:
    """Verify a Firebase ID token and the caller's active admin profile."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Falta el token de sesión de Firebase.")
    token = authorization[7:].strip()
    if not token or len(token) > 8192:
        raise HTTPException(401, "El token de Firebase no es válido.")
    try:
        from google.auth.transport.requests import Request
        from google.oauth2 import id_token
        claims = id_token.verify_firebase_token(
            token, Request(), audience=PROJECT_ID, clock_skew_in_seconds=10
        )
    except Exception as exc:
        # Diagnóstico local: nunca registrar ni devolver el token recibido.
        logging.getLogger("uvicorn.error").warning(
            "[Pitch Replay auth] Falló verify_firebase_token: %s: %s",
            type(exc).__name__, str(exc)[:300]
        )
        raise HTTPException(401, "Firebase no pudo validar el token de sesión. Revisá el diagnóstico [Pitch Replay auth] en PowerShell.")
    uid = str(claims.get("user_id") or claims.get("sub") or "").strip()
    if not uid:
        raise HTTPException(401, "El token de Firebase no contiene un usuario válido.")
    profile_url = (
        "https://firestore.googleapis.com/v1/projects/" + PROJECT_ID +
        "/databases/(default)/documents/usuarios/" + quote(uid, safe="")
    )
    request = urllib.request.Request(
        profile_url, headers={"Authorization": "Bearer " + token, "Accept": "application/json"}
    )
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            document = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            raise HTTPException(403, "El perfil de TORITO no existe o no está habilitado.")
        if exc.code in (401, 403):
            raise HTTPException(403, "Firebase no autorizó la lectura del perfil de TORITO.")
        raise HTTPException(503, "No se pudo comprobar el perfil de TORITO en Firestore.")
    except Exception:
        raise HTTPException(503, "No se pudo conectar con Firestore para validar el perfil.")
    fields = document.get("fields") or {}
    active = _firestore_value(fields, "activo") is True
    role = _firestore_value(fields, "rol") if "rol" in fields else (_firestore_value(fields, "tipo") or "")
    normalized_role = str(role).strip().lower()
    if not active:
        raise HTTPException(403, "La cuenta de TORITO está inactiva.")
    if normalized_role not in {"admin", "administrador", "superadmin", "super admin"}:
        raise HTTPException(403, "Vídeo Análisis es exclusivo de administradores.")
    return uid


def get_owned_job(job_id: str, owner_uid: str):
    with LOCK:
        job = JOBS.get(job_id)
        if not job or job.get("owner_uid") != owner_uid:
            raise HTTPException(404, "No se encontró el trabajo en esta sesión local.")
        return dict(job)

def persist_job(job):
    folder = Path(job["folder"])
    temp = folder / "job.json.tmp"
    temp.write_text(json.dumps(job, ensure_ascii=False), encoding="utf-8")
    temp.replace(folder / "job.json")

def update(job_id, **values):
    with LOCK:
        if job_id not in JOBS:
            return
        current = JOBS[job_id]
        validate_schema_version(current.get("schema_version"))
        if "status" in values:
            validate_transition(current.get("status"), values["status"])
        if "progress" in values and (isinstance(values["progress"], bool) or not isinstance(values["progress"], int) or not 0 <= values["progress"] <= 100):
            raise ValueError("Progreso fuera del rango 0-100.")
        current.update(values)
        persist_job(current)

def cleanup_old_jobs():
    cutoff = time.time() - RETENTION_DAYS * 86400
    for folder in ROOT.iterdir():
        if not folder.is_dir():
            continue
        try:
            job_file = folder / "job.json"
            modified = job_file.stat().st_mtime if job_file.exists() else folder.stat().st_mtime
            if modified < cutoff:
                shutil.rmtree(folder, ignore_errors=True)
            else:
                for temp_file in folder.rglob("*.tmp"):
                    if time.time() - temp_file.stat().st_mtime > 86400:
                        temp_file.unlink(missing_ok=True)
        except OSError:
            pass


cleanup_old_jobs()
# Recupera los trabajos finalizados si el servidor local se reinicia.
for job_file in ROOT.glob("*/job.json"):
    try:
        recovered = json.loads(job_file.read_text(encoding="utf-8"))
        if recovered.get("status") in {"queued", "processing"}:
            for partial_name in ("replay.mp4", "stats.json", "stats.json.tmp"):
                (job_file.parent / partial_name).unlink(missing_ok=True)
            shutil.rmtree(job_file.parent / "tracking", ignore_errors=True)
            recovered.update(status="interrupted", stage="Interrumpido", progress=0,
                             error="El servidor local se reinició durante el procesamiento. Iniciá un nuevo análisis.",
                             finished_at=datetime.now(timezone.utc).isoformat())
            recovered.setdefault("schema_version", SCHEMA_VERSION)
            recovered.setdefault("owner_uid", "")
            persist_job(recovered)
        JOBS[recovered["id"]] = recovered
    except Exception:
        continue

def validate_calibration(data):
    if not isinstance(data, dict):
        raise ValueError("La calibración debe ser un objeto JSON.")
    if data.get("torito_web_calibration") is True:
        expected = {"left_corner_far", "right_corner_far", "left_corner_near", "right_corner_near"}
        if set(data) != {"torito_web_calibration", "time_seconds", "points"}:
            raise ValueError("La calibración web contiene campos no reconocidos.")
        seconds, points = data.get("time_seconds"), data.get("points")
        if isinstance(seconds, bool) or not isinstance(seconds, (int, float)) or not 0 <= seconds <= MAX_SECONDS:
            raise ValueError("time_seconds inválido.")
        if not isinstance(points, dict) or set(points) != expected:
            raise ValueError("Se requieren exactamente cuatro puntos.")
        for point in points.values():
            if not isinstance(point, list) or len(point) != 2 or any(
                isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= 100000 for v in point
            ):
                raise ValueError("Punto de calibración inválido.")
        return data
    if data.get("format_version") != 1 or not isinstance(data.get("keyframes"), list) or not data["keyframes"]:
        raise ValueError("Calibración Pitch Replay inválida: se requiere format_version 1 y keyframes.")
    if not isinstance(data.get("pitch_length"), (int, float)) or not 20 <= data["pitch_length"] <= 150:
        raise ValueError("Longitud de campo inválida.")
    if not isinstance(data.get("pitch_width"), (int, float)) or not 10 <= data["pitch_width"] <= 100:
        raise ValueError("Ancho de campo inválido.")
    if len(data["keyframes"]) > 1000:
        raise ValueError("La calibración contiene demasiados keyframes.")
    return data


def run(command, timeout, job_id=None):
    process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if job_id:
        with LOCK:
            ACTIVE_PROCESSES[job_id] = process
    started = time.monotonic()
    try:
        while process.poll() is None:
            if job_id and CANCEL_EVENTS.get(job_id) and CANCEL_EVENTS[job_id].is_set():
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                raise InterruptedError("El trabajo fue cancelado por el usuario.")
            if time.monotonic() - started > timeout:
                process.kill()
                raise subprocess.TimeoutExpired(command, timeout)
            time.sleep(0.25)
        stdout, stderr = process.communicate()
        if process.returncode:
            raise RuntimeError((stderr or stdout or "El motor Pitch Replay devolvió un error.")[-3500:])
        return stdout
    finally:
        if job_id:
            with LOCK:
                ACTIVE_PROCESSES.pop(job_id, None)

def process(job_id):
    with LOCK:
        job = JOBS[job_id]
        folder = Path(job["folder"])
    try:
        CANCEL_EVENTS.setdefault(job_id, threading.Event())
        source = folder / job["filename"]
        calibration_path = folder / "calibration.json"
        tracking = folder / "tracking"
        replay = folder / "replay.mp4"
        calibration = validate_calibration(job["calibration"])
        if calibration.get("torito_web_calibration") is True:
            ffprobe = shutil.which("ffprobe")
            if not ffprobe:
                raise RuntimeError("No se encontró ffprobe. Instalá FFmpeg y agregá su carpeta bin al PATH; después reiniciá PowerShell.")
            probe = json.loads(run([
                ffprobe, "-v", "error", "-select_streams", "v:0",
                "-show_entries", "stream=avg_frame_rate,r_frame_rate,width,height",
                "-of", "json", str(source)
            ], 60, job_id))
            streams = probe.get("streams") or []
            if not streams:
                raise RuntimeError("No se pudo leer la información del video.")
            stream = streams[0]
            from fractions import Fraction
            try:
                fps = float(Fraction(stream.get("avg_frame_rate") or "0/0"))
            except (ValueError, ZeroDivisionError):
                fps = float(Fraction(stream.get("r_frame_rate") or "0/0"))
            width, height = int(stream["width"]), int(stream["height"])
            points = calibration.get("points") or {}
            expected = {"left_corner_far", "right_corner_far", "left_corner_near", "right_corner_near"}
            seconds = float(calibration.get("time_seconds", -1))
            if fps <= 0 or seconds < 0 or set(points) != expected:
                raise RuntimeError("La calibración no es válida.")
            for point in points.values():
                if len(point) != 2 or not (0 <= float(point[0]) < width and 0 <= float(point[1]) < height):
                    raise RuntimeError("Un punto de calibración está fuera del fotograma.")
            calibration = {
                "format_version": 1, "video": str(source), "fps": fps,
                "pitch_length": 105.0, "pitch_width": 68.0,
                "keyframes": [{"frame": round(seconds * fps), "points": points, "confirmed": list(expected)}]
            }
        calibration_path.write_text(json.dumps(calibration), encoding="utf-8")
        update(job_id, status="processing", stage="Extrayendo posiciones y trayectorias", progress=8,
               started_at=datetime.now(timezone.utc).isoformat(), error=None,
               message="El motor está analizando el video en esta computadora.")
        run(["pitch-replay", "extract", str(source), "-o", str(tracking), "--calibration", str(calibration_path)], MAX_SECONDS, job_id)
        update(job_id, stage="Calculando estadísticas", progress=68, message="Calculando métricas del seguimiento.")
        stats_raw = run(["pitch-replay", "stats", str(tracking)], 900, job_id)
        stats = json.loads(stats_raw)
        update(job_id, stage="Renderizando replay MP4", progress=82, message="Generando el video táctico.")
        run(["pitch-replay", "render", str(tracking), "-o", str(replay),
             "--trails", "--shape", "--control", "--lines", "--labels", "speed"], MAX_SECONDS, job_id)
        if CANCEL_EVENTS.get(job_id) and CANCEL_EVENTS[job_id].is_set():
            raise InterruptedError("El trabajo fue cancelado por el usuario.")
        if not replay.exists() or replay.stat().st_size == 0:
            raise RuntimeError("El motor no generó el archivo replay.mp4.")
        limitations = [
            "El procesamiento y los resultados permanecen en esta computadora.",
            "Las métricas cubren solo lo visible y calibrado.",
            "Los pases y la posesión son estimaciones, no eventos confirmados.",
            "No identifica nombres ni reconoce goles, faltas u offsides."
        ]
        stats_document = statistics_document(
            source={"engine": "pitch-replay", "video_id": job["video_id"],
                    "category": job["category"], "filename": job["filename"]},
            calibration=calibration,
            raw_engine_stats=stats,
            limitations=limitations,
            tracking={"directory": "tracking"},
        )
        stats_tmp = folder / "stats.json.tmp"
        stats_tmp.write_text(json.dumps(stats_document, ensure_ascii=False), encoding="utf-8")
        stats_tmp.replace(folder / "stats.json")
        if CANCEL_EVENTS.get(job_id) and CANCEL_EVENTS[job_id].is_set():
            raise InterruptedError("El trabajo fue cancelado por el usuario.")
        result = {
            "stats_endpoint": f"/v1/jobs/{job_id}/stats",
            "replay_endpoint": f"/v1/jobs/{job_id}/replay",
            "stats_schema_version": SCHEMA_VERSION,
            "replay_bytes": replay.stat().st_size,
            "engine": "pitch-replay-local",
            "storage": "local",
            "limitations": limitations
        }
        update(job_id, status="completed", stage="Listo", progress=100,
               message="Análisis completado. Resultados guardados localmente.", result=result,
               finished_at=datetime.now(timezone.utc).isoformat())
    except InterruptedError:
        for name in ("replay.mp4", "stats.json", "stats.json.tmp"):
            (folder / name).unlink(missing_ok=True)
        update(job_id, status="cancelled", stage="Cancelado", progress=0,
               error="El análisis fue cancelado. No se conservaron resultados parciales.",
               finished_at=datetime.now(timezone.utc).isoformat())
    except subprocess.TimeoutExpired:
        for name in ("replay.mp4", "stats.json", "stats.json.tmp"):
            (folder / name).unlink(missing_ok=True)
        update(job_id, status="failed", stage="Error", progress=0,
               error="El procesamiento superó el tiempo máximo. Probá con un video más corto.",
               finished_at=datetime.now(timezone.utc).isoformat())
    except Exception as exc:
        for name in ("replay.mp4", "stats.json", "stats.json.tmp"):
            (folder / name).unlink(missing_ok=True)
        update(job_id, status="failed", stage="Error", progress=0, error=str(exc)[:3500],
               finished_at=datetime.now(timezone.utc).isoformat())
    finally:
        with LOCK:
            CANCEL_EVENTS.pop(job_id, None)

@app.get("/health")
def health():
    return {"ok": True, "service": "torito-pitch-replay-local", "engine": "pitch-replay",
            "mode": "local-only", "cloud_billing_required": False}

@app.post("/v1/jobs")
async def create_job(
    video: UploadFile = File(...),
    video_id: str = Form(...),
    category: str = Form(...),
    calibration: UploadFile = File(...),
    authorization: Optional[str] = Header(default=None),
):
    owner_uid = require_local_session(authorization)
    with LOCK:
        active_jobs = sum(1 for item in JOBS.values() if item.get("status") in {"queued", "processing"})
        if active_jobs >= MAX_JOBS:
            raise HTTPException(429, "Se alcanzó el límite de trabajos locales en cola. Esperá a que finalice uno.")
    if category not in ALLOWED_CATEGORIES:
        raise HTTPException(400, "Categoría TORITO no válida.")
    if not video.filename or Path(video.filename).suffix.lower() not in {".mp4", ".mov", ".m4v", ".webm", ".avi", ".mkv"}:
        raise HTTPException(400, "Formato de video no compatible.")
    raw_calibration = await calibration.read(256 * 1024 + 1)
    if not raw_calibration or len(raw_calibration) > 256 * 1024:
        raise HTTPException(400, "El archivo de calibración está vacío o supera 256 KB.")
    try:
        calibration_data = validate_calibration(json.loads(raw_calibration.decode("utf-8")))
    except Exception as exc:
        raise HTTPException(400, "La calibración no es válida: " + str(exc)[:300])
    job_id = uuid.uuid4().hex
    folder = ROOT / job_id
    folder.mkdir(parents=True, exist_ok=True)
    suffix = Path(video.filename).suffix.lower()
    source = folder / ("source" + suffix)
    size = 0
    try:
        with source.open("wb") as out:
            while True:
                chunk = await video.read(8 * 1024 * 1024)
                if not chunk:
                    break
                size += len(chunk)
                if size > MAX_BYTES:
                    raise HTTPException(413, "El video supera el límite local de 2 GB.")
                out.write(chunk)
    except Exception:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    if size == 0:
        shutil.rmtree(folder, ignore_errors=True)
        raise HTTPException(400, "El archivo de video está vacío.")
    job = job_document(
        id=job_id, owner_uid=owner_uid, folder=str(folder), filename=source.name,
        video_id=video_id[:180], category=category, calibration=calibration_data,
        status="queued", stage="En cola", progress=0,
        message="Video recibido en esta computadora.",
        created_at=datetime.now(timezone.utc).isoformat(), result=None, error=None,
    )
    with LOCK:
        JOBS[job_id] = job
        persist_job(job)
    CANCEL_EVENTS[job_id] = threading.Event()
    WORKERS.submit(process, job_id)
    return {"schema_version": SCHEMA_VERSION, "job_id": job_id, "status": "queued"}

@app.get("/v1/jobs")
def list_jobs(authorization: Optional[str] = Header(default=None)):
    owner_uid = require_local_session(authorization)
    with LOCK:
        jobs = [dict(j) for j in JOBS.values() if j.get("owner_uid") == owner_uid]
    return {"schema_version": SCHEMA_VERSION, "jobs": [public_job(j) for j in sorted(jobs, key=lambda x: x.get("created_at") or "", reverse=True)]}


@app.post("/v1/jobs/{job_id}/cancel")
def cancel_job(job_id: str, authorization: Optional[str] = Header(default=None)):
    owner_uid = require_local_session(authorization)
    get_owned_job(job_id, owner_uid)
    with LOCK:
        job = JOBS[job_id]
        if job.get("status") in {"completed", "failed", "cancelled", "interrupted"}:
            return public_job(job)
        event = CANCEL_EVENTS.setdefault(job_id, threading.Event())
        event.set()
    return public_job(JOBS[job_id])


@app.get("/v1/jobs/{job_id}")
def get_job(job_id: str, authorization: Optional[str] = Header(default=None)):
    owner_uid = require_local_session(authorization)
    job = get_owned_job(job_id, owner_uid)
    validate_schema_version(job.get("schema_version"))
    validate_status(job.get("status"))
    return {k: job.get(k) for k in ("schema_version", "id", "status", "stage", "progress", "message", "created_at", "started_at", "finished_at", "result", "error") if k in job}

@app.get("/v1/jobs/{job_id}/stats")
def get_stats(job_id: str, authorization: Optional[str] = Header(default=None)):
    owner_uid = require_local_session(authorization)
    job = get_owned_job(job_id, owner_uid)
    if job.get("status") != "completed":
        raise HTTPException(409, "Las estadísticas todavía no están disponibles.")
    stats = json.loads((Path(job["folder"]) / "stats.json").read_text(encoding="utf-8"))
    try:
        return validate_statistics_document(stats)
    except ValueError as exc:
        raise HTTPException(500, "stats.json inválido: " + str(exc))

@app.get("/v1/jobs/{job_id}/replay")
def get_replay(job_id: str, authorization: Optional[str] = Header(default=None)):
    owner_uid = require_local_session(authorization)
    job = get_owned_job(job_id, owner_uid)
    if job.get("status") != "completed":
        raise HTTPException(409, "El replay todavía no está disponible.")
    return FileResponse(Path(job["folder"]) / "replay.mp4", media_type="video/mp4",
                        filename="torito-replay.mp4", content_disposition_type="inline")

def fallback_report(stats, category):
    def walk(obj, prefix=""):
        found = []
        if isinstance(obj, dict):
            for key, value in obj.items():
                path = f"{prefix}.{key}" if prefix else str(key)
                if isinstance(value, (int, float)) and not isinstance(value, bool):
                    found.append((path, value))
                elif isinstance(value, (dict, list)):
                    found.extend(walk(value, path))
        elif isinstance(obj, list):
            for i, value in enumerate(obj[:100]):
                found.extend(walk(value, f"{prefix}[{i}]"))
        return found
    metrics = walk(stats)
    lines = ["INFORME TÁCTICO AUTOMÁTICO — TORITO", f"Categoría: {category}",
             "", "1. Alcance", "Informe generado localmente a partir de las estadísticas exportadas por Pitch Replay. No se envió el video ni los datos a un proveedor de IA.",
             "", "2. Indicadores numéricos disponibles"]
    if metrics:
        for key, value in metrics[:35]:
            lines.append(f"• {key}: {value}")
    else:
        lines.append("El archivo de estadísticas no contiene campos numéricos reconocibles para resumir. Revisá el JSON y el replay.")
    lines += ["", "3. Lectura táctica prudente",
              "Los valores describen únicamente las detecciones y estimaciones del motor. No permiten confirmar por sí solos pases, posesión, goles, faltas, offsides ni causas tácticas.",
              "", "4. Revisión manual recomendada",
              "• Contrastar los momentos relevantes con el video original.",
              "• Verificar visualmente las trayectorias y la calibración del campo.",
              "• Registrar manualmente los eventos que el motor no reconoce.",
              "", "5. Propuestas de entrenamiento para evaluar",
              "• Juego reducido con consignas de amplitud y ocupación racional de espacios.",
              "• Secuencias de circulación y apoyos con oposición progresiva.",
              "• Transiciones ataque-defensa con recuperación de posición y comunicación.",
              "", "6. Limitaciones",
              "Este informe es una síntesis automática de métricas, no una evaluación de rendimiento individual ni un diagnóstico. Debe ser revisado por el cuerpo técnico."]
    return "\n".join(lines)

@app.get("/v1/jobs/{job_id}/tracking")
def tracking_archive(job_id: str, authorization: Optional[str] = Header(default=None)):
    """Download the complete tracking directory as a local ZIP archive."""
    owner_uid = require_local_session(authorization)
    job = get_owned_job(job_id, owner_uid)
    if job.get("status") != "completed":
        raise HTTPException(409, "El seguimiento todavía no está disponible.")
    folder = Path(job["folder"])
    tracking = folder / "tracking"
    if not tracking.is_dir():
        raise HTTPException(404, "No existe el directorio de seguimiento.")
    archive = folder / "tracking.zip"
    try:
        with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, allowZip64=True) as output:
            for item in tracking.rglob("*"):
                if item.is_file():
                    output.write(item, item.relative_to(folder).as_posix())
        if not archive.exists() or archive.stat().st_size == 0:
            raise HTTPException(404, "El seguimiento no contiene archivos exportables.")
        return FileResponse(archive, media_type="application/zip", filename="tracking.zip")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, "No se pudo preparar el paquete de seguimiento local.") from exc


@app.post("/v1/jobs/{job_id}/ai-report")
def ai_report(job_id: str, authorization: Optional[str] = Header(default=None)):
    owner_uid = require_local_session(authorization)
    job = get_owned_job(job_id, owner_uid)
    if job.get("status") != "completed":
        raise HTTPException(409, "Primero completá el análisis.")
    stats = json.loads((Path(job["folder"]) / "stats.json").read_text(encoding="utf-8"))
    model = os.getenv("TORITO_OLLAMA_MODEL", "").strip()
    report = None
    if model:
        try:
            import urllib.request
            payload = json.dumps({
                "model": model, "stream": False,
                "messages": [{"role": "system", "content": "Sos analista táctico de fútbol formativo. Respondé en español. No inventes eventos ni identifiques personas. Diferenciá métricas, estimaciones e hipótesis; señalá incertidumbre y proponé ejercicios colectivos prudentes."},
                             {"role": "user", "content": "Analizá estas estadísticas de Pitch Replay para la categoría " + job["category"] + ". No recibís el video, solo métricas: " + json.dumps(stats, ensure_ascii=False)[:45000]}]
            }).encode("utf-8")
            req = urllib.request.Request("http://127.0.0.1:11434/api/chat", data=payload,
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=180) as response:
                answer = json.loads(response.read().decode("utf-8"))
            report = answer.get("message", {}).get("content", "").strip()
            if not report:
                raise RuntimeError("Ollama no devolvió texto.")
            model_name = "Ollama local · " + model
        except Exception as exc:
            report = fallback_report(stats, job["category"]) + "\n\nNo se pudo contactar el modelo local configurado: " + str(exc)[:300]
            model_name = "Informe local de respaldo"
    else:
        report = fallback_report(stats, job["category"])
        model_name = "Informe estadístico local (sin modelo generativo)"
    (Path(job["folder"]) / "informe.txt").write_text(report, encoding="utf-8")
    return {"job_id": job_id, "model": model_name, "report": report}
