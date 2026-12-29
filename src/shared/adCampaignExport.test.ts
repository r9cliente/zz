import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdCampaignJsonBundle,
  buildDefaultAdCampaignDraft,
  buildGoogleAdsApiPayload,
  buildGoogleAdsCustomerMatchCsv,
  buildGoogleAdsEditorCsv,
  buildMetaAdsApiPayload,
  buildMetaAdsCampaignCsv,
  buildMetaAdsCustomerCsv,
  buildSafeFinalUrlWithUtm,
  buildTrafficManagerBrief,
  estimateAdCampaignMetrics,
  normalizePhoneE164Digits,
  sanitizeAdCampaignDraft,
  splitFirstLastName,
  validateAdCampaignReadiness,
} from './adCampaignExport.js';
import type { AudienceMemberSnapshot, IntentAudienceMetrics } from './intentAudiences.js';

const SAMPLE_MEMBERS: AudienceMemberSnapshot[] = [
  {
    compositeKey: 't1:l1',
    tenantId: 't1',
    tenantName: 'Projeto Alpha',
    nicheName: 'Clínica',
    leadId: 'l1',
    leadName: '=Maria Silva',
    phone: '(11) 98765-4321',
    stage: 'proposta',
    score: 88,
    temperature: 'quente',
    dealValueBRL: 3500,
    matchedIntents: ['pix_imediato'],
  },
];

const SAMPLE_METRICS: IntentAudienceMetrics = {
  leadCount: 1,
  distinctTenantsCount: 1,
  hotCount: 1,
  warmCount: 0,
  coldCount: 0,
  totalValueBRL: 3500,
  avgScore: 88,
  waitingCount: 0,
};

test('normalizePhoneE164Digits and splitFirstLastName normalize Brazilian lead data', () => {
  assert.equal(normalizePhoneE164Digits('(11) 98765-4321'), '+5511987654321');
  assert.equal(normalizePhoneE164Digits('5511987654321'), '+5511987654321');
  assert.deepEqual(splitFirstLastName('Ana Paula Souza'), {
    firstName: 'Ana',
    lastName: 'Paula Souza',
  });
});

test('buildSafeFinalUrlWithUtm rejects unsafe protocols and supports custom UTMs', () => {
  assert.equal(
    buildSafeFinalUrlWithUtm({
      baseUrl: 'javascript:alert(1)',
      platform: 'meta_ads',
      campaignName: 'Teste',
      projectName: 'Alpha',
    }),
    '',
  );

  const metaUrl = buildSafeFinalUrlWithUtm({
    baseUrl: 'https://exemplo.com.br/oferta',
    platform: 'meta_ads',
    campaignName: 'Lançamento Clínica VIP',
    projectName: 'Projeto Alpha',
    customUtm: {
      utmMedium: 'stories_reels',
      utmTerm: 'estetica_sp',
    },
  });
  assert.ok(metaUrl.includes('utm_source=meta_ads'));
  assert.ok(metaUrl.includes('utm_medium=stories_reels'));
  assert.ok(metaUrl.includes('utm_campaign=lancamento_clinica_vip'));
  assert.ok(metaUrl.includes('utm_content=projeto_alpha'));
  assert.ok(metaUrl.includes('utm_term=estetica_sp'));
});

