import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPixCopyPaste,
  buildProposalCardSvg,
  calculateConsortiumSimulation,
  computePipelineMetrics,
  extractPhoneFromJid,
  filterLeads,
  normalizeWhatsAppDigits,
  phoneToWhatsAppJid,
  type Invoice,
  type Lead,
} from './consortium';
import { getNichePreset, NICHE_PRESETS } from './niches';

test('calculates consortium installments and embedded bid accurately', () => {
  const result = calculateConsortiumSimulation({
    mode: 'consorcio',
    category: 'imovel',
    creditAmount: 300000,
    termMonths: 180,
    adminFeePercent: 16,
    reserveFundPercent: 2,
    bidPercent: 30,
    embeddedBidPercent: 20,
  });

  assert.equal(result.totalRatePercent, 18);
  assert.equal(result.totalPayable, 354000);
  assert.equal(result.fullInstallment, 1966.67);
  assert.equal(result.halfInstallment, 983.34);
  assert.equal(result.totalBidValue, 90000);
  assert.equal(result.embeddedBidValue, 60000);
  assert.equal(result.ownResourceBidValue, 30000);
  assert.equal(result.netCreditLetter, 240000);
  assert.equal(result.postBidInstallment, 1474.86);
});

test('calculates universal commercial proposal mode with down payment and PIX discount', () => {
  const result = calculateConsortiumSimulation({
    mode: 'orcamento',
    category: 'implantes',
    creditAmount: 5000,
    termMonths: 10,
    adminFeePercent: 0,
    reserveFundPercent: 0,
    bidPercent: 20,
    embeddedBidPercent: 0,
  });

  assert.equal(result.totalPayable, 5000);
  assert.equal(result.halfInstallment, 4500);
  assert.equal(result.totalBidValue, 1000);
  assert.equal(result.netCreditLetter, 4000);
  assert.equal(result.postBidInstallment, 400);
});

test('provides 10 complete pre-configured SaaS niches with prompts, stages, and categories', () => {
  assert.equal(NICHE_PRESETS.length, 10);
  assert.equal(NICHE_PRESETS[0]?.id, 'ecommerce');
  assert.notEqual(NICHE_PRESETS[0]?.id, 'consorcio');
  assert.equal(NICHE_PRESETS[NICHE_PRESETS.length - 1]?.id, 'consorcio');
  for (const niche of NICHE_PRESETS) {
    assert.ok(niche.categories.length >= 4);
    assert.ok(niche.systemPrompt.length > 40);
    assert.ok(niche.seedLeads.length >= 1);
    for (const inv of niche.seedInvoices) {
      assert.doesNotMatch(inv.pixCode, /consorciobot/i);
    }
  }
  assert.equal(getNichePreset('clinica').name, 'Clínicas & Odontologia');
  assert.equal(getNichePreset('energia_solar').calculatorMode, 'orcamento');
});

test('normalizes Brazilian phone numbers to WhatsApp JIDs and formats them back', () => {
  assert.equal(normalizeWhatsAppDigits('(11) 99812-4410'), '5511998124410');
  assert.equal(phoneToWhatsAppJid('+55 51 98199-5600'), '5551981995600@s.whatsapp.net');
  assert.equal(extractPhoneFromJid('5551981995600:14@s.whatsapp.net'), '+55 51 98199-5600');
});

test('renders escaped multi-niche proposal SVG card with financial values', () => {
  const sim = calculateConsortiumSimulation({
    mode: 'orcamento',
    category: 'implantes',
    creditAmount: 6800,
    termMonths: 12,
    adminFeePercent: 0,
    reserveFundPercent: 0,
    bidPercent: 20,
    embeddedBidPercent: 0,
  });
  const svg = buildProposalCardSvg({
    companyName: 'Clínica Odonto & Saúde',
    nicheName: 'Clínicas & Odontologia',
    customerName: 'Ana & Carlos',
    categoryLabel: 'Implantes',
    simulation: sim,
  });

  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('Ana &amp; Carlos'));
  assert.ok(svg.includes('6.800,00'));
  assert.ok(svg.includes('12x'));
});

test('builds deterministic PIX copy-paste string with amount and normalized customer name', () => {
  const pix = buildPixCopyPaste('FAT-2026-001', 'José Álvares', 1490.5);
  assert.ok(pix.startsWith('000201'));
  assert.ok(pix.includes('1490.50'));
  assert.ok(pix.includes('JOSE ALVARES'));
});

