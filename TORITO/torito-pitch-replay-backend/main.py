import os
import json
import time
import uuid
import re
import unicodedata
from fractions import Fraction
import math
import tempfile
import threading
import subprocess
from pathlib import Path
from datetime import timedelta
from typing import Optional

import firebase_admin
from firebase_admin import auth as firebase_auth, firestore
from fastapi import FastAPI, Header, HTTPException, UploadFile, File, Form
from google.auth import default as google_auth_default
from google.auth.transport.requests import AuthorizedSession
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google.cloud import storage
from google.api_core.exceptions import NotFound

PROJECT = os.getenv("FIREBASE_PROJECT_ID", "torito-56078")
BUCKET_NAME = os.getenv("FIREBASE_STORAGE_BUCKET", "torito-56078.firebasestorage.app")
MAX_SECONDS = int(os.getenv("MAX_VIDEO_SECONDS", "7200"))
MAX_CALIBRATION_BYTES = 256 * 1024
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen")
GEMINI_LOCATION = os.getenv("GEMINI_LOCATION", "global")
ALLOWED_CATEGORIES = {"Sub 10", "Sub 12", "Sub 14", "Sub 16", "Primera"}

if not firebase_admin._apps:
    firebase_admin.initialize_app(options={"projectId": PROJECT, "storageBucket": BUCKET_NAME})
db = firestore.client()
gcs = storage.Client(project=PROJECT)
bucket = gcs.bucket(BUCKET_NAME)

