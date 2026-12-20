import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTemplateOpsMetrics,
  exportTemplatesToCsv,
  filterMascotCommands,
  filterMascotObjections,
  filterTrainingItems,
  isAllowedTrainingContentType,
  isValidTrainingDecisionStatus,
  MAX_MASCOT_UPLOAD_BASE64_CHARS,
  validateBulkStudioIds,
  validateMascotUploadInput,
  validateTrainingQaCreateInput,
} from './studioHardening.js';

test('validateMascotUploadInput enforces extension allowlist and pre-decode size cap', () => {
  const badExt = validateMascotUploadInput({
    fileName: 'payload.exe',
    base64Content: 'SGVsbG8=',
  });
  assert.equal(badExt.ok, false);

  const svgExt = validateMascotUploadInput({
    fileName: 'logo.svg',
    base64Content: 'PHN2Zz4=',
  });
  assert.equal(svgExt.ok, false);

  const huge = validateMascotUploadInput({
    fileName: 'book.txt',
    base64Content: 'A'.repeat(MAX_MASCOT_UPLOAD_BASE64_CHARS + 10),
  });
  assert.equal(huge.ok, false);

  const ok = validateMascotUploadInput({
    fileName: '../pasta/roteiro.md',
    mimeType: 'text/markdown',
    base64Content: 'data:text/markdown;base64,SGVsbG8gd29ybGQ=',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.fileName, 'roteiro.md');
    assert.equal(ok.value.extension, '.md');
  }
});

test('isAllowedTrainingContentType allows text/html and rejects binary streams', () => {
  assert.equal(isAllowedTrainingContentType('text/html; charset=utf-8'), true);
  assert.equal(isAllowedTrainingContentType('text/plain'), true);
  assert.equal(isAllowedTrainingContentType('application/xhtml+xml'), true);
  assert.equal(isAllowedTrainingContentType('application/octet-stream'), false);
  assert.equal(isAllowedTrainingContentType('image/png'), false);
});

test('validateTrainingQaCreateInput and isValidTrainingDecisionStatus reject bad values', () => {
  assert.equal(isValidTrainingDecisionStatus('approved'), true);
  assert.equal(isValidTrainingDecisionStatus('dismissed'), true);
  assert.equal(isValidTrainingDecisionStatus('pending'), true);
  assert.equal(isValidTrainingDecisionStatus('hacked'), false);

  const bad = validateTrainingQaCreateInput({ question: 'Oi', suggestedAnswer: 'Sim' });
  assert.equal(bad.ok, false);

  const clean = validateTrainingQaCreateInput({
    question: 'Qual o prazo?\u0000',
    suggestedAnswer: 'Entregamos em 24 horas.',
    category: 'Entrega',
  });
  assert.equal(clean.ok, true);
  if (clean.ok) {
    assert.equal(clean.value.question.includes('\u0000'), false);
  }
});

test('validateBulkStudioIds deduplicates, validates action, and caps batch size', () => {
  const valid = new Set(['enable', 'disable', 'delete'] as const);
  const ok = validateBulkStudioIds({ ids: ['a', 'a', ' b '], action: 'disable' }, valid, 'ordens');
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.deepEqual(ok.value.ids, ['a', 'b']);
  }

  const badAction = validateBulkStudioIds({ ids: ['a'], action: 'wipe' }, valid, 'ordens');
  assert.equal(badAction.ok, false);

  const tooMany = validateBulkStudioIds(
    { ids: Array.from({ length: 55 }, (_, i) => `id-${i}`), action: 'delete' },
    valid,
    'ordens',
  );
  assert.equal(tooMany.ok, false);
});

test('filterMascotCommands, filterMascotObjections, and filterTrainingItems filter by search and status', () => {
  const cmds = [
    { id: '1', commandText: 'Sempre enviar PIX', priority: 'critica' as const, category: 'fechamento' as const, active: true, createdAt: '' },
    { id: '2', commandText: 'Agradecer retorno', priority: 'normal' as const, category: 'pos_venda' as const, active: false, createdAt: '' },
  ];
  assert.equal(filterMascotCommands(cmds, { search: 'pix', status: 'ativas' }).length, 1);
  assert.equal(filterMascotCommands(cmds, { search: '', status: 'pausadas' }).length, 1);

  const objs = [
    { id: 'o1', triggerPhrase: 'Esta caro', triggerKeywords: ['caro', 'preco'], winningResponse: 'Parcelamos', closingQuestion: 'Fechamos?', enabled: true, createdAt: '' },
    { id: 'o2', triggerPhrase: 'Vou pensar', triggerKeywords: ['pensar'], winningResponse: 'Sem pressa', closingQuestion: '', enabled: false, createdAt: '' },
  ];
  assert.equal(filterMascotObjections(objs, { search: 'preco', status: 'ativas' }).length, 1);
  assert.equal(filterMascotObjections(objs, { search: '', status: 'pausadas' }).length, 1);

  const items = [
    { id: 'q1', question: 'Tem frete?', suggestedAnswer: 'Gratis acima de 200', category: 'Frete', confidence: 90, status: 'pending' as const, createdAt: '' },
    { id: 'q2', question: 'Aceita PIX?', suggestedAnswer: 'Sim!', category: 'Pagamento', confidence: 100, status: 'approved' as const, createdAt: '' },
  ];
  assert.equal(filterTrainingItems(items, { search: 'frete', status: 'pending' }).length, 1);
  assert.equal(filterTrainingItems(items, { search: '', status: 'approved' }).length, 1);
});

test('exportTemplatesToCsv escapes formula injection payloads', () => {
  const csv = exportTemplatesToCsv([
    {
      id: 't1',
      title: '=SUM(A1:A2)',
      audience: 'ecommerce',
      category: 'boas_vindas',
      ethicsNote: '',
      timingHint: 'Imediato',
      recommendedUse: '',
      body: '@cmd Olá {{cliente}}',
      variables: [{ key: 'cliente', label: 'Cliente', example: 'Ana' }],
      isCustom: true,
    },
  ]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=SUM(A1:A2)"));
  assert.ok(csv.includes("'@cmd Olá {{cliente}}"));
});

test('computeTemplateOpsMetrics counts built-in, custom, AI, and categories accurately', () => {
  const metrics = computeTemplateOpsMetrics([
    {
      id: 'b1',
      title: 'Boas vindas',
      audience: 'ecommerce',
      category: 'boas_vindas',
      ethicsNote: '',
      timingHint: '',
      recommendedUse: '',
      body: 'Olá',
      variables: [],
    },
    {
      id: 'c1',
      title: 'Follow up manual',
      audience: 'ecommerce',
      category: 'acompanhamento',
      ethicsNote: '',
      timingHint: '',
      recommendedUse: '',
      body: 'Oi',
      variables: [],
      isCustom: true,
    },
    {
      id: 'a1',
      title: 'Follow up IA',
      audience: 'ecommerce',
      category: 'acompanhamento',
      ethicsNote: '',
      timingHint: '',
      recommendedUse: '',
      body: 'Olá!',
      variables: [],
      isCustom: true,
      aiGenerated: true,
    },
  ]);
  assert.deepEqual(metrics, {
    total: 3,
    builtInCount: 1,
    customCount: 2,
    aiCount: 1,
    categoriesCovered: 2,
  });
});

