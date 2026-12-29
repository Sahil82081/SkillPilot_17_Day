<#
.SYNOPSIS
    Automates full-stack deployment of SkillPilot (API + Frontend) to AWS Elastic Beanstalk.

.DESCRIPTION
    Supports creating, updating, configuring environment variables, checking status,
    and verifying separate Elastic Beanstalk Docker environments for the backend API
    and React/Nginx frontend.

.EXAMPLE
    .\scripts\deploy-eb.ps1 -Action create -DbUri "mongodb+srv://user:pass@cluster/skillpilot"

.EXAMPLE
    .\scripts\deploy-eb.ps1 -Action update

.EXAMPLE
    .\scripts\deploy-eb.ps1 -Action verify
#>
param(
    [ValidateSet('create', 'update', 'setenv', 'status', 'verify')]
    [string]$Action = 'create',

    [string]$Region = 'us-east-1',
    [string]$ApiEnvName = 'skillpilot-api-prod',
    [string]$FrontendEnvName = 'skillpilot-frontend-prod',
    [string]$InstanceType = 't3.micro',
    [string]$JwtSecret = '',
    [string]$DbUri = '',
    [string]$CorsOrigin = '*',
    [string]$DemoUsername = 'admin',
    [string]$DemoPassword = 'password123',
    [string]$JwtExpiresIn = '1h',
    [string]$BackendUrl = ''
)

$ErrorActionPreference = 'Stop'

$RootDir = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $RootDir 'backend'
$FrontendDir = Join-Path $RootDir 'frontend'

function Resolve-EbCommand {
    $cmd = Get-Command eb -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $userScripts = python -c "import sysconfig; print(sysconfig.get_path('scripts', 'nt_user') or '')" 2>$null
    if ($userScripts) {
        $candidate = Join-Path $userScripts 'eb.exe'
        if (Test-Path $candidate) { return $candidate }
    }

    $userBase = python -c "import site; print(site.USER_BASE)" 2>$null
    if ($userBase) {
        $candidate = Join-Path $userBase 'Scripts\eb.exe'
        if (Test-Path $candidate) { return $candidate }
    }

    throw "EB CLI ('eb') not found. Install it with: pip install --user awsebcli"
}

function Assert-AwsCredentials {
    if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
        throw "AWS CLI ('aws') not found. Install AWS CLI v2 and run 'aws configure'."
    }
    $identity = aws sts get-caller-identity 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "AWS credentials are missing or invalid. Run 'aws configure' and try again.`n$identity"
    }
    Write-Host "[OK] AWS identity verified." -ForegroundColor Green
}

