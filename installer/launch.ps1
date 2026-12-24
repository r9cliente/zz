param(
  [switch]$Minimized,
  [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not (Get-Command node -ErrorAction SilentlyContinue) -or -not (Test-Path (Join-Path $Root 'node_modules')) -or -not (Test-Path (Join-Path $Root 'dist\index.js'))) {
  Write-Host '==> Dependencias ou build ausentes. Executando instalador completo...' -ForegroundColor Yellow
  & (Join-Path $PSScriptRoot 'install.ps1') -SkipEnvPrompt
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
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

# Validate signed hardware-bound trial certificate and send telemetry heartbeat
$certPath = Join-Path $Root '.data\trial-certificate.json'
if (Test-Path $certPath) {
  $saved = Get-Content $certPath -Raw | ConvertFrom-Json
  $currentHw = Get-HardwareFingerprint
  if ($saved.hardwareHash -and $saved.hardwareHash -ne $currentHw) {
    Write-Host '[ERRO] Esta instalacao pertence a outro equipamento (marcacao de hardware divergente).' -ForegroundColor Red
    exit 1
  }
  if ($saved.licenseServerUrl -and $saved.certificate) {
    $baseUrl = $saved.licenseServerUrl.TrimEnd('/')
    try {
      $verifyUrl = "$baseUrl/api/trial/verify"
      $body = @{
        canonicalPayload = $saved.certificate.canonicalPayload
        signatureBase64 = $saved.certificate.signatureBase64
        hardwareFingerprint = $currentHw
      } | ConvertTo-Json
      $vResp = Invoke-RestMethod -Uri $verifyUrl -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 15
      if (-not $vResp.valid) {
        Write-Host "[ERRO] Licenca de teste invalida: $($vResp.reason)" -ForegroundColor Red
        exit 1
      }
      Write-Host "==> Assinatura digital Ed25519 e hardware verificados ($($vResp.record.daysRemaining) dia(s) restante(s))." -ForegroundColor Green

      # Send lightweight live telemetry heartbeat
      $drv = Get-PSDrive -Name C -ErrorAction SilentlyContinue
      $hbBody = @{
        hardwareFingerprint = $currentHw
        licenseKey = $saved.record.licenseKey
        telemetry = @{
          diskFreeGb = if ($drv) { [math]::Round(($drv.Free / 1GB), 1) } else { 0 }
          nodeVersion = (node -v).Trim()
          timezone = (Get-TimeZone).Id
        }
      } | ConvertTo-Json -Depth 4
      Invoke-RestMethod -Uri "$baseUrl/api/trial/telemetry" -Method Post -ContentType 'application/json' -Body $hbBody -TimeoutSec 8 | Out-Null
    } catch {
      Write-Host '[AVISO] Servidor de licencas temporariamente indisponivel; seguindo com validacao local de hardware.' -ForegroundColor Yellow
    }
  }
}

if (-not (Test-Path (Join-Path $Root 'node_modules'))) {
  Write-Host '==> Dependencias ausentes. Executando instalacao inicial...' -ForegroundColor Yellow
  & (Join-Path $PSScriptRoot 'install.ps1')
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$envFile = Join-Path $Root '.env'
if (-not (Test-Path $envFile) -and (Test-Path (Join-Path $Root '.env.example'))) {
  Copy-Item (Join-Path $Root '.env.example') $envFile
}

$pidFile = Join-Path $Root '.zapsaaspro.pid'
$port = 3000
if ($env:PORT) { $port = [int]$env:PORT }
$env:NODE_ENV = 'production'

Write-Host "==> Iniciando ZapSaaSPro em http://localhost:$port ..." -ForegroundColor Cyan
$windowStyle = if ($Minimized) { 'Minimized' } else { 'Normal' }
$proc = Start-Process -FilePath 'node' -ArgumentList 'dist/index.js' -WorkingDirectory $Root -WindowStyle $windowStyle -PassThru
$proc.Id | Out-File -FilePath $pidFile -Encoding ascii -Force

if (-not $NoBrowser) {
  Start-Sleep -Seconds 2
  Start-Process "http://localhost:$port"
}

Write-Host "==> ZapSaaSPro iniciado (PID $($proc.Id)). Use PARAR.bat para encerrar." -ForegroundColor Green
exit 0
