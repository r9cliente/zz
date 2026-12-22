import test from 'node:test';
import assert from 'node:assert/strict';
import type { Lead } from './consortium.js';
import {
  buildFallbackCopilotResult,
  buildWhatsAppWebUrl,
  COLLABORATOR_SNIPPETS,
  composeMessageWithQuote,
  computeFollowUpPresetIso,
  computeFutureDateInputValue,
  computeInboxQueueCounts,
  computeInboxSummaryMetrics,
  computeNewMessageEntrances,
  exportBotCommandHistoryToCsv,
  exportConversationMessagesToCsv,
  exportTeamOpsMetricsToCsv,
  filterInboxLeads,
  filterThreadMessages,
  formatCompactBRL,
  formatConversationTranscript,
  formatQuotedReplyPreview,
  getLeadAvatarToneIndex,
  getLeadInitials,
  getMessageEntranceVariant,
  interpolateCollaboratorTemplate,
  isConsecutiveSameSender,
  isLeadWaitingReply,
  isThreadNearBottom,
  matchSlashCommands,
  sanitizeLeadTags,
  sanitizeMediaUrl,
  sanitizeTranscriptFilename,
  validateCopilotRequestInput,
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
  assert.deepEqual(counts, { todas: 2, aguardando: 1, humano: 1, ia_ativa: 1, sem_responsavel: 1 });
  assert.equal(filterInboxLeads(LEADS, '', 'sem_responsavel')[0].id, 'l-2');

  assert.equal(filterInboxLeads(LEADS, '', 'aguardando').length, 1);
  assert.equal(filterInboxLeads(LEADS, '', 'humano')[0].id, 'l-1');
  assert.equal(filterInboxLeads(LEADS, '', 'ia_ativa')[0].id, 'l-2');
  assert.equal(filterInboxLeads(LEADS, 'Carla', 'todas')[0].id, 'l-1');
  assert.equal(filterInboxLeads(LEADS, 'vip', 'todas')[0].id, 'l-1');
  assert.equal(filterInboxLeads(LEADS, 'parcela', 'todas')[0].id, 'l-2');
  assert.equal(filterInboxLeads(LEADS, '1199812', 'todas')[0].id, 'l-1');
  assert.equal(filterInboxLeads(LEADS, '98199', 'todas')[0].id, 'l-2');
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

test('filterThreadMessages filters by type and searches text, transcripts, and internal note authors', () => {
  const msgs = [
    ...LEADS[0].messages,
    { id: 'm3', sender: 'cliente' as const, text: '', mediaType: 'audio', transcript: 'Quero parcelar em 180 vezes' },
  ];
  assert.equal(filterThreadMessages(msgs, '', 'todas').length, 3);
  assert.equal(filterThreadMessages(msgs, '', 'notas').length, 1);
  assert.equal(filterThreadMessages(msgs, '', 'midia').length, 1);
  assert.equal(filterThreadMessages(msgs, '', 'cliente').length, 2);
  assert.equal(filterThreadMessages(msgs, '180 vezes', 'todas')[0].id, 'm3');
  assert.equal(filterThreadMessages(msgs, 'vip', 'todas')[0].id, 'm2');
});

test('matchSlashCommands matches snippets and interpolates lead variables', () => {
  const all = matchSlashCommands({
    draft: '/',
    snippets: COLLABORATOR_SNIPPETS,
    quickReplies: ['Oi {{nome}}, temos condição especial!'],
    lead: LEADS[0],
    categoryLabel: 'Imóvel',
    stageLabel: 'Simulação',
  });
  assert.equal(all.length, COLLABORATOR_SNIPPETS.length + 1);
  assert.ok(all[0].resolvedText.includes('Mariana'));

  const filtered = matchSlashCommands({
    draft: '/fech',
    snippets: COLLABORATOR_SNIPPETS,
    quickReplies: [],
    lead: LEADS[0],
    categoryLabel: 'Imóvel',
    stageLabel: 'Simulação',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].shortcut, '/fechar');
  assert.ok(filtered[0].resolvedText.includes('450.000,00'));
});

test('formatQuotedReplyPreview, composeMessageWithQuote, formatConversationTranscript, and computeFollowUpPresetIso', () => {
  const quote = formatQuotedReplyPreview(LEADS[0].messages[0], LEADS[0].name);
  assert.equal(quote.authorLabel, 'Mariana Alencar');
  assert.ok(quote.snippet.includes('450 mil'));

  const composed = composeMessageWithQuote(quote, 'Já preparei a simulação!');
  assert.ok(composed.startsWith('> Mariana Alencar:'));
  assert.ok(composed.endsWith('Já preparei a simulação!'));

  const transcript = formatConversationTranscript({
    lead: LEADS[0],
    categoryLabel: 'Imóvel',
    stageLabel: 'Simulação',
    includeInternalNotes: false,
  });
  assert.ok(transcript.includes('Mariana Alencar'));
  assert.ok(!transcript.includes('Nota interna'));

  const base = new Date(2026, 11, 16, 14, 25, 0);
  assert.equal(computeFollowUpPresetIso('2h', base), '2026-12-16T16:00');
  assert.equal(computeFollowUpPresetIso('amanha_9h', base), '2026-12-17T09:00');
  assert.equal(computeFollowUpPresetIso('3d', base), '2026-12-19T10:00');
  assert.equal(computeFutureDateInputValue(3, base), '2026-12-19');
});

test('validateCopilotRequestInput validates mode, type, and length strictly', () => {
  assert.deepEqual(validateCopilotRequestInput({}), {
    ok: true,
    value: { mode: 'suggest_reply', draft: '' },
  });
  assert.deepEqual(validateCopilotRequestInput({ mode: 'summarize', draft: 'ok\u0000' }), {
    ok: true,
    value: { mode: 'summarize', draft: 'ok' },
  });
  assert.equal(validateCopilotRequestInput({ mode: 'hack' }).ok, false);
  assert.equal(validateCopilotRequestInput({ mode: 'improve_draft', draft: 123 }).ok, false);
  assert.equal(validateCopilotRequestInput({ mode: 'improve_draft', draft: 'a'.repeat(1501) }).ok, false);
});

test('sanitizeMediaUrl allows safe schemes and blocks javascript/vbscript/unsafe data URIs', () => {
  assert.equal(sanitizeMediaUrl('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png');
  assert.equal(sanitizeMediaUrl('/uploads/img.png'), '/uploads/img.png');
  assert.equal(sanitizeMediaUrl('blob:https://example.com/123'), 'blob:https://example.com/123');
  assert.equal(sanitizeMediaUrl('data:image/png;base64,abc='), 'data:image/png;base64,abc=');
  assert.equal(sanitizeMediaUrl('data:audio/webm;base64,abc='), 'data:audio/webm;base64,abc=');
  assert.equal(sanitizeMediaUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeMediaUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeMediaUrl('//evil.example.com/x.png'), null);
});

test('sanitizeTranscriptFilename produces clean safe filenames', () => {
  assert.equal(
    sanitizeTranscriptFilename('João da Silva / VIP!', 'csv', '2026-12-19'),
    'chat-joao-da-silva-vip-2026-12-19.csv',
  );
  assert.equal(sanitizeTranscriptFilename('!!!', 'txt', '2026-12-19'), 'chat-conversa-2026-12-19.txt');
});

test('CSV export helpers include UTF-8 BOM and neutralize spreadsheet formulas', () => {
  const formulaLead: Lead = {
    ...LEADS[0],
    name: '=CMD|calc',
    messages: [
      { id: 'f1', sender: 'cliente', text: '+SUM(A1:A2)', timestamp: '10:00' },
      { id: 'f2', sender: 'corretor', text: '@HYPERLINK("x")', timestamp: '10:01', isInternalNote: true },
    ],
  };

  const convCsv = exportConversationMessagesToCsv({
    lead: formulaLead,
    categoryLabel: 'Imóvel',
    stageLabel: 'Simulação',
    includeInternalNotes: true,
  });
  assert.ok(convCsv.startsWith('\uFEFF'));
  assert.ok(convCsv.includes("'=CMD|calc"));
  assert.ok(convCsv.includes("'+SUM(A1:A2)"));
  assert.ok(convCsv.includes("'@HYPERLINK"));

  const withoutNotes = exportConversationMessagesToCsv({
    lead: formulaLead,
    categoryLabel: 'Imóvel',
    stageLabel: 'Simulação',
    includeInternalNotes: false,
  });
  assert.ok(!withoutNotes.includes('HYPERLINK'));

  const teamCsv = exportTeamOpsMetricsToCsv(
    {
      summary: {
        totalLeads: 2,
        openLeads: 1,
        closedLeads: 1,
        lostLeads: 0,
        unassignedLeads: 0,
        conversionRate: 50,
        avgFirstResponseMin: 12,
        followUpsSent: 3,
        followUpSuccessRate: 100,
        paidRevenueBRL: 1000,
      },
      slaSummary: { waitingCount: 1, okCount: 0, warningCount: 1, criticalCount: 0, avgWaitMinutes: 20, maxWaitMinutes: 20 },
      thresholds: { warningMinutes: 15, criticalMinutes: 60 },
      assignees: [
        {
          assignee: '=Carla',
          openLeads: 1,
          closedLeads: 1,
          lostLeads: 0,
          waitingReply: 1,
          slaBreaches: 1,
          pipelineBRL: 450000,
          wonBRL: 100000,
          conversionRate: 50,
        },
      ],
      stageConversion: [{ stage: 'novo', count: 1, volumeBRL: 450000, sharePercent: 50 }],
      generatedAt: '2026-12-19T12:00:00Z',
    },
    {
      novo: 'Novo',
      qualificado: 'Qualificado',
      simulacao: 'Simulação',
      proposta: 'Proposta',
      fechado: 'Fechado',
    },
  );
  assert.ok(teamCsv.startsWith('\uFEFF'));
  assert.ok(teamCsv.includes("'=Carla"));
  assert.ok(teamCsv.includes('Etapa,Novo'));

  const botCsv = exportBotCommandHistoryToCsv(
    [
      {
        id: 'cmd-1',
        createdAt: '2026-12-19T12:00:00Z',
        commanderLabel: '-Admin',
        commanderPhone: '5511999999999',
        commandType: 'instrucao',
        rawText: '=foo()',
        appliedSummary: 'ok',
      },
    ],
    {
      instrucao: 'Instrução',
      informacao: 'Informação',
      pausar_ia: 'Pausar IA',
      retomar_ia: 'Retomar IA',
      status: 'Status',
      limpar_instrucoes: 'Limpar regras',
    },
  );
  assert.ok(botCsv.startsWith('\uFEFF'));
  assert.ok(botCsv.includes("'-Admin"));
  assert.ok(botCsv.includes("'=foo()"));
});

test('computeInboxSummaryMetrics aggregates counts and pipeline BRL accurately', () => {
  const metrics = computeInboxSummaryMetrics(LEADS);
  assert.deepEqual(metrics, {
    total: 2,
    waiting: 1,
    unassigned: 1,
    human: 1,
    aiActive: 1,
    pipelineBRL: 590000,
  });
});

test('getLeadInitials, getLeadAvatarToneIndex, buildWhatsAppWebUrl, isConsecutiveSameSender, and formatCompactBRL work accurately', () => {
  assert.equal(getLeadInitials('Larissa Gomes'), 'LG');
  assert.equal(getLeadInitials('João Pedro da Silva'), 'JS');
  assert.equal(getLeadInitials('Marina'), 'MA');
  assert.equal(getLeadInitials('   '), 'C');

  const toneA = getLeadAvatarToneIndex('lead-1');
  const toneB = getLeadAvatarToneIndex('lead-1');
  assert.equal(toneA, toneB);
  assert.ok(toneA >= 0 && toneA < 6);

  assert.equal(buildWhatsAppWebUrl('+55 (11) 96610-3320'), 'https://wa.me/5511966103320');
  assert.equal(
    buildWhatsAppWebUrl('+55 11 96610-3320', 'Olá!'),
    'https://wa.me/5511966103320?text=Ol%C3%A1!',
  );
  assert.equal(buildWhatsAppWebUrl('12345'), null);
  assert.equal(buildWhatsAppWebUrl('javascript:alert(1)'), null);

  assert.equal(
    isConsecutiveSameSender({ sender: 'cliente' }, { sender: 'cliente' }),
    true,
  );
  assert.equal(
    isConsecutiveSameSender({ sender: 'cliente' }, { sender: 'ia' }),
    false,
  );
  assert.equal(
    isConsecutiveSameSender({ sender: 'corretor', isInternalNote: true }, { sender: 'corretor' }),
    false,
  );

  assert.equal(formatCompactBRL(5690).replace(/\s+/g, ' '), 'R$ 5.690');
  assert.equal(formatCompactBRL(590000), 'R$ 590 mil');
  assert.equal(formatCompactBRL(1_500_000), 'R$ 1,5 mi');
});


