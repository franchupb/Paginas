import os
import json
import time
import uuid
import tempfile
import threading
import subprocess
from pathlib import Path
from datetime import timedelta
from typing import Optional

import firebase_admin
from firebase_admin import auth as firebase_auth, firestore
from fastapi import FastAPI, Header, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google.cloud import storage
from google.api_core.exceptions import NotFound

PROJECT = os.getenv("FIREBASE_PROJECT_ID", "torito-56078")
BUCKET_NAME = os.getenv("FIREBASE_STORAGE_BUCKET", "torito-56078.firebasestorage.app")
MAX_SECONDS = int(os.getenv("MAX_VIDEO_SECONDS", "7200"))
MAX_CALIBRATION_BYTES = 256 * 1024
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

def category_access(uid: str, category: str, edit: bool = False):
    if category not in ALLOWED_CATEGORIES:
        raise HTTPException(400, "Categoría no válida.")
    snap = db.collection("usuarios").document(uid).get()
    if not snap.exists:
        raise HTTPException(403, "No existe un perfil de TORITO para esta cuenta.")
    profile = snap.to_dict() or {}
    if profile.get("activo") is not True:
        raise HTTPException(403, "El perfil de TORITO no está activo.")
    role = str(profile.get("rol") or profile.get("tipo") or "").strip().lower()
    cats = profile.get("categorias") if isinstance(profile.get("categorias"), list) else []
    allowed = role == "admin" or category in cats or profile.get("categoria") == category
    if not allowed:
        raise HTTPException(403, "No tenés acceso a esta categoría.")
    if edit and not (
        role == "admin" or profile.get("puedeEditar") is True or
        role in {"editor", "coordinadora", "coordinador", "cuerpo_tecnico"}
    ):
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
        with tempfile.TemporaryDirectory(prefix="torito-pr-") as temp:
            work = Path(temp)
            source = work / "source-video"
            tracking = work / "tracking"
            replay = work / "replay.mp4"
            calibration = work / "calibration.json"
            source_blob.download_to_filename(str(source))
            calibration.write_text(calibration_text, encoding="utf-8")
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
