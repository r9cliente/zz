import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSparringConversionSignals,
  buildMascotSalesBrainPromptBlock,
  chunkTextIntoPassages,
  computeMascotReadiness,
  createDefaultMascotSalesBrain,
  extractReadableTextFromUploadedFile,
  matchSalesObjections,
  retrieveRelevantKnowledgePassages,
  SALES_BOOK_PRESETS,
} from './mascotSalesBrain.js';

test('chunkTextIntoPassages splits books into indexed searchable passages with keywords', () => {
  const book = SALES_BOOK_PRESETS[0]!;
  const chunks = chunkTextIntoPassages(book.content, { maxChunkChars: 320 });
  assert.ok(chunks.length >= 2);
  assert.ok(chunks[0]!.keywords.length > 0);
  assert.ok(chunks.every((c) => c.text.length <= 320));
});

test('retrieveRelevantKnowledgePassages ranks relevant book/site/file excerpts for buyer query', () => {
  const brain = createDefaultMascotSalesBrain('tenant_1', 'Clinica Prime');
  brain.materials.push(
    {
      id: 'mat_1',
      title: 'Tabela de Preços e Garantia VIP',
      type: 'catalogo_precos',
      sourceLabel: 'tabela.csv',
      summary: 'Valores e parcelamento',
      content: 'Implante completo custa R$ 2.900 em 12x sem juros ou R$ 2.590 no PIX com garantia de 5 anos.',
      wordCount: 19,
      charCount: 95,
      chunks: chunkTextIntoPassages(
        'Implante completo custa R$ 2.900 em 12x sem juros ou R$ 2.590 no PIX com garantia de 5 anos.',
      ),
      enabled: true,
      createdAt: '2026-12-15T10:00:00.000Z',
      updatedAt: '2026-12-15T10:00:00.000Z',
    },
    {
      id: 'mat_2',
      title: 'História da Empresa',
      type: 'site',
      sourceLabel: 'https://clinicaprime.com.br',
      summary: 'Fundada em 2015',
      content: 'Nossa clínica foi fundada em 2015 no centro de Curitiba com foco em atendimento humanizado.',
      wordCount: 15,
      charCount: 92,
      chunks: chunkTextIntoPassages(
        'Nossa clínica foi fundada em 2015 no centro de Curitiba com foco em atendimento humanizado.',
      ),
      enabled: true,
      createdAt: '2026-12-15T10:00:00.000Z',
      updatedAt: '2026-12-15T10:00:00.000Z',
    },
  );

  const hits = retrieveRelevantKnowledgePassages(
    brain.materials,
    'Quanto custa o implante no PIX e tem garantia?',
    2,
  );
  assert.equal(hits[0]?.materialTitle, 'Tabela de Preços e Garantia VIP');
});

test('buildMascotSalesBrainPromptBlock injects commands, frameworks, matched objections, and RAG excerpts', () => {
  const brain = createDefaultMascotSalesBrain('tenant_1', 'Tech Store');
  brain.materials.push({
    id: 'mat_spin',
    title: SALES_BOOK_PRESETS[0]!.title,
    type: 'livro',
    sourceLabel: 'Preset',
    summary: SALES_BOOK_PRESETS[0]!.summary,
    content: SALES_BOOK_PRESETS[0]!.content,
    wordCount: 120,
    charCount: 700,
    chunks: chunkTextIntoPassages(SALES_BOOK_PRESETS[0]!.content),
    enabled: true,
    createdAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
  });

  const matched = matchSalesObjections(brain.objections, 'Achei meio caro, vou pensar melhor.');
  assert.ok(matched.length >= 1);

  const built = buildMascotSalesBrainPromptBlock(
    brain,
    'Achei muito caro esse investimento, vou pensar.',
  );
  assert.match(built.promptBlock, /CÉREBRO ADESTRADO DO MASCOTE VENDEDOR/);
  assert.match(built.promptBlock, /Ordens Diretas do Dono/);
  assert.match(built.promptBlock, /Objeção Detectada na Mensagem Atual/);
  assert.equal(built.appliedCommandsCount, 2);
  assert.ok(built.citedMaterialTitles.length >= 1);
});

test('extractReadableTextFromUploadedFile strips HTML tags and extracts literal PDF text', () => {
  const htmlResult = extractReadableTextFromUploadedFile({
    fileName: 'pagina-vendas.html',
    mimeType: 'text/html',
    buffer: Buffer.from('<html><script>alert(1)</script><body><h1>Oferta Especial</h1><p>Garantia de 30 dias.</p></body></html>'),
  });
  assert.match(htmlResult.text, /Oferta Especial/);
  assert.doesNotMatch(htmlResult.text, /alert\(1\)/);

  const pdfSample = '%PDF-1.4\nBT (Guia Completo de Fechamento no WhatsApp com PIX) Tj (Quebre objecoes e dobre a conversao em 7 dias) Tj ET';
  const pdfResult = extractReadableTextFromUploadedFile({
    fileName: 'livro-vendas.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdfSample, 'latin1'),
  });
  assert.match(pdfResult.text, /Guia Completo de Fechamento no WhatsApp/);
});

test('computeMascotReadiness and analyzeSparringConversionSignals evaluate real training progress', () => {
  const brain = createDefaultMascotSalesBrain('tenant_1', 'Loja Beta');
  const initial = computeMascotReadiness(brain);
  assert.equal(initial.totalCount, 5);
  assert.equal(initial.completedCount, 2); // persona_offer + 4 default objections

  const signals = analyzeSparringConversionSignals(
    'Entendo sua preocupação com o valor! O retorno já paga o investimento no primeiro mês. Prefere garantir no PIX hoje com 5% OFF ou parcelar em 12x?',
    1,
  );
  assert.equal(signals.addressedObjection, true);
  assert.equal(signals.hasClosingCta, true);
  assert.equal(signals.hasAdvancingQuestion, true);
  assert.equal(signals.conciseForWhatsapp, true);
});

test('buildMascotSalesBrainPromptBlock returns empty prompt when mascot profile is disabled', () => {
  const brain = createDefaultMascotSalesBrain('tenant_1', 'Loja Pausada');
  brain.profile.enabled = false;
  const built = buildMascotSalesBrainPromptBlock(
    brain,
    'Achei muito caro esse investimento, vou pensar.',
  );
  assert.equal(built.promptBlock, '');
  assert.equal(built.appliedCommandsCount, 0);
  assert.deepEqual(built.citedMaterialTitles, []);
  assert.deepEqual(built.matchedObjections, []);
});

