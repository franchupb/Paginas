# TORITO · Servicio Pitch Replay

Servicio FastAPI para procesar en segundo plano vídeos de Firebase Storage con [pitch-replay](https://github.com/Sujar-Henry/pitch-replay). Genera replay MP4 H.264 y estadísticas JSON; los resultados se guardan en el bucket del club y el estado del trabajo en Firestore.

## Requisitos de despliegue

- Google Cloud Run con CPU/memoria suficientes para PyTorch/RF-DETR; para extracción de vídeo se recomienda una instancia con al menos 4 vCPU y 16 GiB RAM. GPU es opcional y depende del adaptador/modelo configurado.
- Cuenta de servicio del runtime con permisos mínimos para leer/escribir el bucket `torito-56078` y leer/escribir Firestore.
- Variables `FIREBASE_PROJECT_ID=torito-56078`, `FIREBASE_STORAGE_BUCKET=torito-56078.firebasestorage.app`, `ALLOWED_ORIGINS` con el dominio web real y `MAX_VIDEO_SECONDS`, `GEMINI_MODEL` (por defecto `gemini-4-hydrogen`) y `GEMINI_LOCATION` (por defecto `global`).
- Una instancia/worker como mínimo mientras haya trabajos; el backend usa Firestore como cola persistente y procesa un trabajo a la vez por instancia.

## Despliegue desde Windows

1. Instalá Google Cloud CLI y Docker Desktop (Docker solo es necesario para pruebas locales).
2. Abrí PowerShell e iniciá sesión con una cuenta que tenga permisos de administración en el proyecto Firebase/Google Cloud `torito-56078`:
   ```powershell
   gcloud auth login
   gcloud auth application-default login
   ```
3. Descargá/cloná el repositorio `franchupb/Paginas` y entrá a `TORITO/torito-pitch-replay-backend`.
4. Ejecutá el script preparado:
   ```powershell
   Set-ExecutionPolicy -Scope Process Bypass
   .\deploy-cloud-run.ps1
   ```
   El script habilita APIs necesarias, crea la cuenta de servicio, asigna permisos al bucket y Firestore, aplica CORS y despliega el contenedor en Cloud Run. Luego actualiza automáticamente `TORITO-pitch-replay-config.js` con la URL real y ejecuta `firebase.cmd deploy --only hosting` si Firebase CLI está instalado. La primera compilación puede tardar varios minutos.
5. Al finalizar, PowerShell muestra la URL HTTPS del servicio. Copiala en `TORITO/TORITO-pitch-replay-config.js`, reemplazando la cadena vacía:
   ```js
   window.TORITO_PITCH_REPLAY_API = "https://URL-REAL-DEVUELTA-POR-CLOUD-RUN";
   ```
6. Confirmá que `https://URL-REAL-DEVUELTA-POR-CLOUD-RUN/health` responda con `ok: true`. Después publicá los cambios de TORITO Hosting para que la página cargue la configuración nueva.

El despliegue mantiene una instancia activa y una sola tarea concurrente para que el worker de fondo no se detenga entre consultas. Esto genera costos de Cloud Run y de procesamiento mientras la instancia esté activa. El directorio `torito-pitch-replay-backend` está excluido de Firebase Hosting para que el código Python y los scripts de administración no queden publicados como archivos web. Para reducir costos, después de verificar el funcionamiento se puede pasar a una arquitectura de worker activado por cola/eventos y escalar a cero.

Para usar un dominio web personalizado, agregalo tanto a `$Origins` en `deploy-cloud-run.ps1` como a `origin` en `storage-cors.json` antes de ejecutar el script. No agregues dominios que no controles.

## Contrato de API

- `POST /v1/jobs` multipart: `storage_path`, `video_id`, `category`, `calibration` (JSON generado por la calibración web o archivo oficial), `Authorization: Bearer <Firebase ID token>`.
- `GET /v1/jobs/{job_id}`: estado del trabajo y endpoints privados cuando finaliza.
- `GET /v1/jobs/{job_id}/stats` y `GET /v1/jobs/{job_id}/replay`: entregan estadísticas y MP4 solo al usuario autenticado y autorizado.
- `POST /v1/jobs/{job_id}/ai-report`: Gemini interpreta el JSON de estadísticas con Vertex AI y devuelve un informe táctico en español. Solo el propietario autenticado del trabajo y los perfiles autorizados pueden generarlo.
- `GET /health`: estado del servicio.

El backend valida el ID token, perfil, rol y categoría antes de crear o consultar trabajos. Solo procesa rutas `torito-videos/{categoría}/{uid}/...` y verifica que el objeto exista en el bucket del club. No acepta URLs arbitrarias ni rutas de otros usuarios.

## Calibración

La interfaz de TORITO permite pausar el vídeo y marcar cuatro esquinas visibles del campo. El backend consulta los FPS y la resolución reales con ffprobe y construye el JSON que consume Pitch Replay. El cálculo usa como referencia 105 × 68 m: si la cancha o el encuadre difieren, las métricas pueden tener error. La calibración debe realizarse en un plano general continuo y representativo; no es válida si el campo está parcialmente oculto o hay un cambio de cámara.

## Pipeline

1. Descargar el objeto autorizado desde Firebase Storage.
2. Ejecutar `pitch-replay extract` con el JSON de calibración.
3. Ejecutar `pitch-replay stats` y conservar el JSON de métricas.
4. Ejecutar `pitch-replay render` para exportar el replay MP4.
5. Subir ambos resultados a `torito-pitch-replay/...` y actualizar el trabajo en Firestore.

Se utiliza `render` (comando vigente del repositorio), no `export`. La extracción requiere una toma general continua; no identifica nombres de jugadoras ni reconoce goles, faltas o fuera de juego. Los pases y la posesión derivados son estimaciones y deben revisarse por el cuerpo técnico.

## Licencias y privacidad

El repositorio pitch-replay declara licencia MIT; su exportación usa FFmpeg distribuido por imageio-ffmpeg con obligaciones propias de su binario. Revisar esos términos antes de ofrecer el servicio comercialmente. Los vídeos son material privado del club: el servicio no genera enlaces públicos y entrega URLs firmadas de corta duración solo al usuario autorizado.


## Informe táctico con Gemini

Una vez finalizado Pitch Replay, la interfaz ofrece **Generar informe táctico con Gemini**. El backend envía a Vertex AI únicamente el JSON de estadísticas calculado por Pitch Replay y la categoría; no vuelve a subir ni transmite el vídeo, imágenes, nombres ni identificadores del plantel al modelo. La respuesta se guarda en el documento privado del trabajo y se muestra en TORITO.

El informe separa mediciones, estimaciones e interpretaciones; señala datos insuficientes y propone puntos de revisión y tareas de entrenamiento. No detecta por sí mismo goles, faltas, offsides, identidades ni eventos que no estén presentes en las estadísticas. La IA puede equivocarse: el cuerpo técnico debe contrastar sus conclusiones con el video.

El script de despliegue habilita aiplatform.googleapis.com y asigna roles/aiplatform.user a la cuenta de servicio. Vertex AI factura el uso del modelo según el modelo y los tokens consumidos; revisar precios y límites del proyecto antes de procesar muchos partidos. La integración usa autenticación de la cuenta de servicio de Cloud Run, sin API key en el navegador.