test('filters leads and computes pipeline metrics accurately', () => {
  const leads: Lead[] = [
    {
      id: 'L1',
      name: 'Ana',
      phone: '11999990001',
      category: 'imovel',
      creditAmount: 300000,
      termMonths: 180,
      stage: 'proposta',
      aiPaused: false,
      lastInteraction: 'Agora',
      notes: 'FGTS',
      messages: [],
    },
    {
      id: 'L2',
      name: 'Bruno',
      phone: '11999990002',
      category: 'automovel',
      creditAmount: 100000,
      termMonths: 72,
      stage: 'fechado',
      aiPaused: true,
      lastInteraction: 'Agora',
      notes: '',
      messages: [],
    },
  ];
  const invoices: Invoice[] = [
    {
      id: 'FAT-1',
      leadId: 'L1',
      customerName: 'Ana',
      description: 'Adesão',
      amount: 1200,
      dueDate: '2026-12-20',
      status: 'pendente',
      pixCode: 'pix-1',
      boletoLine: '23790',
    },
    {
      id: 'FAT-2',
      leadId: 'L2',
      customerName: 'Bruno',
      description: 'Primeira Parcela',
      amount: 1850,
      dueDate: '2026-12-05',
      status: 'pago',
      pixCode: 'pix-2',
      boletoLine: '23791',
    },
  ];

  assert.equal(filterLeads(leads, 'fgts', 'todos', 'todas').length, 1);
  const metrics = computePipelineMetrics(leads, invoices);
  assert.equal(metrics.totalLeads, 2);
  assert.equal(metrics.activeAiCount, 1);
  assert.equal(metrics.pipelineCreditVolume, 300000);
  assert.equal(metrics.closedCreditVolume, 100000);
  assert.equal(metrics.pendingInvoicesAmount, 1200);
  assert.equal(metrics.paidInvoicesAmount, 1850);
});

test('validates TTS voice tones, clamps speech speed, and builds localized speech styles', async () => {
  const {
    TTS_VOICE_TONE_SPECS,
    TTS_SPEED_MIN,
    TTS_SPEED_MAX,
    TTS_SPEED_PRESETS,
    isValidTtsTone,
    clampTtsSpeed,
    describeTtsSpeed,
    buildTtsSpeechStyle,
  } = await import('./consortium');

  assert.equal(TTS_VOICE_TONE_SPECS.length, 5);
  assert.deepEqual([...TTS_SPEED_PRESETS], [0.85, 1.0, 1.15, 1.25]);

  assert.equal(isValidTtsTone('consultivo'), true);
  assert.equal(isValidTtsTone('entusiasmado'), true);
  assert.equal(isValidTtsTone('invalido'), false);
  assert.equal(isValidTtsTone(123), false);

  assert.equal(clampTtsSpeed(0.2), TTS_SPEED_MIN);
  assert.equal(clampTtsSpeed(2.8), TTS_SPEED_MAX);
  assert.equal(clampTtsSpeed('1.15'), 1.15);
  assert.equal(clampTtsSpeed('abc'), 1.0);

  assert.equal(describeTtsSpeed(0.85), 'Mais pausado');
  assert.equal(describeTtsSpeed(1.0), 'Ritmo natural');
  assert.equal(describeTtsSpeed(1.15), 'Ritmo ágil');
  assert.equal(describeTtsSpeed(1.4), 'Bem rápido');

  const slowStyle = buildTtsSpeechStyle('calmo', 0.8);
  assert.ok(slowStyle.toLowerCase().includes('sereno'));
  assert.ok(slowStyle.toLowerCase().includes('devagar'));

  const fastStyle = buildTtsSpeechStyle('entusiasmado', 1.25);
  assert.ok(fastStyle.toLowerCase().includes('energético'));
  assert.ok(fastStyle.toLowerCase().includes('ágil'));
});