app = FastAPI(title="TORITO Pitch Replay API", version="1.0.0")
origins = [x.strip() for x in os.getenv("ALLOWED_ORIGINS", "").split(",") if x.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

def require_user(authorization: Optional[str]):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Falta la sesión de Firebase.")
    try:
        return firebase_auth.verify_id_token(authorization[7:], check_revoked=True)
    except Exception:
        raise HTTPException(401, "La sesión no es válida o venció.")

def normalize_role(value):
    raw = unicodedata.normalize("NFD", str(value or "").lower())
    key = re.sub(r"[^a-z0-9]", "", "".join(c for c in raw if unicodedata.category(c) != "Mn"))
    roles = {
        "admin": "admin", "administrador": "admin",
        "editor": "editor", "editora": "editor",
        "coordinador": "editor", "coordinadora": "editor",
        "cuerpotecnico": "cuerpo_tecnico", "tecnico": "cuerpo_tecnico",
        "tecnica": "cuerpo_tecnico", "entrenador": "cuerpo_tecnico",
        "entrenadora": "cuerpo_tecnico", "preparadorfisico": "cuerpo_tecnico",
        "preparador": "cuerpo_tecnico"
    }
    return roles.get(key, key)

def normalize_category(value):
    raw = unicodedata.normalize("NFD", str(value or "").lower())
    key = re.sub(r"[^a-z0-9]", "", "".join(c for c in raw if unicodedata.category(c) != "Mn"))
    aliases = {
        "sub10": "Sub 10", "s10": "Sub 10", "u10": "Sub 10",
        "sub12": "Sub 12", "s12": "Sub 12", "u12": "Sub 12",
        "sub14": "Sub 14", "s14": "Sub 14", "u14": "Sub 14",
        "sub16": "Sub 16", "s16": "Sub 16", "u16": "Sub 16",
        "primera": "Primera"
    }
    return aliases.get(key)

def category_access(uid: str, category: str, edit: bool = False):
    if category not in ALLOWED_CATEGORIES:
        raise HTTPException(400, "Categoría no válida.")
    snap = db.collection("usuarios").document(uid).get()
    if not snap.exists:
        raise HTTPException(403, "No existe un perfil de TORITO para esta cuenta.")
    profile = snap.to_dict() or {}
    if profile.get("activo") is False:
        raise HTTPException(403, "El perfil de TORITO está desactivado.")
    role = normalize_role(profile.get("rol") or profile.get("tipo"))
    raw_categories = profile.get("categorias", profile.get("categoria", []))
    if not isinstance(raw_categories, list):
        raw_categories = [raw_categories] if raw_categories else []
    cats = {normalize_category(value) for value in raw_categories}
    allowed = role == "admin" or category in cats
    if not allowed:
        raise HTTPException(403, "No tenés acceso a esta categoría.")
    nested_permissions = profile.get("permisos") if isinstance(profile.get("permisos"), dict) else {}
    configured_edit = profile.get("puedeEditar")
    if not isinstance(configured_edit, bool):
        configured_edit = nested_permissions.get("puedeEditar")
    can_edit = configured_edit if isinstance(configured_edit, bool) else (
        role in {"admin", "editor", "cuerpo_tecnico"}
    )
    if edit and not can_edit:
        raise HTTPException(403, "Tu perfil no puede iniciar análisis.")
    return profile

def safe_job_snapshot(doc):
    data = doc.to_dict() or {}
    return {
        "id": doc.id,
        "status": data.get("status", "unknown"),
        "stage": data.get("stage", ""),
        "progress": int(data.get("progress", 0)),
        "message": data.get("message", ""),
        "created_at": data.get("created_at"),
        "finished_at": data.get("finished_at"),
        "result": data.get("result") if data.get("status") == "completed" else None,
        "error": data.get("error") if data.get("status") == "failed" else None,
    }

def claim_job():
    query = db.collection("torito_pitch_replay_jobs").where("status", "==", "queued").limit(1)
    docs = list(query.stream())
    if not docs:
        return None
    ref = docs[0].reference
    @firestore.transactional
    def claim(transaction):
        snap = ref.get(transaction=transaction)
        if not snap.exists or snap.get("status") != "queued":
            return False
        transaction.update(ref, {
            "status": "processing", "stage": "Preparando vídeo", "progress": 3,
            "started_at": firestore.SERVER_TIMESTAMP, "worker_id": os.getenv("K_REVISION", "local")
        })
        return True
    tx = db.transaction()
    return (ref.id, ref) if claim(tx) else None

def update_job(ref, **values):
    ref.update(values)

def process_job(job_id: str, ref):
    job = ref.get().to_dict() or {}
    category, uid, video_id = job["category"], job["uid"], job["video_id"]
    storage_path = job["storage_path"]
    calibration_text = job["calibration_json"]
    prefix = f"torito-pitch-replay/{category.replace(' ', '_')}/{video_id}/{job_id}"
    try:
        if not storage_path.startswith(f"torito-videos/{category}/{uid}/"):
            raise ValueError("La ruta del vídeo no pertenece al usuario y categoría autorizados.")
        source_blob = bucket.blob(storage_path)
        if not source_blob.exists():
            raise FileNotFoundError("No se encontró el vídeo original en Firebase Storage.")
        source_blob.reload()
        if source_blob.size and source_blob.size > 2 * 1024 * 1024 * 1024:
            raise ValueError("El vídeo supera el límite de 2 GB admitido por TORITO.")
        with tempfile.TemporaryDirectory(prefix="torito-pr-") as temp:
            work = Path(temp)
            source = work / ("source-video" + (Path(storage_path).suffix.lower() or ".mp4"))
            tracking = work / "tracking"
            replay = work / "replay.mp4"
            calibration = work / "calibration.json"
            source_blob.download_to_filename(str(source))
            calibration_data = json.loads(calibration_text)
            if calibration_data.get("torito_web_calibration") is True:
                probe = subprocess.run(
                    ["ffprobe", "-v", "error", "-select_streams", "v:0",
                     "-show_entries", "stream=avg_frame_rate,r_frame_rate,width,height",
                     "-of", "json", str(source)],
                    capture_output=True, text=True, timeout=60, check=True
                )
                stream = json.loads(probe.stdout)["streams"][0]
                rate = stream.get("avg_frame_rate") or "0/0"
                try:
                    fps = float(Fraction(rate))
                except (ValueError, ZeroDivisionError):
                    fps = float(Fraction(stream.get("r_frame_rate") or "0/0"))
                width, height = int(stream["width"]), int(stream["height"])
                seconds = float(calibration_data["time_seconds"])
                points = calibration_data["points"]
                names = {"left_corner_far", "right_corner_far", "left_corner_near", "right_corner_near"}
                if not math.isfinite(fps) or fps <= 0 or not math.isfinite(seconds) or seconds < 0:
                    raise ValueError("No se pudo determinar una frecuencia de fotogramas válida.")
                if set(points) != names:
                    raise ValueError("La calibración web debe contener las cuatro esquinas del campo.")
                for name, point in points.items():
                    if (not isinstance(point, list) or len(point) != 2 or
                        not all(math.isfinite(float(v)) for v in point) or
                        not (0 <= float(point[0]) < width and 0 <= float(point[1]) < height)):
                        raise ValueError("Uno de los puntos de calibración está fuera del fotograma.")
                calibration_data = {
                    "format_version": 1, "video": str(source), "fps": fps,
                    "pitch_length": 105.0, "pitch_width": 68.0,
                    "keyframes": [{
                        "frame": int(round(seconds * fps)),
                        "points": points, "confirmed": list(names)
                    }]
                }
            calibration.write_text(json.dumps(calibration_data), encoding="utf-8")
            update_job(ref, stage="Extrayendo posiciones y trayectorias", progress=12,
                       message="Ejecutando detector y seguimiento de jugadoras y balón.")
            cmd = ["pitch-replay", "extract", str(source), "-o", str(tracking),
                   "--calibration", str(calibration)]
            extract = subprocess.run(cmd, capture_output=True, text=True, timeout=MAX_SECONDS)
            if extract.returncode:
                raise RuntimeError("La extracción no pudo completarse: " + (extract.stderr or extract.stdout)[-2500:])
            update_job(ref, stage="Calculando estadísticas", progress=72,
                       message="Generando métricas del seguimiento.")
            stats = subprocess.run(["pitch-replay", "stats", str(tracking)],
                                   capture_output=True, text=True, timeout=900)
            if stats.returncode:
                raise RuntimeError("No se pudieron calcular estadísticas: " + (stats.stderr or stats.stdout)[-1800:])
            try:
                stats_json = json.loads(stats.stdout)
            except json.JSONDecodeError as exc:
                raise RuntimeError("El comando de estadísticas no devolvió JSON válido.") from exc
            update_job(ref, stage="Renderizando replay MP4", progress=82,
                       message="Creando vídeo táctico H.264.")
            render = subprocess.run(["pitch-replay", "render", str(tracking), "-o", str(replay),
                                     "--trails", "--shape", "--control", "--lines", "--labels", "speed"],
                                    capture_output=True, text=True, timeout=MAX_SECONDS)
            if render.returncode or not replay.exists() or replay.stat().st_size == 0:
                raise RuntimeError("No se pudo renderizar el replay: " + (render.stderr or render.stdout)[-2200:])
            update_job(ref, stage="Guardando resultados", progress=94,
                       message="Subiendo el MP4 y las estadísticas a Firebase Storage.")
            json_blob = bucket.blob(prefix + "/stats.json")
            json_blob.upload_from_string(json.dumps(stats_json, ensure_ascii=False), content_type="application/json")
            mp4_blob = bucket.blob(prefix + "/replay.mp4")
            mp4_blob.upload_from_filename(str(replay), content_type="video/mp4")
            result = {
                "stats_endpoint": f"/v1/jobs/{job_id}/stats",
                "replay_endpoint": f"/v1/jobs/{job_id}/replay",
                "stats_path": json_blob.name, "replay_path": mp4_blob.name,
                "replay_bytes": replay.stat().st_size,
                "engine": "pitch-replay",
                "limitations": ["Las métricas cubren solo lo visible y calibrado.", "Los pases y la posesión son estimaciones, no eventos confirmados.", "No identifica nombres ni reconoce goles, faltas u offsides."]
            }
            update_job(ref, status="completed", stage="Listo", progress=100,
                       message="Análisis completado.", result=result,
                       finished_at=firestore.SERVER_TIMESTAMP, calibration_json=firestore.DELETE_FIELD)
    except subprocess.TimeoutExpired:
        update_job(ref, status="failed", stage="Error", progress=0,
                   error="El procesamiento superó el tiempo máximo configurado.",
                   finished_at=firestore.SERVER_TIMESTAMP, calibration_json=firestore.DELETE_FIELD)
    except Exception as exc:
        update_job(ref, status="failed", stage="Error", progress=0,
                   error=str(exc)[:3000], finished_at=firestore.SERVER_TIMESTAMP,
                   calibration_json=firestore.DELETE_FIELD)

def worker_loop():
    while True:
        try:
            claimed = claim_job()
            if claimed:
                process_job(*claimed)
            else:
                time.sleep(3)
        except Exception:
            time.sleep(5)

@app.on_event("startup")
def start_worker():
    threading.Thread(target=worker_loop, daemon=True, name="torito-pitch-replay-worker").start()

@app.get("/health")
def health():
    return {"ok": True, "service": "torito-pitch-replay", "engine": "pitch-replay"}

@app.post("/v1/jobs")
async def create_job(
    storage_path: str = Form(...),
    video_id: str = Form(...),
    category: str = Form(...),
    calibration: UploadFile = File(...),
    authorization: Optional[str] = Header(default=None),
):
    user = require_user(authorization)
    uid = user["uid"]
    category_access(uid, category, edit=True)
    if not video_id or len(video_id) > 180 or "/" in video_id:
        raise HTTPException(400, "Identificador de vídeo no válido.")
    expected_prefix = f"torito-videos/{category}/{uid}/"
    if not storage_path.startswith(expected_prefix) or ".." in storage_path:
        raise HTTPException(403, "Ruta de almacenamiento no autorizada.")
    if calibration.content_type not in {"application/json", "text/json", "application/octet-stream"}:
        raise HTTPException(400, "La calibración debe ser un archivo JSON.")
    raw = await calibration.read(MAX_CALIBRATION_BYTES + 1)
    if not raw or len(raw) > MAX_CALIBRATION_BYTES:
        raise HTTPException(400, "El archivo de calibración está vacío o supera el tamaño permitido.")
    try:
        calibration_data = json.loads(raw.decode("utf-8"))
    except Exception:
        raise HTTPException(400, "El archivo de calibración no contiene JSON válido.")
    if not isinstance(calibration_data, dict):
        raise HTTPException(400, "El JSON de calibración debe ser un objeto.")
    if calibration_data.get("torito_web_calibration") is True:
        points = calibration_data.get("points")
        names = {"left_corner_far", "right_corner_far", "left_corner_near", "right_corner_near"}
        try:
            valid_points = set(points) == names and math.isfinite(float(calibration_data.get("time_seconds", -1))) and float(calibration_data.get("time_seconds", -1)) >= 0
        except (TypeError, ValueError):
            valid_points = False
        if not valid_points:
            raise HTTPException(400, "La calibración web necesita cuatro puntos y un tiempo válido.")
    blob = bucket.blob(storage_path)
    if not blob.exists():
        raise HTTPException(404, "No se encontró el vídeo original en Firebase Storage.")
    job_id = uuid.uuid4().hex
    ref = db.collection("torito_pitch_replay_jobs").document(job_id)
    ref.set({
        "uid": uid, "category": category, "video_id": video_id,
        "storage_path": storage_path, "calibration_json": json.dumps(calibration_data),
        "status": "queued", "stage": "En cola", "progress": 0,
        "message": "El análisis quedó en cola.", "created_at": firestore.SERVER_TIMESTAMP,
    })
    return {"job_id": job_id, "status": "queued"}

@app.get("/v1/jobs/{job_id}")
def get_job(job_id: str, authorization: Optional[str] = Header(default=None)):
    user = require_user(authorization)
    ref = db.collection("torito_pitch_replay_jobs").document(job_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(404, "No se encontró el trabajo.")
    if snap.get("uid") != user["uid"]:
        raise HTTPException(403, "No tenés permiso para consultar este trabajo.")
    category_access(user["uid"], snap.get("category"), edit=False)
    return safe_job_snapshot(snap)


def authorized_job(job_id: str, authorization: Optional[str]):
    user = require_user(authorization)
    ref = db.collection("torito_pitch_replay_jobs").document(job_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(404, "No se encontró el trabajo.")
    if snap.get("uid") != user["uid"]:
        raise HTTPException(403, "No tenés permiso para consultar este trabajo.")
    category_access(user["uid"], snap.get("category"), edit=False)
    if snap.get("status") != "completed":
        raise HTTPException(409, "El análisis todavía no está disponible.")
    return snap.to_dict()


@app.post("/v1/jobs/{job_id}/ai-report")
def generate_ai_report(job_id: str, authorization: Optional[str] = Header(default=None)):
    """Genera un informe táctico en español usando estadísticas ya calculadas."""
    job = authorized_job(job_id, authorization)
    result = job.get("result") or {}
    stats_path = result.get("stats_path")
    if not stats_path:
        raise HTTPException(409, "Este análisis no contiene estadísticas para interpretar.")
    stats_blob = bucket.blob(stats_path)
    if not stats_blob.exists():
        raise HTTPException(404, "No se encontraron las estadísticas del análisis.")
    try:
        stats = json.loads(stats_blob.download_as_text())
    except Exception:
        raise HTTPException(500, "No se pudieron leer las estadísticas del análisis.")
    stats_text = json.dumps(stats, ensure_ascii=False, separators=(",", ":"))
    if len(stats_text) > 45000:
        stats_text = stats_text[:45000] + " [contenido truncado]"
    prompt = (
        "Actuás como analista táctico de fútbol/futsal formativo. Redactá en español claro un informe "
        "útil para el cuerpo técnico. No identifiques personas, no infieras edad, identidad, emociones "
        "ni atributos personales. No inventes eventos, goles, pases, posesión, faltas, posiciones ni "
        "causas que no estén en los datos. Separá explícitamente: datos observados por el motor, "
        "estimaciones y posibles interpretaciones. Si faltan datos, decilo. No conviertas ausencia "
        "de registros en evidencia de que algo no ocurrió. Incluí: 1) síntesis; 2) indicadores y qué "
        "permiten afirmar; 3) patrones tácticos posibles con nivel de confianza; 4) aspectos a revisar "
        "manualmente en el video; 5) tres propuestas concretas de entrenamiento vinculadas a los "
        "hallazgos, sin prescribir cargas físicas individuales. Evitá conclusiones definitivas cuando "
        "la muestra sea pequeña o la calibración limitada. Terminá con las limitaciones del análisis.\n\n"
        "Categoría: " + str(job.get("category", "No indicada")) + "\n"
        "Motor: Pitch Replay.\n"
        "Estadísticas JSON (fuente primaria):\n" + stats_text
    )
    try:
        credentials, _ = google_auth_default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
        session = AuthorizedSession(credentials)
        url = (
            f"https://aiplatform.googleapis.com/v1/projects/{PROJECT}/locations/{GEMINI_LOCATION}"
            f"/publishers/google/models/{GEMINI_MODEL}:generateContent"
        )
        response = session.post(url, json={
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 2200}
        }, timeout=120)
        if response.status_code >= 400:
            detail = response.text[:1200]
            raise RuntimeError(f"Vertex AI respondió {response.status_code}: {detail}")
        payload = response.json()
        parts = payload.get("candidates", [{}])[0].get("content", {}).get("parts", [])
        report = "\n".join(part.get("text", "") for part in parts if part.get("text")).strip()
        if not report:
            raise RuntimeError("Gemini no devolvió contenido de texto.")
    except Exception as exc:
        raise HTTPException(502, "No se pudo generar el informe con Gemini. " + str(exc)[:1200])
    ref = db.collection("torito_pitch_replay_jobs").document(job_id)
    ref.update({
        "ai_report": {
            "model": GEMINI_MODEL,
            "content": report,
            "created_at": firestore.SERVER_TIMESTAMP
        }
    })
    return {"job_id": job_id, "model": GEMINI_MODEL, "report": report}


@app.get("/v1/jobs/{job_id}/stats")
def download_stats(job_id: str, authorization: Optional[str] = Header(default=None)):
    job = authorized_job(job_id, authorization)
    result = job.get("result") or {}
    blob = bucket.blob(result.get("stats_path", ""))
    if not blob.exists():
        raise HTTPException(404, "No se encontró el archivo de estadísticas.")
    try:
        return json.loads(blob.download_as_text())
    except Exception:
        raise HTTPException(500, "No se pudieron leer las estadísticas.")

@app.get("/v1/jobs/{job_id}/replay")
def download_replay(job_id: str, authorization: Optional[str] = Header(default=None)):
    job = authorized_job(job_id, authorization)
    result = job.get("result") or {}
    blob = bucket.blob(result.get("replay_path", ""))
    if not blob.exists():
        raise HTTPException(404, "No se encontró el replay.")
    def stream():
        with blob.open("rb") as source:
            while True:
                chunk = source.read(1024 * 1024)
                if not chunk:
                    break
                yield chunk
    return StreamingResponse(stream(), media_type="video/mp4",
                             headers={"Content-Length": str(blob.size),
                                      "Content-Disposition": 'inline; filename="torito-replay.mp4"',
                                      "Cache-Control": "private, no-store"})
