import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBroadcastSummary,
  countLeadsByStage,
  createDefaultBroadcastCampaignsForNiche,
  filterLeadsForCampaign,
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
