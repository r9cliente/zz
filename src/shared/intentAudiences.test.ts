import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeLeadIntentProfile,
  buildIntentAudienceCsv,
  discoverIntentAudiences,
  evaluateIntentAudience,
  slugifyNicheName,
} from './intentAudiences.js';
import type { SuperCrmLeadRecord } from './superCrm.js';

function makeRecord(overrides: Partial<SuperCrmLeadRecord> & { id: string; name: string; messagesText?: string; creditAmount?: number; stage?: SuperCrmLeadRecord['lead']['stage']; notes?: string; tags?: string[]; category?: string }): SuperCrmLeadRecord {
  const tenantId = overrides.tenantId ?? 't-eco';
  return {
    compositeKey: `${tenantId}::${overrides.id}`,
    tenantId,
    tenantName: overrides.tenantName ?? 'Loja Viva',
    tenantSlug: overrides.tenantSlug ?? 'loja-viva',
    tenantPlanId: overrides.tenantPlanId ?? 'pro',
    tenantLicenseStatus: overrides.tenantLicenseStatus ?? 'ativa',
    nicheId: overrides.nicheId ?? 'ecommerce',
    nicheName: overrides.nicheName ?? 'E-commerce',
    isWaitingReply: overrides.isWaitingReply ?? true,
    lastMessagePreview: overrides.messagesText ?? 'Mensagem teste',
    lead: {
      id: overrides.id,
      name: overrides.name,
      phone: '+55 11 99999-0001',
      category: overrides.category ?? 'geral',
      creditAmount: overrides.creditAmount ?? 1500,
      termMonths: 3,
      stage: overrides.stage ?? 'proposta',
      aiPaused: false,
      lastInteraction: new Date().toISOString(),
      notes: overrides.notes ?? '',
      tags: overrides.tags ?? [],
      messages: overrides.messagesText
        ? [
            {
              id: `m-${overrides.id}`,
              sender: 'cliente',
              text: overrides.messagesText,
              timestamp: new Date().toISOString(),
              mediaType: 'text',
            },
          ]
        : [],
    },
  };
}

test('analyzeLeadIntentProfile detects buyer, operational, and vertical intents from lead messages', () => {
  const record = makeRecord({
    id: 'l-1',
    name: 'Larissa Atacado',
    creditAmount: 18500,
    messagesText: 'Quero fechar o lote de 30 peças no atacado hoje! Pode gerar o PIX e enviar por transportadora?',
    notes: 'Cliente com CNPJ ativo',
  });
  const profile = analyzeLeadIntentProfile(record);
  const intentIds = profile.detectedIntents.map((d) => d.id);

  assert.ok(intentIds.includes('pix_imediato'));
  assert.ok(intentIds.includes('fechamento_agora'));
  assert.ok(intentIds.includes('reposicao_atacado'));
  assert.ok(intentIds.includes('frete_entrega'));
  assert.ok(intentIds.includes('alto_ticket'));
  assert.equal(profile.temperature, 'quente');
  assert.ok(profile.intelligenceScore >= 70);
});

test('discoverIntentAudiences clusters cross-tenant leads into actionable new-niche audiences', () => {
  const records: SuperCrmLeadRecord[] = [
    makeRecord({
      id: 'eco-1',
      tenantId: 't-1',
      tenantName: 'Loja A',
      name: 'Carlos B2B',
      messagesText: 'Preciso de reposição de lote no atacado com PIX hoje',
      creditAmount: 5000,
    }),
    makeRecord({
      id: 'cli-1',
      tenantId: 't-2',
      tenantName: 'OdontoPrime',
      nicheId: 'clinica',
      nicheName: 'Clínica',
      name: 'Ana Silva',
      messagesText: 'Quero agendar avaliação para implante e harmonização',
      creditAmount: 12000,
    }),
    makeRecord({
      id: 'sol-1',
      tenantId: 't-3',
      tenantName: 'Solar Sul',
      nicheId: 'energia_solar',
      nicheName: 'Energia Solar',
      name: 'Marcos Solar',
      messagesText: 'Gostaria de orçamento de placa solar para reduzir a conta de luz da casa',
      creditAmount: 35000,
    }),
  ];

  const discovery = discoverIntentAudiences(records);
  assert.equal(discovery.summary.totalProfiles, 3);
  assert.ok(discovery.summary.suggestedCount >= 3);
  assert.ok(discovery.suggestions.some((s) => s.key === 'b2b-atacado-recorrente'));
  assert.ok(discovery.suggestions.some((s) => s.key === 'saude-estetica-agenda'));
  assert.ok(discovery.suggestions.some((s) => s.key === 'imovel-energia-projetos'));
});

test('evaluateIntentAudience enforces all/any matchMode, keywords, minValueBRL, and CSV escaping', () => {
  const records: SuperCrmLeadRecord[] = [
    makeRecord({
      id: 'a',
      name: '=Injected Lead',
      messagesText: 'Quero fechar no PIX com desconto especial',
      creditAmount: 4200,
      tags: ['vip'],
    }),
    makeRecord({
      id: 'b',
      name: 'Outro Lead',
      messagesText: 'Quero saber o preço apenas',
      creditAmount: 400,
    }),
  ];
  const profiles = records.map((r) => analyzeLeadIntentProfile(r));

  const strict = evaluateIntentAudience(records, profiles, {
    intentIds: ['pix_imediato', 'negociacao_condicao'],
    temperatures: [],
    minScore: 0,
    minValueBRL: 1000,
    maxValueBRL: null,
    sourceNicheIds: [],
    sourceTenantIds: [],
    customKeywords: ['desconto'],
    matchMode: 'all',
  });
  assert.equal(strict.members.length, 1);
  assert.equal(strict.members[0].leadId, 'a');

  const csv = buildIntentAudienceCsv({
    name: 'VIP PIX',
    targetNicheName: 'Flash Commerce',
    members: strict.members,
  });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=Injected Lead"));
  assert.equal(slugifyNicheName('Clínica de Estética & Harmonização!'), 'clinica-de-estetica-harmonizacao');
});
