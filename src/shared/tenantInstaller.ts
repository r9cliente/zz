import { getNichePreset } from './niches.js';
import { PLAN_SPECS, type TenantRecord } from './tenants.js';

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

export interface TenantInstallerBundleOptions {
  superAdminUrl: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  appPort?: number;
  repoDownloadUrl?: string;
}

function sanitizeUrl(raw: string, fallback: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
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

function escapePowerShellDoubleQuotes(value: string): string {
  return value.replace(/[`"$]/g, (ch) => `\`${ch}`);
}

export function buildTenantEnvTemplate(
  tenant: TenantRecord,
  options: TenantInstallerBundleOptions,
): string {
  const superAdminUrl = sanitizeUrl(options.superAdminUrl, 'http://localhost:3000');
  const supabaseUrl = options.supabaseUrl ? sanitizeUrl(options.supabaseUrl, '') : '';
  const port = Math.max(1024, Math.min(65535, Math.round(options.appPort ?? 3000)));
  const niche = getNichePreset(tenant.nicheId);

  return [
    `# ZapSaaSPro — Ambiente Pré-Configurado do Tenant`,
    `# Empresa: ${tenant.companyName}`,
    `# Nicho: ${niche.name} (${tenant.nicheId})`,
    `# Plano: ${PLAN_SPECS[tenant.planId].name}`,
    `PORT=${port}`,
    `TENANT_ID=${tenant.id}`,
    `TENANT_SLUG=${tenant.slug}`,
    `COMPANY_NAME=${tenant.companyName}`,
    `BOT_NICHE=${tenant.nicheId}`,
    `LICENSE_REQUIRED=true`,
    `LICENSE_KEY=${tenant.licenseKey}`,
    `LICENSE_GRACE_HOURS=${tenant.graceHours}`,
    `SUPER_ADMIN_URL=${superAdminUrl}`,
    `SESSIONS=principal`,
    `AI_SELECTED=GEMINI`,
    `GEMINI_API_KEY=`,
    `GEMINI_MODEL=gemini-4-hydrogen`,
    `OPENAI_KEY=`,
    `# Banco de dados Supabase (opcional para sincronização na nuvem)`,
    `SUPABASE_URL=${supabaseUrl}`,
    `SUPABASE_ANON_KEY=${options.supabaseAnonKey?.trim() || ''}`,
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
  const safeCompany = escapePowerShellDoubleQuotes(tenant.companyName);
  const niche = getNichePreset(tenant.nicheId);

  return [
    `#Requires -Version 5.1`,
    `$ErrorActionPreference = "Stop"`,
    `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8`,
    ``,
    `$TenantId      = "${tenant.id}"`,
    `$CompanyName   = "${safeCompany}"`,
    `$LicenseKey    = "${tenant.licenseKey}"`,
    `$NicheId       = "${tenant.nicheId}"`,
    `$SuperAdminUrl = "${superAdminUrl}"`,
    `$AppPort       = ${port}`,
    `$InstallDir    = Join-Path $env:LOCALAPPDATA "ZapSaaSPro\\${slug}"`,
    ``,
    `Write-Host "==========================================================" -ForegroundColor Cyan`,
    `Write-Host "  ZapSaaSPro — Instalador Local do Tenant" -ForegroundColor Cyan`,
    `Write-Host "  Empresa : $CompanyName" -ForegroundColor White`,
    `Write-Host "  Nicho   : ${escapePowerShellDoubleQuotes(niche.name)} ($NicheId)" -ForegroundColor White`,
    `Write-Host "  Licenca : $LicenseKey" -ForegroundColor Green`,
    `Write-Host "==========================================================" -ForegroundColor Cyan`,
    `Write-Host ""`,
    ``,
    `# 1. Validar licenca em tempo real no Super Admin`,
    `Write-Host "[1/5] Validando chave de licenca no servidor ZapSaaSPro..." -ForegroundColor Yellow`,
    `try {`,
    `  $body = @{ licenseKey = $LicenseKey } | ConvertTo-Json`,
    `  $resp = Invoke-RestMethod -Uri "$SuperAdminUrl/api/licenses/validate" -Method Post -ContentType "application/json" -Body $body -TimeoutSec 15`,
    `  if (-not $resp.found -or -not $resp.validation.allowed) {`,
    `    Write-Host "[BLOQUEADO] Licenca nao autorizada: $($resp.validation.reason)" -ForegroundColor Red`,
    `    exit 1`,
    `  }`,
    `  Write-Host "  OK -> Status: $($resp.validation.effectiveStatus) ($($resp.validation.daysRemaining) dias restantes)" -ForegroundColor Green`,
    `} catch {`,
    `  Write-Host "  Aviso: servidor de licencas indisponivel agora. Modo carencia ($($env:LICENSE_GRACE_HOURS)h) habilitado." -ForegroundColor DarkYellow`,
    `}`,
    ``,
    `# 2. Garantir Node.js 20+ e FFmpeg`,
    `Write-Host "[2/5] Verificando Node.js 20+ e FFmpeg..." -ForegroundColor Yellow`,
    `if (-not (Get-Command node -ErrorAction SilentlyContinue)) {`,
    `  Write-Host "  Node.js nao encontrado. Instalando via WinGet..." -ForegroundColor Cyan`,
    `  winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements`,
    `}`,
    `if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {`,
    `  Write-Host "  FFmpeg nao encontrado (necessario para audio PTT WhatsApp). Instalando via WinGet..." -ForegroundColor Cyan`,
    `  winget install --id Gyan.FFmpeg -e --accept-package-agreements --accept-source-agreements`,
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
    `# 4. Instalar dependencias caso o pacote completo esteja presente`,
    `Write-Host "[4/5] Verificando aplicacao local..." -ForegroundColor Yellow`,
    `if (Test-Path (Join-Path $ScriptDir "package.json")) {`,
    `  Copy-Item -Recurse -Force (Join-Path $ScriptDir "*") $InstallDir`,
    `  Push-Location $InstallDir`,
    `  npm install --no-audit --no-fund`,
    `  npm run build`,
    `  Pop-Location`,
    `} else {`,
    `  Write-Host "  Pacote leve detectado: cole o codigo do agente ZapSaaSPro em $InstallDir e execute 'npm install && npm run start'." -ForegroundColor Cyan`,
    `}`,
    ``,
    `# 5. Enviar heartbeat inicial e criar atalho na Area de Trabalho`,
    `Write-Host "[5/5] Registrando maquina no painel de telemetria e criando atalho..." -ForegroundColor Yellow`,
    `try {`,
    `  $hb = @{ tenantId = $TenantId; licenseKey = $LicenseKey; agentVersion = "2.5.0-desktop" } | ConvertTo-Json`,
    `  Invoke-RestMethod -Uri "$SuperAdminUrl/api/telemetry/heartbeat" -Method Post -ContentType "application/json" -Body $hb -TimeoutSec 10 | Out-Null`,
    `} catch {}`,
    ``,
    `$Desktop = [Environment]::GetFolderPath("Desktop")`,
    `$ShortcutPath = Join-Path $Desktop "ZapSaaSPro - ${safeCompany}.lnk"`,
    `$WshShell = New-Object -ComObject WScript.Shell`,
    `$Shortcut = $WshShell.CreateShortcut($ShortcutPath)`,
    `$Shortcut.TargetPath = "cmd.exe"`,
    `$Shortcut.Arguments = "/k cd /d ""$InstallDir"" && npm run start"`,
    `$Shortcut.WorkingDirectory = $InstallDir`,
    `$Shortcut.Save()`,
    ``,
    `Write-Host ""`,
    `Write-Host "Instalacao concluida! Abra o atalho 'ZapSaaSPro - $CompanyName' ou acesse http://localhost:$AppPort/app" -ForegroundColor Green`,
    ``,
  ].join('\r\n');
}

export function buildWindowsBatchLauncher(tenant: TenantRecord): string {
  const slug = safeSlug(tenant.slug);
  return [
    `@echo off`,
    `setlocal`,
    `chcp 65001 >nul`,
    `title Instalador ZapSaaSPro - ${tenant.companyName}`,
    `set "ROOT=%~dp0"`,
    `if "%ROOT:~-1%"=="\\" set "ROOT=%ROOT:~0,-1%"`,
    `powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\\instalar-zapsaaspro-${slug}.ps1"`,
    `set "EXIT_CODE=%ERRORLEVEL%"`,
    `echo.`,
    `if not "%EXIT_CODE%"=="0" (`,
    `  echo [ERRO] A instalacao falhou com codigo %EXIT_CODE%.`,
    `  pause`,
    `  exit /b %EXIT_CODE%`,
    `)`,
    `echo Tudo pronto! Pressione qualquer tecla para fechar...`,
    `pause >nul`,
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

  return [
    `#!/usr/bin/env bash`,
    `set -euo pipefail`,
    ``,
    `TENANT_ID="${tenant.id}"`,
    `LICENSE_KEY="${tenant.licenseKey}"`,
    `SUPER_ADMIN_URL="${superAdminUrl}"`,
    `INSTALL_DIR="$HOME/zapsaaspro-${slug}"`,
    `SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"`,
    ``,
    `echo "=========================================================="`,
    `echo "  ZapSaaSPro — Instalador Local (macOS / Linux)"`,
    `echo "  Empresa : ${tenant.companyName.replace(/"/g, '\\"')}"`,
    `echo "  Nicho   : ${niche.name.replace(/"/g, '\\"')} (${tenant.nicheId})"`,
    `echo "  Licenca : $LICENSE_KEY"`,
    `echo "=========================================================="`,
    ``,
    `echo "[1/4] Validando licenca em $SUPER_ADMIN_URL..."`,
    `if command -v curl >/dev/null 2>&1; then`,
    `  curl -fsSL -X POST "$SUPER_ADMIN_URL/api/licenses/validate" \\`,
    `    -H "Content-Type: application/json" \\`,
    `    -d "{\\"licenseKey\\":\\"$LICENSE_KEY\\"}" || echo "Aviso: validacao offline em modo carencia."`,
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
    `echo "[4/4] Enviando heartbeat de ativacao para o Super Admin..."`,
    `if command -v curl >/dev/null 2>&1; then`,
    `  curl -fsSL -X POST "$SUPER_ADMIN_URL/api/telemetry/heartbeat" \\`,
    `    -H "Content-Type: application/json" \\`,
    `    -d "{\\"tenantId\\":\\"$TENANT_ID\\",\\"licenseKey\\":\\"$LICENSE_KEY\\",\\"agentVersion\\":\\"2.5.0-unix\\"}" >/dev/null 2>&1 || true`,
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

  return [
    `# Instalador Local — ${tenant.companyName} (ZapSaaSPro)`,
    ``,
    `Este pacote foi gerado exclusivamente para o seu tenant e já contém sua licença ativa, nicho pré-configurado e esquema Supabase pronto.`,
    ``,
    `- **Empresa:** ${tenant.companyName}`,
    `- **Tenant ID:** \`${tenant.id}\``,
    `- **Nicho Pré-Configurado:** ${niche.name} (\`${tenant.nicheId}\`)`,
    `- **Plano:** ${plan.name} (até ${plan.maxSessions} sessão(ões) WhatsApp · ${plan.monthlyMessagesLimit.toLocaleString('pt-BR')} msgs/mês)`,
    `- **Chave de Licença:** \`${tenant.licenseKey}\``,
    `- **Servidor de Licenças:** ${superAdminUrl}`,
    ``,
    `## Como instalar no seu computador`,
    ``,
    `### Windows 10 / 11`,
    `1. Extraia todos os arquivos deste pacote \`.zip\` em uma pasta do seu computador.`,
    `2. Dê dois cliques em **\`INSTALAR-${slug.toUpperCase()}.bat\`**.`,
    `3. O instalador valida sua licença, verifica Node.js 20+ e FFmpeg, aplica o arquivo \`.env.tenant\` e cria o atalho na Área de Trabalho.`,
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
    `- Sua licença é validada automaticamente contra o Super Admin e respeita o período de carência (${tenant.graceHours}h).`,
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
