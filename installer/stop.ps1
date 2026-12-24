$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $Root '.zapsaaspro.pid'

if (Test-Path $pidFile) {
  $savedPid = (Get-Content $pidFile -Raw).Trim()
  if ($savedPid -match '^\d+$') {
    $proc = Get-Process -Id ([int]$savedPid) -ErrorAction SilentlyContinue
    if ($proc) {
      Stop-Process -Id $proc.Id -Force
      Write-Host "==> ZapSaaSPro (PID $($proc.Id)) encerrado com sucesso." -ForegroundColor Green
    } else {
      Write-Host '==> Processo anterior ja estava encerrado.' -ForegroundColor Yellow
    }
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
} else {
  Write-Host '==> Nenhum processo ZapSaaSPro em execucao encontrado.' -ForegroundColor Yellow
}
exit 0