test('Meta Ads and Google Ads CSV exports include A/B variants, negatives, sitelinks and protect formulas', () => {
  const draft = buildDefaultAdCampaignDraft({
    audience: {
      audienceId: 'aud-1',
      name: 'Quentes Clínica',
      targetNicheName: 'Clínica Estética Premium',
      targetNicheSlug: 'clinica-estetica-premium',
      recommendedOffer: 'Avaliação gratuita + condição especial para fechamento imediato via PIX nesta semana',
      members: SAMPLE_MEMBERS,
      metrics: SAMPLE_METRICS,
    },
    projectName: 'Projeto Alpha',
    landingUrl: 'https://projetoalpha.com.br',
  });

  draft.creativeVariants = [
    {
      id: 'var-a',
      label: 'Variação A · Direta',
      primaryText: 'Texto principal A',
      headline: 'Clínica Alpha VIP',
      headline2: 'Agende no WhatsApp',
      description: 'Avaliação gratuita esta semana.',
      callToAction: 'WHATSAPP_MESSAGE',
    },
    {
      id: 'var-b',
      label: 'Variação B · Urgência',
      primaryText: '=Texto malicioso B',
      headline: 'Últimas Vagas da Semana',
      headline2: 'Atendimento Rápido',
      description: 'Condição especial via PIX.',
      callToAction: 'GET_QUOTE',
    },
  ];
  draft.negativeKeywords = ['emprego', 'vaga'];
  draft.sitelinks = [
    {
      id: 'sl-1',
      text: 'Depoimentos Reais',
      description: 'Veja resultados de clientes',
      url: 'https://projetoalpha.com.br/depoimentos',
    },
  ];

  const metaCustCsv = buildMetaAdsCustomerCsv(SAMPLE_MEMBERS);
  assert.ok(metaCustCsv.startsWith('\uFEFFphone,fn,ln,country,value'));
  assert.ok(metaCustCsv.includes('+5511987654321'));
  assert.ok(metaCustCsv.includes("'=Maria"));

  const metaCampCsv = buildMetaAdsCampaignCsv(draft);
  const metaLines = metaCampCsv.split('\n');
  assert.equal(metaLines.length, 3); // header + 2 A/B variants
  assert.ok(metaCampCsv.includes('PAUSED'));
  assert.ok(metaCampCsv.includes("'=Texto malicioso B"));
  assert.ok(metaCampCsv.includes('Age Min,Age Max'));

  const gCustCsv = buildGoogleAdsCustomerMatchCsv(SAMPLE_MEMBERS);
  assert.ok(gCustCsv.startsWith('\uFEFFPhone,First Name,Last Name,Country,Value'));
  assert.ok(gCustCsv.includes("'=Maria"));

  const gEditorCsv = buildGoogleAdsEditorCsv(draft);
  assert.ok(gEditorCsv.includes('Responsive search ad'));
  assert.ok(gEditorCsv.includes('Campaign Negative Phrase'));
  assert.ok(gEditorCsv.includes('Depoimentos Reais'));
  assert.ok(gEditorCsv.includes('utm_source=google_ads'));
  assert.ok(gEditorCsv.includes('Phrase'));

  assert.equal(buildMetaAdsApiPayload(draft).status, 'PAUSED');
  const gPayload = buildGoogleAdsApiPayload(draft) as {
    operations: Array<{ create: { status: string; dailyBudgetMicros: number } }>;
  };
  assert.equal(gPayload.operations[0].create.status, 'PAUSED');
  assert.equal(gPayload.operations[0].create.dailyBudgetMicros, 50_000_000);
});

test('validateAdCampaignReadiness, estimateAdCampaignMetrics, sanitizeAdCampaignDraft and bundles work', () => {
  const sanitized = sanitizeAdCampaignDraft({
    projectName: 'Solar Prime',
    campaignName: 'Campanha Solar SP',
    landingUrl: 'javascript:evil()',
    dailyBudgetBRL: 120,
    objective: 'mensagens_whatsapp',
    targeting: { ageMin: 12, ageMax: 99, gender: 'all' },
    sitelinks: [{ id: 's1', text: 'Malicioso', url: 'javascript:alert(1)' }],
  });
  assert.ok(sanitized);
  assert.equal(sanitized.landingUrl, 'https://seudominio.com.br');
  assert.equal(sanitized.targeting?.ageMin, 18);
  assert.equal(sanitized.targeting?.ageMax, 65);
  assert.equal(sanitized.sitelinks?.length, 0);

  const reportIncomplete = validateAdCampaignReadiness(sanitized, 12);
  assert.equal(reportIncomplete.checks.find((c) => c.id === 'landing_url')?.level, 'warn');

  const readyDraft = {
    ...sanitized,
    landingUrl: 'https://solarprime.com.br/orcamento',
    keywords: ['energia solar', 'placa solar', 'orçamento solar'],
    negativeKeywords: ['emprego'],
    creativeVariants: [
      {
        id: 'a',
        label: 'A',
        primaryText: 'Economize até 90%',
        headline: 'Energia Solar Residencial',
        headline2: 'Orçamento no WhatsApp',
        description: 'Instalação rápida com garantia.',
        callToAction: 'WHATSAPP_MESSAGE',
      },
      {
        id: 'b',
        label: 'B',
        primaryText: 'Zero susto na conta de luz',
        headline: 'Reduza Sua Conta de Luz',
        headline2: 'Simulação Gratuita',
        description: 'Parcelamento facilitado.',
        callToAction: 'GET_QUOTE',
      },
    ],
  };
  const readyReport = validateAdCampaignReadiness(readyDraft, 150);
  assert.equal(readyReport.status, 'pronta');
  assert.equal(readyReport.score, 100);

  const est = estimateAdCampaignMetrics(readyDraft, 150);
  assert.equal(est.monthlyBudgetBRL, 3600);
  assert.ok(est.leadsHigh > est.leadsLow);
  assert.ok(est.impressionsHigh > est.impressionsLow);

  const jsonBundle = buildAdCampaignJsonBundle(readyDraft, SAMPLE_MEMBERS, SAMPLE_METRICS);
  const parsed = JSON.parse(jsonBundle) as { safetyStatus: string; audienceContacts: Array<{ phone: string }> };
  assert.equal(parsed.safetyStatus, 'PAUSED');
  assert.equal(parsed.audienceContacts[0].phone, '+5511987654321');

  const brief = buildTrafficManagerBrief(readyDraft, SAMPLE_METRICS);
  assert.ok(brief.includes('BRIEFING DE CAMPANHA'));
  assert.ok(brief.includes('Solar Prime'));
});
