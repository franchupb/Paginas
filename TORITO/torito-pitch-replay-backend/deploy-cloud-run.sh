#!/usr/bin/env bash
set -euo pipefail
: "${GOOGLE_CLOUD_PROJECT:=torito-56078}"
: "${REGION:=southamerica-east1}"
: "${SERVICE_ACCOUNT:?Set SERVICE_ACCOUNT to the Cloud Run runtime service-account email}"
: "${ALLOWED_ORIGINS:?Set ALLOWED_ORIGINS to the exact TORITO Hosting origins, comma-separated}"
: "${FIREBASE_STORAGE_BUCKET:=torito-56078.firebasestorage.app}"
gcloud storage buckets update "gs://${FIREBASE_STORAGE_BUCKET}" --cors-file=storage-cors.json
gcloud run deploy torito-pitch-replay \
  --source . \
  --project "${GOOGLE_CLOUD_PROJECT}" \
  --region "${REGION}" \
  --service-account "${SERVICE_ACCOUNT}" \
  --allow-unauthenticated \
  --cpu 4 \
  --memory 16Gi \
  --timeout 3600 \
  --min 1 \
  --max 1 \
  --concurrency 10 \
  --no-cpu-throttling \
  --set-env-vars "FIREBASE_PROJECT_ID=${GOOGLE_CLOUD_PROJECT},FIREBASE_STORAGE_BUCKET=${FIREBASE_STORAGE_BUCKET},ALLOWED_ORIGINS=${ALLOWED_ORIGINS},MAX_VIDEO_SECONDS=3500"
