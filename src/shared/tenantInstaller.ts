import { getNichePreset } from './niches.js';
import {
  escapePosixDoubleQuotes,
  escapePowerShellDoubleQuotesSafe,
  escapeWindowsBatchTitle,
  sanitizeEnvValue,
  sanitizeSingleLineText,
} from './securityGuards.js';
import { PLAN_SPECS, resolveTenantInstallSerial, type TenantRecord } from './tenants.js';

export interface SupabasePublicConfig {
  projectUrl: string;
  anonKeyConfigured: boolean;
  serviceRoleConfigured: boolean;
  anonKeyMasked: string;
  autoSyncTenants: boolean;
  rlsEnabled: boolean;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastTestMessage?: string;
}

export interface TenantInstallerFile {
  filename: string;
  content: string;
  description: string;
}

export interface StandaloneTenantSnapshot {
  tenantId: string;
  slug: string;
  companyName: string;
  nicheId: string;
  nicheName: string;
  planId: string;
  installSerial: string;
  licenseKey: string;
  licenseStatus: string;
  standaloneMode: boolean;
  generatedAt: string;
  agent: {
    assistantName: string;
    role: string;
    systemPrompt: string;
    welcomeMessage: string;
    aiProvider: 'gemini' | 'openai' | 'groq' | 'openrouter' | 'ollama' | 'local_rules';
    model: string;
    responseDelaySec: number;
    singleMessageMode: boolean;
    cancelOnNewMessage: boolean;
    includeContactName: boolean;
    autoReplyEnabled: boolean;
  };
  mascot: {
    mascotName: string;
    roleTitle: string;
    aggressionLevel: string;
    conversionGoal: string;
    closingOfferHook: string;
    checkoutOrPixInstruction: string;
    commands: Array<{
      id: string;
      commandText: string;
      priority: string;
      category: string;
      active: boolean;
    }>;
    objections: Array<{
      id: string;
      triggerPhrase: string;
      triggerKeywords: string[];
      winningResponse: string;
      closingQuestion: string;
      enabled: boolean;
    }>;
    knowledgeNotes: Array<{
      id: string;
      title: string;
      summary: string;
      content: string;
    }>;
  };
  catalogItems: Array<{
    id: string;
    name: string;
    sku: string;
    category: string;
    priceBRL: number;
    stock: number;
    unit: string;
    description: string;
  }>;
  funnelStages: Array<{
    id: string;
    name: string;
    color: string;
  }>;
  templates: Array<{
    id: string;
    title: string;
    category: string;
    body: string;
  }>;
  pix: {
    pixKey: string;
    receiverName: string;
    receiverCity: string;
  };
  followUp: {
    enabled: boolean;
    delayMinutes: number;
    maxAttempts: number;
    message: string;
  };
}

export interface TenantInstallerBundleOptions {
  superAdminUrl: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  appPort?: number;
  repoDownloadUrl?: string;
  standaloneMode?: boolean;
  standaloneSnapshot?: StandaloneTenantSnapshot;
  codeSignCredentials?: {
    certPem: string;
    keyPem: string;
    chainPem?: string;
  };
}

export interface TenantInstallerExeMetadata {
  tenantId: string;
  slug: string;
  companyName: string;
  installSerial: string;
  licenseKey: string;
  licenseStatus: TenantRecord['licenseStatus'];
  nicheId: TenantRecord['nicheId'];
  planId: TenantRecord['planId'];
  standaloneMode: boolean;
  bundledNodeRuntime?: boolean;
  bundledNodeVersion?: string;
  bundledPackageCount?: number;
  offlineComplete?: boolean;
  authenticodeSigned?: boolean;
  publisherSubject?: string;
  exeFilename: string;
  exeSizeBytes: number;
  sha256: string;
  architecture: 'Windows x64 (PE32+)';
  obfuscationLayers: string[];
  builtAt: string;
}

