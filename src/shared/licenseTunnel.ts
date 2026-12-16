/**
 * Pure domain types, strict validation, license-only route guard, and safe
 * startup script generators for running a dedicated License Validation Server
 * on any company machine, dedicated server, or Instabox machine behind a
 * Cloudflare Tunnel on a custom subdomain.
 */

export type LicenseNodeHostMode = 'company_machine' | 'dedicated_server' | 'instabox_ondemand';
export type CloudflareTunnelAuthMode = 'token' | 'named_credentials' | 'quick_trycloudflare';
export type CompanyMachineOs = 'windows' | 'linux' | 'macos' | 'docker';
export type CompanyMachineStatus = 'online' | 'standby' | 'offline';
export type LicenseNodeScriptTarget = 'windows_ps1' | 'linux_sh' | 'docker_compose' | 'cloudflared_yml';

export interface CompanyLicenseMachine {
  id: string;
  label: string;
  hostname: string;
  os: CompanyMachineOs;
  role: 'primary' | 'backup' | 'ondemand';
  localPort: number;
  notes: string;
  status: CompanyMachineStatus;
  lastHeartbeatAt: string | null;
  lastSubdomainReported: string | null;
  lastTunnelUrl: string | null;
  createdAt: string;
}

export interface LicenseTunnelConfig {
  enabled: boolean;
  hostMode: LicenseNodeHostMode;
  deployProvider: string;
  subdomain: string;
  tunnelAuthMode: CloudflareTunnelAuthMode;
  tunnelName: string;
  localPort: number;
  licenseOnlyMode: boolean;
  requireNodeToken: boolean;
  autoStopAfterValidation: boolean;
  repoUrl: string;
  syncSuperAdminUrl: string;
  activeMachineId: string | null;
  updatedAt: string;
}

export interface LicenseTunnelPublicConfig extends LicenseTunnelConfig {
  publicValidateUrl: string;
  publicHealthUrl: string;
  cloudflareTokenConfigured: boolean;
  cloudflareTokenMasked: string;
  nodeTokenConfigured: boolean;
  nodeTokenMasked: string;
  runningInLicenseOnlyMode: boolean;
}

export interface LicenseTunnelProbeResult {
  ok: boolean;
  url: string;
  httpStatus: number | null;
  latencyMs: number;
  licenseOnlyConfirmed: boolean;
  remoteHostname: string | null;
  remoteMode: string | null;
  checkedAt: string;
  message: string;
}

const FQDN_REGEX =
  /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const IPV4_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const SAFE_NAME_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;
