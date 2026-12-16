# TORITO · Servicio Pitch Replay

Servicio FastAPI para procesar en segundo plano vídeos de Firebase Storage con [pitch-replay](https://github.com/Sujar-Henry/pitch-replay). Genera replay MP4 H.264 y estadísticas JSON; los resultados se guardan en el bucket del club y el estado del trabajo en Firestore.

## Requisitos de despliegue

- Google Cloud Run con CPU/memoria suficientes para PyTorch/RF-DETR; para extracción de vídeo se recomienda una instancia con al menos 4 vCPU y 16 GiB RAM. GPU es opcional y depende del adaptador/modelo configurado.
- Cuenta de servicio del runtime con permisos mínimos para leer/escribir el bucket `torito-56078` y leer/escribir Firestore.
- Variables `FIREBASE_PROJECT_ID=torito-56078`, `FIREBASE_STORAGE_BUCKET=torito-56078.firebasestorage.app`, `ALLOWED_ORIGINS` con el dominio web real y `MAX_VIDEO_SECONDS`.
- Una instancia/worker como mínimo mientras haya trabajos; el backend usa Firestore como cola persistente y procesa un trabajo a la vez por instancia.

## Construcción y ejecución

Desde esta carpeta:

```bash
docker build -t torito-pitch-replay .
docker run --rm -p 8080:8080 \
  -e FIREBASE_PROJECT_ID=torito-56078 \
  -e FIREBASE_STORAGE_BUCKET=torito-56078.firebasestorage.app \
  -e ALLOWED_ORIGINS=https://torito-56078.web.app \
  -v "$HOME/.config/gcloud:/root/.config/gcloud:ro" torito-pitch-replay
```

En Cloud Run, usar identidad de servicio (ADC), no descargar claves JSON. La cuenta de servicio necesita permisos de lectura/escritura en el bucket y acceso de lectura/escritura a Firestore (por ejemplo, Storage Object Admin y Datastore User). Ejecutar `deploy-cloud-run.sh` con `SERVICE_ACCOUNT` y `ALLOWED_ORIGINS` definidos. El script configura una instancia mínima activa, CPU siempre asignada y una instancia máxima; Firestore reclama los trabajos mediante transacción.

El script también aplica `storage-cors.json` para que el navegador pueda leer fotogramas del vídeo al calibrar. Si TORITO usa un dominio personalizado, agregarlo a `origin` en ese archivo y a `ALLOWED_ORIGINS`. Después del despliegue, copiar la URL HTTPS que informa Cloud Run en `TORITO/TORITO-pitch-replay-config.js`, asignándola a `window.TORITO_PITCH_REPLAY_API`. Hasta configurar esa URL, la interfaz muestra que el servicio no está conectado. No se debe publicar una URL inventada ni habilitar CORS para dominios ajenos.

## Contrato

- `POST /v1/jobs` multipart: `storage_path`, `video_id`, `category`, `calibration` (JSON generado por la calibración web o archivo oficial), `Authorization: Bearer <Firebase ID token>`.
- `GET /v1/jobs/{job_id}`: estado y enlaces temporales firmados del MP4/JSON al terminar.
- `GET /health`: estado de salud.

El backend valida el ID token, perfil activo, rol y categoría antes de crear o consultar trabajos. Solo procesa rutas `torito-videos/{categoría}/{uid}/...` y verifica que el objeto exista en el bucket del club. No acepta URLs arbitrarias ni rutas de otros usuarios.

## Calibración

`pitch-replay extract` necesita un `calibration.json` compatible con su propio esquema. La calibración manual guardada por el módulo web de TORITO usa una homografía distinta y **no se convierte automáticamente** a ese esquema. Adjuntar el JSON generado por la herramienta de calibración compatible. El backend no inventa medidas de cancha ni ejecuta una calibración falsa.

## Pipeline

1. Descargar el objeto autorizado desde Firebase Storage.
2. Ejecutar `pitch-replay extract` con el JSON de calibración.
3. Ejecutar `pitch-replay stats` y conservar el JSON de métricas.
4. Ejecutar `pitch-replay render` para exportar el replay MP4.
5. Subir ambos resultados a `torito-pitch-replay/...` y actualizar el trabajo en Firestore.

Se utiliza `render` (comando vigente del repositorio), no `export`. La extracción requiere una toma general continua; no identifica nombres de jugadoras ni reconoce goles, faltas o fuera de juego. Los pases y la posesión derivados son estimaciones y deben revisarse por el cuerpo técnico.

## Licencias y privacidad

El repositorio pitch-replay declara licencia MIT; su exportación usa FFmpeg distribuido por imageio-ffmpeg con obligaciones propias de su binario. Revisar esos términos antes de ofrecer el servicio comercialmente. Los vídeos son material privado del club: el servicio no genera enlaces públicos y entrega URLs firmadas de corta duración solo al usuario autorizado.
