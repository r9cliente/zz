import assert from 'node:assert/strict';
import test from 'node:test';
import type { Lead } from './consortium.js';
import {
  buildSuperCrmCsv,
  buildSuperCrmLeadKey,
  buildSuperCrmLeadRecord,
  computeSuperCrmSummary,
  countActiveSuperCrmFilters,
  DEFAULT_SUPER_CRM_FILTERS,
  extractSuperCrmFacets,
  filterAndSortSuperCrmLeads,
  isSuperCrmLeadWaitingReply,
  isValidSuperCrmBulkAction,
  isValidSuperCrmStage,
} from './superCrm.js';

function makeLead(overrides: Partial<Lead>): Lead {
  return {
    id: 'l-1',
    name: 'Lead Teste',
    phone: '5511999999999',
    category: 'Geral',
    creditAmount: 1000,
    termMonths: 1,
    stage: 'novo',
    aiPaused: false,
    lastInteraction: '2026-12-27T12:00:00.000Z',
    notes: '',
    messages: [],
    ...overrides,
  };
}

const TENANTS = [
  {
    id: 't-eco',
    companyName: 'Loja Viva',
    slug: 'loja-viva',
    nicheId: 'ecommerce' as const,
    planId: 'pro' as const,
    licenseStatus: 'ativa' as const,
  },
  {
    id: 't-cli',
    companyName: 'OdontoPrime',
    slug: 'odontoprime',
    nicheId: 'clinica' as const,
    planId: 'enterprise' as const,
    licenseStatus: 'ativa' as const,
  },
  {
    id: 't-empty',
    companyName: 'Escritório Novo',
    slug: 'escritorio-novo',
    nicheId: 'advocacia' as const,
    planId: 'trial' as const,
    licenseStatus: 'trial' as const,
  },
];

test('isValidSuperCrmStage and buildSuperCrmLeadKey validate and namespace keys safely', () => {
  assert.equal(isValidSuperCrmStage('novo'), true);
  assert.equal(isValidSuperCrmStage('fechado'), true);
  assert.equal(isValidSuperCrmStage('perdido'), false);
  assert.equal(isValidSuperCrmStage(null), false);
  assert.equal(buildSuperCrmLeadKey('t-eco', 'eco-101'), 't-eco::eco-101');
});

test('isSuperCrmLeadWaitingReply detects waitingSinceIso and last non-internal client message', () => {
  assert.equal(
    isSuperCrmLeadWaitingReply(makeLead({ waitingSinceIso: '2026-12-27T12:00:00.000Z' })),
    true,
  );
  assert.equal(
    isSuperCrmLeadWaitingReply(
      makeLead({
        messages: [
          { id: 'm1', sender: 'cliente', text: 'Oi', timestamp: '10:00' },
          { id: 'm2', sender: 'corretor', text: 'nota interna', timestamp: '10:01', isInternalNote: true },
        ],
      }),
    ),
    true,
  );
  assert.equal(
    isSuperCrmLeadWaitingReply(
      makeLead({
        messages: [
          { id: 'm1', sender: 'cliente', text: 'Oi', timestamp: '10:00' },
          { id: 'm2', sender: 'ia', text: 'Olá!', timestamp: '10:01' },
        ],
      }),
    ),
    false,
  );
});

test('computeSuperCrmSummary aggregates totals, stages, and per-tenant metrics including empty tenants', () => {
  const records = [
    buildSuperCrmLeadRecord(
      TENANTS[0],
      'E-commerce',
      makeLead({
        id: 'eco-1',
        name: 'Larissa',
        stage: 'fechado',
        creditAmount: 2500,
        aiPaused: false,
      }),
    ),
    buildSuperCrmLeadRecord(
      TENANTS[0],
      'E-commerce',
      makeLead({
        id: 'eco-2',
        name: 'Bruno',
        stage: 'proposta',
        creditAmount: 1500,
        aiPaused: true,
        waitingSinceIso: '2026-12-27T13:00:00.000Z',
      }),
    ),
    buildSuperCrmLeadRecord(
      TENANTS[1],
      'Clínica',
      makeLead({
        id: 'cli-1',
        name: 'Juliana',
        stage: 'qualificado',
        creditAmount: 6800,
        aiPaused: false,
      }),
    ),
  ];

  const summary = computeSuperCrmSummary(records, TENANTS, {
    ecommerce: 'E-commerce',
    clinica: 'Clínica',
    advocacia: 'Advocacia',
  });

  assert.equal(summary.totalLeads, 3);
  assert.equal(summary.totalPipelineValue, 10800);
  assert.equal(summary.closedCount, 1);
  assert.equal(summary.closedValue, 2500);
  assert.equal(summary.activeLeadsCount, 2);
  assert.equal(summary.waitingReplyCount, 1);
  assert.equal(summary.aiPausedCount, 1);
  assert.equal(summary.tenantsWithLeadsCount, 2);
  assert.equal(summary.totalTenantsCount, 3);
  assert.equal(summary.byStage.qualificado.value, 6800);
  assert.equal(summary.byTenant[0].tenantId, 't-cli');
  assert.equal(summary.byTenant[2].tenantId, 't-empty');
  assert.equal(summary.byTenant[2].leadCount, 0);
});

