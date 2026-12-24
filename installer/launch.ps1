param(
  [switch]$Minimized,
  [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host '[ERRO] Node.js 18+ nao encontrado. Execute INSTALAR.bat ou instale Node.js 20 LTS.' -ForegroundColor Red
  exit 1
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
