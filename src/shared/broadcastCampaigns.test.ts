import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCampaignDeliveryCsv,
  buildCampaignsSummaryCsv,
  buildDuplicateCampaignDraft,
  computeBroadcastSummary,
  computeCampaignDeliveryRate,
  countLeadsByStage,
  createDefaultBroadcastCampaignsForNiche,
  estimateCampaignDurationSec,
  filterAndSortBroadcastCampaigns,
  filterLeadsForCampaign,
  findUnknownCampaignTokens,
  formatCampaignDurationLabel,
  hasUnclosedCampaignBraces,
  isCampaignDueForDispatch,
  renderCampaignMessageForLead,
  validateBroadcastCampaignInput,
} from './broadcastCampaigns.js';
import { getNichePreset } from './niches.js';
import type { Lead } from './consortium.js';

const SAMPLE_LEADS: Lead[] = [
  {
    id: 'l-1',
    name: 'Carlos Eduardo',
    phone: '+55 11 98888-1111',
    category: 'imovel',
    creditAmount: 450000,
    termMonths: 180,
    stage: 'novo',
    aiPaused: false,
    notes: '',
    lastInteraction: 'Hoje, 09:10',
    messages: [],
  },
  {
    id: 'l-2',
    name: 'Mariana Costa',
    phone: '+55 11 98888-2222',
    category: 'auto',
    creditAmount: 95000,
    termMonths: 72,
    stage: 'simulacao',
    aiPaused: true,
    notes: '',
    lastInteraction: 'Hoje, 10:20',
    messages: [],
  },
  {
    id: 'l-3',
    name: 'Roberto Almeida',
    phone: '+55 11 98888-3333',
    category: 'imovel',
    creditAmount: 600000,
    termMonths: 200,
    stage: 'proposta',
    aiPaused: false,
    notes: '',
    lastInteraction: 'Ontem',
    messages: [],
  },
];

test('countLeadsByStage and filterLeadsForCampaign segment leads by funnel stage, category, and AI pause state', () => {
  const counts = countLeadsByStage(SAMPLE_LEADS);
  assert.equal(counts.novo, 1);
  assert.equal(counts.qualificado, 0);
  assert.equal(counts.simulacao, 1);
  assert.equal(counts.proposta, 1);
  assert.equal(counts.fechado, 0);

  const simAndProp = filterLeadsForCampaign(SAMPLE_LEADS, {
    targetStages: ['simulacao', 'proposta'],
  });
  assert.equal(simAndProp.length, 2);

  const onlyActiveAi = filterLeadsForCampaign(SAMPLE_LEADS, {
    targetStages: ['simulacao', 'proposta'],
    onlyActiveAiLeads: true,
  });
  assert.equal(onlyActiveAi.length, 1);
  assert.equal(onlyActiveAi[0].id, 'l-3');

  const onlyImovel = filterLeadsForCampaign(SAMPLE_LEADS, {
    targetStages: ['novo', 'simulacao', 'proposta'],
    targetCategories: ['imovel'],
  });
  assert.equal(onlyImovel.length, 2);
});

test('renderCampaignMessageForLead interpolates lead name, stage label, category label, and BRL value cleanly', () => {
  const niche = getNichePreset('consorcio');
  const rendered = renderCampaignMessageForLead(
    'Olá {{primeiro_nome}} ({{nome}}), sua etapa é {{estagio}} para {{categoria}} de {{valor}} em {{prazo}}x na {{empresa}}. Token {{desconhecido}}.',
    SAMPLE_LEADS[2],
    { companyName: 'Prime Consórcios', niche },
  );

  assert.match(rendered, /Olá Roberto \(Roberto Almeida\)/);
  assert.match(rendered, /Proposta/);
  assert.match(rendered, /Imóvel/);
  assert.match(rendered, /600\.000/);
  assert.match(rendered, /200x na Prime Consórcios/);
  assert.match(rendered, /\{\{desconhecido\}\}/);
});