const SHELL_META_REGEX = /[`$;"'|&<>\\\r\n\0]/;

export const DEFAULT_LICENSE_TUNNEL_PORT = 3090;

export function createDefaultLicenseTunnelConfig(): LicenseTunnelConfig {
  return {
    enabled: false,
    hostMode: 'company_machine',
    deployProvider: 'company_machine',
    subdomain: '',
    tunnelAuthMode: 'token',
    tunnelName: 'zap-licencas',
    localPort: DEFAULT_LICENSE_TUNNEL_PORT,
    licenseOnlyMode: true,
    requireNodeToken: false,
    autoStopAfterValidation: true,
    repoUrl: '',
    syncSuperAdminUrl: '',
    activeMachineId: null,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Validates a public Cloudflare Tunnel subdomain (e.g. licencas.empresa.com.br).
 * Rejects protocols, paths, ports, IP literals, localhost, .local/.internal, and shell metacharacters.
 */
export function validateTunnelSubdomain(
  raw: string,
): { valid: true; hostname: string } | { valid: false; error: string } {
  const cleaned = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!cleaned) {
    return { valid: true, hostname: '' };
  }
  if (cleaned.includes('/') || cleaned.includes(':') || cleaned.includes('@') || /\s/.test(cleaned)) {
    return {
      valid: false,
      error: 'Informe apenas o subdomínio sem caminho ou porta (ex: licencas.suaempresa.com.br).',
    };
  }
  if (IPV4_REGEX.test(cleaned)) {
    return { valid: false, error: 'Use um subdomínio DNS válido, não um endereço IP.' };
  }
  if (
    cleaned === 'localhost' ||
    cleaned.endsWith('.localhost') ||
    cleaned.endsWith('.local') ||
    cleaned.endsWith('.internal') ||
    cleaned.endsWith('.lan')
  ) {
    return {
      valid: false,
      error: 'Domínios locais (.local, .internal, localhost) não podem ser usados no Cloudflare Tunnel público.',
    };
  }
  if (!FQDN_REGEX.test(cleaned)) {
    return {
      valid: false,
      error: 'Subdomínio inválido. Exemplo válido: licencas.suaempresa.com.br.',
    };
  }
  return { valid: true, hostname: cleaned };
}

export interface SubdomainFieldEvaluation {
  state: 'empty' | 'valid' | 'warning' | 'invalid';
  normalizedHostname: string;
  wasNormalized: boolean;
  message: string | null;
}

const TWO_PART_PUBLIC_SUFFIX_REGEX =
  /\.(com|net|org|gov|edu|adv|eng|ind|inf|med|srv)\.(br|uk|au|ar|mx|pt)$/i;

/**
 * Evaluates the Cloudflare Tunnel subdomain input for real-time UI feedback,
 * including required-when-enabled checks, protocol/case normalization notice,
 * and apex/root-domain warning so admins isolate licenses on a dedicated subdomain.
 */
export function evaluateLicenseTunnelSubdomainField(
  raw: string,
  options: { enabled: boolean; tunnelAuthMode: CloudflareTunnelAuthMode },
): SubdomainFieldEvaluation {
  const check = validateTunnelSubdomain(raw);
  if (!check.valid) {
    return {
      state: 'invalid',
      normalizedHostname: '',
      wasNormalized: false,
      message: check.error,
    };
  }

  if (!check.hostname) {
    if (options.enabled && options.tunnelAuthMode !== 'quick_trycloudflare') {
      return {
        state: 'invalid',
        normalizedHostname: '',
        wasNormalized: false,
        message:
          'Obrigatório com o túnel habilitado neste modo. Informe um subdomínio (ex: licencas.suaempresa.com.br) ou selecione Quick Tunnel.',
      };
    }
    return {
      state: 'empty',
      normalizedHostname: '',
      wasNormalized: false,
      message: null,
    };
  }

  const wasNormalized = raw.trim() !== check.hostname;
  const labels = check.hostname.split('.');
  const isTwoPartTld = TWO_PART_PUBLIC_SUFFIX_REGEX.test(check.hostname);
  const isApexDomain = isTwoPartTld ? labels.length <= 3 : labels.length <= 2;

  if (isApexDomain) {
    return {
      state: 'warning',
      normalizedHostname: check.hostname,
      wasNormalized,
      message: `Domínio raiz detectado. Prefira um subdomínio dedicado (ex: licencas.${check.hostname}) para não impactar seu site principal.`,
    };
  }

  return {
    state: 'valid',
    normalizedHostname: check.hostname,
    wasNormalized,
    message: wasNormalized
      ? `Subdomínio válido — será salvo como ${check.hostname}.`
      : 'Subdomínio válido e pronto para apontar no Cloudflare Tunnel.',
  };
}

export function validateTunnelName(
  raw: string,
): { valid: true; tunnelName: string } | { valid: false; error: string } {
  const trimmed = raw.trim() || 'zap-licencas';
  if (!SAFE_NAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: 'Nome do túnel deve conter apenas letras, números, hífen, ponto ou underscore.',
    };
  }
  return { valid: true, tunnelName: trimmed };
}

export function validateLicenseNodePort(
  raw: unknown,
): { valid: true; port: number } | { valid: false; error: string } {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1024 || num > 65535) {
    return { valid: false, error: 'A porta local deve ser um inteiro entre 1024 e 65535.' };
  }
  return { valid: true, port: num };
}

export function validateSafeHttpsUrl(
  raw: string,
  fieldLabel: string,
): { valid: true; url: string } | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, url: '' };
  if (SHELL_META_REGEX.test(trimmed)) {
    return { valid: false, error: `${fieldLabel} contém caracteres inválidos.` };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: `${fieldLabel} deve usar HTTPS.` };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, error: `${fieldLabel} não pode conter credenciais embutidas.` };
    }
    return { valid: true, url: parsed.toString().replace(/\/+$/, '') };
  } catch {
    return { valid: false, error: `${fieldLabel} deve ser uma URL HTTPS válida.` };
  }
}

export function validateLicenseTunnelConfigPatch(
  current: LicenseTunnelConfig,
  patch: Partial<LicenseTunnelConfig>,
): { valid: true; next: LicenseTunnelConfig } | { valid: false; error: string } {
  const hostMode: LicenseNodeHostMode =
    patch.hostMode === 'company_machine' ||
    patch.hostMode === 'dedicated_server' ||
    patch.hostMode === 'instabox_ondemand'
      ? patch.hostMode
      : current.hostMode;

  const tunnelAuthMode: CloudflareTunnelAuthMode =
    patch.tunnelAuthMode === 'token' ||
    patch.tunnelAuthMode === 'named_credentials' ||
    patch.tunnelAuthMode === 'quick_trycloudflare'
      ? patch.tunnelAuthMode
      : current.tunnelAuthMode;

  const subCheck = validateTunnelSubdomain(
    patch.subdomain !== undefined ? String(patch.subdomain) : current.subdomain,
  );
  if (!subCheck.valid) return subCheck;

  const tunnelNameCheck = validateTunnelName(
    patch.tunnelName !== undefined ? String(patch.tunnelName) : current.tunnelName,
  );
  if (!tunnelNameCheck.valid) return tunnelNameCheck;

  const portCheck = validateLicenseNodePort(
    patch.localPort !== undefined ? patch.localPort : current.localPort,
  );
  if (!portCheck.valid) return portCheck;

  const repoCheck = validateSafeHttpsUrl(
    patch.repoUrl !== undefined ? String(patch.repoUrl) : current.repoUrl,
    'URL do repositório',
  );
  if (!repoCheck.valid) return repoCheck;

  const syncUrlCheck = validateSafeHttpsUrl(
    patch.syncSuperAdminUrl !== undefined
      ? String(patch.syncSuperAdminUrl)
      : current.syncSuperAdminUrl,
    'URL do Super Admin principal',
  );
  if (!syncUrlCheck.valid) return syncUrlCheck;

  const allowedProviders = new Set([
    'company_machine',
    'cloudflare_workers',
    'vercel',
    'netlify',
    'fly_io',
    'cloud_run',
    'oracle_cloud',
    'aws_lambda',
    'instabox',
  ]);
  const deployProvider =
    typeof patch.deployProvider === 'string' && allowedProviders.has(patch.deployProvider)
      ? patch.deployProvider
      : allowedProviders.has(current.deployProvider)
        ? current.deployProvider
        : 'company_machine';

  const next: LicenseTunnelConfig = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : current.enabled,
    hostMode,
    deployProvider,
    subdomain: subCheck.hostname,
    tunnelAuthMode,
    tunnelName: tunnelNameCheck.tunnelName,
    localPort: portCheck.port,
    licenseOnlyMode:
      patch.licenseOnlyMode !== undefined ? Boolean(patch.licenseOnlyMode) : current.licenseOnlyMode,
    requireNodeToken:
      patch.requireNodeToken !== undefined
        ? Boolean(patch.requireNodeToken)
        : current.requireNodeToken,
    autoStopAfterValidation:
      patch.autoStopAfterValidation !== undefined
        ? Boolean(patch.autoStopAfterValidation)
        : current.autoStopAfterValidation,
    repoUrl: repoCheck.url,
    syncSuperAdminUrl: syncUrlCheck.url,
    activeMachineId:
      patch.activeMachineId !== undefined
        ? typeof patch.activeMachineId === 'string' && patch.activeMachineId.trim()
          ? patch.activeMachineId.trim().slice(0, 80)
          : null
        : current.activeMachineId,
    updatedAt: new Date().toISOString(),
  };

  if (next.enabled && next.tunnelAuthMode !== 'quick_trycloudflare' && !next.subdomain) {
    return {
      valid: false,
      error: 'Informe o subdomínio Cloudflare (ex: licencas.suaempresa.com.br) para ativar o túnel.',
    };
  }

  return { valid: true, next };
}

export function buildPublicLicenseUrls(subdomain: string): {
  validateUrl: string;
  healthUrl: string;
} {
  const check = validateTunnelSubdomain(subdomain);
  if (!check.valid || !check.hostname) {
    return { validateUrl: '', healthUrl: '' };
  }
  return {
    validateUrl: `https://${check.hostname}/api/licenses/validate`,
    healthUrl: `https://${check.hostname}/api/license-node/health`,
  };
}

