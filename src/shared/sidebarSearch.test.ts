import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectSidebarQueryKind,
  formatCepBr,
  mergeRemoteDocumentSuggestions,
  searchSidebarIndex,
  normalizeSearchText,
  extractSearchDigits,
  type SidebarSearchIndexSource,
} from './sidebarSearch';

const sampleSource: SidebarSearchIndexSource = {
  navItems: [
    { key: 'dashboard_ia', label: 'Dashboard', group: 'root', badge: 'NOVO' },
    { key: 'crm', label: 'Kanban / CRM', group: 'operacao' },
    { key: 'catalogo', label: 'Catálogo Business', group: 'operacao' },
    { key: 'faturas', label: 'Faturas e PIX', group: 'operacao' },
    { key: 'configuracoes', label: 'WhatsApp e IA', group: 'conectar' },
    { key: 'webhooks', label: 'Webhooks', group: 'conectar' },
  ],
  leads: [
    {
      id: 'lead-1',
      name: 'Bruno Carvalho',
      phone: '+55 (11) 99876-5432',
      category: 'Imóveis',
      creditAmount: 85000,
      termMonths: 120,
      stage: 'proposta',
      aiPaused: false,
      lastInteraction: '2026-12-14T10:00:00Z',
      notes: 'Cliente interessado em entrega no CEP 01310-100 - Avenida Paulista, São Paulo',
      customFields: {
        cpf: '529.982.247-25',
      },
      messages: [
        {
          id: 'm1',
          sender: 'cliente',
          text: 'Meu CEP é 01310-100 e quero cotação de 85 mil.',
          timestamp: '2026-12-14T10:00:00Z',
        },
      ],
    },
    {
      id: 'lead-2',
      name: 'Mariana Souza',
      phone: '+55 (21) 98111-2233',
      category: 'Auto',
      creditAmount: 42000,
      termMonths: 60,
      stage: 'novo',
      aiPaused: false,
      lastInteraction: '2026-12-14T11:00:00Z',
      notes: 'Moradora de Campinas SP - CNPJ 11.222.333/0001-81',
      messages: [],
    },
  ],
  invoices: [
    {
      id: 'INV-2040',
      leadId: 'lead-1',
      customerName: 'Bruno Carvalho',
      description: 'Adesão Plano Imóvel 85k',
      amount: 1490.5,
      dueDate: '2026-12-20',
      status: 'pago',
      pixCode: '00020126580014BR.GOV.BCB.PIX',
      boletoLine: '23793.38128 60000.000003',
    },
  ],
  catalogItems: [
    {
      id: 'cat-1',
      retailerId: 'SKU-NIKE-99',
      name: 'Tênis Runner Pro Preto',
      description: 'Amortecimento responsivo para corrida',
      category: 'Calçados',
      priceBRL: 499.9,
      currency: 'BRL',
      availability: 'in_stock',
      isHidden: false,
      source: 'manual',
      manualPriority: 90,
      offersCount: 15,
      clicksCount: 9,
      salesCount: 4,
      revenueBRL: 1999.6,
      syncedAt: '2026-12-14T08:00:00Z',
      rank: 1,
      rankingScore: 92,
      conversionRatePercent: 26,
      isEligibleForSales: true,
      rankReason: 'Top conversão',
    },
  ],
  sessions: [
    {
      id: 'sess-1',
      name: 'Comercial Principal',
      phone: '5511977778888',
      connectedPhone: '+55 11 97777-8888',
      status: 'conectado',
      lastSync: '2026-12-14T12:00:00Z',
      qrPayload: '',
      messagesToday: 42,
      engine: 'baileys',
    },
  ],
  activeTenant: {
    id: 'tenant-1',
    slug: 'loja-teste',
    companyName: 'Loja Central Paulista',
    ownerName: 'Marcos Silva',
    ownerEmail: 'marcos@lojacentral.com.br',
    ownerPhone: '11988887777',
    nicheId: 'ecommerce',
    planId: 'pro',
    licenseKey: 'LIC-PRO-001',
    licenseStatus: 'ativa',
    graceHours: 72,
    createdAt: '2026-12-01T00:00:00Z',
    expiresAt: '2027-01-01T00:00:00Z',
    telemetry: {
      messagesText: 100,
      audiosProcessed: 10,
      imagesProcessed: 5,
      leadsTotal: 2,
      activeSessions: 1,
      aiRepliesCount: 80,
      avgLatencyMs: 900,
      uptimePercent: 99.9,
      lastHeartbeatAt: '2026-12-14T12:00:00Z',
      agentVersion: '1.0.0',
    },
    knowledgeBase: {
      profile: {
        cityRegion: 'Curitiba - PR, CEP 80010-000',
        cnpj: '12.345.678/0001-90',
        communicationTone: 'consultivo',
        socialLinks: {},
        referenceUrls: [],
      },
      sources: [],
      operationalBriefing: '',
      leadHandlingGuidelines: [],
      extractedKeywords: ['entrega expressa', 'curitiba'],
      scanStatus: 'concluido',
    },
  },
};