test('computes real-time CRM funnel conversion rates, step drop-offs, and bottleneck accurately', async () => {
  const { computeFunnelConversionStats } = await import('./consortium');

  const sampleLeads: Lead[] = [
    {
      id: 'L1',
      name: 'Lead Novo',
      phone: '11999990001',
      category: 'imovel',
      creditAmount: 200000,
      termMonths: 180,
      stage: 'novo',
      aiPaused: false,
      lastInteraction: 'Agora',
      notes: '',
      messages: [],
    },
    {
      id: 'L2',
      name: 'Lead Qualificado',
      phone: '11999990002',
      category: 'imovel',
      creditAmount: 250000,
      termMonths: 180,
      stage: 'qualificado',
      aiPaused: false,
      lastInteraction: 'Agora',
      notes: '',
      messages: [],
    },
    {
      id: 'L3',
      name: 'Lead Simulação',
      phone: '11999990003',
      category: 'automovel',
      creditAmount: 100000,
      termMonths: 72,
      stage: 'simulacao',
      aiPaused: false,
      lastInteraction: 'Agora',
      notes: '',
      messages: [],
    },
    {
      id: 'L4',
      name: 'Lead Proposta',
      phone: '11999990004',
      category: 'automovel',
      creditAmount: 150000,
      termMonths: 72,
      stage: 'proposta',
      aiPaused: false,
      lastInteraction: 'Agora',
      notes: '',
      messages: [],
    },
    {
      id: 'L5',
      name: 'Lead Fechado',
      phone: '11999990005',
      category: 'imovel',
      creditAmount: 300000,
      termMonths: 180,
      stage: 'fechado',
      aiPaused: false,
      lastInteraction: 'Agora',
      notes: '',
      messages: [],
    },
  ];

  const stats = computeFunnelConversionStats(sampleLeads, {
    novo: 'Novo Contato',
    qualificado: 'Triagem',
    simulacao: 'Avaliação',
    proposta: 'Orçamento',
    fechado: 'Agendado',
  });

  assert.equal(stats.totalLeads, 5);
  assert.equal(stats.closedLeads, 1);
  assert.equal(stats.overallConversionPercent, 20);
  assert.equal(stats.qualifiedRatePercent, 80);
  assert.equal(stats.avgTicketBRL, 200000);

  // Reached counts: 5 -> 4 -> 3 -> 2 -> 1
  assert.deepEqual(
    stats.stages.map((s) => s.reachedCount),
    [5, 4, 3, 2, 1],
  );
  assert.deepEqual(
    stats.stages.map((s) => s.conversionFromTopPercent),
    [100, 80, 60, 40, 20],
  );
  assert.deepEqual(
    stats.stages.map((s) => s.stepConversionPercent),
    [100, 80, 75, 66.7, 50],
  );
  assert.equal(stats.stages[4].label, 'Agendado');
  assert.equal(stats.bottleneckStage?.stage, 'fechado');
  assert.equal(stats.bottleneckStage?.stepConversionPercent, 50);

  // Empty state safety (no NaN or Infinity)
  const emptyStats = computeFunnelConversionStats([]);
  assert.equal(emptyStats.totalLeads, 0);
  assert.equal(emptyStats.overallConversionPercent, 0);
  assert.equal(emptyStats.qualifiedRatePercent, 0);
  assert.equal(emptyStats.avgTicketBRL, 0);
  assert.equal(emptyStats.bottleneckStage, null);
  for (const st of emptyStats.stages) {
    assert.equal(Number.isFinite(st.conversionFromTopPercent), true);
    assert.equal(Number.isFinite(st.stepConversionPercent), true);
    assert.equal(st.conversionFromTopPercent, 0);
  }
});

test('filters funnel leads by query, category, AI mode, and value and computes funnel health insight', async () => {
  const {
    computeFunnelConversionStats,
    computeFunnelHealthInsight,
    extractFunnelCategories,
    filterLeadsForFunnel,
  } = await import('./consortium');

  const leads: Lead[] = [
    {
      id: 'F1',
      name: 'João Silva',
      phone: '11999991111',
      category: 'Imóvel',
      creditAmount: 250000,
      termMonths: 180,
      stage: 'proposta',
      aiPaused: false,
      assignee: 'Maria',
      tags: ['quente', 'FGTS'],
      lastInteraction: 'Agora',
      notes: 'Solicitou simulação',
      messages: [],
    },
    {
      id: 'F2',
      name: 'Carla Mendes',
      phone: '11999992222',
      category: 'Automóvel',
      creditAmount: 0,
      termMonths: 72,
      stage: 'novo',
      aiPaused: true,
      assignee: 'Pedro',
      lastInteraction: 'Agora',
      notes: 'Atendimento humano',
      messages: [],
    },
    {
      id: 'F3',
      name: 'Rafael Costa',
      phone: '11999993333',
      category: 'Imóvel',
      creditAmount: 400000,
      termMonths: 180,
      stage: 'fechado',
      aiPaused: false,
      assignee: 'Maria',
      lastInteraction: 'Agora',
      notes: 'Fechou contrato',
      messages: [],
    },
  ];

  assert.deepEqual(extractFunnelCategories(leads), ['Automóvel', 'Imóvel']);
  assert.equal(filterLeadsForFunnel(leads, { query: 'joao' }).length, 1);
  assert.equal(filterLeadsForFunnel(leads, { query: 'fgts' }).length, 1);
  assert.equal(filterLeadsForFunnel(leads, { category: 'Imóvel' }).length, 2);
  assert.equal(filterLeadsForFunnel(leads, { aiMode: 'ia_ativa' }).length, 2);
  assert.equal(filterLeadsForFunnel(leads, { aiMode: 'humano' }).length, 1);
  assert.equal(filterLeadsForFunnel(leads, { onlyWithValue: true }).length, 2);

  const summary = computeFunnelConversionStats(leads);
  const health = computeFunnelHealthInsight(summary);
  assert.equal(health.openPipelineBRL, 250000);
  assert.equal(health.closedVolumeBRL, 400000);
  assert.equal(health.avgClosedTicketBRL, 400000);
  assert.equal(health.totalVolumeBRL, 650000);
  assert.equal(health.activeStagesCount, 3);
});