/**
 * Determines which HTTP routes are permitted when the server boots in
 * LICENSE_ONLY_MODE=true (dedicated company machine / Cloudflare Tunnel node).
 * Everything else (WhatsApp, CRM, Admin UI, AI) is blocked with HTTP 403.
 */
export function isRouteAllowedInLicenseOnlyMode(method: string, pathname: string): boolean {
  const m = method.trim().toUpperCase();
  const cleanPath = pathname.split('?')[0].replace(/\/+$/, '') || '/';

  if (m === 'OPTIONS') return true;
  if (m === 'GET' && (cleanPath === '/api/license-node/health' || cleanPath === '/healthz')) {
    return true;
  }
  if (m === 'POST' && cleanPath === '/api/licenses/validate') {
    return true;
  }
  if (m === 'GET' && cleanPath === '/api/licenses/audit-summary') {
    return true;
  }
  if (m === 'POST' && cleanPath === '/api/license-node/heartbeat') {
    return true;
  }
  return false;
}

export function validateNewCompanyMachineInput(raw: {
  label?: unknown;
  hostname?: unknown;
  os?: unknown;
  role?: unknown;
  localPort?: unknown;
  notes?: unknown;
}):
  | {
      valid: true;
      data: {
        label: string;
        hostname: string;
        os: CompanyMachineOs;
        role: 'primary' | 'backup' | 'ondemand';
        localPort: number;
        notes: string;
      };
    }
  | { valid: false; error: string } {
  const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 60) : '';
  if (label.length < 2) {
    return { valid: false, error: 'Informe um nome para a máquina (ex: PC-Escritório-01).' };
  }
  const hostname =
    typeof raw.hostname === 'string' && raw.hostname.trim()
      ? raw.hostname.trim().slice(0, 80)
      : label.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'maquina-local';

  const os: CompanyMachineOs =
    raw.os === 'windows' || raw.os === 'linux' || raw.os === 'macos' || raw.os === 'docker'
      ? raw.os
      : 'windows';
  const role: 'primary' | 'backup' | 'ondemand' =
    raw.role === 'primary' || raw.role === 'backup' || raw.role === 'ondemand'
      ? raw.role
      : 'backup';

  const portCheck = validateLicenseNodePort(raw.localPort ?? DEFAULT_LICENSE_TUNNEL_PORT);
  if (!portCheck.valid) return portCheck;

  const notes = typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 200) : '';

  return {
    valid: true,
    data: { label, hostname, os, role, localPort: portCheck.port, notes },
  };
}

