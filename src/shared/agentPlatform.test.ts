import test from 'node:test';
import assert from 'node:assert/strict';
import { getNichePreset } from './niches.js';
import {
  buildClaudeMcpConfigSnippet,
  buildHumanAlertSummary,
  computeAiAutonomyMetrics,
  createDefaultPlatformConfig,
  detectStalledLeads,
  evaluateNumberFilter,
  extractLinksFromText,
  normalizeExtendedWhatsAppMessage,
  parseImportedNumbers,
  resolveSuggestedFunnelStage,
  sanitizeWhatsAppMarkdownLinks,
  shouldRespondInGroup,
  simulateAgentSandboxReply,
  validateCronExpression,
  validateExternalToolInput,
  validateFunnelStages,
} from './agentPlatform.js';
import type { Lead } from './consortium.js';

const SAMPLE_LEADS: Lead[] = [
  {
    id: 'l-1',
    name: 'João Silva',
    phone: '+55 11 99999-1111',
    category: 'Imóvel',
    creditAmount: 300000,
    termMonths: 180,
    stage: 'proposta',
    aiPaused: false,
    lastInteraction: 'Ontem, 15:20',
    notes: '',
    messages: [
      { id: 'm1', sender: 'cliente', text: 'Quero simular carta de 300 mil', timestamp: '10:15' },
      { id: 'm2', sender: 'ia', text: 'Enviei sua proposta personalizada!', timestamp: '10:16' },
    ],
  },
  {
    id: 'l-2',
    name: 'Ana Paula',
    phone: '+55 11 98888-2222',
    category: 'Automóvel',
    creditAmount: 80000,
    termMonths: 60,
    stage: 'fechado',
    aiPaused: true,
    lastInteraction: 'Hoje, 14:10',
    notes: '',
    messages: [
      { id: 'm3', sender: 'cliente', text: 'Paguei o PIX', timestamp: '14:05' },
      { id: 'm4', sender: 'corretor', text: 'Confirmado, obrigado!', timestamp: '14:10' },
    ],
  },
];

test('extractLinksFromText and sanitizeWhatsAppMarkdownLinks separate URLs cleanly for audio replies', () => {
  const raw = 'Confira [sua fatura](https://app.exemplo.com/fatura/123) e também https://meet.google.com/abc-def.';
  const sanitized = sanitizeWhatsAppMarkdownLinks(raw);
  assert.ok(!sanitized.includes(']('));
  const { spokenText, links } = extractLinksFromText(sanitized);
  assert.deepEqual(links, ['https://app.exemplo.com/fatura/123', 'https://meet.google.com/abc-def']);
  assert.ok(!spokenText.includes('https://'));
});

test('evaluateNumberFilter respects only_respond, never_respond, and group mention bypass', () => {
  const onlyFilter = {
    mode: 'only_respond' as const,
    onlyRespondList: ['11999991111'],
    neverRespondList: [],
  };
  assert.equal(evaluateNumberFilter('5511999991111@s.whatsapp.net', onlyFilter).allowed, true);
  assert.equal(evaluateNumberFilter('5511977770000@s.whatsapp.net', onlyFilter).allowed, false);
  assert.equal(
    evaluateNumberFilter('5511977770000@s.whatsapp.net', onlyFilter, {
      isGroupMention: true,
      bypassOnlyRespondForMentions: true,
    }).allowed,
    true,
  );

  const neverFilter = {
    mode: 'never_respond' as const,
    onlyRespondList: [],
    neverRespondList: ['(11) 98888-2222'],
  };
  assert.equal(evaluateNumberFilter('+55 11 98888-2222', neverFilter).allowed, false);
  assert.equal(evaluateNumberFilter('+55 11 99999-1111', neverFilter).allowed, true);
});

test('parseImportedNumbers deduplicates and normalizes Brazilian numbers', () => {
  const parsed = parseImportedNumbers('11 99999-1111, +55 (11) 99999-1111\ninvalid; 21988887777');
  assert.deepEqual(parsed, ['5511999991111', '5521988887777']);
});

test('shouldRespondInGroup detects @bot mentions and custom keywords', () => {
  const cfg = {
    respondOnMention: true,
    mentionKeywords: ['@bot', 'consorcio'],
    bypassOnlyRespondForMentions: true,
    scheduledPosts: [],
  };
  assert.equal(shouldRespondInGroup('Oi @bot qual o valor?', [], '5511999990000@s.whatsapp.net', cfg), true);
  assert.equal(
    shouldRespondInGroup('Alguém responde?', ['5511999990000@s.whatsapp.net'], '5511999990000@s.whatsapp.net', cfg),
    true,
  );
  assert.equal(shouldRespondInGroup('Bom dia pessoal!', [], '5511999990000@s.whatsapp.net', cfg), false);
});

test('validateCronExpression validates 5-field cron schedules', () => {
  assert.equal(validateCronExpression('0 9 * * 1-5'), true);
  assert.equal(validateCronExpression('*/15 8-18 * * *'), true);
  assert.equal(validateCronExpression('invalid cron'), false);
});

