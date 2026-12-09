<#
.SYNOPSIS
    Deploys MedBridge to Google Cloud Run with Secret Manager from Windows PowerShell.

.EXAMPLE
    .\deploy\deploy_cloud_run.ps1 -ProjectId "my-gcp-project" -Region "asia-south1"
#>
param(
    [string]$ProjectId = $env:PROJECT_ID,
    [string]$Region = $(if ($env:REGION) { $env:REGION } else { "asia-south1" })
)

$ErrorActionPreference = "Stop"
# Call gcloud.cmd directly: in Windows PowerShell 5.1 the gcloud.ps1 shim turns gcloud's normal
# stderr progress messages into terminating errors under ErrorActionPreference = Stop.
$GcloudCmd = Get-Command gcloud.cmd -ErrorAction SilentlyContinue
if ($GcloudCmd) { function gcloud { & $GcloudCmd.Source @args } }

$ServiceName = "medbridge"
$SecretName = "gemini-api-key"
$SessionSecretName = "medbridge-session-secret"
$GeminiModel = $(if ($env:GEMINI_MODEL) { $env:GEMINI_MODEL } else { "gemini-flash-lite-latest" })

if ([string]::IsNullOrWhiteSpace($ProjectId)) {
    $ProjectId = (gcloud config get-value project 2>$null).Trim()
}

if ([string]::IsNullOrWhiteSpace($ProjectId) -or $ProjectId -eq "(unset)") {
    Write-Error "PROJECT_ID is required. Usage: .\deploy\deploy_cloud_run.ps1 -ProjectId '<PROJECT_ID>' [-Region 'asia-south1']"
    exit 1
}

# Run from repo root even if invoked from deploy/
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Push-Location $RepoRoot

