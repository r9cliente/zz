param(
  [switch]$SkipEnvPrompt,
  [switch]$Silent,
  [string]$LicenseServerUrl = ''
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '==> ZapSaaSPro - Instalador Universal Windows (Dependencias Completas + Hardware Lock + Telemetria + Assinatura Digital)' -ForegroundColor Cyan

function Update-SessionPath {
  $bundledRuntime = Join-Path $Root 'runtime'
  $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$bundledRuntime;$machinePath;$userPath"
}
Update-SessionPath

# Verify official anti-tamper manifest before installing or activating
$manifestPath = Join-Path $Root 'integrity-manifest.json'
if (Test-Path $manifestPath) {
  $manifest = Get-Content -Path $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($null -ne $manifest -and $null -ne $manifest.entries) {
    foreach ($entry in $manifest.entries) {
      $rel = ([string]$entry.path) -replace '/', '\'
      $target = Join-Path $Root $rel
      if (-not (Test-Path $target)) {
        Write-Host "[BLOQUEADO] Arquivo oficial ausente: $($entry.path)" -ForegroundColor Red
        exit 1
      }
      $actual = (Get-FileHash -Path $target -Algorithm SHA256).Hash.ToLowerInvariant()
      if ($actual -ne ([string]$entry.sha256).ToLowerInvariant()) {
        Write-Host "[BLOQUEADO] Integridade violada em: $($entry.path)" -ForegroundColor Red
        exit 1
      }
    }
    Write-Host "==> [OK] Integridade oficial verificada via SHA-256 ($($manifest.entries.Count) arquivos)." -ForegroundColor Green
  }
}

function Install-SystemPackage {
  param(
    [string]$Label,
    [string]$CommandName,
    [string]$WingetId,
    [string]$ChocoPkg
  )
  if (Get-Command $CommandName -ErrorAction SilentlyContinue) {
    Write-Host "==> [OK] $Label ja instalado." -ForegroundColor Green
    return $true
  }
  Write-Host "==> $Label nao encontrado. Instalando automaticamente..." -ForegroundColor Yellow
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    & winget install --id $WingetId --exact --accept-source-agreements --accept-package-agreements --silent
    Update-SessionPath
    if (Get-Command $CommandName -ErrorAction SilentlyContinue) {
      Write-Host "==> [OK] $Label instalado via winget." -ForegroundColor Green
      return $true
    }
  }
  if (Get-Command choco -ErrorAction SilentlyContinue) {
    & choco install $ChocoPkg -y --no-progress
    Update-SessionPath
    if (Get-Command $CommandName -ErrorAction SilentlyContinue) {
      Write-Host "==> [OK] $Label instalado via Chocolatey." -ForegroundColor Green
      return $true
    }
  }
  return $false
}

# 1. Node.js 20 LTS (required)
$needNode = -not (Get-Command node -ErrorAction SilentlyContinue)
if (-not $needNode) {
  $majorCheck = [int](node -p "process.versions.node.split('.')[0]")
  if ($majorCheck -lt 18) { $needNode = $true }
}
if ($needNode) {
  $ok = Install-SystemPackage -Label 'Node.js 20 LTS' -CommandName 'node' -WingetId 'OpenJS.NodeJS.LTS' -ChocoPkg 'nodejs-lts'
  if (-not $ok) {
    Write-Host '[ERRO] Nao foi possivel instalar o Node.js 20 LTS automaticamente. Instale em https://nodejs.org/ e execute INSTALAR.bat novamente.' -ForegroundColor Red
    exit 1
  }
}
$nodeVersion = (node -v).Trim()
$nodeMajor = [int](node -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt 18) {
  Write-Host "[ERRO] Node.js $nodeMajor detectado. E necessario Node.js 18 ou superior." -ForegroundColor Red
  exit 1
}
Write-Host "==> [OK] Node.js $nodeVersion pronto." -ForegroundColor Green

# 2. Git (required by some npm/Baileys packages and updates)
$gitOk = Install-SystemPackage -Label 'Git' -CommandName 'git' -WingetId 'Git.Git' -ChocoPkg 'git'
if (-not $gitOk) {
  Write-Host '[AVISO] Git nao pode ser instalado automaticamente. Alguns pacotes opcionais podem precisar do Git (https://git-scm.com).' -ForegroundColor Yellow
}