function sanitizeUrl(raw: string, fallback: string): string {
  const trimmed = sanitizeSingleLineText(raw, 400).replace(/\/+$/, '');
  if (!trimmed || /[\s"'`$\\]/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !parsed.username &&
      !parsed.password
    ) {
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // fallback below
  }
  return fallback;
}

function safeSlug(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'tenant';
}

export function buildTenantEnvTemplate(
  tenant: TenantRecord,
  options: TenantInstallerBundleOptions,
): string {
  const superAdminUrl = sanitizeUrl(options.superAdminUrl, 'http://localhost:3000');
  const supabaseUrl = options.supabaseUrl ? sanitizeUrl(options.supabaseUrl, '') : '';
  const port = Math.max(1024, Math.min(65535, Math.round(options.appPort ?? 3000)));
  const niche = getNichePreset(tenant.nicheId);
  const safeCompany = sanitizeEnvValue(tenant.companyName, 140);
  const safeTenantId = sanitizeEnvValue(tenant.id, 80);
  const safeTenantSlug = safeSlug(tenant.slug);
  const safeLicenseKey = sanitizeEnvValue(tenant.licenseKey, 120);
  const safeInstallSerial = sanitizeEnvValue(resolveTenantInstallSerial(tenant), 80);
  const safeAnonKey = sanitizeEnvValue(options.supabaseAnonKey ?? '', 512);

  return [
    `# ZapSaaSPro — Ambiente Pré-Configurado do Tenant`,
    `# Empresa: ${safeCompany}`,
    `# Nicho: ${sanitizeEnvValue(niche.name, 100)} (${sanitizeEnvValue(tenant.nicheId, 60)})`,
    `# Plano: ${sanitizeEnvValue(PLAN_SPECS[tenant.planId].name, 60)}`,
    `PORT=${port}`,
    `STANDALONE_MODE=${options.standaloneMode === false ? 'false' : 'true'}`,
    `TENANT_ID=${safeTenantId}`,
    `TENANT_SLUG=${safeTenantSlug}`,
    `COMPANY_NAME=${safeCompany}`,
    `BOT_NICHE=${sanitizeEnvValue(tenant.nicheId, 60)}`,
    `LICENSE_REQUIRED=true`,
    `LICENSE_KEY=${safeLicenseKey}`,
    `INSTALL_SERIAL=${safeInstallSerial}`,
    `LICENSE_GRACE_HOURS=${tenant.graceHours}`,
    `SUPER_ADMIN_URL=${superAdminUrl}`,
    `SESSIONS=principal`,
    `AI_SELECTED=GEMINI`,
    `GEMINI_API_KEY=`,
    `GEMINI_MODEL=gemini-4-hydrogen`,
    `OPENAI_KEY=`,
    `# Banco de dados Supabase (opcional para sincronização na nuvem)`,
    `SUPABASE_URL=${supabaseUrl}`,
    `SUPABASE_ANON_KEY=${safeAnonKey}`,
    `# Nunca compartilhe sua SERVICE_ROLE_KEY em máquinas de terceiros`,
    `SUPABASE_SERVICE_ROLE_KEY=`,
    `TENANT_KEY_ENCRYPTION_SECRET=`,
    ``,
  ].join('\n');
}

export function buildWindowsPowerShellInstaller(
  tenant: TenantRecord,
  options: TenantInstallerBundleOptions,
): string {
  const slug = safeSlug(tenant.slug);
  const superAdminUrl = sanitizeUrl(options.superAdminUrl, 'http://localhost:3000');
  const port = Math.max(1024, Math.min(65535, Math.round(options.appPort ?? 3000)));
  const safeCompany = escapePowerShellDoubleQuotesSafe(tenant.companyName, 140);
  const safeTenantId = escapePowerShellDoubleQuotesSafe(tenant.id, 80);
  const safeLicenseKey = escapePowerShellDoubleQuotesSafe(tenant.licenseKey, 120);
  const safeInstallSerial = escapePowerShellDoubleQuotesSafe(resolveTenantInstallSerial(tenant), 80);
  const safeNicheId = escapePowerShellDoubleQuotesSafe(tenant.nicheId, 60);
  const niche = getNichePreset(tenant.nicheId);

  return [
    `#Requires -Version 5.1`,
    `$ErrorActionPreference = "Stop"`,
    `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8`,
    ``,
    `$TenantId      = "${safeTenantId}"`,
    `$CompanyName   = "${safeCompany}"`,
    `$LicenseKey    = "${safeLicenseKey}"`,
    `$InstallSerial = "${safeInstallSerial}"`,
    `$NicheId       = "${safeNicheId}"`,
    `$SuperAdminUrl = "${escapePowerShellDoubleQuotesSafe(superAdminUrl, 300)}"`,
    `$AppPort       = ${port}`,
    `$InstallDir    = Join-Path $env:LOCALAPPDATA "ZapSaaSPro\\${slug}"`,
    ``,
    `Write-Host "==========================================================" -ForegroundColor Cyan`,
    `Write-Host "  ZapSaaSPro — Instalador Local do Tenant" -ForegroundColor Cyan`,
    `Write-Host "  Empresa : $CompanyName" -ForegroundColor White`,
    `Write-Host "  Nicho   : ${escapePowerShellDoubleQuotesSafe(niche.name, 100)} ($NicheId)" -ForegroundColor White`,
    `Write-Host "  Serial  : $InstallSerial" -ForegroundColor Cyan`,
    `Write-Host "  Licenca : $LicenseKey" -ForegroundColor Green`,
    `Write-Host "==========================================================" -ForegroundColor Cyan`,
    `Write-Host ""`,
    ``,
    `# 1. Validar licenca e serial de instalacao em tempo real no servidor ZapSaaSPro`,
    `Write-Host "[1/5] Validando serial de instalacao e licenca no servidor ZapSaaSPro..." -ForegroundColor Yellow`,
    `try {`,
    `  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12`,
    `  $body = @{ licenseKey = $LicenseKey; installSerial = $InstallSerial } | ConvertTo-Json`,
    `  $resp = Invoke-RestMethod -Uri "$SuperAdminUrl/api/licenses/validate" -Method Post -ContentType "application/json" -Headers @{ Accept = "application/json" } -Body $body -TimeoutSec 15`,
    `  if (($resp -is [PSCustomObject]) -and ($null -ne $resp.PSObject.Properties['found']) -and ($null -ne $resp.validation)) {`,
    `    if (-not $resp.found -or -not $resp.validation.allowed) {`,
    `      Write-Host "[BLOQUEADO] Licenca ou serial nao autorizado: $($resp.validation.reason)" -ForegroundColor Red`,
    `      exit 1`,
    `    }`,
    `    Write-Host "  OK -> Status: $($resp.validation.effectiveStatus) ($($resp.validation.daysRemaining) dias restantes)" -ForegroundColor Green`,
    `  } else {`,
    `    Write-Host "  Aviso: servidor protegido por proxy/login. Modo carencia ($($env:LICENSE_GRACE_HOURS)h) habilitado." -ForegroundColor DarkYellow`,
    `  }`,
    `} catch {`,
    `  Write-Host "  Aviso: servidor de licencas indisponivel agora. Modo carencia ($($env:LICENSE_GRACE_HOURS)h) habilitado." -ForegroundColor DarkYellow`,
    `}`,
    ``,
    `# 2. Garantir Node.js 20+ (portatil sem UAC ou via WinGet)`,
    `Write-Host "[2/5] Verificando Node.js 20+..." -ForegroundColor Yellow`,
    `$RuntimeDir = Join-Path $env:LOCALAPPDATA "ZapSaaSPro\\runtime"`,
    `$env:Path = $RuntimeDir + ";" + [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";C:\\Program Files\\nodejs"`,
    `if (-not (Get-Command node -ErrorAction SilentlyContinue)) {`,
    `  Write-Host "  Node.js nao encontrado. Baixando runtime portatil oficial Node v20.18.3..." -ForegroundColor Cyan`,
    `  try {`,
    `    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12`,
    `    New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null`,
    `    (New-Object System.Net.WebClient).DownloadFile("https://nodejs.org/dist/v20.18.3/win-x64/node.exe", (Join-Path $RuntimeDir "node.exe"))`,
    `  } catch {`,
    `    Write-Host "  Tentando instalar Node.js LTS via WinGet..." -ForegroundColor Cyan`,
    `    winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements`,
    `  }`,
    `}`,
    ``,
    `# 3. Preparar pasta local e gravar .env pre-configurado`,
    `Write-Host "[3/5] Preparando pasta local em $InstallDir..." -ForegroundColor Yellow`,
    `New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null`,
    `$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path`,
    `$EnvSource = Join-Path $ScriptDir ".env.tenant"`,
    `if (Test-Path $EnvSource) {`,
    `  Copy-Item -Force $EnvSource (Join-Path $InstallDir ".env")`,
    `}`,
    ``,
    `# 4. Instalar dependencias (offline ou via npm se package.json presente)`,
    `Write-Host "[4/5] Verificando dependencias e aplicacao local..." -ForegroundColor Yellow`,
    `$BundledNode = Join-Path $ScriptDir "node.exe"`,
    `if ((Test-Path $BundledNode) -and -not (Test-Path (Join-Path $RuntimeDir "node.exe"))) {`,
    `  New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null`,
    `  Copy-Item -Force $BundledNode (Join-Path $RuntimeDir "node.exe")`,
    `}`,
    `$NmZip = Join-Path $ScriptDir "node-modules-bundle.zip"`,
    `if (Test-Path $NmZip) {`,
    `  $nmDest = Join-Path $InstallDir "node_modules"`,
    `  if (Test-Path $nmDest) { Remove-Item -Recurse -Force $nmDest -ErrorAction SilentlyContinue }`,
    `  New-Item -ItemType Directory -Force -Path $nmDest | Out-Null`,
    `  Add-Type -AssemblyName System.IO.Compression.FileSystem`,
    `  [System.IO.Compression.ZipFile]::ExtractToDirectory($NmZip, $nmDest)`,
    `} elseif (Test-Path (Join-Path $ScriptDir "package.json")) {`,
    `  Copy-Item -Recurse -Force (Join-Path $ScriptDir "*") $InstallDir`,
    `  Push-Location $InstallDir`,
    `  npm install --omit=dev --no-audit --no-fund`,
    `  Pop-Location`,
    `} else {`,
    `  Write-Host "  Dica: execute o ZapSaaSPro-Setup-${slug}.exe neste mesmo diretorio para instalacao completa com Node.js e todas as dependencias embarcadas." -ForegroundColor Cyan`,
    `}`,
    ``,
    `# 5. Enviar heartbeat inicial e criar atalho na Area de Trabalho`,
    `Write-Host "[5/5] Registrando maquina no painel de telemetria e criando atalho..." -ForegroundColor Yellow`,
    `try {`,
    `  $hb = @{ tenantId = $TenantId; licenseKey = $LicenseKey; installSerial = $InstallSerial; agentVersion = "2.6.0-desktop-exe" } | ConvertTo-Json`,
    `  Invoke-RestMethod -Uri "$SuperAdminUrl/api/telemetry/heartbeat" -Method Post -ContentType "application/json" -Body $hb -TimeoutSec 10 | Out-Null`,
    `} catch {}`,
    ``,
    `$LauncherVbs = Join-Path $InstallDir "launch-zapsaaspro.vbs"`,
    `$VbsLines = @(`,
    `  'Dim shell, fso, dir, nodeExe'`,
    `  'Set fso = CreateObject("Scripting.FileSystemObject")'`,
    `  'dir = fso.GetParentFolderName(WScript.ScriptFullName)'`,
    `  'nodeExe = "node"'`,
    `  'If fso.FileExists(dir & "\\runtime\\node.exe") Then nodeExe = """" & dir & "\\runtime\\node.exe"""'`,
    `  'Set shell = CreateObject("WScript.Shell")'`,
    `  'shell.CurrentDirectory = dir'`,
    `  'shell.Run nodeExe & " dist\\index.js", 0, False'`,
    `  'WScript.Sleep 1500'`,
    `  'shell.Run "http://localhost:${port}/app", 1, False'`,
    `)`,
    `[IO.File]::WriteAllLines($LauncherVbs, $VbsLines, (New-Object System.Text.UTF8Encoding($false)))`,
    ``,
    `$Desktop = [Environment]::GetFolderPath("Desktop")`,
    `$ShortcutPath = Join-Path $Desktop "ZapSaaSPro - ${safeCompany}.lnk"`,
    `$WshShell = New-Object -ComObject WScript.Shell`,
    `$Shortcut = $WshShell.CreateShortcut($ShortcutPath)`,
    `$Shortcut.TargetPath = "wscript.exe"`,
    `$Shortcut.Arguments = "//B //Nologo ""$LauncherVbs"""`,
    `$Shortcut.WorkingDirectory = $InstallDir`,
    `$Shortcut.Save()`,
    ``,
    `Add-Type -AssemblyName System.Windows.Forms`,
    `[void][System.Windows.Forms.MessageBox]::Show("Instalacao concluida sem janelas de comando! Abra o atalho 'ZapSaaSPro - $CompanyName' na Area de Trabalho.", "ZapSaaSPro", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information)`,
    ``,
  ].join('\r\n');
}

export function buildWindowsBatchLauncher(tenant: TenantRecord): string {
  const slug = safeSlug(tenant.slug);
  const safeTitleCompany = escapeWindowsBatchTitle(tenant.companyName, 80);
  return [
    `@echo off`,
    `setlocal`,
    `chcp 65001 >nul`,
    `title Instalador ZapSaaSPro - ${safeTitleCompany}`,
    `set "ROOT=%~dp0"`,
    `if "%ROOT:~-1%"=="\\" set "ROOT=%ROOT:~0,-1%"`,
    `start "" powershell.exe -STA -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "%ROOT%\\instalar-zapsaaspro-${slug}.ps1"`,
    `exit /b 0`,
    ``,
  ].join('\r\n');
}

export function buildUnixShellInstaller(
  tenant: TenantRecord,
  options: TenantInstallerBundleOptions,
): string {
  const slug = safeSlug(tenant.slug);
  const superAdminUrl = sanitizeUrl(options.superAdminUrl, 'http://localhost:3000');
  const port = Math.max(1024, Math.min(65535, Math.round(options.appPort ?? 3000)));
  const niche = getNichePreset(tenant.nicheId);
  const safeTenantId = escapePosixDoubleQuotes(tenant.id, 80);
  const safeLicenseKey = escapePosixDoubleQuotes(tenant.licenseKey, 120);
  const safeInstallSerial = escapePosixDoubleQuotes(resolveTenantInstallSerial(tenant), 80);
  const safeCompany = escapePosixDoubleQuotes(tenant.companyName, 140);
  const safeNicheName = escapePosixDoubleQuotes(niche.name, 100);
  const safeNicheId = escapePosixDoubleQuotes(tenant.nicheId, 60);

  return [
    `#!/usr/bin/env bash`,
    `set -euo pipefail`,
    ``,
    `TENANT_ID="${safeTenantId}"`,
    `LICENSE_KEY="${safeLicenseKey}"`,
    `INSTALL_SERIAL="${safeInstallSerial}"`,
    `SUPER_ADMIN_URL="${escapePosixDoubleQuotes(superAdminUrl, 300)}"`,
    `INSTALL_DIR="$HOME/zapsaaspro-${slug}"`,
    `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"`,
    ``,
    `echo "=========================================================="`,
    `echo "  ZapSaaSPro — Instalador Local (macOS / Linux)"`,
    `echo "  Empresa : ${safeCompany}"`,
    `echo "  Nicho   : ${safeNicheName} (${safeNicheId})"`,
    `echo "  Serial  : $INSTALL_SERIAL"`,
    `echo "  Licenca : $LICENSE_KEY"`,
    `echo "=========================================================="`,
    ``,
    `echo "[1/4] Validando serial e licenca em $SUPER_ADMIN_URL..."`,
    `if command -v curl >/dev/null 2>&1; then`,
    `  curl -fsSL -X POST "$SUPER_ADMIN_URL/api/licenses/validate" \\`,
    `    -H "Content-Type: application/json" \\`,
    `    -d "{\\"licenseKey\\":\\"$LICENSE_KEY\\",\\"installSerial\\":\\"$INSTALL_SERIAL\\"}" || echo "Aviso: validacao offline em modo carencia."`,
    `  echo ""`,
    `fi`,
    ``,
    `echo "[2/4] Verificando Node.js 20+ e FFmpeg..."`,
    `if ! command -v node >/dev/null 2>&1; then`,
    `  echo "Erro: Node.js 20+ nao encontrado. Instale via https://nodejs.org ou brew install node."`,
    `  exit 1`,
    `fi`,
    `if ! command -v ffmpeg >/dev/null 2>&1; then`,
    `  echo "Aviso: FFmpeg nao encontrado. Instale 'brew install ffmpeg' ou 'sudo apt install ffmpeg' para audios PTT."`,
    `fi`,
    ``,
    `echo "[3/4] Preparando pasta local em $INSTALL_DIR..."`,
    `mkdir -p "$INSTALL_DIR"`,
    `if [ -f "$SCRIPT_DIR/.env.tenant" ]; then`,
    `  cp "$SCRIPT_DIR/.env.tenant" "$INSTALL_DIR/.env"`,
    `fi`,
    `if [ -f "$SCRIPT_DIR/package.json" ]; then`,
    `  cp -R "$SCRIPT_DIR/." "$INSTALL_DIR/"`,
    `  cd "$INSTALL_DIR"`,
    `  npm install --no-audit --no-fund`,
    `  npm run build`,
    `fi`,
    ``,
    `echo "[4/4] Confirmando ativacao no servidor ZapSaaSPro..."`,
    `if command -v curl >/dev/null 2>&1; then`,
    `  curl -fsSL -X POST "$SUPER_ADMIN_URL/api/telemetry/heartbeat" \\`,
    `    -H "Content-Type: application/json" \\`,
    `    -d "{\\"tenantId\\":\\"$TENANT_ID\\",\\"licenseKey\\":\\"$LICENSE_KEY\\",\\"installSerial\\":\\"$INSTALL_SERIAL\\",\\"agentVersion\\":\\"2.6.0-unix\\"}" >/dev/null 2>&1 || true`,
    `fi`,
    ``,
    `echo "Instalacao concluida! Acesse http://localhost:${port}/app apos iniciar o agente."`,
    ``,
  ].join('\n');
}

export function buildTenantReadme(
  tenant: TenantRecord,
  options: TenantInstallerBundleOptions,
): string {
  const slug = safeSlug(tenant.slug);
  const niche = getNichePreset(tenant.nicheId);
  const plan = PLAN_SPECS[tenant.planId];
  const superAdminUrl = sanitizeUrl(options.superAdminUrl, 'http://localhost:3000');
  const installSerial = resolveTenantInstallSerial(tenant);

  return [
    `# Instalador Local — ${tenant.companyName} (ZapSaaSPro)`,
    ``,
    `Este pacote foi gerado exclusivamente para o seu tenant e já contém sua serial de instalação, licença ativa, nicho pré-configurado e esquema Supabase pronto.`,
    ``,
    `- **Empresa:** ${tenant.companyName}`,
    `- **Tenant ID:** \`${tenant.id}\``,
    `- **Serial de Instalação:** \`${installSerial}\``,
    `- **Chave de Licença:** \`${tenant.licenseKey}\``,
    `- **Nicho Pré-Configurado:** ${niche.name} (\`${tenant.nicheId}\`)`,
    `- **Plano:** ${plan.name} (até ${plan.maxSessions} sessão(ões) WhatsApp · ${plan.monthlyMessagesLimit.toLocaleString('pt-BR')} msgs/mês)`,
    `- **Servidor de Licenças:** ${superAdminUrl}`,
    ``,
    `## Como instalar no seu computador`,
    ``,
    `### Windows 10 / 11 (Executável Compilado .exe — Recomendado)`,
    `1. Execute diretamente **\`ZapSaaSPro-Setup-${slug}.exe\`** (ofuscado, com serial e licença já pré-configurados internamente).`,
    `2. Caso prefira o pacote manual em pasta, extraia o \`.zip\` e dê dois cliques em **\`INSTALAR-${slug.toUpperCase()}.bat\`**.`,
    `3. O instalador valida sua serial + licença online, verifica Node.js 20+ e FFmpeg, aplica o arquivo \`.env\` e cria o atalho na Área de Trabalho.`,
    ``,
    `### macOS / Linux`,
    `1. Extraia o pacote \`.zip\` e abra o Terminal na pasta extraída.`,
    `2. Execute:`,
    `   \`\`\`bash`,
    `   chmod +x instalar-zapsaaspro-${slug}.sh`,
    `   ./instalar-zapsaaspro-${slug}.sh`,
    `   \`\`\``,
    ``,
    `## Opcional: Conectar seu projeto Supabase`,
    `1. Crie um projeto gratuito em https://supabase.com/dashboard.`,
    `2. Abra **SQL Editor** → cole e execute o arquivo **\`supabase-schema.sql\`** incluído neste pacote.`,
    `3. Em **Project Settings → API**, copie \`Project URL\` e \`anon public key\` para o seu arquivo \`.env\`.`,
    ``,
    `## Segurança`,
    `- Sua serial de instalação (\`${installSerial}\`) e licença são validadas juntas contra o servidor ZapSaaSPro e respeitam o período de carência (${tenant.graceHours}h).`,
    `- Nunca compartilhe sua \`GEMINI_API_KEY\` ou \`SUPABASE_SERVICE_ROLE_KEY\` fora do seu arquivo \`.env\` local.`,
    ``,
  ].join('\n');
}

export function buildTenantInstallerFiles(
  tenant: TenantRecord,
  options: TenantInstallerBundleOptions,
  supabaseSchemaSql: string,
): TenantInstallerFile[] {
  const slug = safeSlug(tenant.slug);
  return [
    {
      filename: `INSTALAR-${slug.toUpperCase()}.bat`,
      content: buildWindowsBatchLauncher(tenant),
      description: 'Atalho 1-clique para Windows 10/11',
    },
    {
      filename: `instalar-zapsaaspro-${slug}.ps1`,
      content: buildWindowsPowerShellInstaller(tenant, options),
      description: 'Script PowerShell que instala Node.js, FFmpeg, valida licença e cria atalho',
    },
    {
      filename: `instalar-zapsaaspro-${slug}.sh`,
      content: buildUnixShellInstaller(tenant, options),
      description: 'Instalador automático para macOS e Linux',
    },
    {
      filename: '.env.tenant',
      content: buildTenantEnvTemplate(tenant, options),
      description: 'Variáveis pré-configuradas com licença, nicho e Supabase',
    },
    {
      filename: 'supabase-schema.sql',
      content: supabaseSchemaSql,
      description: 'Schema PostgreSQL multi-tenant com Row-Level Security (RLS) para Supabase',
    },
    {
      filename: `LEIA-ME-${slug.toUpperCase()}.md`,
      content: buildTenantReadme(tenant, options),
      description: 'Guia passo a passo em português para o cliente do tenant',
    },
  ];
}

/**
 * Self-contained Windows PowerShell installer script designed to be embedded
 * inside the obfuscated & compiled Windows PE32+ .exe binary.
 * Writes `.env` directly from embedded Base64 content without requiring sidecar files.
 */
export function buildStandaloneWindowsExeScript(
  tenant: TenantRecord,
  options: TenantInstallerBundleOptions,
): string {
  const slug = safeSlug(tenant.slug);
  const superAdminUrl = sanitizeUrl(options.superAdminUrl, 'http://localhost:3000');
  const port = Math.max(1024, Math.min(65535, Math.round(options.appPort ?? 3000)));
  const safeCompany = escapePowerShellDoubleQuotesSafe(tenant.companyName, 140);
  const safeTenantId = escapePowerShellDoubleQuotesSafe(tenant.id, 80);
  const safeLicenseKey = escapePowerShellDoubleQuotesSafe(tenant.licenseKey, 120);
  const safeInstallSerial = escapePowerShellDoubleQuotesSafe(resolveTenantInstallSerial(tenant), 80);
  const safeNicheId = escapePowerShellDoubleQuotesSafe(tenant.nicheId, 60);
  const niche = getNichePreset(tenant.nicheId);
  const envContent = buildTenantEnvTemplate(tenant, options);
  const envBase64 =
    typeof Buffer !== 'undefined'
      ? Buffer.from(envContent, 'utf-8').toString('base64')
      : btoa(unescape(encodeURIComponent(envContent)));

  return [
    `$ErrorActionPreference = "Stop"`,
    `Add-Type -AssemblyName System.Windows.Forms`,
    `$TenantId      = "${safeTenantId}"`,
    `$CompanyName   = "${safeCompany}"`,
    `$LicenseKey    = "${safeLicenseKey}"`,
    `$InstallSerial = "${safeInstallSerial}"`,
    `$NicheId       = "${safeNicheId}"`,
    `$SuperAdminUrl = "${escapePowerShellDoubleQuotesSafe(superAdminUrl, 300)}"`,
    `$AppPort       = ${port}`,
    `$GraceHours    = ${Math.max(0, Math.round(tenant.graceHours))}`,
    `$InstallDir    = Join-Path $env:LOCALAPPDATA "ZapSaaSPro\\${slug}"`,
    `$EnvB64        = "${envBase64}"`,
    ``,
    `# 1. Validacao silenciosa de serial e licenca no servidor`,
    `try {`,
    `  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12`,
    `  $body = @{ licenseKey = $LicenseKey; installSerial = $InstallSerial } | ConvertTo-Json`,
    `  $resp = Invoke-RestMethod -Uri "$SuperAdminUrl/api/licenses/validate" -Method Post -ContentType "application/json" -Headers @{ Accept = "application/json" } -Body $body -TimeoutSec 15`,
    `  if (($resp -is [PSCustomObject]) -and ($null -ne $resp.PSObject.Properties['found']) -and ($null -ne $resp.validation)) {`,
    `    if (-not $resp.found -or -not $resp.validation.allowed) {`,
    `      [void][System.Windows.Forms.MessageBox]::Show("Serial ou licenca nao autorizado: $($resp.validation.reason)", "ZapSaaSPro — Licenca", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Warning)`,
    `      exit 1`,
    `    }`,
    `  }`,
    `} catch {}`,
    ``,
    `# 2. Garantir Node.js 20+ sem abrir janela preta`,
    `$RuntimeDir = Join-Path $env:LOCALAPPDATA "ZapSaaSPro\\runtime"`,
    `$env:Path = $RuntimeDir + ";" + [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") + ";C:\\Program Files\\nodejs"`,
    `if (-not (Get-Command node -ErrorAction SilentlyContinue)) {`,
    `  try {`,
    `    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12`,
    `    New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null`,
    `    (New-Object System.Net.WebClient).DownloadFile("https://nodejs.org/dist/v20.18.3/win-x64/node.exe", (Join-Path $RuntimeDir "node.exe"))`,
    `  } catch {`,
    `    Start-Process -FilePath "winget" -ArgumentList "install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements" -Wait -WindowStyle Hidden`,
    `  }`,
    `}`,
    ``,
    `# 3. Provisionar ambiente pre-configurado e inicializador silencioso`,
    `New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null`,
    `$EnvBytes = [Convert]::FromBase64String($EnvB64)`,
    `[IO.File]::WriteAllBytes((Join-Path $InstallDir ".env"), $EnvBytes)`,
    `$LauncherVbs = Join-Path $InstallDir "launch-zapsaaspro.vbs"`,
    `$VbsLines = @(`,
    `  'Dim shell, fso, dir, nodeExe'`,
    `  'Set fso = CreateObject("Scripting.FileSystemObject")'`,
    `  'dir = fso.GetParentFolderName(WScript.ScriptFullName)'`,
    `  'nodeExe = "node"'`,
    `  'If fso.FileExists(dir & "\\runtime\\node.exe") Then nodeExe = """" & dir & "\\runtime\\node.exe"""'`,
    `  'Set shell = CreateObject("WScript.Shell")'`,
    `  'shell.CurrentDirectory = dir'`,
    `  'shell.Run nodeExe & " dist\\index.js", 0, False'`,
    `  'WScript.Sleep 1500'`,
    `  'shell.Run "http://localhost:${port}/app", 1, False'`,
    `)`,
    `[IO.File]::WriteAllLines($LauncherVbs, $VbsLines, (New-Object System.Text.UTF8Encoding($false)))`,
    ``,
    `# 4. Confirmar ativacao no painel de telemetria`,
    `try {`,
    `  $hb = @{ tenantId = $TenantId; licenseKey = $LicenseKey; installSerial = $InstallSerial; agentVersion = "2.6.0-exe" } | ConvertTo-Json`,
    `  Invoke-RestMethod -Uri "$SuperAdminUrl/api/telemetry/heartbeat" -Method Post -ContentType "application/json" -Body $hb -TimeoutSec 10 | Out-Null`,
    `} catch {}`,
    ``,
    `# 5. Criar atalho silencioso na Area de Trabalho (zero CMD)`,
    `$Desktop = [Environment]::GetFolderPath("Desktop")`,
    `$ShortcutPath = Join-Path $Desktop "ZapSaaSPro - ${safeCompany}.lnk"`,
    `$WshShell = New-Object -ComObject WScript.Shell`,
    `$Shortcut = $WshShell.CreateShortcut($ShortcutPath)`,
    `$Shortcut.TargetPath = "wscript.exe"`,
    `$Shortcut.Arguments = "//B //Nologo ""$LauncherVbs"""`,
    `$Shortcut.WorkingDirectory = $InstallDir`,
    `$Shortcut.Save()`,
    ``,
    `[void][System.Windows.Forms.MessageBox]::Show("Instalacao concluida! (${escapePowerShellDoubleQuotesSafe(niche.name, 100)} - Serial $InstallSerial). Use o atalho 'ZapSaaSPro - $CompanyName' para abrir sem telas pretas.", "ZapSaaSPro", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information)`,
  ].join('\r\n');
}
