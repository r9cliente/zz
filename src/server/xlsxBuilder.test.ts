import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  buildXlsxBuffer,
  columnIndexToLetters,
  sanitizeSheetName,
} from './xlsxBuilder.js';
import { buildProfileConsolidatedWorkbook } from './profileExportService.js';
import type { TenantRecord } from '../shared/tenants.js';

function listZipEntries(zipBuf: Buffer): Map<string, string> {
  const entries = new Map<string, string>();
  let offset = 0;
  while (offset + 30 <= zipBuf.length) {
    const sig = zipBuf.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;
    const method = zipBuf.readUInt16LE(offset + 8);
    const compSize = zipBuf.readUInt32LE(offset + 18);
    const nameLen = zipBuf.readUInt16LE(offset + 26);
    const extraLen = zipBuf.readUInt16LE(offset + 28);
    const name = zipBuf.subarray(offset + 30, offset + 30 + nameLen).toString('utf-8');
    const dataStart = offset + 30 + nameLen + extraLen;
    const raw = zipBuf.subarray(dataStart, dataStart + compSize);
    const content = method === 8 ? zlib.inflateRawSync(raw) : raw;
    entries.set(name, content.toString('utf-8'));
    offset = dataStart + compSize;
  }
  return entries;
}

const sampleTenant: TenantRecord = {
  id: 'tenant-demo',
  slug: 'clinica-alpha',
  companyName: 'Clínica Alpha & Cia <LTDA>',
  ownerName: 'Papai Spy',
  ownerEmail: 'admin@example.com',
  ownerPhone: '5511999999999',
  nicheId: 'consorcio',
  planId: 'pro',
  licenseKey: 'ZAP-DEMO-1234',
  licenseStatus: 'ativa',
  graceHours: 48,
  createdAt: '2026-10-01T12:00:00.000Z',
  expiresAt: '2027-02-01T12:00:00.000Z',
  telemetry: {
    messagesText: 340,
    audiosProcessed: 18,
    imagesProcessed: 12,
    leadsTotal: 1,
    activeSessions: 2,
    aiRepliesCount: 210,
    avgLatencyMs: 850,
    uptimePercent: 99.8,
    lastHeartbeatAt: '2026-12-27T12:00:00.000Z',
    agentVersion: '1.0.0',
  },
};

test('columnIndexToLetters handles single and multi-letter columns', () => {
  assert.equal(columnIndexToLetters(0), 'A');
  assert.equal(columnIndexToLetters(25), 'Z');
  assert.equal(columnIndexToLetters(26), 'AA');
  assert.equal(columnIndexToLetters(27), 'AB');
});

test('sanitizeSheetName removes forbidden chars, caps at 31, and deduplicates', () => {
  const used = new Set<string>();
  const a = sanitizeSheetName('Relatório: 2026/2027 * [VIP] Super Longo Demais', used);
  assert.ok(a.length <= 31);
  assert.ok(!/[:\\/?*[\]]/.test(a));
  const b = sanitizeSheetName('Relatório: 2026/2027 * [VIP] Super Longo Demais', used);
  assert.notEqual(a.toLowerCase(), b.toLowerCase());
  assert.ok(b.length <= 31);
});

test('buildXlsxBuffer generates valid OOXML archive and escapes XML characters', () => {
  const buf = buildXlsxBuffer({
    title: 'Teste & Export',
    sheets: [
      {
        name: 'Dados',
        columns: ['Nome', 'Valor', 'Qtd', 'Obs'],
        columnStyles: ['default', 'currency', 'integer', 'wrap'],
        rows: [['Ana & <Bob> "1"\u0007', 1234.5, 7, 'Linha 1\nLinha 2']],
      },
    ],
  });

  assert.equal(buf.subarray(0, 4).toString('binary'), 'PK\x03\x04');
  const entries = listZipEntries(buf);
  for (const required of [
    '[Content_Types].xml',
    '_rels/.rels',
    'docProps/core.xml',
    'docProps/app.xml',
    'xl/workbook.xml',
    'xl/_rels/workbook.xml.rels',
    'xl/styles.xml',
    'xl/worksheets/sheet1.xml',
  ]) {
    assert.ok(entries.has(required), `Missing ${required}`);
  }

  const sheetXml = entries.get('xl/worksheets/sheet1.xml')!;
  assert.ok(sheetXml.includes('Ana &amp; &lt;Bob&gt; &quot;1&quot;'));
  assert.ok(!sheetXml.includes('\u0007'));
  assert.ok(sheetXml.includes('<v>1234.5</v>'));
  assert.ok(sheetXml.includes('<v>7</v>'));
  assert.ok(sheetXml.includes('xml:space="preserve"'));
});