# 3. FFmpeg (required by src/server/media.ts for WhatsApp PTT audio conversion)
$ffmpegOk = Install-SystemPackage -Label 'FFmpeg (audio PTT WhatsApp)' -CommandName 'ffmpeg' -WingetId 'Gyan.FFmpeg' -ChocoPkg 'ffmpeg'
if (-not $ffmpegOk) {
  Write-Host '[AVISO] FFmpeg nao pode ser instalado automaticamente. Instale para conversao de audios PTT no WhatsApp (winget install Gyan.FFmpeg).' -ForegroundColor Yellow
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

function Get-SystemTelemetry {
  $osCaption = ''
  $cpuName = ''
  $cpuCores = 0
  $ramGb = 0
  $diskFreeGb = 0
  try {
    $os = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction SilentlyContinue
    if ($os) {
      $osCaption = "$($os.Caption) $($os.Version)".Trim()
      $ramGb = [math]::Round(($os.TotalVisibleMemorySize / 1MB), 1)
    }
  } catch {}
  try {
    $cpu = Get-CimInstance -ClassName Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cpu) {
      $cpuName = "$($cpu.Name)".Trim()
      $cpuCores = [int]$cpu.NumberOfLogicalProcessors
    }
  } catch {}
  try {
    $drv = Get-PSDrive -Name C -ErrorAction SilentlyContinue
    if ($drv) { $diskFreeGb = [math]::Round(($drv.Free / 1GB), 1) }
  } catch {}
  return @{
    osVersion = $osCaption
    arch = "$($env:PROCESSOR_ARCHITECTURE)"
    cpuModel = $cpuName
    cpuCores = $cpuCores
    ramTotalGb = $ramGb
    diskFreeGb = $diskFreeGb
    nodeVersion = $nodeVersion
    timezone = (Get-TimeZone).Id
    locale = (Get-Culture).Name
    installSource = if ($env:ZAPSAASPRO_INSTALL_SOURCE) { $env:ZAPSAASPRO_INSTALL_SOURCE } else { 'windows-installer' }
  }
}

$hwHash = Get-HardwareFingerprint
$hwPreview = "HW-$($hwHash.Substring(0,6).ToUpper())••••$($hwHash.Substring(60,4).ToUpper())"
$telemetry = Get-SystemTelemetry
Write-Host "==> Marcacao de hardware calculada: $hwPreview" -ForegroundColor Cyan

# Optional CRM contact info (env vars first; interactive prompt only when not Silent/SkipEnvPrompt)
$contact = @{
  companyName = if ($env:ZAPSAASPRO_COMPANY_NAME) { $env:ZAPSAASPRO_COMPANY_NAME } else { '' }
  contactName = if ($env:ZAPSAASPRO_CONTACT_NAME) { $env:ZAPSAASPRO_CONTACT_NAME } else { '' }
  email = if ($env:ZAPSAASPRO_CONTACT_EMAIL) { $env:ZAPSAASPRO_CONTACT_EMAIL } else { '' }
  phone = if ($env:ZAPSAASPRO_CONTACT_PHONE) { $env:ZAPSAASPRO_CONTACT_PHONE } else { '' }
  cityState = if ($env:ZAPSAASPRO_CITY_STATE) { $env:ZAPSAASPRO_CITY_STATE } else { '' }
  segment = if ($env:ZAPSAASPRO_SEGMENT) { $env:ZAPSAASPRO_SEGMENT } else { '' }
}
if (-not $Silent -and -not $SkipEnvPrompt -and -not $contact.companyName -and [Environment]::UserInteractive) {
  Write-Host ''
  Write-Host 'Cadastro opcional para ativar seu teste e suporte (Enter para pular):' -ForegroundColor Yellow
  $contact.companyName = Read-Host 'Nome da empresa'
  $contact.contactName = Read-Host 'Seu nome'
  $contact.email = Read-Host 'E-mail comercial'
  $contact.phone = Read-Host 'WhatsApp (DDD + numero)'
  $contact.cityState = Read-Host 'Cidade/UF'
  $contact.segment = Read-Host 'Segmento (ex: Autopeças, Clinica, Loja)'
}

# Resolve license server URL & install source (param > env > build-info.json)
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
  if (-not $env:ZAPSAASPRO_INSTALL_SOURCE -and $info.installSource) {
    $telemetry.installSource = [string]$info.installSource
  }
}