/**
 * Generates safe, ready-to-run startup scripts / YAML for any company machine or server.
 * Secrets (CLOUDFLARE_TUNNEL_TOKEN, LICENSE_NODE_TOKEN) are NEVER embedded in plaintext;
 * scripts read them from environment variables at runtime.
 */
export function buildLicenseNodeScript(
  config: LicenseTunnelConfig,
  target: LicenseNodeScriptTarget,
): { filename: string; contentType: string; content: string } {
  const safeSubdomain =
    validateTunnelSubdomain(config.subdomain).valid && config.subdomain
      ? config.subdomain
      : 'licencas.seudominio.com.br';
  const safeTunnelName =
    validateTunnelName(config.tunnelName).valid ? config.tunnelName : 'zap-licencas';
  const safePort =
    validateLicenseNodePort(config.localPort).valid
      ? config.localPort
      : DEFAULT_LICENSE_TUNNEL_PORT;
  const strictModeStr = config.licenseOnlyMode ? 'true' : 'false';
  const requireTokenStr = config.requireNodeToken ? 'true' : 'false';
  const repoLine = config.repoUrl ? `# Repositorio configurado: ${config.repoUrl}` : '# Execute este script na raiz do projeto';

  if (target === 'cloudflared_yml') {
    const content = [
      `# Cloudflare Tunnel — Nó Exclusivo de Apuração de Licenças`,
      `# Subdomínio configurado: https://${safeSubdomain}`,
      `# Rota permitida: apenas servidor local na porta ${safePort} em modo LICENSE_ONLY_MODE=${strictModeStr}`,
      `tunnel: ${safeTunnelName}`,
      `credentials-file: /etc/cloudflared/${safeTunnelName}.json`,
      ``,
      `ingress:`,
      `  - hostname: ${safeSubdomain}`,
      `    path: ^/api/(licenses/validate|licenses/audit-summary|license-node/health)$`,
      `    service: http://127.0.0.1:${safePort}`,
      `    originRequest:`,
      `      noTLSVerify: false`,
      `      connectTimeout: 10s`,
      `  - hostname: ${safeSubdomain}`,
      `    service: http_status:403`,
      `  - service: http_status:404`,
      ``,
    ].join('\n');

    return {
      filename: `cloudflared-${safeTunnelName}.yml`,
      contentType: 'text/yaml; charset=utf-8',
      content,
    };
  }

  if (target === 'docker_compose') {
    const tunnelCommand =
      config.tunnelAuthMode === 'quick_trycloudflare'
        ? `tunnel --no-autoupdate --url http://license-node:${safePort}`
        : `tunnel --no-autoupdate run --token $${'{CLOUDFLARE_TUNNEL_TOKEN}'}`;

    const content = [
      `# Docker Compose — Servidor Exclusivo de Licenças + Cloudflare Tunnel`,
      `# Subdomínio: https://${safeSubdomain}`,
      `# Antes de subir, exporte CLOUDFLARE_TUNNEL_TOKEN (e LICENSE_NODE_TOKEN se ativado):`,
      `#   export CLOUDFLARE_TUNNEL_TOKEN="seu_token_cloudflare_aqui"`,
      `#   docker compose -f docker-compose.license-node.yml up -d`,
      `services:`,
      `  license-node:`,
      `    image: node:20-alpine`,
      `    working_dir: /app`,
      `    volumes:`,
      `      - ./:/app`,
      `    command: sh -c "npm ci --omit=dev && npx tsx src/index.ts"`,
      `    restart: unless-stopped`,
      `    environment:`,
      `      NODE_ENV: production`,
      `      PORT: "${safePort}"`,
      `      LICENSE_ONLY_MODE: "${strictModeStr}"`,
      `      LICENSE_NODE_REQUIRE_TOKEN: "${requireTokenStr}"`,
      `      LICENSE_NODE_TOKEN: "\${LICENSE_NODE_TOKEN:-}"`,
      `      LICENSE_TUNNEL_SUBDOMAIN: "${safeSubdomain}"`,
      `    expose:`,
      `      - "${safePort}"`,
      ``,
      `  cloudflared:`,
      `    image: cloudflare/cloudflared:latest`,
      `    restart: unless-stopped`,
      `    depends_on:`,
      `      - license-node`,
      `    command: ${tunnelCommand}`,
      `    environment:`,
      `      TUNNEL_TOKEN: "\${CLOUDFLARE_TUNNEL_TOKEN:-}"`,
      ``,
    ].join('\n');

    return {
      filename: 'docker-compose.license-node.yml',
      contentType: 'text/yaml; charset=utf-8',
      content,
    };
  }

  if (target === 'windows_ps1') {
    const tunnelStartBlock =
      config.tunnelAuthMode === 'quick_trycloudflare'
        ? `cloudflared tunnel --url "http://127.0.0.1:${safePort}"`
        : config.tunnelAuthMode === 'named_credentials'
          ? [
              `cloudflared tunnel route dns "${safeTunnelName}" "${safeSubdomain}"`,
              `cloudflared tunnel --config "./cloudflared-${safeTunnelName}.yml" run "${safeTunnelName}"`,
            ].join('\n')
          : [
              `if (-not $env:CLOUDFLARE_TUNNEL_TOKEN) {`,
              `  Write-Error "Defina $env:CLOUDFLARE_TUNNEL_TOKEN antes de iniciar (Cloudflare Zero Trust -> Tunnels)."`,
              `  exit 1`,
              `}`,
              `cloudflared tunnel --no-autoupdate run --token $env:CLOUDFLARE_TUNNEL_TOKEN`,
            ].join('\n');

    const content = [
      `# ==============================================================================`,
      `# ZapSaaSPro — Inicializador Windows (Qualquer Maquina da Empresa)`,
      `# Modo Exclusivo de Apuracao de Licencas + Cloudflare Tunnel`,
      `# Subdominio: https://${safeSubdomain}`,
      repoLine,
      `# ==============================================================================`,
      `$ErrorActionPreference = "Stop"`,
      ``,
      `$env:NODE_ENV = "production"`,
      `$env:PORT = "${safePort}"`,
      `$env:LICENSE_ONLY_MODE = "${strictModeStr}"`,
      `$env:LICENSE_NODE_REQUIRE_TOKEN = "${requireTokenStr}"`,
      `$env:LICENSE_TUNNEL_SUBDOMAIN = "${safeSubdomain}"`,
      ``,
      `Write-Host "[1/3] Verificando Node.js e cloudflared..." -ForegroundColor Cyan`,
      `if (-not (Get-Command node -ErrorAction SilentlyContinue)) {`,
      `  Write-Error "Node.js 20+ nao encontrado. Instale em https://nodejs.org"`,
      `  exit 1`,
      `}`,
      `if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {`,
      `  Write-Host "Instalando cloudflared via winget..." -ForegroundColor Yellow`,
      `  winget install --id Cloudflare.cloudflared --accept-package-agreements --accept-source-agreements`,
      `}`,
      ``,
      `if (-not (Test-Path "node_modules")) {`,
      `  Write-Host "[2/3] Instalando dependencias do projeto..." -ForegroundColor Cyan`,
      `  npm install`,
      `}`,
      ``,
      `Write-Host "[3/3] Iniciando Servidor Exclusivo de Licencas na porta ${safePort}..." -ForegroundColor Green`,
      `$serverProc = Start-Process -FilePath "npx.cmd" -ArgumentList "tsx", "src/index.ts" -PassThru -NoNewWindow`,
      ``,
      `try {`,
      `  Start-Sleep -Seconds 3`,
      `  Write-Host "Conectando Cloudflare Tunnel em https://${safeSubdomain} ..." -ForegroundColor Green`,
      `  ${tunnelStartBlock.replace(/\n/g, '\n  ')}`,
      `} finally {`,
      `  Write-Host "Encerrando servidor local de licencas..." -ForegroundColor Yellow`,
      `  if ($serverProc -and -not $serverProc.HasExited) {`,
      `    Stop-Process -Id $serverProc.Id -Force`,
      `  }`,
      `}`,
      ``,
    ].join('\n');

    return {
      filename: 'iniciar-licencas-tunnel.ps1',
      contentType: 'text/plain; charset=utf-8',
      content,
    };
  }

  // Default: linux_sh (Linux / macOS / VPS / Instabox)
  const shTunnelBlock =
    config.tunnelAuthMode === 'quick_trycloudflare'
      ? `cloudflared tunnel --url "http://127.0.0.1:${safePort}"`
      : config.tunnelAuthMode === 'named_credentials'
        ? [
            `cloudflared tunnel route dns "${safeTunnelName}" "${safeSubdomain}" || true`,
            `cloudflared tunnel --config "./cloudflared-${safeTunnelName}.yml" run "${safeTunnelName}"`,
          ].join('\n')
        : [
            `if [ -z "\${CLOUDFLARE_TUNNEL_TOKEN:-}" ]; then`,
            `  echo "ERRO: exporte CLOUDFLARE_TUNNEL_TOKEN antes de rodar este script." >&2`,
            `  exit 1`,
            `fi`,
            `cloudflared tunnel --no-autoupdate run --token "$CLOUDFLARE_TUNNEL_TOKEN"`,
          ].join('\n');

  const content = [
    `#!/usr/bin/env bash`,
    `# ==============================================================================`,
    `# ZapSaaSPro — Inicializador Linux / macOS / Servidor`,
    `# Modo Exclusivo de Apuracao de Licencas + Cloudflare Tunnel`,
    `# Subdominio: https://${safeSubdomain}`,
    repoLine,
    `# ==============================================================================`,
    `set -euo pipefail`,
    ``,
    `export NODE_ENV="production"`,
    `export PORT="${safePort}"`,
    `export LICENSE_ONLY_MODE="${strictModeStr}"`,
    `export LICENSE_NODE_REQUIRE_TOKEN="${requireTokenStr}"`,
    `export LICENSE_TUNNEL_SUBDOMAIN="${safeSubdomain}"`,
    ``,
    `if ! command -v node >/dev/null 2>&1; then`,
    `  echo "ERRO: Node.js 20+ nao encontrado." >&2`,
    `  exit 1`,
    `fi`,
    `if ! command -v cloudflared >/dev/null 2>&1; then`,
    `  echo "ERRO: cloudflared nao encontrado. Instale em https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/" >&2`,
    `  exit 1`,
    `fi`,
    ``,
    `if [ ! -d "node_modules" ]; then`,
    `  npm install`,
    `fi`,
    ``,
    `echo "[1/2] Subindo servidor exclusivo de licencas em http://127.0.0.1:${safePort}..."`,
    `npx tsx src/index.ts &`,
    `SERVER_PID=$!`,
    ``,
    `cleanup() {`,
    `  echo "Encerrando servidor local de licencas (PID $SERVER_PID)..."`,
    `  kill "$SERVER_PID" 2>/dev/null || true`,
    `}`,
    `trap cleanup EXIT INT TERM`,
    ``,
    `sleep 3`,
    `echo "[2/2] Abrindo Cloudflare Tunnel em https://${safeSubdomain}..."`,
    shTunnelBlock,
    ``,
  ].join('\n');

  return {
    filename: 'iniciar-licencas-tunnel.sh',
    contentType: 'text/x-shellscript; charset=utf-8',
    content,
  };
}