test('validateBroadcastCampaignInput enforces required fields, date/time formats, and clamps throttle cadence', () => {
  const missingStages = validateBroadcastCampaignInput({
    name: 'Campanha Fim de Mês',
    targetStages: [],
    messageTemplate: 'Olá {{primeiro_nome}}, temos uma condição especial hoje!',
    scheduledDateIso: '2026-12-15',
    scheduledTimeSlot: '14:30',
  });
  assert.equal(missingStages.valid, false);

  const badTime = validateBroadcastCampaignInput({
    name: 'Campanha Fim de Mês',
    targetStages: ['simulacao'],
    messageTemplate: 'Olá {{primeiro_nome}}, temos uma condição especial hoje!',
    scheduledDateIso: '2026-12-15',
    scheduledTimeSlot: '25:99',
  });
  assert.equal(badTime.valid, false);

  const valid = validateBroadcastCampaignInput({
    name: '  Retomada de Propostas  ',
    targetStages: ['simulacao', 'proposta', 'simulacao'],
    targetCategories: ['imovel'],
    onlyActiveAiLeads: true,
    sessionId: 'sess-1',
    messageTemplate: 'Olá {{primeiro_nome}}, sua proposta de {{valor}} está reservada!',
    scheduledDateIso: '2026-12-15',
    scheduledTimeSlot: '09:45',
    throttleDelaySec: 120,
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.normalized.name, 'Retomada de Propostas');
    assert.deepEqual(valid.normalized.targetStages, ['simulacao', 'proposta']);
    assert.equal(valid.normalized.scheduledAtIso, '2026-12-15T09:45:00');
    assert.equal(valid.normalized.throttleDelaySec, 60);
  }
});

test('isCampaignDueForDispatch and computeBroadcastSummary evaluate schedule timing and metrics accurately', () => {
  const niche = getNichePreset('advocacia');
  const seeded = createDefaultBroadcastCampaignsForNiche(niche, 'Vasconcelos Advocacia');
  assert.equal(seeded.length, 3);

  const summary = computeBroadcastSummary(seeded, niche.seedLeads);
  assert.equal(summary.scheduledCount, 2);
  assert.equal(summary.completedCount, 1);
  assert.ok(summary.nextScheduledLabel && summary.nextScheduledLabel.includes('10:00'));

  const pastDate = new Date('2020-01-01T00:00:00Z');
  const futureDate = new Date('2030-01-01T00:00:00Z');
  assert.equal(isCampaignDueForDispatch(seeded[0], pastDate), false);
  assert.equal(isCampaignDueForDispatch(seeded[0], futureDate), true);
  assert.equal(isCampaignDueForDispatch(seeded[2], futureDate), false);
});

test('validateBroadcastCampaignInput rejects impossible calendar dates and invalid timezones', () => {
  const impossibleDate = validateBroadcastCampaignInput({
    name: 'Campanha Teste',
    targetStages: ['novo'],
    messageTemplate: 'Olá {{primeiro_nome}}, temos novidades para você hoje!',
    scheduledDateIso: '2026-02-31',
    scheduledTimeSlot: '10:00',
  });
  assert.equal(impossibleDate.valid, false);

  const badTz = validateBroadcastCampaignInput({
    name: 'Campanha Teste',
    targetStages: ['novo'],
    messageTemplate: 'Olá {{primeiro_nome}}, temos novidades para você hoje!',
    scheduledDateIso: '2026-12-20',
    scheduledTimeSlot: '10:00',
    timezone: 'Mars/Olympus_Mons',
  });
  assert.equal(badTz.valid, false);
});

