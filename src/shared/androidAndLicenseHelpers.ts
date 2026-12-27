import type { LicenseValidationResult } from './tenants.js';

export type LicenseVisualTone = 'healthy' | 'grace' | 'blocked';

export function getLicenseVisualTone(
  validation: Pick<LicenseValidationResult, 'allowed' | 'effectiveStatus'> | null | undefined,
): LicenseVisualTone {
  if (!validation) return 'healthy';
  if (!validation.allowed) return 'blocked';
  if (validation.effectiveStatus === 'carencia') return 'grace';
  return 'healthy';
}

export function computeGraceBlockDeadlineIso(
  expiresAt?: string,
  graceHours?: number,
): string | null {
  if (!expiresAt) return null;
  const expiryMs = Date.parse(expiresAt);
  if (!Number.isFinite(expiryMs)) return null;
  const safeGraceHours =
    typeof graceHours === 'number' && Number.isFinite(graceHours) && graceHours > 0
      ? graceHours
      : 0;
  return new Date(expiryMs + safeGraceHours * 3600 * 1000).toISOString();
}

export interface LicenseCountdownBadge {
  tone: LicenseVisualTone;
  statusLabel: string;
  countdownShort: string;
  countdownLong: string;
  compactBadge: string;
  hoursRemaining: number | null;
  progressPercent: number;
  needsPulse: boolean;
}

export function formatLicenseCountdownBadge(input: {
  validation: Pick<LicenseValidationResult, 'allowed' | 'effectiveStatus'> | null | undefined;
  expiresAt?: string;
  graceHours?: number;
  nowMs?: number;
}): LicenseCountdownBadge {
  const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
  const tone = getLicenseVisualTone(input.validation);
  const status = input.validation?.effectiveStatus ?? 'ativa';
  const expiryMs = input.expiresAt ? Date.parse(input.expiresAt) : NaN;
  const safeGraceHours =
    typeof input.graceHours === 'number' && Number.isFinite(input.graceHours) && input.graceHours > 0
      ? input.graceHours
      : 72;

  if (tone === 'blocked') {
    const label = status === 'suspensa' ? 'Suspensa' : 'Expirada';
    return {
      tone,
      statusLabel: label,
      countdownShort: '0h',
      countdownLong: status === 'suspensa' ? 'Acesso suspenso' : 'Prazo encerrado',
      compactBadge: label,
      hoursRemaining: 0,
      progressPercent: 0,
      needsPulse: false,
    };
  }

  if (tone === 'grace') {
    const deadlineMs = Number.isFinite(expiryMs)
      ? expiryMs + safeGraceHours * 3600 * 1000
      : NaN;
    const msLeft = Number.isFinite(deadlineMs) ? Math.max(0, deadlineMs - nowMs) : 0;
    const hoursRemaining = Math.max(1, Math.ceil(msLeft / (3600 * 1000)));
    const totalGraceMs = Math.max(1, safeGraceHours * 3600 * 1000);
    const progressPercent = Number.isFinite(deadlineMs)
      ? Math.max(4, Math.min(100, Math.round((msLeft / totalGraceMs) * 100)))
      : 10;

    return {
      tone,
      statusLabel: 'Carência',
      countdownShort: `${hoursRemaining}h`,
      countdownLong: `${hoursRemaining}h restantes antes do bloqueio`,
      compactBadge: `${hoursRemaining}h`,
      hoursRemaining,
      progressPercent,
      needsPulse: true,
    };
  }

  const label = status === 'trial' ? 'Trial' : 'Ativa';
  if (!Number.isFinite(expiryMs)) {
    return {
      tone,
      statusLabel: label,
      countdownShort: '—',
      countdownLong: 'Licença ativa',
      compactBadge: label,
      hoursRemaining: null,
      progressPercent: 100,
      needsPulse: false,
    };
  }

  const msLeft = Math.max(0, expiryMs - nowMs);
  const hoursRemaining = Math.max(1, Math.ceil(msLeft / (3600 * 1000)));
  const daysRemaining = Math.max(1, Math.ceil(msLeft / (24 * 3600 * 1000)));
  const countdownShort = hoursRemaining < 48 ? `${hoursRemaining}h` : `${daysRemaining}d`;
  const countdownLong =
    hoursRemaining < 48
      ? `${hoursRemaining}h restantes`
      : `${daysRemaining} ${daysRemaining === 1 ? 'dia restante' : 'dias restantes'}`;
  const referenceDays = status === 'trial' ? 14 : 30;
  const progressPercent = Math.max(
    8,
    Math.min(100, Math.round((msLeft / (referenceDays * 24 * 3600 * 1000)) * 100)),
  );

  return {
    tone,
    statusLabel: label,
    countdownShort,
    countdownLong,
    compactBadge: countdownShort,
    hoursRemaining,
    progressPercent,
    needsPulse: hoursRemaining <= 72,
  };
}

