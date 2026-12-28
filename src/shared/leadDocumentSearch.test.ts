import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectDocumentKind,
  extractLeadDocuments,
  formatDocumentBr,
  isValidCnpj,
  isValidCpf,
  normalizeDocumentDigits,
  searchLeadsByDocument,
  type LeadDocumentSearchCandidate,
} from './leadDocumentSearch.js';

function makeCandidate(
  id: string,
  name: string,
  overrides: Partial<LeadDocumentSearchCandidate['lead']> = {},
  tenantId = 't1',
): LeadDocumentSearchCandidate {
  return {
    tenantId,
    tenantName: tenantId === 't1' ? 'Tenant Alpha' : 'Tenant Beta',
    tenantSlug: tenantId,
    nicheName: 'Consórcios',
    planId: 'pro',
    licenseStatus: 'ativa',
    lead: {
      id,
      name,
      phone: '5511999990000',
      category: 'Imóvel',
      creditAmount: 100000,
      termMonths: 120,
      stage: 'qualificado',
      aiPaused: false,
      lastInteraction: '2026-12-27',
      notes: '',
      messages: [],
      ...overrides,
    },
  };
}

test('normalizeDocumentDigits and formatDocumentBr mask CPF and CNPJ properly', () => {
  assert.equal(normalizeDocumentDigits('529.982.247-25'), '52998224725');
  assert.equal(formatDocumentBr('52998224725'), '529.982.247-25');
  assert.equal(formatDocumentBr('11222333000181'), '11.222.333/0001-81');
  assert.equal(detectDocumentKind('52998224725'), 'cpf');
  assert.equal(detectDocumentKind('11222333000181'), 'cnpj');
  assert.equal(detectDocumentKind('52998'), 'partial');
  assert.equal(detectDocumentKind('12'), 'invalid');
});

test('isValidCpf and isValidCnpj validate real check digits and reject repeats', () => {
  assert.equal(isValidCpf('529.982.247-25'), true);
  assert.equal(isValidCpf('529.982.247-26'), false);
  assert.equal(isValidCpf('111.111.111-11'), false);
  assert.equal(isValidCnpj('11.222.333/0001-81'), true);
  assert.equal(isValidCnpj('11.222.333/0001-82'), false);
  assert.equal(isValidCnpj('00.000.000/0000-00'), false);
});

test('extractLeadDocuments finds CPF/CNPJ in customFields, notes, text messages, and audio transcripts', () => {
  const docs = extractLeadDocuments({
    id: 'l1',
    name: 'Carlos',
    phone: '5511999991111',
    category: 'Auto',
    creditAmount: 80000,
    termMonths: 60,
    stage: 'proposta',
    aiPaused: false,
    lastInteraction: '2026-12-27',
    customFields: { cpf_cliente: '52998224725' },
    notes: 'Empresa parceira CNPJ 11.222.333/0001-81',
    messages: [
      {
        id: 'm1',
        sender: 'cliente',
        text: 'Meu sócio usa 52998224725 também',
        timestamp: '10:00',
      },
      {
        id: 'm2',
        sender: 'cliente',
        text: '',
        transcript: 'Pode faturar no 11444777000161 por favor',
        timestamp: '10:01',
      },
    ],
  });

  assert.equal(docs.length, 3);
  assert.equal(docs[0].source, 'custom_field');
  assert.equal(docs[0].formatted, '529.982.247-25');
  assert.equal(docs[1].source, 'notes');
  assert.equal(docs[1].formatted, '11.222.333/0001-81');
  assert.equal(docs[2].source, 'message');
  assert.equal(docs[2].formatted, '11.444.777/0001-61');
});

test('searchLeadsByDocument ranks exact before prefix before contains and requires 3+ digits', () => {
  const candidates = [
    makeCandidate('contains', 'Lead Contém', { notes: 'Doc 99529982247' }),
    makeCandidate('prefix', 'Lead Prefixo', { customFields: { cpf: '52998224700' } }),
    makeCandidate('exact', 'Lead Exato', { customFields: { cpf: '529.982.247-25' } }, 't2'),
  ];

  const tooShort = searchLeadsByDocument(candidates, '52');
  assert.equal(tooShort.totalMatches, 0);

  const full = searchLeadsByDocument(candidates, '529.982.247-25', { scope: 'all_tenants' });
  assert.equal(full.isCheckDigitValid, true);
  assert.equal(full.totalMatches, 1);
  assert.equal(full.results[0].leadId, 'exact');
  assert.equal(full.results[0].matchType, 'exact');
  assert.equal(full.results[0].tenantName, 'Tenant Beta');

  const partial = searchLeadsByDocument(candidates, '529982');
  assert.equal(partial.totalMatches, 3);
  assert.equal(partial.results[0].matchType, 'prefix');
  assert.equal(partial.results[1].matchType, 'prefix');
  assert.equal(partial.results[2].leadId, 'contains');
  assert.equal(partial.results[2].matchType, 'contains');
});
