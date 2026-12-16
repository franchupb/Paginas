$ErrorActionPreference = "Stop"

$Project = "torito-56078"
$Region = "southamerica-east1"
$Service = "torito-pitch-replay"
$ServiceAccountName = "torito-pitch-replay"
$ServiceAccount = "$ServiceAccountName@$Project.iam.gserviceaccount.com"
$Bucket = "torito-56078.firebasestorage.app"
$Origins = @(
  "https://torito-56078.web.app",
  "https://torito-56078.firebaseapp.com"
)

function Invoke-GCloud {
  param([string[]]$Arguments)
  & gcloud @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "Falló gcloud $($Arguments -join ' ')"
  }
}

Write-Host "Proyecto: $Project" -ForegroundColor Cyan
Invoke-GCloud @("config", "set", "project", $Project)
Invoke-GCloud @("services", "enable", "run.googleapis.com", "cloudbuild.googleapis.com", "artifactregistry.googleapis.com", "firestore.googleapis.com", "storage.googleapis.com", "aiplatform.googleapis.com", "--project", $Project)

$existing = & gcloud iam service-accounts describe $ServiceAccount --project $Project 2>$null
if ($LASTEXITCODE -ne 0) {
  Invoke-GCloud @("iam", "service-accounts", "create", $ServiceAccountName, "--display-name", "TORITO Pitch Replay worker", "--project", $Project)
}

Invoke-GCloud @("projects", "add-iam-policy-binding", $Project, "--member", "serviceAccount:$ServiceAccount", "--role", "roles/datastore.user")
Invoke-GCloud @("projects", "add-iam-policy-binding", $Project, "--member", "serviceAccount:$ServiceAccount", "--role", "roles/aiplatform.user")
Invoke-GCloud @("storage", "buckets", "add-iam-policy-binding", "gs://$Bucket", "--member", "serviceAccount:$ServiceAccount", "--role", "roles/storage.objectAdmin")

$CorsFile = Join-Path $PSScriptRoot "storage-cors.json"
Invoke-GCloud @("storage", "buckets", "update", "gs://$Bucket", "--cors-file=$CorsFile")

$OriginValue = $Origins -join ","
Invoke-GCloud @(
  "run", "deploy", $Service,
  "--source", $PSScriptRoot,
  "--project", $Project,
  "--region", $Region,
  "--service-account", $ServiceAccount,
  "--allow-unauthenticated",
  "--cpu", "4",
  "--memory", "16Gi",
  "--timeout", "3600",
  "--min", "1",
  "--max", "1",
  "--concurrency", "1",
  "--no-cpu-throttling",
  "--set-env-vars", "FIREBASE_PROJECT_ID=$Project,FIREBASE_STORAGE_BUCKET=$Bucket,ALLOWED_ORIGINS=$OriginValue,MAX_VIDEO_SECONDS=3500,GEMINI_MODEL=gemini-4-hydrogen,GEMINI_LOCATION=global"
)

$ServiceUrl = (& gcloud run services describe $Service --project $Project --region $Region --format "value(status.url)").Trim()
if (-not $ServiceUrl) { throw "Cloud Run no devolvió la URL del servicio." }

$ConfigPath = Join-Path $PSScriptRoot "..\TORITO-pitch-replay-config.js"
$ConfigContent = '// URL del backend TORITO Pitch Replay desplegado en Cloud Run.' + [Environment]::NewLine +
  'window.TORITO_PITCH_REPLAY_API = "' + $ServiceUrl + '";' + [Environment]::NewLine
[System.IO.File]::WriteAllText($ConfigPath, $ConfigContent, [System.Text.UTF8Encoding]::new($false))

Write-Host ""
Write-Host "Backend desplegado: $ServiceUrl" -ForegroundColor Green
Write-Host "Configuración web actualizada: $ConfigPath" -ForegroundColor Green

$FirebaseCli = Get-Command firebase.cmd -ErrorAction SilentlyContinue
if ($FirebaseCli) {
  Push-Location (Join-Path $PSScriptRoot "..")
  try {
    & firebase.cmd deploy --only hosting --project $Project
    if ($LASTEXITCODE -ne 0) { throw "Falló el despliegue de Firebase Hosting." }
    Write-Host "TORITO Hosting actualizado correctamente." -ForegroundColor Green
  }
  finally {
    Pop-Location
  }
} else {
  Write-Warning "No se encontró firebase.cmd. Ejecutá desde la carpeta TORITO: firebase.cmd deploy --only hosting --project $Project"
}