test('normalizeSearchText strips accents and collapses spaces', () => {
  assert.equal(normalizeSearchText('  Catálogo   São Paulo '), 'catalogo sao paulo');
  assert.equal(extractSearchDigits('(11) 99876-5432'), '11998765432');
});

test('empty query returns all nav items and zero record results', () => {
  const result = searchSidebarIndex('   ', sampleSource);
  assert.equal(result.matchedNavKeys.length, sampleSource.navItems.length);
  assert.equal(result.records.length, 0);
});

test('filters menu items by accent-insensitive name and domain keywords', () => {
  const byCatalog = searchSidebarIndex('catalogo', sampleSource);
  assert.ok(byCatalog.matchedNavKeys.includes('catalogo'));

  const byKeyword = searchSidebarIndex('pipeline', sampleSource);
  assert.ok(byKeyword.matchedNavKeys.includes('crm'));

  const byPix = searchSidebarIndex('pix', sampleSource);
  assert.ok(byPix.matchedNavKeys.includes('faturas'));
  assert.ok(byPix.records.some((r) => r.category === 'venda' && r.id === 'venda:INV-2040'));
});

test('finds leads by name, phone digits, CEP, city, and numeric value', () => {
  const byPhone = searchSidebarIndex('11998765432', sampleSource);
  assert.ok(byPhone.records.some((r) => r.id === 'lead:lead-1'));

  const byCepNoDash = searchSidebarIndex('01310100', sampleSource);
  const cepLead = byCepNoDash.records.find((r) => r.id === 'lead:lead-1');
  assert.ok(cepLead);
  assert.equal(cepLead.matchedHint, 'CEP 01310-100');

  const byCity = searchSidebarIndex('Campinas', sampleSource);
  assert.ok(byCity.records.some((r) => r.id === 'lead:lead-2'));

  const byValue = searchSidebarIndex('85000', sampleSource);
  assert.ok(byValue.records.some((r) => r.id === 'lead:lead-1'));
});

test('finds catalog items, invoices, WhatsApp numbers, and company location/CEP', () => {
  const bySku = searchSidebarIndex('SKU-NIKE-99', sampleSource);
  assert.ok(bySku.records.some((r) => r.category === 'item' && r.id === 'item:cat-1'));

  const byPrice = searchSidebarIndex('1490', sampleSource);
  assert.ok(byPrice.records.some((r) => r.category === 'venda' && r.id === 'venda:INV-2040'));

  const bySessionNumber = searchSidebarIndex('97777-8888', sampleSource);
  assert.ok(bySessionNumber.records.some((r) => r.category === 'numero' && r.id === 'numero:sess-1'));

  const byCompanyCep = searchSidebarIndex('80010000', sampleSource);
  assert.ok(byCompanyCep.records.some((r) => r.category === 'local'));
});

test('returns empty result cleanly when nothing matches', () => {
  const result = searchSidebarIndex('termo-inexistente-xyz-999', sampleSource);
  assert.equal(result.matchedNavKeys.length, 0);
  assert.equal(result.records.length, 0);
  assert.equal(result.autocompleteSuggestions.length, 0);
  assert.equal(result.totalCount, 0);
});

test('detectSidebarQueryKind and formatCepBr identify document, cep, phone, and name inputs', () => {
  assert.equal(formatCepBr('01310100'), '01310-100');
  assert.equal(detectSidebarQueryKind('Larissa'), 'name');
  assert.equal(detectSidebarQueryKind('01310100'), 'cep');
  assert.equal(detectSidebarQueryKind('01310-100'), 'cep');
  assert.equal(detectSidebarQueryKind('52998224725'), 'document');
  assert.equal(detectSidebarQueryKind('11.222.333/0001-81'), 'document');
  assert.equal(detectSidebarQueryKind('+55 (11) 99876-5432'), 'phone');
  assert.equal(detectSidebarQueryKind('11998765432'), 'phone');
  assert.equal(detectSidebarQueryKind('abc', 'cep'), 'cep');
});

