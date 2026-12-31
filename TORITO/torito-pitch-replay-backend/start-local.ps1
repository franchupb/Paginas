# TORITO Pitch Replay LOCAL — no usa Cloud Run, Vertex AI ni facturación de Google Cloud.
$ErrorActionPreference = "Stop"
$Backend = $PSScriptRoot
$Venv = Join-Path $Backend ".venv-local"
$Python = Join-Path $Venv "Scripts\python.exe"

Write-Host "TORITO Pitch Replay local" -ForegroundColor Cyan

# Usa el Python disponible en PATH; no requiere el launcher py.exe.
$SystemPython = Get-Command python -ErrorAction SilentlyContinue
if (-not $SystemPython) {
  throw "No se encontró Python. Instalá Python 3.11 o superior y asegurate de que el comando python funcione en PowerShell."
}
$VersionText = & python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"
if ($LASTEXITCODE -ne 0) { throw "No se pudo consultar la versión de Python." }
$Version = [version]$VersionText
if ($Version -lt [version]"3.11") {
  throw "Se necesita Python 3.11 o superior. Versión detectada: $VersionText"
}
Write-Host "Python detectado: $VersionText" -ForegroundColor Green

if (-not (Get-Command ffprobe -ErrorAction SilentlyContinue)) {
  Write-Warning "No se encontró ffprobe. Instalá FFmpeg y agregá su carpeta bin al PATH. El servidor arrancará, pero la calibración web necesitará ffprobe."
}

if (-not (Test-Path $Python)) {
  Write-Host "Creando entorno virtual con Python $VersionText..." -ForegroundColor Yellow
  & python -m venv $Venv
  if ($LASTEXITCODE -ne 0) { throw "No se pudo crear el entorno virtual con Python $VersionText." }
}
if (-not (Test-Path $Python)) { throw "No se encontró el Python del entorno virtual: $Python" }

& $Python -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { throw "No se pudo actualizar pip." }
& $Python -m pip install -r (Join-Path $Backend "requirements-local.txt")
if ($LASTEXITCODE -ne 0) { throw "Falló la instalación del motor. Revisá el error anterior; no se inició ningún servicio pago." }

$env:TORITO_LOCAL_DATA = Join-Path $HOME "TORITO-Pitch-Replay"
Write-Host "Datos y resultados locales: $env:TORITO_LOCAL_DATA" -ForegroundColor Green
Write-Host "API local: http://127.0.0.1:8765/health" -ForegroundColor Green
# Los comandos pitch-replay y sus dependencias se ejecutan desde el entorno local.
$env:PATH = "$Venv\Scripts;$env:PATH"
Write-Host "No cierres esta ventana mientras procesás videos." -ForegroundColor Yellow
& $Python -m uvicorn main_local:app --host 127.0.0.1 --port 8765
