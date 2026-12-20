import test from 'node:test';
import assert from 'node:assert/strict';
import type { SiteVisitorRecord } from './siteAnalytics';
import {
  MAX_BULK_VISITOR_IDS,
  computeSiteConversionQuickMetrics,
  exportSiteVisitorsToCsv,
  filterSiteVisitors,
  normalizeSeoPathname,
  resolveRouteSeoMeta,
  validateBulkVisitorDeleteInput,
} from './growthSeoHardening';

function makeVisitor(overrides: Partial<SiteVisitorRecord> = {}): SiteVisitorRecord {
  return {
    visitorId: 'vis_alpha_001',
    firstSeenAt: '2026-12-18T10:00:00.000Z',
    lastSeenAt: '2026-12-19T12:00:00.000Z',
    visitCount: 2,
    totalDurationSec: 180,
    pagesVisited: ['/', '/advogados'],
    lastPagePath: '/advogados',
    referrer: 'Google',
    utmSource: 'google',
    utmMedium: 'cpc',
    utmCampaign: 'nicho_adv',
    location: {
      country: 'BR',
      region: 'SP',
      city: 'São Paulo',
      timezone: 'America/Sao_Paulo',
      language: 'pt-BR',
      ipMasked: '189.45.x.x',
    },
    user: {
      authStatus: 'anonimo',
    },
    system: {
      os: 'Windows 11',
      browser: 'Chrome',
      deviceType: 'desktop',
      platform: 'Win32',
      userAgent: 'Mozilla/5.0',
    },
    hardware: {
      cpuCores: 8,
      deviceMemoryGB: 16,
      screenWidth: 1920,
      screenHeight: 1080,
      viewportWidth: 1440,
      viewportHeight: 900,
      pixelRatio: 1,
      touchPoints: 0,
      gpuRenderer: 'NVIDIA RTX',
      connectionType: '4g',
    },
    cookies: {
      cookiesEnabled: true,
      consentStatus: 'aceito',
      cookieCount: 2,
      cookieNames: ['zsp_vid'],
      firstPartyVisitorCookie: 'zsp_vid_123',
      localStorageKeysCount: 4,
    },
    totalClicks: 5,
    lastButtonClicked: 'Testar grátis',
    ...overrides,
  };
}

test('resolveRouteSeoMeta mantém títulos e descrições dentro da faixa recomendada e canonical correto', () => {
  const paths = [
    '/',
    '/cadastro',
    '/login',
    '/criar-agente',
    '/advogados',
    '/dentistas',
    '/medicos',
    '/contadores',
    '/imobiliarias',
    '/estetica',
    '/consorcio',
    '/nail-design',
    '/barbeiro',
    '/lash',
    '/ecommerce',
  ];

  for (const path of paths) {
    const meta = resolveRouteSeoMeta(path, 'https://zapsaaspro.com.br');
    assert.ok(
      meta.title.length >= 30 && meta.title.length <= 60,
      `Título fora da faixa (30-60) em ${path}: "${meta.title}" (${meta.title.length})`,
    );
    assert.ok(
      meta.description.length >= 120 && meta.description.length <= 160,
      `Descrição fora da faixa (120-160) em ${path}: ${meta.description.length} chars`,
    );
    assert.equal(meta.canonicalUrl, `https://zapsaaspro.com.br${path}`);
  }

  assert.equal(normalizeSeoPathname('/vender/teste?utm=1'), '/criar-agente');
  assert.equal(normalizeSeoPathname('/advogados/'), '/advogados');
  assert.equal(resolveRouteSeoMeta('/admin', 'https://zapsaaspro.com.br').robots, 'noindex, nofollow');
});

