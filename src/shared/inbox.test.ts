import test from 'node:test';
import assert from 'node:assert/strict';
import type { Lead } from './consortium.js';
import {
  buildFallbackCopilotResult,
  computeInboxQueueCounts,
  computeNewMessageEntrances,
  filterInboxLeads,
  getMessageEntranceVariant,
  interpolateCollaboratorTemplate,
  isLeadWaitingReply,
  isThreadNearBottom,
  sanitizeLeadTags,
} from './inbox.js';

const LEADS: Lead[] = [
  {
    id: 'l-1',
    name: 'Mariana Alencar',
    phone: '+55 11 99812-4410',
    category: 'imovel',
    creditAmount: 450000,
    termMonths: 200,
    stage: 'simulacao',
    aiPaused: true,
    assignee: 'Carla Souza',
    tags: ['VIP', 'Retorno hoje'],
    lastInteraction: 'Hoje, 10:18',
    notes: 'FGTS para lance',
    messages: [
      { id: 'm1', sender: 'cliente', text: 'Quero simular imóvel 450 mil', timestamp: '10:12' },
      { id: 'm2', sender: 'corretor', text: 'Nota interna: cliente VIP', timestamp: '10:15', isInternalNote: true },
    ],
  },
  {
    id: 'l-2',
    name: 'Rafael Mendes',
    phone: '+55 51 98199-5600',
    category: 'auto',
    creditAmount: 140000,
    termMonths: 84,
    stage: 'proposta',
    aiPaused: false,
    lastInteraction: 'Hoje, 09:42',
    notes: 'Troca SUV',
    messages: [
      { id: 'm3', sender: 'cliente', text: 'Qual a menor parcela?', timestamp: '09:40' },
      { id: 'm4', sender: 'ia', text: 'A parcela fica em R$ 1.850', timestamp: '09:41' },
    ],
  },
];

test('isLeadWaitingReply ignores internal team notes when checking last customer-facing message', () => {
  assert.equal(isLeadWaitingReply(LEADS[0]), true);
  assert.equal(isLeadWaitingReply(LEADS[1]), false);
});

test('filterInboxLeads and computeInboxQueueCounts filter by queue, assignee, tag, and message text', () => {
  const counts = computeInboxQueueCounts(LEADS);
  assert.deepEqual(counts, { todas: 2, aguardando: 1, humano: 1, ia_ativa: 1 });

  assert.equal(filterInboxLeads(LEADS, '', 'aguardando').length, 1);
  assert.equal(filterInboxLeads(LEADS, '', 'humano')[0].id, 'l-1');
  assert.equal(filterInboxLeads(LEADS, '', 'ia_ativa')[0].id, 'l-2');
  assert.equal(filterInboxLeads(LEADS, 'Carla', 'todas')[0].id, 'l-1');
  assert.equal(filterInboxLeads(LEADS, 'vip', 'todas')[0].id, 'l-1');
  assert.equal(filterInboxLeads(LEADS, 'parcela', 'todas')[0].id, 'l-2');
});

test('interpolateCollaboratorTemplate replaces variables with formatted lead values', () => {
  const out = interpolateCollaboratorTemplate(
    'Olá {{nome}}, condição de {{valor}} em {{categoria}} ({{etapa}}, {{prazo}}).',
    LEADS[0],
    'Imóvel',
    'Simulação',
  );
  assert.ok(out.includes('Olá Mariana'));
  assert.ok(out.includes('450.000,00'));
  assert.ok(out.includes('Imóvel'));
  assert.ok(out.includes('Simulação'));
  assert.ok(out.includes('200x'));
});

test('buildFallbackCopilotResult generates contextual summary, suggestion, and polished draft', () => {
  const summary = buildFallbackCopilotResult({
    mode: 'summarize',
    lead: LEADS[0],
    categoryLabel: 'Imóvel',
    stageLabel: 'Simulação',
    topProduct: { name: 'Carta Imóvel R$ 350 mil', priceBRL: 350000 },
  });
  assert.ok(summary.includes('Mariana Alencar'));
  assert.ok(summary.includes('Carta Imóvel R$ 350 mil'));

  const improved = buildFallbackCopilotResult({
    mode: 'improve_draft',
    lead: LEADS[0],
    categoryLabel: 'Imóvel',
    stageLabel: 'Simulação',
    draft: 'posso te mandar o pix agora',
  });
  assert.ok(improved.includes('Olá Mariana!'));
  assert.ok(improved.includes('Posso te mandar o pix agora.'));
});

test('sanitizeLeadTags deduplicates, trims, and bounds tags cleanly', () => {
  const tags = sanitizeLeadTags([' VIP ', 'VIP', '', 'Urgente', 123, 'Retorno hoje']);
  assert.deepEqual(tags, ['VIP', 'Urgente', 'Retorno hoje']);
});

test('getMessageEntranceVariant classifies incoming, outgoing, and internal notes accurately', () => {
  assert.equal(getMessageEntranceVariant({ sender: 'cliente' }), 'incoming');
  assert.equal(getMessageEntranceVariant({ sender: 'ia' }), 'outgoing');
  assert.equal(getMessageEntranceVariant({ sender: 'corretor' }), 'outgoing');
  assert.equal(
    getMessageEntranceVariant({ sender: 'corretor', isInternalNote: true }),
    'internal',
  );
});

test('computeNewMessageEntrances animates only newly appended messages on the same lead with capped stagger', () => {
  // Switching leads should NOT mark existing history as newly arrived
  const switched = computeNewMessageEntrances({
    previousLeadId: 'l-1',
    currentLeadId: 'l-2',
    previousMessageIds: ['m1', 'm2'],
    currentMessages: LEADS[1].messages,
  });
  assert.deepEqual(switched, []);

  // Appending 4 messages to the same lead staggers them smoothly and caps delay at maxDelayMs
  const appended = computeNewMessageEntrances({
    previousLeadId: 'l-2',
    currentLeadId: 'l-2',
    previousMessageIds: ['m3', 'm4'],
    currentMessages: [
      ...LEADS[1].messages,
      { id: 'm5', sender: 'cliente' },
      { id: 'm6', sender: 'ia' },
      { id: 'm7', sender: 'corretor', isInternalNote: true },
      { id: 'm8', sender: 'corretor' },
    ],
  });

  assert.deepEqual(appended, [
    { messageId: 'm5', variant: 'incoming', delayMs: 0 },
    { messageId: 'm6', variant: 'outgoing', delayMs: 85 },
    { messageId: 'm7', variant: 'internal', delayMs: 170 },
    { messageId: 'm8', variant: 'outgoing', delayMs: 240 },
  ]);
});

test('isThreadNearBottom preserves scroll position when operator is reading older history', () => {
  assert.equal(
    isThreadNearBottom({ scrollTop: 500, scrollHeight: 900, clientHeight: 380 }, 120),
    true,
  );
  assert.equal(
    isThreadNearBottom({ scrollTop: 120, scrollHeight: 900, clientHeight: 380 }, 120),
    false,
  );
});