test('buildProfileConsolidatedWorkbook gates cross-tenant sheets strictly to Super Admin', () => {
  const regular = buildProfileConsolidatedWorkbook({
    isSuperAdmin: false,
    ownerDisplayName: 'Gestor Local',
    ownerEmail: 'user@example.com',
    whatsappConnected: true,
    activeTenant: sampleTenant,
    activeNicheName: 'Consórcios',
    leads: [
      {
        id: 'lead-1',
        name: 'Maria',
        phone: '5511888888888',
        category: 'Imóvel',
        creditAmount: 250000,
        termMonths: 180,
        stage: 'proposta',
        aiPaused: false,
        lastInteraction: '2026-12-27',
        notes: 'Interesse alto',
        tags: ['quente'],
        messages: [],
      },
    ],
    invoices: [
      {
        id: 'inv-1',
        leadId: 'lead-1',
        customerName: 'Maria',
        description: 'Entrada',
        amount: 5000,
        dueDate: '2027-01-10',
        status: 'pendente',
        pixCode: '000201',
        boletoLine: '34191',
      },
    ],
    quickNotes: [
      {
        id: 'n1',
        text: 'Ligar amanhã',
        createdAt: '2026-12-27T10:00:00.000Z',
        done: false,
        pinned: true,
      },
    ],
    exportedAt: new Date('2026-12-27T15:00:00.000Z'),
  });

  assert.deepEqual(regular.sheetNames, [
    'Resumo',
    'Leads Workspace',
    'Faturas Workspace',
    'Anotações Rápidas',
  ]);
  assert.match(regular.filename, /^zapsaas-dados-consolidados-clinica-alpha-2026-12-27\.xlsx$/);

  const superAdmin = buildProfileConsolidatedWorkbook({
    isSuperAdmin: true,
    ownerDisplayName: 'Papai Spy',
    ownerEmail: 'r9cliente@gmail.com',
    whatsappConnected: true,
    activeTenant: sampleTenant,
    activeNicheName: 'Consórcios',
    leads: [],
    invoices: [],
    quickNotes: [],
    allTenants: [sampleTenant],
    superCrm: {
      leads: [],
      summary: {
        totalLeads: 0,
        totalPipelineValue: 0,
        closedValue: 0,
        closedCount: 0,
        activeLeadsCount: 0,
        waitingReplyCount: 0,
        aiPausedCount: 0,
        tenantsWithLeadsCount: 0,
        totalTenantsCount: 1,
        byStage: {
          novo: { count: 0, value: 0 },
          qualificado: { count: 0, value: 0 },
          simulacao: { count: 0, value: 0 },
          proposta: { count: 0, value: 0 },
          fechado: { count: 0, value: 0 },
        },
        byTenant: [],
      },
      generatedAt: '2026-12-27T15:00:00.000Z',
    },
    exportedAt: new Date('2026-12-27T15:00:00.000Z'),
  });

  assert.ok(superAdmin.sheetNames.includes('Todos os Tenants'));
  assert.ok(superAdmin.sheetNames.includes('Super CRM'));
  assert.match(superAdmin.filename, /^zapsaas-consolidado-global-clinica-alpha-2026-12-27\.xlsx$/);
});
