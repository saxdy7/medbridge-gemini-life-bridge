#!/usr/bin/env bash
set -euo pipefail

# MedBridge — Google Cloud Run Deployment Script (Cloud Shell / Linux / macOS)
# Usage:
#   ./deploy/deploy_cloud_run.sh [PROJECT_ID] [REGION]
# Example:
#   GEMINI_API_KEY="..." ./deploy/deploy_cloud_run.sh my-gcp-project asia-south1

PROJECT_ID="${1:-${PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}}"
REGION="${2:-${REGION:-asia-south1}}"
SERVICE_NAME="medbridge"
SECRET_NAME="gemini-api-key"

if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "(unset)" ]]; then
  echo "ERROR: PROJECT_ID is required."
  echo "Usage: ./deploy/deploy_cloud_run.sh <PROJECT_ID> [REGION]"
  exit 1
fi

# Run from repo root even if invoked from deploy/
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${REPO_ROOT}"

echo "==> Configuring GCP project: ${PROJECT_ID} (region: ${REGION})"
gcloud config set project "${PROJECT_ID}" >/dev/null

echo "==> Enabling required Google Cloud APIs..."
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  secretmanager.googleapis.com \
  artifactregistry.googleapis.com \
  --project="${PROJECT_ID}"

if [[ -z "${GEMINI_API_KEY:-}" ]]; then
  echo -n "Enter your GEMINI_API_KEY (input hidden): "
  read -rsp "" GEMINI_API_KEY
  echo ""
fi

if [[ -z "${GEMINI_API_KEY}" ]]; then
  echo "ERROR: GEMINI_API_KEY cannot be empty."
  exit 1
fi

echo "==> Storing secret '${SECRET_NAME}' in Secret Manager..."
if ! gcloud secrets describe "${SECRET_NAME}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud secrets create "${SECRET_NAME}" \
    --replication-policy="automatic" \
    --project="${PROJECT_ID}"
fi

printf '%s' "${GEMINI_API_KEY}" | gcloud secrets versions add "${SECRET_NAME}" \
  --data-file=- \
  --project="${PROJECT_ID}" >/dev/null

echo "==> Granting Cloud Run runtime service account access to '${SECRET_NAME}'..."
PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

gcloud secrets add-iam-policy-binding "${SECRET_NAME}" \
  --member="serviceAccount:${RUNTIME_SA}" \
  --role="roles/secretmanager.secretAccessor" \
  --project="${PROJECT_ID}" >/dev/null

echo "==> Deploying ${SERVICE_NAME} to Cloud Run (${REGION})..."
gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --region "${REGION}" \
  --allow-unauthenticated \
  --session-affinity \
  --set-secrets="GEMINI_API_KEY=${SECRET_NAME}:latest" \
  --set-env-vars="GEMINI_MODEL=gemini-flash-latest" \
  --memory=512Mi \
  --cpu=1 \
  --max-instances=5 \
  --project="${PROJECT_ID}"

SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" \
  --region "${REGION}" \
  --project="${PROJECT_ID}" \
  --format='value(status.url)')"

echo ""
echo "============================================================"
echo "MedBridge deployed successfully!"
echo "Live URL: ${SERVICE_URL}"
echo "============================================================"

echo "==> Verifying ${SERVICE_URL}/health ..."
curl -fsS "${SERVICE_URL}/health"
echo ""
