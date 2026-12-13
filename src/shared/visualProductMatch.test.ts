import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VISUAL_SEARCH_CATALOG,
  VISUAL_SEARCH_DEMO_CASES,
  buildVisualSearchOutcome,
  rankVisualCatalogMatches,
  validateVisualSearchPayload,
  type ExtractedVisualProduct,
} from './visualProductMatch';

test('rankVisualCatalogMatches prioritizes exact OCR SKU hits and visual/attribute overlap', () => {
  const ocrExtracted = VISUAL_SEARCH_DEMO_CASES.find((c) => c.id === 'case-inversor-ocr')!.extracted;
  const ranked = rankVisualCatalogMatches(ocrExtracted, VISUAL_SEARCH_CATALOG);

  assert.ok(ranked.length >= 3, 'Should match the exact inverter plus both in-stock 380V similars');
  assert.equal(ranked[0].item.sku, 'IND-INV-5000');
  assert.equal(ranked[0].matchType, 'exact_sku');
  assert.ok(ranked[0].score >= 85);
  assert.ok(ranked.slice(1).every((m) => m.item.inStockQty > 0));
});

test('buildVisualSearchOutcome returns exact_in_stock for available linen jacket photo', () => {
  const jacketCase = VISUAL_SEARCH_DEMO_CASES.find((c) => c.id === 'case-jaqueta-estoque')!;
  const outcome = buildVisualSearchOutcome(jacketCase.extracted, {
    supplierQuoteStatus: 'pending',
    managerApprovalStatus: 'pending',
  });

  assert.equal(outcome.stage, 'exact_in_stock');
  assert.equal(outcome.canOfferInStock, true);
  assert.equal(outcome.canOfferBackorder, false);
  assert.equal(outcome.exactMatch?.item.sku, 'ATL-JQT-042');
  assert.match(outcome.whatsappReplyPreview, /ATL-JQT-042/);
});

test('buildVisualSearchOutcome offers visual similars when exact photo item has 0 stock and unlocks sob encomenda only on supplier/manager approval', () => {
  const armchairCase = VISUAL_SEARCH_DEMO_CASES.find((c) => c.id === 'case-poltrona-similares')!;

  const pending = buildVisualSearchOutcome(armchairCase.extracted, {
    supplierQuoteStatus: 'pending',
    managerApprovalStatus: 'pending',
  });
  assert.equal(pending.stage, 'exact_out_of_stock_similars');
  assert.equal(pending.canOfferInStock, false);
  assert.equal(pending.canOfferSimilars, true);
  assert.equal(pending.canOfferBackorder, false);
  assert.ok(pending.similarMatches.length >= 2);
  assert.ok(pending.similarMatches.every((m) => m.item.inStockQty > 0));

  const supplierApproved = buildVisualSearchOutcome(armchairCase.extracted, {
    supplierQuoteStatus: 'approved',
    managerApprovalStatus: 'pending',
  });
  assert.equal(supplierApproved.canOfferBackorder, true);
  assert.equal(supplierApproved.approvedBy, 'supplier');
  assert.match(supplierApproved.whatsappReplyPreview, /sob encomenda/i);

  const managerApproved = buildVisualSearchOutcome(armchairCase.extracted, {
    supplierQuoteStatus: 'rejected',
    managerApprovalStatus: 'approved',
  });
  assert.equal(managerApproved.canOfferBackorder, true);
  assert.equal(managerApproved.approvedBy, 'manager');
});

test('buildVisualSearchOutcome triggers anti-hallucination clarification on blurry or low-confidence photos', () => {
  const blurryCase = VISUAL_SEARCH_DEMO_CASES.find((c) => c.id === 'case-foto-escura')!;
  const outcome = buildVisualSearchOutcome(blurryCase.extracted, {
    supplierQuoteStatus: 'pending',
    managerApprovalStatus: 'pending',
  });

  assert.equal(outcome.stage, 'low_quality_photo');
  assert.equal(outcome.canOfferInStock, false);
  assert.equal(outcome.canOfferSimilars, false);
  assert.equal(outcome.canOfferBackorder, false);
  assert.ok(outcome.clarificationQuestions.length >= 2);
  assert.match(outcome.whatsappReplyPreview, /não chutar|etiqueta|mais iluminada/i);
});

test('buildVisualSearchOutcome routes unlisted external products to no_match_sourcing cleanly', () => {
  const unlisted: ExtractedVisualProduct = {
    productName: 'Cafeteira Espresso Profissional Duplo Grupo Inox',
    category: 'Eletrodomésticos Comerciais',
    brandOrStyle: 'Italiana Inox',
    dominantColors: ['prata', 'preto'],
    materialOrFinish: 'aço inoxidável escovado',
    technicalSpecs: ['220V', 'caldeira 11L', 'duplo grupo'],
    ocrTextOrCode: 'CAF-PRO-999',
    keywords: ['cafeteira', 'espresso', 'inox', 'barista'],
    confidence: 88,
    imageQuality: 'clear',
    imageQualityNote: 'Foto limpa de equipamento comercial.',
  };

  const outcome = buildVisualSearchOutcome(unlisted, {
    supplierQuoteStatus: 'pending',
    managerApprovalStatus: 'pending',
  });
  assert.equal(outcome.stage, 'no_match_sourcing');
  assert.equal(outcome.canOfferInStock, false);
  assert.equal(outcome.canOfferBackorder, false);
  assert.ok(outcome.clarificationQuestions.length >= 2);
});

test('validateVisualSearchPayload enforces MIME types, base64 integrity, and size limits', () => {
  const validBase64 = Buffer.from('a'.repeat(120)).toString('base64');
  const ok = validateVisualSearchPayload({
    imageBase64: `data:image/jpeg;base64,${validBase64}`,
    mimeType: 'image/jpeg',
    customerNote: '  Tem no tamanho M?  ',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.mimeType, 'image/jpeg');
    assert.equal(ok.data.customerNote, 'Tem no tamanho M?');
    assert.equal(ok.data.imageBase64, validBase64);
  }

  const badMime = validateVisualSearchPayload({
    imageBase64: validBase64,
    mimeType: 'image/svg+xml',
  });
  assert.equal(badMime.valid, false);

  const emptyImg = validateVisualSearchPayload({
    imageBase64: 'short',
    mimeType: 'image/png',
  });
  assert.equal(emptyImg.valid, false);
});
