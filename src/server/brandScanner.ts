import dns from 'node:dns/promises';
import { isPrivateOrReservedIp } from '../shared/webhooks.js';
import {
  collectCrawlTargetsFromProfile,
  extractStructuredSignalsFromHtml,
  synthesizeTenantOperationalDossier,
  validatePublicCrawlUrl,
  type KnowledgeSourceType,
  type ScannedKnowledgeSource,
  type TenantCompanyProfile,
  type TenantKnowledgeBase,
} from '../shared/tenantKnowledge.js';

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 6000;
const MAX_BODY_BYTES = 350 * 1024;
const SCAN_USER_AGENT =
  'Mozilla/5.0 (compatible; ZapSaaSPro-BrandScanner/1.0; +https://zapsaaspro.app/bot)';

const SOCIAL_TYPES = new Set<KnowledgeSourceType>([
  'instagram',
  'facebook',
  'linkedin',
  'tiktok',
  'youtube',
  'x',
]);

async function assertHostnameResolvesPublic(hostname: string): Promise<void> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleanHost) || cleanHost.includes(':')) {
    if (isPrivateOrReservedIp(cleanHost)) {
      throw new Error(`Endereço IP privado bloqueado (${cleanHost}).`);
    }
    return;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(cleanHost, { all: true });
  } catch {
    throw new Error(`Não foi possível resolver o domínio "${cleanHost}".`);
  }

  if (!records.length) {
    throw new Error(`Nenhum endereço IP público encontrado para "${cleanHost}".`);
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error(`Domínio "${cleanHost}" resolveu para endereço privado bloqueado.`);
    }
  }
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return (await response.text()).slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      if (value.byteLength <= remaining) {
        chunks.push(value);
        total += value.byteLength;
      } else {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

async function fetchPublicUrlSafely(
  initialUrl: string,
): Promise<{ finalUrl: string; status: number; contentType: string; bodyText: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const validated = validatePublicCrawlUrl(currentUrl);
    if (!validated.valid) {
      throw new Error(validated.error);
    }
    currentUrl = validated.normalizedUrl;
    const parsed = new URL(currentUrl);
    await assertHostnameResolvesPublic(parsed.hostname);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': SCAN_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.5',
          'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.6',
        },
      });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      throw new Error(
        isAbort
          ? 'Tempo limite excedido (6s) ao acessar a página.'
          : 'Falha de conexão ao acessar o endereço informado.',
      );
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error(`Redirecionamento sem destino (HTTP ${res.status}).`);
      }
      if (hop === MAX_REDIRECTS) {
        throw new Error('Limite máximo de redirecionamentos excedido.');
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    const isTextLike =
      !contentType ||
      contentType.includes('text/html') ||
      contentType.includes('text/plain') ||
      contentType.includes('application/xhtml') ||
      contentType.includes('application/xml') ||
      contentType.includes('rss+xml') ||
      contentType.includes('application/json');

    const bodyText = isTextLike ? await readBoundedText(res, MAX_BODY_BYTES) : '';
    return {
      finalUrl: currentUrl,
      status: res.status,
      contentType,
      bodyText,
    };
  }

  throw new Error('Não foi possível concluir a leitura da URL.');
}

