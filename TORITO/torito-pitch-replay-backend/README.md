# TORITO · Pitch Replay sin facturación

## Arquitectura elegida: procesamiento local

Pitch Replay ya no necesita Cloud Run, Cloud Build, Artifact Registry, Vertex AI ni una cuenta de facturación de Google Cloud. **No ejecutes los antiguos despliegues de nube ni vincules una tarjeta.** Los scripts de nube quedaron desactivados como protección.

El procesamiento se realiza en la computadora que abre TORITO:
- El navegador descarga el video seleccionado (o usa el archivo local) y lo envía a `127.0.0.1`.
- FastAPI local ejecuta el motor open source Pitch Replay.
- El MP4, las estadísticas y el informe quedan en `%USERPROFILE%\TORITO-Pitch-Replay\`.
- El video no se envía a Gemini, Vertex AI ni a un servicio externo de análisis.
- Los videos nuevos de esta sección se guardan en IndexedDB del navegador, no en Firebase Storage. Firestore conserva únicamente la ficha/metadatos de la biblioteca y los registros tácticos.
- El informe funciona sin IA generativa mediante una síntesis estadística local. Opcionalmente puede conectarse a un modelo Ollama instalado en la misma computadora; no es obligatorio.

## Requisitos en Windows

1. Windows 10/11.
2. Python 3.11 o superior instalado y disponible con el comando `python` en PowerShell. Python 3.12 es la versión de referencia; se puede probar con Python 3.13 si las dependencias publican ruedas compatibles.
3. FFmpeg instalado y su carpeta `bin` agregada al PATH (debe funcionar `ffprobe -version` en una nueva PowerShell).
4. Conexión a Internet durante la primera instalación para descargar las dependencias open source y los pesos/modelos que el motor necesite. No hay pago por esas descargas, pero pueden ocupar varios GB.
5. Espacio libre suficiente para el video original, archivos temporales, tracking y replay. El procesamiento exige memoria y CPU; el rendimiento depende de la computadora.

## Instalación y arranque

Desde PowerShell:

```powershell
cd "$HOME\Documents\Paginas\TORITO\torito-pitch-replay-backend"
Set-ExecutionPolicy -Scope Process Bypass -Force
.\start-local.ps1
```

La primera ejecución detecta el comando `python` (no necesita `py.exe`), crea `.venv-local` con esa instalación e instala el motor. Puede tardar bastante. Si usás Python 3.13, la instalación de alguna dependencia podría fallar por compatibilidad; en ese caso, compartí el error completo para ajustar el entorno sin tocar la facturación. Cuando aparezca:

```
API local: http://127.0.0.1:8765/health
```

dejá esa ventana abierta mientras usás Pitch Replay. No es un servidor público: escucha exclusivamente en la interfaz de loopback de tu propia computadora.

Comprobá en el navegador de esa misma computadora:
`http://127.0.0.1:8765/health`.
Debe devolver `ok: true`, `mode: local-only` y `cloud_billing_required: false`.

Después abrí TORITO en el mismo navegador, iniciá sesión, entrá a Vídeo Análisis, elegí un video propio, marcá las cuatro esquinas del campo y ejecutá Pitch Replay. El video se procesa localmente. No cierres la ventana PowerShell ni apagues la computadora durante el trabajo.

## Informes tácticos

El botón de informe genera una síntesis local sin depender de Gemini ni de una API paga. No es un modelo generativo: resume métricas numéricas disponibles, explica limitaciones y propone puntos de revisión y ejercicios colectivos prudentes.

Opcionalmente se puede instalar y ejecutar Ollama en la misma computadora y configurar antes de iniciar el backend:

```powershell
$env:TORITO_OLLAMA_MODEL = "nombre-del-modelo-local"
.\start-local.ps1
```

El modelo debe estar descargado y disponible en el servicio local de Ollama (`http://127.0.0.1:11434`). Esto es opcional y puede requerir bastante RAM, espacio y tiempo de descarga. No se envían estadísticas a proveedores externos. Si Ollama no está disponible, el sistema vuelve al informe estadístico local.

## Dónde quedan los archivos

`%USERPROFILE%\TORITO-Pitch-Replay\<id-del-trabajo>\`
- `source.mp4` (o la extensión original): copia local temporal/permanente del video recibido.
- `tracking\`: datos de seguimiento.
- `replay.mp4`: replay táctico.
- `stats.json`: estadísticas.
- `informe.txt`: informe generado.

Los trabajos se guardan localmente. El estado de los trabajos se recupera desde archivos JSON al reiniciar el servidor; los archivos permanecen en disco. No borres la carpeta mientras quieras conservar los resultados.

## Almacenamiento de videos y Firebase sin tarjeta

Los nuevos videos de Vídeo Análisis se guardan en IndexedDB del navegador. La ficha y los registros se sincronizan en Firestore, que dispone de cuotas gratuitas en Spark. Los archivos de video locales solo están disponibles en el navegador y dispositivo donde se guardaron; si cambiás de navegador, perfil o computadora, deberás volver a seleccionar el archivo original.

Los videos antiguos que dependían de Firebase Storage pueden no estar disponibles si el proyecto está en Spark. Firebase anunció que Cloud Storage for Firebase requiere el plan Blaze desde el 3 de febrero de 2026; en Spark se bloquea el acceso a los buckets. No se debe cambiar a Blaze para este proyecto: para reutilizar un video antiguo, seleccioná el archivo original desde la computadora y guardalo nuevamente con el modo local.

Firebase Authentication, Firestore y Hosting siguen sujetos a sus límites gratuitos del plan Spark. Si se alcanza una cuota, Firebase puede detener temporalmente ese producto hasta el siguiente ciclo; no habilites facturación para resolverlo. Revisá siempre el plan actual del proyecto y evitá funciones que pidan vincular una cuenta de facturación.

## Límites y seguridad

- La API local solo escucha en `127.0.0.1`; no está pensada para acceso desde otros dispositivos.
- El control de acceso de la aplicación se realiza en el frontend autenticado de TORITO. El backend local no sustituye una API multiusuario expuesta a Internet.
- El tamaño máximo por video es 2 GB; el límite puede ajustarse con `TORITO_MAX_VIDEO_BYTES`.
- La calibración toma como referencia 105 × 68 m. Si las dimensiones reales difieren, las distancias pueden tener error.
- Se necesita una toma general suficientemente estable. No reconoce identidades, goles, faltas ni offsides; pases y posesión son estimaciones.
- Revisá las métricas y el replay antes de sacar conclusiones. El informe automático no reemplaza el criterio del cuerpo técnico.
- Si los videos incluyen menores, el club y las personas adultas responsables deben gestionar permisos, consentimiento y tratamiento de datos de acuerdo con sus reglas.

## API local

- `GET /health`
- `POST /v1/jobs` multipart: `video`, `video_id`, `category`, `calibration`, con sesión Firebase en Authorization.
- `GET /v1/jobs/{job_id}`
- `GET /v1/jobs/{job_id}/stats`
- `GET /v1/jobs/{job_id}/replay`
- `POST /v1/jobs/{job_id}/ai-report` (informe local; Ollama opcional).

## Despliegues anteriores

`main.py`, `Dockerfile`, `deploy-cloud-run.ps1` y `deploy-cloud-run.sh` corresponden a la arquitectura Cloud Run anterior y no se usan en el modo gratuito. Los scripts de despliegue se han bloqueado para evitar habilitar APIs facturables por accidente.