test('validateFunnelStages enforces 2 to 10 stages and normalizes ids', () => {
  const tooFew = validateFunnelStages([{ id: 'a', name: 'Única', color: '#059669', aiHint: '', order: 0 }]);
  assert.equal(tooFew.valid, false);

  const ok = validateFunnelStages([
    { id: 'lead', name: 'Entrada', color: '#0284c7', aiHint: 'Novo contato', order: 0 },
    { id: 'win', name: 'Venda Fechada', color: '#059669', aiHint: 'Pagou PIX', order: 1 },
  ]);
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.stages.length, 2);
    assert.equal(ok.stages[1].order, 1);
  }
});

test('validateExternalToolInput blocks private/non-HTTPS URLs (SSRF safe)', () => {
  const blocked = validateExternalToolInput({
    name: 'ERP Local',
    description: 'Consulta local interna',
    method: 'GET',
    url: 'http://127.0.0.1:8080/internal',
  });
  assert.equal(blocked.valid, false);

  const allowed = validateExternalToolInput({
    name: 'Consulta Estoque',
    description: 'Verifica disponibilidade de produtos no ERP',
    method: 'POST',
    url: 'https://api.lojaexemplo.com.br/v1/estoque',
  });
  assert.equal(allowed.valid, true);
});

test('normalizeExtendedWhatsAppMessage understands sticker, location, contact, video, document, and poll', () => {
  assert.equal(normalizeExtendedWhatsAppMessage({ stickerMessage: {} })?.mediaType, 'sticker');
  assert.equal(
    normalizeExtendedWhatsAppMessage({ locationMessage: { name: 'Av Paulista' } })?.mediaType,
    'location',
  );
  assert.equal(
    normalizeExtendedWhatsAppMessage({ contactMessage: { displayName: 'Maria' } })?.mediaType,
    'contact',
  );
  assert.equal(
    normalizeExtendedWhatsAppMessage({ videoMessage: { caption: 'Olha o imóvel' } })?.mediaType,
    'video',
  );
  assert.equal(
    normalizeExtendedWhatsAppMessage({ documentMessage: { fileName: 'contrato.pdf' } })?.mediaType,
    'document',
  );
  const poll = normalizeExtendedWhatsAppMessage({
    pollCreationMessage: { name: 'Qual horário?', options: [{ optionName: '10h' }, { optionName: '15h' }] },
  });
  assert.equal(poll?.mediaType, 'poll');
  assert.ok(poll?.normalizedText.includes('10h'));
});

test('detectStalledLeads, computeAiAutonomyMetrics, and buildHumanAlertSummary work accurately', () => {
  const niche = getNichePreset('consorcio');
  const config = createDefaultPlatformConfig(niche, 'Prime Consórcios');

  const stalled = detectStalledLeads(SAMPLE_LEADS, 'Prime Consórcios');
  assert.equal(stalled.length, 1);
  assert.equal(stalled[0].leadId, 'l-1');
  assert.equal(stalled[0].priority, 'alta');

  const metrics = computeAiAutonomyMetrics(SAMPLE_LEADS, config.trainingItems);
  assert.ok(metrics.autonomyPercent >= 35 && metrics.autonomyPercent <= 98);
  assert.equal(metrics.weeklyAutonomySeries.length, 6);
  assert.equal(metrics.peakHours.length, 7);

  const summary = buildHumanAlertSummary(SAMPLE_LEADS[0], 'Cliente pediu desconto especial');
  assert.ok(summary.length <= 200);
  assert.ok(summary.includes('João Silva'));
});

test('simulateAgentSandboxReply routes team agents, triggers handoff, and builds Claude MCP snippet', () => {
  const niche = getNichePreset('consorcio');
  const config = createDefaultPlatformConfig(niche, 'Prime Consórcios');

  const salesTest = simulateAgentSandboxReply({
    message: 'Qual o valor e posso pagar no PIX?',
    systemPrompt: niche.systemPrompt,
    companyName: 'Prime Consórcios',
    team: config.agentTeam,
    funnel: config.customFunnel,
    handoff: config.handoff,
    trainingItems: config.trainingItems,
    separateLinksFromAudio: true,
  });
  assert.equal(salesTest.handoffTriggered, false);
  assert.ok(salesTest.activeAgentName.includes('Lucas'));

  const humanTest = simulateAgentSandboxReply({
    message: 'Quero falar com humano gerente agora',
    systemPrompt: niche.systemPrompt,
    companyName: 'Prime Consórcios',
    team: config.agentTeam,
    funnel: config.customFunnel,
    handoff: config.handoff,
    trainingItems: config.trainingItems,
    separateLinksFromAudio: true,
  });
  assert.equal(humanTest.handoffTriggered, true);
  assert.equal(humanTest.mascotMood, 'alert');

  const snippet = buildClaudeMcpConfigSnippet('https://app.zapsaaspro.com.br/', 'mcp_test_123');
  assert.ok(snippet.includes('https://app.zapsaaspro.com.br/api/mcp/rpc'));
  assert.ok(snippet.includes('Bearer mcp_test_123'));
});