test('supports dedicated CPF/CNPJ, name, CEP, and phone quick filters with autocomplete', () => {
  // CPF in 'all' mode
  const byCpfAll = searchSidebarIndex('52998224725', sampleSource);
  assert.equal(byCpfAll.records[0]?.id, 'lead:lead-1');
  assert.equal(byCpfAll.autocompleteSuggestions[0]?.matchKind, 'cpf');
  assert.equal(byCpfAll.autocompleteSuggestions[0]?.displayMatch, '529.982.247-25');
  assert.equal(byCpfAll.autocompleteSuggestions[0]?.isExact, true);
  assert.equal(byCpfAll.autocompleteSuggestions[0]?.isValidDoc, true);

  // CNPJ in 'document' filter mode
  const byCnpjMode = searchSidebarIndex('11222333000181', sampleSource, 24, 'document');
  assert.equal(byCnpjMode.matchedNavKeys.length, 0);
  assert.equal(byCnpjMode.records.length, 1);
  assert.equal(byCnpjMode.records[0]?.leadId, 'lead-2');
  assert.equal(byCnpjMode.autocompleteSuggestions[0]?.matchKind, 'cnpj');
  assert.equal(byCnpjMode.autocompleteSuggestions[0]?.isValidDoc, true);

  // Empty query with 'cep' filter returns quick-browse leads that have a CEP
  const browseCep = searchSidebarIndex('', sampleSource, 24, 'cep');
  assert.equal(browseCep.matchedNavKeys.length, 0);
  assert.equal(browseCep.autocompleteSuggestions.length, 1);
  assert.equal(browseCep.autocompleteSuggestions[0]?.displayMatch, '01310-100');

  // 'name' mode matches accent-insensitively and prioritizes exact/prefix
  const byNameMode = searchSidebarIndex('bruno', sampleSource, 24, 'name');
  assert.equal(byNameMode.matchedNavKeys.length, 0);
  assert.equal(byNameMode.autocompleteSuggestions[0]?.leadId, 'lead-1');
  assert.equal(byNameMode.autocompleteSuggestions[0]?.matchLabel, 'Nome');

  // 'phone' mode strips +55 / mask and matches exact local number
  const byPhoneMode = searchSidebarIndex('21981112233', sampleSource, 24, 'phone');
  assert.equal(byPhoneMode.records.length, 1);
  assert.equal(byPhoneMode.records[0]?.leadId, 'lead-2');
  assert.equal(byPhoneMode.autocompleteSuggestions[0]?.isExact, true);
});

test('mergeRemoteDocumentSuggestions deduplicates and ranks exact remote matches', () => {
  const local = searchSidebarIndex('529982', sampleSource, 24, 'document').autocompleteSuggestions;
  const merged = mergeRemoteDocumentSuggestions(
    local,
    [
      {
        compositeKey: 'tenant-1::lead-1',
        tenantId: 'tenant-1',
        tenantName: 'Loja Central Paulista',
        tenantSlug: 'loja-teste',
        nicheName: 'E-commerce',
        planId: 'pro',
        licenseStatus: 'ativa',
        leadId: 'lead-1',
        name: 'Bruno Carvalho',
        phone: '+55 (11) 99876-5432',
        category: 'Imóveis',
        stage: 'proposta',
        creditAmount: 85000,
        aiPaused: false,
        matchType: 'exact',
        matchedDocument: {
          digits: '52998224725',
          formatted: '529.982.247-25',
          kind: 'cpf',
          source: 'custom_field',
          sourceLabel: 'Campo: cpf',
        },
        allDocuments: [],
      },
      {
        compositeKey: 'tenant-2::lead-9',
        tenantId: 'tenant-2',
        tenantName: 'Filial Sul',
        tenantSlug: 'filial-sul',
        nicheName: 'Auto',
        planId: 'pro',
        licenseStatus: 'ativa',
        leadId: 'lead-9',
        name: 'Carlos Mendes',
        phone: '+55 (41) 99999-0000',
        category: 'Auto',
        stage: 'novo',
        creditAmount: 55000,
        aiPaused: false,
        matchType: 'exact',
        matchedDocument: {
          digits: '52998224725',
          formatted: '529.982.247-25',
          kind: 'cpf',
          source: 'notes',
          sourceLabel: 'Anotações do lead',
        },
        allDocuments: [],
      },
    ],
    'tenant-1',
    8,
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.leadId, 'lead-9');
  assert.equal(merged[0]?.isCrossTenant, true);
  assert.equal(merged[1]?.leadId, 'lead-1');
});
