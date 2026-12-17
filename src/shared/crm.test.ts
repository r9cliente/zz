import test from 'node:test';
import assert from 'node:assert/strict';
import type { Lead, LeadStage } from './consortium.js';
import {
  buildKanbanColumns,
  countLeadsByQuickStatus,
  exportLeadsToCsv,
  getAdjacentStage,
  isLeadLost,
  matchesQuickStatusFilter,
  toggleLeadLostTag,
} from './crm.js';

const STAGE_LABELS: Record<LeadStage, string> = {
  novo: 'Novo',
  qualificado: 'Qualificado',
  simulacao: 'Simulação',
  proposta: 'Proposta',
  fechado: 'Fechado',
};

const SAMPLE_LEADS: Lead[] = [
  {
    id: 'l-1',
    name: 'Mariana Alencar',
    phone: '+55 11 99812-4410',
    category: 'imovel',
    creditAmount: 450000,
    termMonths: 200,
    stage: 'simulacao',
    aiPaused: false,
    lastInteraction: 'Hoje, 10:18',
    notes: 'FGTS para lance',
    messages: [],
  },
  {
    id: 'l-2',
    name: '=SUM(A1:A2)',
    phone: '+55 11 99120-8833',
    category: 'auto',
    creditAmount: 140000,
    termMonths: 84,
    stage: 'fechado',
    aiPaused: true,
    lastInteraction: 'Hoje, 09:42',
    notes: 'Cota aprovada, sem juros',
    messages: [],
  },
];

test('buildKanbanColumns groups leads into ordered stages with accurate volume and AI count', () => {
  const columns = buildKanbanColumns(SAMPLE_LEADS, STAGE_LABELS);
  assert.equal(columns.length, 5);
  assert.equal(columns[0].stage, 'novo');
  assert.equal(columns[0].leads.length, 0);

  const simCol = columns.find((c) => c.stage === 'simulacao')!;
  assert.equal(simCol.leads.length, 1);
  assert.equal(simCol.totalVolumeBRL, 450000);
  assert.equal(simCol.activeAiCount, 1);

  const closedCol = columns.find((c) => c.stage === 'fechado')!;
  assert.equal(closedCol.leads.length, 1);
  assert.equal(closedCol.activeAiCount, 0);
});

test('getAdjacentStage returns next/prev stages and null at pipeline boundaries', () => {
  assert.equal(getAdjacentStage('novo', 'prev'), null);
  assert.equal(getAdjacentStage('novo', 'next'), 'qualificado');
  assert.equal(getAdjacentStage('proposta', 'next'), 'fechado');
  assert.equal(getAdjacentStage('fechado', 'next'), null);
  assert.equal(getAdjacentStage('fechado', 'prev'), 'proposta');
});

test('exportLeadsToCsv generates UTF-8 BOM CSV and neutralizes spreadsheet formula injection', () => {
  const csv = exportLeadsToCsv(SAMPLE_LEADS, STAGE_LABELS, {
    imovel: 'Imóvel',
    auto: 'Automóvel',
  });
  assert.ok(csv.startsWith('\uFEFFID,Cliente,WhatsApp'));
  assert.ok(csv.includes('Mariana Alencar'));
  // Leading '=' and '+' must be prefixed with apostrophe to block spreadsheet formula execution
  assert.ok(csv.includes("'=SUM(A1:A2)"));
  assert.ok(csv.includes("'+55 11 99812-4410"));
  assert.ok(csv.includes('"Cota aprovada, sem juros"'));
});

test('matchesQuickStatusFilter and countLeadsByQuickStatus classify Novo, Em Atendimento, Ganho, and Perdido accurately', () => {
  const leads: Array<Pick<Lead, 'stage' | 'tags'>> = [
    { stage: 'novo', tags: [] },
    { stage: 'qualificado', tags: [] },
    { stage: 'simulacao', tags: ['vip'] },
    { stage: 'proposta', tags: [] },
    { stage: 'fechado', tags: [] },
    { stage: 'proposta', tags: ['Perdido', 'preco'] },
  ];

  assert.deepEqual(countLeadsByQuickStatus(leads), {
    todos: 6,
    novo: 1,
    em_atendimento: 3,
    ganho: 1,
    perdido: 1,
  });

  assert.equal(matchesQuickStatusFilter(leads[0], 'novo'), true);
  assert.equal(matchesQuickStatusFilter(leads[0], 'em_atendimento'), false);
  assert.equal(matchesQuickStatusFilter(leads[2], 'em_atendimento'), true);
  assert.equal(matchesQuickStatusFilter(leads[4], 'ganho'), true);
  assert.equal(matchesQuickStatusFilter(leads[5], 'perdido'), true);
  assert.equal(matchesQuickStatusFilter(leads[5], 'em_atendimento'), false);
  assert.equal(matchesQuickStatusFilter(leads[5], 'todos'), true);
});

test('isLeadLost and toggleLeadLostTag detect and toggle perdido tag case-insensitively without duplicating', () => {
  assert.equal(isLeadLost({ tags: ['Perdido'] }), true);
  assert.equal(isLeadLost({ tags: ['vip'] }), false);
  assert.equal(isLeadLost({ tags: undefined }), false);

  assert.deepEqual(toggleLeadLostTag(['vip'], true), ['vip', 'perdido']);
  assert.deepEqual(toggleLeadLostTag(['vip', 'Perdido'], true), ['vip', 'perdido']);
  assert.deepEqual(toggleLeadLostTag(['vip', 'Perdido'], false), ['vip']);
});
