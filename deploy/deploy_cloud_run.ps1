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

$ServiceName = "medbridge"
$SecretName = "gemini-api-key"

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
        --project=$ProjectId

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

    Write-Host "==> Granting Cloud Run runtime service account access to '$SecretName'..." -ForegroundColor Cyan
    $ProjectNumber = (gcloud projects describe $ProjectId --format="value(projectNumber)").Trim()
    $RuntimeSA = "${ProjectNumber}-compute@developer.gserviceaccount.com"

    gcloud secrets add-iam-policy-binding $SecretName `
        --member="serviceAccount:$RuntimeSA" `
        --role="roles/secretmanager.secretAccessor" `
        --project=$ProjectId | Out-Null

    Write-Host "==> Deploying $ServiceName to Cloud Run ($Region)..." -ForegroundColor Cyan
    gcloud run deploy $ServiceName `
        --source . `
        --region $Region `
        --allow-unauthenticated `
        --session-affinity `
        --set-secrets="GEMINI_API_KEY=${SecretName}:latest" `
        --set-env-vars="GEMINI_MODEL=gemini-flash-latest" `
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