try {
    Write-Host "==> Configuring GCP project: $ProjectId (region: $Region)" -ForegroundColor Cyan
    gcloud config set project $ProjectId | Out-Null

    Write-Host "==> Enabling required Google Cloud APIs..." -ForegroundColor Cyan
    gcloud services enable `
        run.googleapis.com `
        cloudbuild.googleapis.com `
        secretmanager.googleapis.com `
        artifactregistry.googleapis.com `
        firestore.googleapis.com `
        --project=$ProjectId

    Write-Host "==> Ensuring Firestore (Native mode) database for opt-in saved handoffs..." -ForegroundColor Cyan
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    gcloud firestore databases describe --database="(default)" --project=$ProjectId 2>$null | Out-Null
    $dbExists = ($LASTEXITCODE -eq 0)
    $ErrorActionPreference = $prevEap
    if (-not $dbExists) {
        gcloud firestore databases create --location=$Region --type=firestore-native --project=$ProjectId
    }
    # TTL policy: Firestore deletes each saved handoff automatically once expires_at passes.
    gcloud firestore fields ttls update expires_at `
        --collection-group=handoff_cases `
        --enable-ttl `
        --async `
        --project=$ProjectId | Out-Null

    $ApiKey = $env:GEMINI_API_KEY
    if ([string]::IsNullOrWhiteSpace($ApiKey)) {
        $SecureKey = Read-Host "Enter your GEMINI_API_KEY (input hidden)" -AsSecureString
        $Bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureKey)
        try {
            $ApiKey = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($Bstr)
        } finally {
            [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Bstr)
        }
    }

    if ([string]::IsNullOrWhiteSpace($ApiKey)) {
        Write-Error "GEMINI_API_KEY cannot be empty."
        exit 1
    }

    Write-Host "==> Storing secret '$SecretName' in Secret Manager..." -ForegroundColor Cyan
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    gcloud secrets describe $SecretName --project=$ProjectId 2>$null | Out-Null
    $secretExists = ($LASTEXITCODE -eq 0)
    $ErrorActionPreference = $prevEap
    if (-not $secretExists) {
        gcloud secrets create $SecretName `
            --replication-policy="automatic" `
            --project=$ProjectId
    }

    # Write secret without trailing newline via temporary in-memory stream
    $TempFile = [System.IO.Path]::GetTempFileName()
    try {
        [System.IO.File]::WriteAllText($TempFile, $ApiKey, (New-Object System.Text.UTF8Encoding($false)))
        gcloud secrets versions add $SecretName `
            --data-file=$TempFile `
            --project=$ProjectId | Out-Null
    } finally {
        if (Test-Path $TempFile) {
            Remove-Item -Force $TempFile
        }
        $ApiKey = $null
    }

    # Stable HMAC secret shared by all instances (confirmation tokens survive scaling/restarts).
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    gcloud secrets describe $SessionSecretName --project=$ProjectId 2>$null | Out-Null
    $sessionExists = ($LASTEXITCODE -eq 0)
    $ErrorActionPreference = $prevEap
    if (-not $sessionExists) {
        gcloud secrets create $SessionSecretName --replication-policy="automatic" --project=$ProjectId
        $TempFile = [System.IO.Path]::GetTempFileName()
        try {
            $Bytes = New-Object byte[] 32
            [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($Bytes)
            [System.IO.File]::WriteAllText($TempFile, [Convert]::ToBase64String($Bytes), (New-Object System.Text.UTF8Encoding($false)))
            gcloud secrets versions add $SessionSecretName --data-file=$TempFile --project=$ProjectId | Out-Null
        } finally {
            if (Test-Path $TempFile) { Remove-Item -Force $TempFile }
        }
    }

    Write-Host "==> Granting Cloud Run runtime service account access to '$SecretName'..." -ForegroundColor Cyan
    $ProjectNumber = (gcloud projects describe $ProjectId --format="value(projectNumber)").Trim()
    $RuntimeSA = "${ProjectNumber}-compute@developer.gserviceaccount.com"

    gcloud secrets add-iam-policy-binding $SecretName `
        --member="serviceAccount:$RuntimeSA" `
        --role="roles/secretmanager.secretAccessor" `
        --project=$ProjectId | Out-Null
    gcloud secrets add-iam-policy-binding $SessionSecretName `
        --member="serviceAccount:$RuntimeSA" `
        --role="roles/secretmanager.secretAccessor" `
        --project=$ProjectId | Out-Null
    gcloud projects add-iam-policy-binding $ProjectId `
        --member="serviceAccount:$RuntimeSA" `
        --role="roles/datastore.user" `
        --condition=None | Out-Null

    Write-Host "==> Deploying $ServiceName to Cloud Run ($Region)..." -ForegroundColor Cyan
    gcloud run deploy $ServiceName `
        --source . `
        --region $Region `
        --allow-unauthenticated `
        --session-affinity `
        --set-secrets="GEMINI_API_KEY=${SecretName}:latest,SESSION_SECRET=${SessionSecretName}:latest" `
        --set-env-vars="GEMINI_MODEL=$GeminiModel,CASE_STORE=firestore,CASE_TTL_HOURS=24,GOOGLE_CLOUD_PROJECT=$ProjectId" `
        --memory=512Mi `
        --cpu=1 `
        --max-instances=5 `
        --project=$ProjectId

    $ServiceUrl = (gcloud run services describe $ServiceName `
        --region $Region `
        --project=$ProjectId `
        --format="value(status.url)").Trim()

    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Green
    Write-Host "MedBridge deployed successfully!" -ForegroundColor Green
    Write-Host "Live URL: $ServiceUrl" -ForegroundColor Green
    Write-Host "============================================================" -ForegroundColor Green

    Write-Host "==> Verifying $ServiceUrl/health ..." -ForegroundColor Cyan
    $HealthResponse = Invoke-RestMethod -Uri "$ServiceUrl/health" -Method Get -TimeoutSec 15
    $HealthResponse | ConvertTo-Json -Depth 5
} finally {
    Pop-Location
}
