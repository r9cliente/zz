import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WHATSAPP_TEMPLATE_GALLERY,
  buildDefaultVariableValues,
  extractTemplateVariables,
  filterTemplateGallery,
  renderWhatsAppTemplate,
  validateCustomTemplateInput,
} from './messageTemplates.js';

test('WHATSAPP_TEMPLATE_GALLERY covers both dental appointment confirmations and legal petitions', () => {
  const dentTemplates = WHATSAPP_TEMPLATE_GALLERY.filter((t) => t.audience === 'dentistas');
  const advTemplates = WHATSAPP_TEMPLATE_GALLERY.filter((t) => t.audience === 'advogados');

  assert.ok(dentTemplates.length >= 5, 'Should provide at least 5 dental/clinic templates');
  assert.ok(advTemplates.length >= 6, 'Should provide at least 6 legal templates');

  const peticaoTemplates = advTemplates.filter((t) => t.category === 'peticao_protocolo');
  assert.ok(peticaoTemplates.length >= 3, 'Should provide at least 3 legal petition templates');

  const confirmTemplates = WHATSAPP_TEMPLATE_GALLERY.filter(
    (t) => t.category === 'confirmacao_consulta',
  );
  assert.ok(confirmTemplates.length >= 2, 'Should cover appointment confirmations for both professions');
});

test('extractTemplateVariables and renderWhatsAppTemplate interpolate cleanly and preserve unfilled tokens', () => {
  const body = 'Olá {{cliente}}, sua {{tipo_peticao}} foi protocolada sob nº {{numero_processo}} ({{cliente}}).';
  assert.deepEqual(extractTemplateVariables(body), ['cliente', 'tipo_peticao', 'numero_processo']);

  const rendered = renderWhatsAppTemplate(body, {
    cliente: 'Marcos',
    tipo_peticao: 'Petição Inicial Trabalhista',
    numero_processo: '',
  });
  assert.equal(
    rendered,
    'Olá Marcos, sua Petição Inicial Trabalhista foi protocolada sob nº {{numero_processo}} (Marcos).',
  );
});

test('filterTemplateGallery filters by audience, category, and Portuguese search terms', () => {
  const onlyPetitions = filterTemplateGallery(WHATSAPP_TEMPLATE_GALLERY, {
    audience: 'advogados',
    category: 'peticao_protocolo',
    search: 'protocolo',
  });
  assert.ok(onlyPetitions.length >= 2);
  assert.ok(onlyPetitions.every((t) => t.audience === 'advogados' && t.category === 'peticao_protocolo'));

  const onlyDentalConfirm = filterTemplateGallery(WHATSAPP_TEMPLATE_GALLERY, {
    audience: 'dentistas',
    category: 'confirmacao_consulta',
    search: 'avaliação',
  });
  assert.ok(onlyDentalConfirm.length >= 1);
});

test('buildDefaultVariableValues pre-fills lead name and active company name accurately', () => {
  const tpl = WHATSAPP_TEMPLATE_GALLERY.find((t) => t.id === 'tpl-adv-peticao-protocolada')!;
  const values = buildDefaultVariableValues(tpl, {
    companyName: 'Silva & Mendes Advocacia',
    lead: {
      id: 'l-1',
      name: 'Cláudia Peixoto',
      phone: '+55 41 99102-8840',
      jid: '5541991028840@s.whatsapp.net',
      category: 'previdenciario',
      creditAmount: 3200,
      termMonths: 6,
      stage: 'proposta',
      aiPaused: false,
      lastInteraction: 'Hoje',
      notes: '',
      messages: [],
    },
  });

  assert.equal(values.cliente, 'Cláudia');
  assert.equal(values.empresa, 'Silva & Mendes Advocacia');
  assert.ok(values.numero_processo.length > 5);
});

test('validateCustomTemplateInput validates bounds and auto-detects {{variables}}', () => {
  const invalid = validateCustomTemplateInput({
    title: 'Oi',
    body: 'Curto',
    audience: 'advogados',
    category: 'peticao_protocolo',
  });
  assert.equal(invalid.valid, false);

  const valid = validateCustomTemplateInput({
    title: 'Aviso de Alvará Liberado',
    body: 'Olá {{cliente}}, o alvará do processo {{numero_processo}} foi expedido pela {{empresa}}!',
    audience: 'advogados',
    category: 'audiencia_andamento',
    timingHint: 'Após expedição de alvará',
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.template.isCustom, true);
    assert.deepEqual(
      valid.template.variables.map((v) => v.key),
      ['cliente', 'numero_processo', 'empresa'],
    );
  }
});