# 4. Install dependencies ONLY when offline bundled node_modules is missing or incomplete
$checkScript = "const mods=['express','dotenv','qrcode','pino','@whiskeysockets/baileys','@google/genai','firebase','sharp']; Promise.all(mods.map(m=>import(m))).then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(1);});"
$depsReady = $false
if (Test-Path (Join-Path $Root 'node_modules')) {
  node --input-type=module -e $checkScript 2>$null
  if ($LASTEXITCODE -eq 0) {
    $depsReady = $true
    Write-Host '==> [OK] Todas as dependencias ja vieram embarcadas dentro do instalador (offline).' -ForegroundColor Green
  }
}
if (-not $depsReady) {
  Write-Host '==> Instalando dependencias do projeto (npm)...' -ForegroundColor Cyan
  $npmInstalled = $false
  if (Test-Path (Join-Path $Root 'package-lock.json')) {
    npm ci --no-audit --no-fund --legacy-peer-deps
    if ($LASTEXITCODE -eq 0) { $npmInstalled = $true }
  }
  if (-not $npmInstalled) {
    npm install --no-audit --no-fund --legacy-peer-deps
    if ($LASTEXITCODE -ne 0) {
      Write-Host '[ERRO] Falha ao instalar dependencias npm. Verifique sua conexao e execute novamente.' -ForegroundColor Red
      exit $LASTEXITCODE
    }
  }
}

# 5. Verify critical runtime modules (and rebuild sharp if native binary needs it)
Write-Host '==> Verificando integridade dos modulos principais...' -ForegroundColor Cyan
$checkScript = "const mods=['express','dotenv','qrcode','pino','@whiskeysockets/baileys','@google/genai','firebase','sharp']; Promise.all(mods.map(m=>import(m))).then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(1);});"
node --input-type=module -e $checkScript
if ($LASTEXITCODE -ne 0) {
  Write-Host '==> Recompilando modulos nativos (sharp)...' -ForegroundColor Yellow
  npm rebuild sharp --no-audit --no-fund
  node --input-type=module -e $checkScript
  if ($LASTEXITCODE -ne 0) {
    Write-Host '[ERRO] Um ou mais modulos criticos nao carregaram corretamente.' -ForegroundColor Red
    exit 1
  }
}
Write-Host '==> [OK] Todos os modulos principais validados.' -ForegroundColor Green

# 6. Ensure dist/index.js exists (compile automatically if missing)
if (-not (Test-Path (Join-Path $Root 'dist\index.js'))) {
  Write-Host '==> Compilando frontend e backend (npm run build)...' -ForegroundColor Cyan
  npm run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# 7. Ensure runtime folders exist
foreach ($dirName in @('.data', 'sessions', 'uploads', 'media', 'logs')) {
  $dirPath = Join-Path $Root $dirName
  New-Item -ItemType Directory -Path $dirPath -Force | Out-Null
}

# 8. Persist hardware lock marker
$lockDir = Join-Path $env:LOCALAPPDATA 'ZapSaaSPro'
New-Item -ItemType Directory -Path $lockDir -Force | Out-Null
$hwLockPath = Join-Path $lockDir 'hw-lock.json'
@{
  hardwareHash = $hwHash
  hardwareIdPreview = $hwPreview
  installedAt = (Get-Date).ToUniversalTime().ToString('o')
  installerVersion = $installerVersion
} | ConvertTo-Json | Out-File -FilePath $hwLockPath -Encoding utf8 -Force

# 9. Activate single-use hardware-bound Ed25519 trial license + send telemetry & map ping
if ($resolvedServer) {
  $activateUrl = "$($resolvedServer.TrimEnd('/'))/api/trial/activate"
  Write-Host "==> Solicitando licenca de teste unica e enviando telemetria para $activateUrl ..." -ForegroundColor Cyan
  $body = @{
    hardwareFingerprint = $hwHash
    platform = 'windows'
    machineLabel = $env:COMPUTERNAME
    installerVersion = $installerVersion
    contact = $contact
    telemetry = $telemetry
  } | ConvertTo-Json -Depth 5
  try {
    $resp = Invoke-RestMethod -Uri $activateUrl -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 20
    if ($resp.ok -and $resp.certificate) {
      $certPath = Join-Path $Root '.data\trial-certificate.json'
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

Write-Host '==> Instalacao completa concluida! Use INICIAR.bat para abrir o painel.' -ForegroundColor Green
exit 0