function New-RandomSecret {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return ([System.BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant()
}

function Get-EbEnvUrl {
    param([string]$Dir, [string]$EnvName, [string]$EbExe)
    Push-Location $Dir
    try {
        $statusText = & $EbExe status $EnvName 2>&1 | Out-String
        if ($statusText -match 'CNAME:\s*(\S+)') {
            $cname = $Matches[1].Trim()
            if ($cname -and $cname -ne 'None') {
                return "http://$cname"
            }
        }
        return ''
    } finally {
        Pop-Location
    }
}

function Test-Endpoint {
    param([string]$Url, [string]$Label)
    try {
        $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 15
        Write-Host "[OK] $Label ($Url) -> HTTP $($resp.StatusCode)" -ForegroundColor Green
        return $true
    } catch {
        Write-Host "[FAIL] $Label ($Url) -> $($_.Exception.Message)" -ForegroundColor Red
        return $false
    }
}

$EbExe = Resolve-EbCommand
Write-Host "Using EB CLI: $EbExe" -ForegroundColor Cyan

if ($Action -in @('create', 'update', 'setenv', 'status')) {
    Assert-AwsCredentials
}

if ($Action -in @('create', 'setenv')) {
    if (-not $JwtSecret) {
        $JwtSecret = New-RandomSecret
        Write-Host "[INFO] Generated a random 256-bit JWT_SECRET." -ForegroundColor Yellow
    }
    if (-not $DbUri -and $Action -eq 'create') {
        Write-Host "[WARN] -DbUri not provided. MONGO_URI/DB_URI will NOT be set until you pass it with -Action setenv." -ForegroundColor Yellow
    }
}

function Build-ApiEnvVars {
    $vars = @(
        "NODE_ENV=production",
        "PORT=5000",
        "JWT_SECRET=$JwtSecret",
        "JWT_EXPIRES_IN=$JwtExpiresIn",
        "CORS_ORIGIN=$CorsOrigin",
        "DEMO_USERNAME=$DemoUsername",
        "DEMO_PASSWORD=$DemoPassword"
    )
    if ($DbUri) {
        $vars += "MONGO_URI=$DbUri"
        $vars += "DB_URI=$DbUri"
    }
    return $vars
}

switch ($Action) {
    'create' {
        $apiEnvVars = Build-ApiEnvVars
        $apiEnvCsv = $apiEnvVars -join ','

        Write-Host "`n=== Step 1/3: Creating API environment ($ApiEnvName) ===" -ForegroundColor Cyan
        Push-Location $BackendDir
        try {
            & $EbExe create $ApiEnvName `
                --region $Region `
                --instance_type $InstanceType `
                --single `
                --envvars $apiEnvCsv
            if ($LASTEXITCODE -ne 0) { throw "Failed to create API environment." }
        } finally {
            Pop-Location
        }

        if (-not $BackendUrl) {
            $BackendUrl = Get-EbEnvUrl -Dir $BackendDir -EnvName $ApiEnvName -EbExe $EbExe
        }
        if (-not $BackendUrl) {
            throw "Could not determine API environment CNAME. Pass -BackendUrl manually when creating frontend."
        }
        Write-Host "[OK] API URL: $BackendUrl" -ForegroundColor Green

        Write-Host "`n=== Step 2/3: Creating Frontend environment ($FrontendEnvName) ===" -ForegroundColor Cyan
        Push-Location $FrontendDir
        try {
            & $EbExe create $FrontendEnvName `
                --region $Region `
                --instance_type $InstanceType `
                --single `
                --envvars "BACKEND_URL=$BackendUrl"
            if ($LASTEXITCODE -ne 0) { throw "Failed to create Frontend environment." }
        } finally {
            Pop-Location
        }

        $frontendUrl = Get-EbEnvUrl -Dir $FrontendDir -EnvName $FrontendEnvName -EbExe $EbExe
        Write-Host "`n=== Step 3/3: Verifying live environments ===" -ForegroundColor Cyan
        $ok1 = Test-Endpoint -Url "$BackendUrl/health" -Label 'API Health'
        $ok2 = if ($frontendUrl) { Test-Endpoint -Url "$frontendUrl/" -Label 'Frontend Home' } else { $false }
        $ok3 = if ($frontendUrl) { Test-Endpoint -Url "$frontendUrl/api/health" -Label 'Frontend -> API Proxy' } else { $false }

        Write-Host "`nDeployment Summary:" -ForegroundColor Cyan
        Write-Host "  API URL:      $BackendUrl"
        Write-Host "  Frontend URL: $frontendUrl"
        if (-not ($ok1 -and $ok2 -and $ok3)) {
            Write-Host "[WARN] One or more health checks failed. Check 'eb logs' in backend/ or frontend/." -ForegroundColor Yellow
            exit 1
        }
    }

    'update' {
        Write-Host "`n=== Deploying API update ($ApiEnvName) ===" -ForegroundColor Cyan
        Push-Location $BackendDir
        try {
            & $EbExe deploy $ApiEnvName
            if ($LASTEXITCODE -ne 0) { throw "API deploy failed." }
        } finally {
            Pop-Location
        }

        Write-Host "`n=== Deploying Frontend update ($FrontendEnvName) ===" -ForegroundColor Cyan
        Push-Location $FrontendDir
        try {
            & $EbExe deploy $FrontendEnvName
            if ($LASTEXITCODE -ne 0) { throw "Frontend deploy failed." }
        } finally {
            Pop-Location
        }
    }

    'setenv' {
        $apiEnvVars = Build-ApiEnvVars
        Write-Host "`n=== Updating API environment variables ($ApiEnvName) ===" -ForegroundColor Cyan
        Push-Location $BackendDir
        try {
            & $EbExe setenv @apiEnvVars -e $ApiEnvName
            if ($LASTEXITCODE -ne 0) { throw "Failed to update API env vars." }
        } finally {
            Pop-Location
        }

        if ($BackendUrl) {
            Write-Host "`n=== Updating Frontend BACKEND_URL ($FrontendEnvName) ===" -ForegroundColor Cyan
            Push-Location $FrontendDir
            try {
                & $EbExe setenv "BACKEND_URL=$BackendUrl" -e $FrontendEnvName
                if ($LASTEXITCODE -ne 0) { throw "Failed to update Frontend env vars." }
            } finally {
                Pop-Location
            }
        }
    }

    'status' {
        Write-Host "`n=== API Status ($ApiEnvName) ===" -ForegroundColor Cyan
        Push-Location $BackendDir
        try { & $EbExe status $ApiEnvName } finally { Pop-Location }

        Write-Host "`n=== Frontend Status ($FrontendEnvName) ===" -ForegroundColor Cyan
        Push-Location $FrontendDir
        try { & $EbExe status $FrontendEnvName } finally { Pop-Location }
    }

    'verify' {
        $apiUrl = if ($BackendUrl) { $BackendUrl } else { Get-EbEnvUrl -Dir $BackendDir -EnvName $ApiEnvName -EbExe $EbExe }
        $frontendUrl = Get-EbEnvUrl -Dir $FrontendDir -EnvName $FrontendEnvName -EbExe $EbExe

        if (-not $apiUrl) { throw "Could not resolve API URL. Pass -BackendUrl explicitly." }
        $ok1 = Test-Endpoint -Url "$apiUrl/health" -Label 'API Health'
        $ok2 = if ($frontendUrl) { Test-Endpoint -Url "$frontendUrl/" -Label 'Frontend Home' } else { $false }
        $ok3 = if ($frontendUrl) { Test-Endpoint -Url "$frontendUrl/api/health" -Label 'Frontend -> API Proxy' } else { $false }
        if (-not ($ok1 -and $ok2 -and $ok3)) { exit 1 }
    }
}