test('token diagnostics, delivery metrics, and duration estimator behave accurately', () => {
  assert.deepEqual(
    findUnknownCampaignTokens('Oi {{primeiro_nome}}, veja {{foo}} e {{BAR}} e {{valor}}'),
    ['{{foo}}', '{{BAR}}'],
  );
  assert.equal(hasUnclosedCampaignBraces('Oi {{primeiro_nome}}'), false);
  assert.equal(hasUnclosedCampaignBraces('Oi {{primeiro_nome'), true);

  assert.equal(computeCampaignDeliveryRate({ sentCount: 0, deliveredCount: 0 }), 0);
  assert.equal(computeCampaignDeliveryRate({ sentCount: 4, deliveredCount: 3 }), 75);
  assert.equal(computeCampaignDeliveryRate({ sentCount: 2, deliveredCount: 5 }), 100);

  assert.equal(estimateCampaignDurationSec(0, 5), 0);
  assert.equal(estimateCampaignDurationSec(1, 5), 0);
  assert.equal(estimateCampaignDurationSec(5, 5), 20);
  assert.equal(formatCampaignDurationLabel(0), 'Imediato');
  assert.equal(formatCampaignDurationLabel(45), '~45s');
  assert.equal(formatCampaignDurationLabel(125), '~2 min 5s');
});

test('filterAndSortBroadcastCampaigns filters by status/search and sorts properly', () => {
  const niche = getNichePreset('consorcio');
  const seeded = createDefaultBroadcastCampaignsForNiche(niche, 'Prime Consórcios');
  const paused = { ...seeded[0], id: 'camp-paused', name: 'Campanha Pausada Especial', status: 'pausada' as const };
  const canceled = { ...seeded[1], id: 'camp-canceled', name: 'Campanha Cancelada', status: 'cancelada' as const };
  const all = [paused, canceled, seeded[2]];

  const summary = computeBroadcastSummary(all, niche.seedLeads);
  assert.equal(summary.pausedCount, 1);
  assert.equal(summary.canceledCount, 1);
  assert.equal(summary.completedCount, 1);
  assert.equal(summary.deliveryRatePercent, 100);

  assert.equal(filterAndSortBroadcastCampaigns(all, { status: 'pausada' }).length, 1);
  assert.equal(filterAndSortBroadcastCampaigns(all, { status: 'cancelada' }).length, 1);
  assert.equal(
    filterAndSortBroadcastCampaigns(all, {
      search: 'pausada especial',
      stageLabels: niche.stageLabels,
    }).length,
    1,
  );
  const bySent = filterAndSortBroadcastCampaigns(all, { sortBy: 'sent_desc' });
  assert.equal(bySent[0].id, seeded[2].id);
});

test('buildDuplicateCampaignDraft clones safely and CSV exports neutralize formula injection', () => {
  const niche = getNichePreset('consorcio');
  const seeded = createDefaultBroadcastCampaignsForNiche(niche, 'Prime Consórcios');
  const draft = buildDuplicateCampaignDraft(
    { ...seeded[0], name: 'Campanha Original (cópia)' },
    '2027-01-10',
  );
  assert.equal(draft.name, 'Campanha Original (cópia)');
  assert.equal(draft.scheduledDateIso, '2027-01-10');
  assert.deepEqual(draft.targetStages, seeded[0].targetStages);

  const dangerousCampaign = {
    ...seeded[2],
    name: '=HYPERLINK("https://evil.example")',
    recipientLogs: [
      {
        leadId: 'l-inj',
        leadName: '+CMD|" /C calc"!A0',
        leadPhone: '+55 11 99999-0000',
        stage: 'proposta' as const,
        renderedMessage: '@SUM(1+1)\nLinha 2, "aspas"',
        status: 'sent' as const,
        whatsappDelivered: true,
        sentAt: '2026-12-20T10:00:00Z',
      },
    ],
  };

  const deliveryCsv = buildCampaignDeliveryCsv(dangerousCampaign, niche);
  assert.ok(deliveryCsv.startsWith('\uFEFF'));
  assert.ok(deliveryCsv.includes("'=HYPERLINK"));
  assert.ok(deliveryCsv.includes("'+CMD"));
  assert.ok(deliveryCsv.includes("'@SUM(1+1)"));

  const summaryCsv = buildCampaignsSummaryCsv([dangerousCampaign], niche);
  assert.ok(summaryCsv.startsWith('\uFEFF'));
  assert.ok(summaryCsv.includes("'=HYPERLINK"));
});