test('validateBulkVisitorDeleteInput deduplica IDs válidos e bloqueia entradas inválidas ou excesso', () => {
  const ok = validateBulkVisitorDeleteInput({
    visitorIds: ['vis_001', 'vis_002', 'vis_001'],
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.deepEqual(ok.visitorIds, ['vis_001', 'vis_002']);
  }

  assert.equal(validateBulkVisitorDeleteInput({ visitorIds: [] }).valid, false);
  assert.equal(validateBulkVisitorDeleteInput({ visitorIds: ['../etc/passwd'] }).valid, false);

  const tooMany = Array.from({ length: MAX_BULK_VISITOR_IDS + 1 }, (_, idx) => `vis_${idx + 100}`);
  assert.equal(validateBulkVisitorDeleteInput({ visitorIds: tooMany }).valid, false);
});

test('filterSiteVisitors aplica filtros combinados e ordenação corretamente', () => {
  const list = [
    makeVisitor({
      visitorId: 'vis_1',
      lastSeenAt: '2026-12-19T10:00:00.000Z',
      totalDurationSec: 50,
      totalClicks: 1,
      cookies: { ...makeVisitor().cookies, consentStatus: 'pendente' },
      user: { authStatus: 'anonimo' },
      pagesVisited: ['/'],
    }),
    makeVisitor({
      visitorId: 'vis_2',
      lastSeenAt: '2026-12-19T12:00:00.000Z',
      totalDurationSec: 320,
      totalClicks: 9,
      cookies: { ...makeVisitor().cookies, consentStatus: 'aceito' },
      user: { authStatus: 'logado', email: 'cliente@empresa.com.br', displayName: 'Ana' },
      pagesVisited: ['/ecommerce'],
      utmSource: 'instagram',
    }),
    makeVisitor({
      visitorId: 'vis_3',
      lastSeenAt: '2026-12-19T11:00:00.000Z',
      totalDurationSec: 210,
      totalClicks: 14,
      cookies: { ...makeVisitor().cookies, consentStatus: 'essenciais' },
      user: { authStatus: 'logado', email: 'gestor@loja.com.br', displayName: 'Bruno' },
      pagesVisited: ['/advogados'],
    }),
  ];

  assert.deepEqual(
    filterSiteVisitors(list, { consentStatus: 'aceito' }).map((v) => v.visitorId),
    ['vis_2'],
  );
  assert.deepEqual(
    filterSiteVisitors(list, { authStatus: 'logado', sortBy: 'cliques' }).map((v) => v.visitorId),
    ['vis_3', 'vis_2'],
  );
  assert.deepEqual(
    filterSiteVisitors(list, { search: 'instagram' }).map((v) => v.visitorId),
    ['vis_2'],
  );
  assert.deepEqual(
    filterSiteVisitors(list, { sortBy: 'tempo' }).map((v) => v.visitorId),
    ['vis_2', 'vis_3', 'vis_1'],
  );
});

test('computeSiteConversionQuickMetrics e exportSiteVisitorsToCsv protegem contra fórmulas', () => {
  const empty = computeSiteConversionQuickMetrics([]);
  assert.equal(empty.totalVisitors, 0);
  assert.equal(empty.consentAcceptRatePct, 0);

  const v1 = makeVisitor({
    user: { authStatus: 'logado', displayName: '=CMD|calc!A0', email: '+teste@x.com' },
    lastButtonClicked: '@HYPERLINK("https://evil.test")',
    cookies: { ...makeVisitor().cookies, consentStatus: 'aceito' },
    visitCount: 3,
    totalDurationSec: 100,
    totalClicks: 4,
  });
  const v2 = makeVisitor({
    visitorId: 'vis_beta_002',
    user: { authStatus: 'anonimo' },
    cookies: { ...makeVisitor().cookies, consentStatus: 'essenciais' },
    visitCount: 1,
    totalDurationSec: 200,
    totalClicks: 6,
  });

  const metrics = computeSiteConversionQuickMetrics([v1, v2]);
  assert.equal(metrics.totalVisitors, 2);
  assert.equal(metrics.consentAcceptRatePct, 50);
  assert.equal(metrics.authenticatedRatePct, 50);
  assert.equal(metrics.returningRatePct, 50);
  assert.equal(metrics.avgDurationSec, 150);
  assert.equal(metrics.totalClicks, 10);

  const csv = exportSiteVisitorsToCsv([v1, v2]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=CMD|calc!A0"));
  assert.ok(csv.includes("'+teste@x.com"));
  assert.ok(csv.includes("'@HYPERLINK"));
});