test('simulateAgentSandboxReply handles receipt PDF attachments and resolves funnel stages semantically', () => {
  const niche = getNichePreset('consorcio');
  const config = createDefaultPlatformConfig(niche, 'Loja Teste');

  // Funnel without an explicit scheduling stage must NOT falsely suggest "Escolha Produto"
  const customFunnelNoSchedule = [
    { id: 's1', order: 1, name: 'Novo Lead', color: '#0ea5e9', aiHint: '' },
    { id: 's2', order: 2, name: 'Escolha Produto', color: '#6366f1', aiHint: '' },
    { id: 's3', order: 3, name: 'Proposta', color: '#f59e0b', aiHint: '' },
    { id: 's4', order: 4, name: 'Aguardando PIX', color: '#10b981', aiHint: '' },
  ];

  const scheduleNoMatch = simulateAgentSandboxReply({
    message: 'Quero agendar reunião',
    systemPrompt: niche.systemPrompt,
    companyName: 'Loja Teste',
    team: config.agentTeam,
    funnel: customFunnelNoSchedule,
    handoff: config.handoff,
    trainingItems: [],
    separateLinksFromAudio: true,
  });
  assert.equal(scheduleNoMatch.suggestedStage, undefined);
  assert.deepEqual(scheduleNoMatch.separatedLinks, ['https://meet.google.com/zap-demo']);

  // Funnel WITH an explicit scheduling stage matches it accurately regardless of position
  const customFunnelWithSchedule = [
    ...customFunnelNoSchedule,
    { id: 's5', order: 5, name: 'Reunião Agendada', color: '#14b8a6', aiHint: '' },
  ];
  assert.equal(
    resolveSuggestedFunnelStage('Quero agendar reunião', customFunnelWithSchedule),
    'Reunião Agendada',
  );

  // Receipt PDF attachment returns specific confirmation and matches payment stage
  const receiptTest = simulateAgentSandboxReply({
    message: 'Enviei um comprovante em PDF',
    systemPrompt: niche.systemPrompt,
    companyName: 'Loja Teste',
    team: config.agentTeam,
    funnel: customFunnelNoSchedule,
    handoff: config.handoff,
    trainingItems: [],
    separateLinksFromAudio: true,
  });
  assert.equal(receiptTest.handoffTriggered, false);
  assert.equal(receiptTest.mascotMood, 'happy');
  assert.ok(receiptTest.reply.toLowerCase().includes('comprovante'));
  assert.equal(receiptTest.suggestedStage, 'Aguardando PIX');
});

test('disabled TrainingQaItem entries are excluded from metrics and sandbox reply matching', () => {
  const niche = getNichePreset('consorcio');
  const config = createDefaultPlatformConfig(niche, 'Loja Toggle');
  const trainingItems = [
    {
      id: 'qa_enabled',
      question: 'Qual o prazo de entrega?',
      suggestedAnswer: 'Entregamos em até 3 dias úteis com rastreio.',
      category: 'Logística',
      confidence: 92,
      status: 'approved' as const,
      enabled: true,
      createdAt: '2026-12-27T10:00:00.000Z',
    },
    {
      id: 'qa_paused',
      question: 'Qual o valor do frete expresso?',
      suggestedAnswer: 'RESPOSTA_PAUSADA_NAO_USAR',
      category: 'Logística',
      confidence: 88,
      status: 'approved' as const,
      enabled: false,
      createdAt: '2026-12-27T10:00:00.000Z',
    },
    {
      id: 'qa_pending_paused',
      question: 'Aceita vale presente?',
      suggestedAnswer: 'Sim, aceitamos vale presente.',
      category: 'Pagamento',
      confidence: 70,
      status: 'pending' as const,
      enabled: false,
      createdAt: '2026-12-27T10:00:00.000Z',
    },
  ];

  const metrics = computeAiAutonomyMetrics([], trainingItems);
  assert.equal(metrics.approvedKnowledgeCount, 1);
  assert.equal(metrics.pendingTrainingCount, 0);

  const pausedReply = simulateAgentSandboxReply({
    message: 'Qual o valor do frete expresso?',
    systemPrompt: niche.systemPrompt,
    companyName: 'Loja Toggle',
    team: config.agentTeam,
    funnel: config.customFunnel,
    handoff: config.handoff,
    trainingItems,
    separateLinksFromAudio: false,
  });
  assert.equal(pausedReply.reply.includes('RESPOSTA_PAUSADA_NAO_USAR'), false);

  const activeReply = simulateAgentSandboxReply({
    message: 'Qual o prazo de entrega?',
    systemPrompt: niche.systemPrompt,
    companyName: 'Loja Toggle',
    team: config.agentTeam,
    funnel: config.customFunnel,
    handoff: config.handoff,
    trainingItems,
    separateLinksFromAudio: false,
  });
  assert.equal(activeReply.reply, 'Entregamos em até 3 dias úteis com rastreio.');
});


