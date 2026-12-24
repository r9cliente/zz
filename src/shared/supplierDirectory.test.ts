import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSimilarsWhatsAppOffer,
  buildSupplierQuoteMessage,
  buildSupplierWhatsAppUrl,
  extractRequestedProductQuery,
  matchSuppliersForItem,
  sanitizeSuppliersList,
  validateRegisteredSupplier,
} from './supplierDirectory';

test('validateRegisteredSupplier accepts valid supplier and rejects unsafe webhook URLs', () => {
  const ok = validateRegisteredSupplier({
    name: 'Distribuidora Sul',
    category: 'Calçados',
    whatsappPhone: '+55 (11) 99999-8888',
    webhookUrl: 'https://fornecedor.example.com/hook',
    etaDays: 3,
    active: true,
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.whatsappPhone, '5511999998888');
    assert.equal(ok.data.etaDays, 3);
  }

  const badSsrf = validateRegisteredSupplier({
    name: 'Fornecedor Local',
    webhookUrl: 'http://127.0.0.1:8080/quote',
  });
  assert.equal(badSsrf.valid, false);
});

test('sanitizeSuppliersList deduplicates ids and enforces valid entries', () => {
  const res = sanitizeSuppliersList([
    { id: 'sup-1', name: 'Alfa', category: 'Solar', etaDays: 2 },
    { id: 'sup-1', name: 'Alfa Dup', category: 'Solar', etaDays: 5 },
    { id: 'sup-2', name: 'Beta', category: 'Geral', etaDays: 4, active: false },
  ]);
  assert.equal(res.valid, true);
  if (res.valid) {
    assert.equal(res.data.length, 2);
    assert.equal(res.data[0].name, 'Alfa');
  }
});

test('matchSuppliersForItem prioritizes active suppliers matching item category', () => {
  const ranked = matchSuppliersForItem(
    [
      { id: '1', name: 'Geral Express', category: 'Geral', whatsappPhone: '', etaDays: 4, active: true },
      { id: '2', name: 'Solar Max', category: 'Energia Solar', whatsappPhone: '', etaDays: 3, active: true },
      { id: '3', name: 'Inativo', category: 'Energia Solar', whatsappPhone: '', etaDays: 1, active: false },
    ],
    { category: 'Solar', query: 'Inversor 5kW' },
  );
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].name, 'Solar Max');
  assert.equal(ranked[0].matchesCategory, true);
});

test('extractRequestedProductQuery extracts clean item query from latest client message', () => {
  const query = extractRequestedProductQuery({
    category: 'Energia Solar',
    messages: [
      { id: 'm1', sender: 'cliente', text: 'Oi, bom dia! Vocês têm Inversor 5kW disponível?', timestamp: '10:00' },
    ],
  });
  assert.match(query, /Inversor 5kW/i);
});

test('buildSupplierQuoteMessage, WhatsApp URL and similars offer produce clean pt-BR text', () => {
  const rfq = buildSupplierQuoteMessage({
    supplierName: 'Distribuidora Sul',
    companyName: 'Loja Teste',
    productName: 'Inversor 5kW',
    sku: 'IND-INV-5000',
    quantity: 2,
    customerName: 'Lucas',
  });
  assert.match(rfq, /Distribuidora Sul/);
  assert.match(rfq, /IND-INV-5000/);
  assert.match(rfq, /2 un\./);

  const url = buildSupplierWhatsAppUrl('5511999998888', rfq);
  assert.ok(url?.startsWith('https://wa.me/5511999998888?text='));

  const offer = buildSimilarsWhatsAppOffer({
    customerName: 'Mariana Costa',
    requestedQuery: 'Inversor 5kW',
    similars: [
      {
        sku: 'IND-INV-5500',
        name: 'Inversor 5.5kW Pro',
        category: 'Solar',
        priceBRL: 4290,
        availableQty: 5,
      },
    ],
  });
  assert.match(offer, /Oi Mariana!/);
  assert.match(offer, /Inversor 5\.5kW Pro/);
});

test('selectAutoQuoteSuppliers skips already quoted suppliers and prefers matching categories', async () => {
  const { selectAutoQuoteSuppliers, filterBackordersForLead } = await import('./supplierDirectory');
  const suppliers = [
    { id: 's1', name: 'Solar Alfa', category: 'Energia Solar', whatsappPhone: '', etaDays: 3, active: true },
    { id: 's2', name: 'Solar Beta', category: 'Energia Solar', whatsappPhone: '', etaDays: 5, active: true },
    { id: 's3', name: 'Geral Gama', category: 'Geral', whatsappPhone: '', etaDays: 2, active: true },
  ];

  const batch = selectAutoQuoteSuppliers({
    suppliers,
    category: 'Solar',
    query: 'Inversor',
    existingSupplierNamesForSku: new Set(['Solar Alfa']),
  });
  assert.equal(batch.length, 1);
  assert.equal(batch[0].name, 'Solar Beta');

  const filtered = filterBackordersForLead(
    [
      { customerPhone: '5511999991111', customerName: 'Lucas', sku: 'A', supplierName: 'Solar Alfa', status: 'aguardando_fornecedor' },
      { customerPhone: '5521888882222', customerName: 'Outro', sku: 'B', supplierName: 'Solar Beta', status: 'aprovado' },
    ],
    { phone: '+55 (11) 99999-1111', name: 'Lucas Ferreira' },
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].sku, 'A');
});
