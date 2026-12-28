import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAgentPerformanceCsv,
  buildAgentPerformanceReport,
} from './agentPerformanceReport.js';
import { createDefaultMascotSalesBrain } from './mascotSalesBrain.js';
import type { Lead } from './consortium.js';
import type { AgentTeamMember } from './agentPlatform.js';

test('buildAgentPerformanceReport computes per-agent funnel metrics, mascot counts, and CSV', () => {
  const team: AgentTeamMember[] = [
    {
      id: 'ag-entry',
      name: 'Bia Triagem',
      role: 'Recepção',
      objective: 'Receber leads',
      prompt: 'Seja objetiva',
      handoffTriggers: [],
      isEntryAgent: true,
      enabled: true,
    },
    {
      id: 'ag-closer',
      name: 'Lucas Fechador',
      role: 'Fechamento',
      objective: 'Fechar PIX',
      prompt: 'Feche no PIX',
      promptEnabled: false,
      handoffTriggers: ['pix', 'boleto'],
      isEntryAgent: false,
      enabled: true,
    },
  ];

  const leads: Lead[] = [
    {
      id: 'l-1',
      name: 'Maria',
      phone: '11999990001',
      jid: '5511999990001@s.whatsapp.net',
      category: 'imovel',
      stage: 'fechado',
      creditAmount: 100000,
      termMonths: 120,
      lastInteraction: 'Hoje',
      aiPaused: false,
      notes: 'Pagou no pix',
      messages: [
        { id: 'm1', sender: 'cliente', text: 'Quero pagar no pix', timestamp: '10:00' },
        { id: 'm2', sender: 'ia', text: 'Segue chave PIX!', timestamp: '10:01' },
      ],
    },
    {
      id: 'l-2',
      name: 'João',
      phone: '11999990002',
      jid: '5511999990002@s.whatsapp.net',
      category: 'auto',
      stage: 'novo',
      creditAmount: 50000,
      termMonths: 60,
      lastInteraction: 'Hoje',
      aiPaused: false,
      notes: '',
      messages: [{ id: 'm3', sender: 'ia', text: 'Olá João!', timestamp: '11:00' }],
    },
  ];

  const brain = createDefaultMascotSalesBrain('t1', 'Empresa Teste');
  brain.profile.enabled = false;

  const report = buildAgentPerformanceReport({
    leads,
    agentTeam: team,
    trainingItems: [
      {
        id: 'qa1',
        question: 'Tem garantia?',
        suggestedAnswer: 'Sim, 1 ano.',
        category: 'Geral',
        confidence: 90,
        status: 'approved',
        enabled: true,
        createdAt: '2026-12-27T10:00:00.000Z',
      },
    ],
    mascotBrain: brain,
  });

  assert.equal(report.totalLeads, 2);
  assert.equal(report.totalClosed, 1);
  assert.equal(report.overallConversionPct, 50);

  const lucas = report.agents.find((a) => a.agentId === 'ag-closer')!;
  assert.equal(lucas.conversationsCount, 1);
  assert.equal(lucas.closedCount, 1);
  assert.equal(lucas.conversionRatePct, 100);
  assert.equal(lucas.promptActive, false);

  const bia = report.agents.find((a) => a.agentId === 'ag-entry')!;
  assert.equal(bia.conversationsCount, 1);
  assert.equal(bia.closedCount, 0);

  assert.equal(report.mascot.enabled, false);
  assert.equal(report.mascot.approvedKnowledgeCount, 1);

  const csv = buildAgentPerformanceCsv(report);
  assert.match(csv, /Lucas Fechador/);
  assert.match(csv, /Bia Triagem/);
});
