$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '==> Verificando ultima versao do ZapSaaSPro no GitHub...' -ForegroundColor Cyan
$buildInfoPath = Join-Path $Root 'build-info.json'
if (Test-Path $buildInfoPath) {
  $info = Get-Content $buildInfoPath -Raw | ConvertFrom-Json
  Write-Host "Versao atual instalada: v$($info.version) ($($info.commit))"
  if ($info.releasesLatestUrl) {
    Write-Host "Baixe a ultima versao em: $($info.releasesLatestUrl)" -ForegroundColor Green
    Start-Process $info.releasesLatestUrl
  }
} else {
  Write-Host 'Execute novamente o instalador oficial (ZapSaaSPro-Setup-Windows.exe) para atualizar.' -ForegroundColor Yellow
}
exit 0
