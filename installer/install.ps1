param(
  [switch]$SkipEnvPrompt,
  [string]$LicenseServerUrl = ''
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '==> ZapSaaSPro - Instalador Universal Windows (Hardware Lock + Assinatura Digital)' -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host '[ERRO] Node.js 18+ nao encontrado. Instale o Node.js 20 LTS em https://nodejs.org/' -ForegroundColor Red
  exit 1
}

$nodeMajor = [int](node -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt 18) {
  Write-Host "[ERRO] Node.js $nodeMajor detectado. E necessario Node.js 18 ou superior." -ForegroundColor Red
  exit 1
}

function Get-HardwareFingerprint {
  $parts = @()
  try {
    $guid = (Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Cryptography' -Name MachineGuid -ErrorAction SilentlyContinue).MachineGuid
    if ($guid) { $parts += "guid:$guid" }
  } catch {}
  try {
    $uuid = (Get-CimInstance -ClassName Win32_ComputerSystemProduct -ErrorAction SilentlyContinue).UUID
    if ($uuid) { $parts += "uuid:$uuid" }
  } catch {}
  try {
    $board = (Get-CimInstance -ClassName Win32_BaseBoard -ErrorAction SilentlyContinue).SerialNumber
    if ($board) { $parts += "board:$board" }
  } catch {}
  try {
    $disk = (Get-CimInstance -ClassName Win32_DiskDrive -ErrorAction SilentlyContinue | Select-Object -First 1).SerialNumber
    if ($disk) { $parts += "disk:$($disk.Trim())" }
  } catch {}
  if ($parts.Count -eq 0) {
    $parts += "host:$($env:COMPUTERNAME)|arch:$($env:PROCESSOR_ARCHITECTURE)"
  }
  $raw = ($parts -join '|').ToLowerInvariant()
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $hashBytes = $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($raw))
  return ([System.BitConverter]::ToString($hashBytes) -replace '-', '').ToLowerInvariant()
}

$hwHash = Get-HardwareFingerprint
$hwPreview = "HW-$($hwHash.Substring(0,6).ToUpper())••••$($hwHash.Substring(60,4).ToUpper())"
Write-Host "==> Marcacao de hardware calculada: $hwPreview" -ForegroundColor Cyan

# Resolve license server URL (param > env > build-info.json)
$resolvedServer = $LicenseServerUrl.Trim()
if (-not $resolvedServer -and $env:ZAPSAASPRO_LICENSE_SERVER_URL) {
  $resolvedServer = $env:ZAPSAASPRO_LICENSE_SERVER_URL.Trim()
}
$buildInfoPath = Join-Path $Root 'build-info.json'
$installerVersion = '1.0.0'
if (Test-Path $buildInfoPath) {
  $info = Get-Content $buildInfoPath -Raw | ConvertFrom-Json
  if ($info.version) { $installerVersion = [string]$info.version }
  if (-not $resolvedServer -and $info.licenseServerUrl) {
    $resolvedServer = [string]$info.licenseServerUrl
  }
}

Write-Host '==> Instalando dependencias de producao...' -ForegroundColor Cyan
npm install --omit=dev --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$dataDir = Join-Path $Root '.data'
New-Item -ItemType Directory -Path $dataDir -Force | Out-Null

$lockDir = Join-Path $env:LOCALAPPDATA 'ZapSaaSPro'
New-Item -ItemType Directory -Path $lockDir -Force | Out-Null
$hwLockPath = Join-Path $lockDir 'hw-lock.json'
@{
  hardwareHash = $hwHash
  hardwareIdPreview = $hwPreview
  installedAt = (Get-Date).ToUniversalTime().ToString('o')
  installerVersion = $installerVersion
} | ConvertTo-Json | Out-File -FilePath $hwLockPath -Encoding utf8 -Force

if ($resolvedServer) {
  $activateUrl = "$($resolvedServer.TrimEnd('/'))/api/trial/activate"
  Write-Host "==> Solicitando licenca de teste unica em $activateUrl ..." -ForegroundColor Cyan
  $body = @{
    hardwareFingerprint = $hwHash
    platform = 'windows'
    machineLabel = $env:COMPUTERNAME
    installerVersion = $installerVersion
  } | ConvertTo-Json
  try {
    $resp = Invoke-RestMethod -Uri $activateUrl -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 20
    if ($resp.ok -and $resp.certificate) {
      $certPath = Join-Path $dataDir 'trial-certificate.json'
      @{
        licenseServerUrl = $resolvedServer.TrimEnd('/')
        hardwareHash = $hwHash
        record = $resp.record
        certificate = $resp.certificate
      } | ConvertTo-Json -Depth 10 | Out-File -FilePath $certPath -Encoding utf8 -Force
      Write-Host "==> Licenca de teste ativada e assinada (Ed25519): $($resp.record.licenseKey)" -ForegroundColor Green
      Write-Host "==> Validade: ate $($resp.record.expiresAt) ($($resp.record.daysRemaining) dia(s) restante(s))" -ForegroundColor Green
    } else {
      Write-Host '[ERRO] Nao foi possivel ativar a licenca de teste unica.' -ForegroundColor Red
      exit 1
    }
  } catch {
    Write-Host "[ERRO] Ativacao recusada ou servidor indisponivel: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
  }
} else {
  Write-Host '==> Aviso: configure ZAPSAASPRO_LICENSE_SERVER_URL para ativar a licenca de teste unica online.' -ForegroundColor Yellow
}

$envFile = Join-Path $Root '.env'
$envExample = Join-Path $Root '.env.example'
if (-not (Test-Path $envFile) -and (Test-Path $envExample)) {
  Copy-Item $envExample $envFile
  Write-Host '==> Arquivo .env criado a partir de .env.example.' -ForegroundColor Yellow
}

Write-Host '==> Instalacao concluida! Use INICIAR.bat para abrir o painel.' -ForegroundColor Green
exit 0