async function scanSingleTarget(
  target: { url: string; sourceType: KnowledgeSourceType; label: string },
  index: number,
): Promise<ScannedKnowledgeSource> {
  const scannedAt = new Date().toISOString();
  const id = `src-${Date.now()}-${index}`;
  const isSocial = SOCIAL_TYPES.has(target.sourceType);

  try {
    const fetched = await fetchPublicUrlSafely(target.url);
    const signals = extractStructuredSignalsFromHtml(fetched.bodyText);

    if (fetched.status >= 200 && fetched.status < 300) {
      const redirectedToLoginWall =
        isSocial &&
        (/\/(accounts\/login|login|authwall|checkpoint|signin)/i.test(fetched.finalUrl) ||
          /^(entrar|log\s?in|sign\s?in|login)\b/i.test(signals.title ?? ''));

      if (redirectedToLoginWall) {
        return {
          id,
          url: target.url,
          sourceType: target.sourceType,
          label: target.label,
          status: 'parcial',
          httpStatus: fetched.status,
          title: `Perfil oficial ${target.label}`,
          description: `Rede social exigiu login na leitura automática; canal oficial indexado na identidade da empresa.`,
          headings: [],
          keywords: [],
          scannedAt,
        };
      }

      const hasUsefulContent = Boolean(
        signals.title || signals.description || signals.headings.length > 0 || signals.excerpt.length >= 40,
      );
      return {
        id,
        url: fetched.finalUrl,
        sourceType: target.sourceType,
        label: target.label,
        status: hasUsefulContent ? 'varrido' : 'parcial',
        httpStatus: fetched.status,
        title: signals.title || (isSocial ? `Perfil ${target.label} verificado` : undefined),
        description:
          signals.description ||
          (isSocial
            ? `Canal oficial em ${target.label} registrado na base de identidade da empresa.`
            : undefined),
        headings: signals.headings,
        excerpt: signals.excerpt || undefined,
        keywords: signals.keywords,
        scannedAt,
      };
    }

    // Social networks frequently return 999/403/429 to automated fetchers while the profile itself is valid
    if (isSocial && (fetched.status === 401 || fetched.status === 403 || fetched.status === 429 || fetched.status === 999)) {
      return {
        id,
        url: fetched.finalUrl,
        sourceType: target.sourceType,
        label: target.label,
        status: 'parcial',
        httpStatus: fetched.status,
        title: signals.title || `Perfil oficial ${target.label}`,
        description:
          signals.description ||
          `Rede social protegida contra leitura direta (HTTP ${fetched.status}); canal oficial indexado para referência da IA.`,
        headings: signals.headings,
        keywords: signals.keywords,
        scannedAt,
      };
    }

    return {
      id,
      url: fetched.finalUrl,
      sourceType: target.sourceType,
      label: target.label,
      status: 'erro',
      httpStatus: fetched.status,
      headings: [],
      keywords: [],
      scannedAt,
      error: `Servidor retornou HTTP ${fetched.status}.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao varrer endereço.';
    if (isSocial) {
      return {
        id,
        url: target.url,
        sourceType: target.sourceType,
        label: target.label,
        status: 'parcial',
        title: `Perfil oficial ${target.label}`,
        description: `Canal oficial registrado (${msg}). A IA considerará este perfil na identidade da marca.`,
        headings: [],
        keywords: [],
        scannedAt,
      };
    }
    return {
      id,
      url: target.url,
      sourceType: target.sourceType,
      label: target.label,
      status: 'erro',
      headings: [],
      keywords: [],
      scannedAt,
      error: msg,
    };
  }
}

export async function scanTenantBrandSources(params: {
  companyName: string;
  nicheName: string;
  profile: TenantCompanyProfile;
}): Promise<TenantKnowledgeBase> {
  const targets = collectCrawlTargetsFromProfile(params.profile);
  const nowIso = new Date().toISOString();

  if (targets.length === 0) {
    const dossier = synthesizeTenantOperationalDossier({
      companyName: params.companyName,
      nicheName: params.nicheName,
      profile: params.profile,
      sources: [],
    });
    return {
      profile: params.profile,
      sources: [],
      operationalBriefing: dossier.operationalBriefing,
      leadHandlingGuidelines: dossier.leadHandlingGuidelines,
      extractedKeywords: dossier.extractedKeywords,
      scanStatus: 'concluido',
      lastScannedAt: nowIso,
      lastScanSummary: 'Dossiê operacional gerado com os dados cadastrais da empresa (nenhuma URL informada para varredura).',
    };
  }

  // Scan up to 4 URLs concurrently for snappy onboarding performance
  const scannedSources: ScannedKnowledgeSource[] = [];
  const batchSize = 4;
  for (let i = 0; i < targets.length; i += batchSize) {
    const slice = targets.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      slice.map((target, offset) => scanSingleTarget(target, i + offset)),
    );
    scannedSources.push(...batchResults);
  }

  const okCount = scannedSources.filter((s) => s.status === 'varrido').length;
  const partialCount = scannedSources.filter((s) => s.status === 'parcial').length;
  const errorCount = scannedSources.filter((s) => s.status === 'erro').length;

  const dossier = synthesizeTenantOperationalDossier({
    companyName: params.companyName,
    nicheName: params.nicheName,
    profile: params.profile,
    sources: scannedSources,
  });

  const scanStatus: TenantKnowledgeBase['scanStatus'] =
    errorCount === 0 && partialCount === 0
      ? 'concluido'
      : okCount > 0 || partialCount > 0
        ? 'parcial'
        : 'parcial';

  const summaryParts: string[] = [];
  if (okCount > 0) summaryParts.push(`${okCount} página(s) varrida(s)`);
  if (partialCount > 0) summaryParts.push(`${partialCount} perfil(is) indexado(s)`);
  if (errorCount > 0) summaryParts.push(`${errorCount} indisponível(is)`);

  return {
    profile: params.profile,
    sources: scannedSources,
    operationalBriefing: dossier.operationalBriefing,
    leadHandlingGuidelines: dossier.leadHandlingGuidelines,
    extractedKeywords: dossier.extractedKeywords,
    scanStatus,
    lastScannedAt: nowIso,
    lastScanSummary: `Varredura concluída: ${summaryParts.join(' · ')}. Inteligência operacional atualizada.`,
  };
}