test('filterAndSortSuperCrmLeads filters across tenant, niche, stage, AI, waiting, and text query', () => {
  const records = [
    buildSuperCrmLeadRecord(
      TENANTS[0],
      'E-commerce',
      makeLead({
        id: 'eco-1',
        name: 'Larissa Gomes',
        stage: 'fechado',
        creditAmount: 2500,
        tags: ['vip'],
      }),
    ),
    buildSuperCrmLeadRecord(
      TENANTS[0],
      'E-commerce',
      makeLead({
        id: 'eco-2',
        name: 'Bruno Carvalho',
        stage: 'proposta',
        creditAmount: 1500,
        aiPaused: true,
        waitingSinceIso: '2026-12-27T13:00:00.000Z',
      }),
    ),
    buildSuperCrmLeadRecord(
      TENANTS[1],
      'Clínica',
      makeLead({
        id: 'cli-1',
        name: 'Juliana Vasconcelos',
        stage: 'qualificado',
        creditAmount: 6800,
      }),
    ),
  ];

  const byTenant = filterAndSortSuperCrmLeads(records, {
    ...DEFAULT_SUPER_CRM_FILTERS,
    tenantId: 't-cli',
  });
  assert.equal(byTenant.length, 1);
  assert.equal(byTenant[0].lead.name, 'Juliana Vasconcelos');

  const pausedWaiting = filterAndSortSuperCrmLeads(records, {
    ...DEFAULT_SUPER_CRM_FILTERS,
    aiMode: 'paused',
    waitingOnly: true,
  });
  assert.equal(pausedWaiting.length, 1);
  assert.equal(pausedWaiting[0].lead.name, 'Bruno Carvalho');

  const byQuery = filterAndSortSuperCrmLeads(records, {
    ...DEFAULT_SUPER_CRM_FILTERS,
    query: 'odontoprime',
  });
  assert.equal(byQuery.length, 1);

  const byValDesc = filterAndSortSuperCrmLeads(records, {
    ...DEFAULT_SUPER_CRM_FILTERS,
    sortBy: 'value_desc',
  });
  assert.deepEqual(
    byValDesc.map((r) => r.lead.id),
    ['cli-1', 'eco-1', 'eco-2'],
  );

  const byRecent = filterAndSortSuperCrmLeads(records, DEFAULT_SUPER_CRM_FILTERS);
  assert.equal(byRecent[0].lead.id, 'eco-2');
});

test('buildSuperCrmCsv protects against formula injection and includes UTF-8 BOM', () => {
  const csv = buildSuperCrmCsv([
    buildSuperCrmLeadRecord(
      TENANTS[0],
      'E-commerce',
      makeLead({
        id: 'eco-x',
        name: '=HYPERLINK("evil")',
        notes: 'ok; nota',
        creditAmount: 500,
      }),
    ),
  ]);
  assert.ok(csv.startsWith('\uFEFFTenant;'));
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes('"ok; nota"'));
});

test('advanced filters cover plan, license, value range, assignee, tag, facets, and bulk actions', () => {
  const records = [
    buildSuperCrmLeadRecord(
      TENANTS[0],
      'E-commerce',
      makeLead({
        id: 'eco-1',
        name: 'Larissa Gomes',
        creditAmount: 2500,
        assignee: 'Papai Spy',
        tags: ['vip', 'pix'],
      }),
    ),
    buildSuperCrmLeadRecord(
      TENANTS[1],
      'Clínica',
      makeLead({
        id: 'cli-1',
        name: 'Juliana Vasconcelos',
        creditAmount: 6800,
        tags: ['urgente'],
      }),
    ),
  ];

  const facets = extractSuperCrmFacets(records);
  assert.deepEqual(facets.assignees, ['Papai Spy']);
  assert.deepEqual(facets.tags, ['pix', 'urgente', 'vip']);

  const advFilter = {
    ...DEFAULT_SUPER_CRM_FILTERS,
    planId: 'enterprise' as const,
    licenseStatus: 'ativa' as const,
    minValue: '5000',
    maxValue: '9000',
    assignee: 'unassigned',
    tag: 'urgente',
  };
  assert.equal(countActiveSuperCrmFilters(advFilter), 6);
  const matched = filterAndSortSuperCrmLeads(records, advFilter);
  assert.equal(matched.length, 1);
  assert.equal(matched[0].lead.id, 'cli-1');

  const assigned = filterAndSortSuperCrmLeads(records, {
    ...DEFAULT_SUPER_CRM_FILTERS,
    assignee: 'Papai Spy',
    tag: 'vip',
  });
  assert.equal(assigned.length, 1);
  assert.equal(assigned[0].lead.id, 'eco-1');

  assert.equal(isValidSuperCrmBulkAction('move_stage'), true);
  assert.equal(isValidSuperCrmBulkAction('delete'), true);
  assert.equal(isValidSuperCrmBulkAction('drop_table'), false);
});