export function formatDateTimePtBr(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '—';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(parsed));
}

export function buildWhatsAppShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message.trim())}`;
}

export type ApkReadinessStatus = 'ok' | 'warn' | 'fail';
export type ApkReadinessAction = 'identidade' | 'builds' | 'perfil' | 'distribuicao';

export interface ApkReadinessItem {
  id: 'server_url' | 'package_id' | 'twa_sha256' | 'published_build' | 'license';
  label: string;
  status: ApkReadinessStatus;
  detail: string;
  actionLabel?: string;
  actionTab?: ApkReadinessAction;
}

export interface ApkReadinessReport {
  items: ApkReadinessItem[];
  okCount: number;
  warnCount: number;
  failCount: number;
  totalCount: number;
  readyPercent: number;
  hasHttpsServerUrl: boolean;
  isLocalServerUrl: boolean;
}

const PACKAGE_ID_VALID_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,6}$/;

export function isLocalOrHttpUrl(rawUrl?: string): { isHttps: boolean; isLocal: boolean } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return { isHttps: false, isLocal: true };
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isLocal =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local');
    return {
      isHttps: parsed.protocol === 'https:' && !isLocal,
      isLocal,
    };
  } catch {
    return { isHttps: false, isLocal: true };
  }
}

export function evaluateApkReadiness(input: {
  serverUrl?: string;
  packageId?: string;
  sha256Fingerprints?: readonly string[];
  hasPublishedBuild: boolean;
  hasExternalApkUrl: boolean;
  licenseValidation?: Pick<LicenseValidationResult, 'allowed' | 'effectiveStatus' | 'reason'> | null;
}): ApkReadinessReport {
  const urlCheck = isLocalOrHttpUrl(input.serverUrl);
  const pkgValid = Boolean(input.packageId && PACKAGE_ID_VALID_RE.test(input.packageId.trim()));
  const shaCount = input.sha256Fingerprints?.filter((fp) => Boolean(fp.trim())).length ?? 0;
  const licenseTone = getLicenseVisualTone(input.licenseValidation);

  const items: ApkReadinessItem[] = [
    urlCheck.isHttps
      ? {
          id: 'server_url',
          label: 'URL pública HTTPS',
          status: 'ok',
          detail: 'Endereço pronto para celulares Android externos e PWA.',
        }
      : {
          id: 'server_url',
          label: 'URL pública HTTPS',
          status: 'warn',
          detail: urlCheck.isLocal
            ? `URL atual (${input.serverUrl || 'vazia'}) é local — não abre em celulares fora deste computador.`
            : 'Use HTTPS público para permitir instalação e PWA no Android.',
          actionLabel: 'Ajustar URL',
          actionTab: 'identidade',
        },
    pkgValid
      ? {
          id: 'package_id',
          label: 'Identificador Android (packageId)',
          status: 'ok',
          detail: input.packageId!.trim(),
        }
      : {
          id: 'package_id',
          label: 'Identificador Android (packageId)',
          status: 'fail',
          detail: 'Formato esperado: br.com.empresa.app (mínimo 3 segmentos).',
          actionLabel: 'Corrigir',
          actionTab: 'identidade',
        },
    shaCount > 0
      ? {
          id: 'twa_sha256',
          label: 'TWA tela cheia (SHA-256)',
          status: 'ok',
          detail: `${shaCount} assinatura(s) configurada(s) em assetlinks.json.`,
        }
      : {
          id: 'twa_sha256',
          label: 'TWA tela cheia (SHA-256)',
          status: 'warn',
          detail: 'Opcional: sem SHA-256 o app abre com barra do navegador no topo.',
          actionLabel: 'Configurar',
          actionTab: 'identidade',
        },
    input.hasPublishedBuild && input.hasExternalApkUrl
      ? {
          id: 'published_build',
          label: 'Build publicada com link .apk',
          status: 'ok',
          detail: 'Download direto do arquivo .apk pronto para a equipe.',
        }
      : input.hasPublishedBuild
        ? {
            id: 'published_build',
            label: 'Build publicada (sem link .apk)',
            status: 'warn',
            detail: 'Build publicada; adicione a URL HTTPS do .apk compilado para download direto.',
            actionLabel: 'Ver builds',
            actionTab: 'builds',
          }
        : {
            id: 'published_build',
            label: 'Nenhuma build publicada',
            status: 'warn',
            detail: 'Crie a build inicial v1.0.0 para baixar o kit Gradle/GitHub ou use o QR Code (PWA).',
            actionLabel: 'Criar v1.0.0',
            actionTab: 'builds',
          },
    licenseTone === 'blocked'
      ? {
          id: 'license',
          label: `Licença ${input.licenseValidation?.effectiveStatus ?? 'bloqueada'}`,
          status: 'fail',
          detail: input.licenseValidation?.reason || 'Renove a licença para liberar o uso no app.',
          actionLabel: 'Ver licença',
          actionTab: 'perfil',
        }
      : licenseTone === 'grace'
        ? {
            id: 'license',
            label: 'Licença em carência',
            status: 'warn',
            detail: input.licenseValidation?.reason || 'Licença vencida em período de carência.',
            actionLabel: 'Ver licença',
            actionTab: 'perfil',
          }
        : {
            id: 'license',
            label: 'Licença operacional',
            status: 'ok',
            detail: input.licenseValidation?.reason || 'Workspace liberado para acesso no app.',
          },
  ];

  const okCount = items.filter((item) => item.status === 'ok').length;
  const warnCount = items.filter((item) => item.status === 'warn').length;
  const failCount = items.filter((item) => item.status === 'fail').length;
  const totalCount = items.length;
  const readyPercent = totalCount > 0 ? Math.round((okCount / totalCount) * 100) : 0;

  return {
    items,
    okCount,
    warnCount,
    failCount,
    totalCount,
    readyPercent,
    hasHttpsServerUrl: urlCheck.isHttps,
    isLocalServerUrl: urlCheck.isLocal,
  };
}

export function buildApkCliCommands(input: {
  manifestUrl?: string;
  tenantSlug: string;
  versionName: string;
}): {
  bubblewrapInit: string;
  bubblewrapBuild: string;
  gradleDebug: string;
} {
  const safeManifest = (input.manifestUrl || '').trim() || 'https://SEU-DOMINIO/manifest.webmanifest';
  const safeDir = `apk-${input.tenantSlug.replace(/[^a-z0-9-]+/gi, '-').toLowerCase()}`;
  return {
    bubblewrapInit: `npx @bubblewrap/cli init --manifest="${safeManifest}" --directory="${safeDir}"`,
    bubblewrapBuild: `cd ${safeDir} && npx @bubblewrap/cli build`,
    gradleDebug: `./gradlew assembleRelease # ou assembleDebug (Kit .zip v${input.versionName})`,
  };
}
