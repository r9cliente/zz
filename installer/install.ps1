param([switch]$SkipEnvPrompt)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '==> ZapSaaSPro - Instalador Windows' -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host '[ERRO] Node.js 18+ nao encontrado. Instale o Node.js 20 LTS em https://nodejs.org/' -ForegroundColor Red
  exit 1
}

$nodeMajor = [int](node -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt 18) {
  Write-Host "[ERRO] Node.js $nodeMajor detectado. E necessario Node.js 18 ou superior." -ForegroundColor Red
  exit 1
}

Write-Host '==> Instalando dependencias de producao...' -ForegroundColor Cyan
npm install --omit=dev --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$envFile = Join-Path $Root '.env'
$envExample = Join-Path $Root '.env.example'
if (-not (Test-Path $envFile) -and (Test-Path $envExample)) {
  Copy-Item $envExample $envFile
  Write-Host '==> Arquivo .env criado a partir de .env.example.' -ForegroundColor Yellow
}

Write-Host '==> Instalacao concluida! Use INICIAR.bat para abrir o painel.' -ForegroundColor Green
exit 0
