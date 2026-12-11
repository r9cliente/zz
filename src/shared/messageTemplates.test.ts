import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WHATSAPP_TEMPLATE_GALLERY,
  buildDefaultVariableValues,
  extractTemplateVariables,
  filterTemplateGallery,
  getTemplatesForTenant,
  renderWhatsAppTemplate,
  validateCustomTemplateInput,
} from './messageTemplates.js';
import { NICHE_PRESETS } from './niches.js';

test('WHATSAPP_TEMPLATE_GALLERY provides dedicated templates for EVERY niche including energia_solar, advocacia, and clinica', () => {
  for (const niche of NICHE_PRESETS) {
    const tenantTemplates = getTemplatesForTenant(niche.id);
    assert.ok(
      tenantTemplates.length >= 3,
      `Niche ${niche.id} should have at least 3 relevant built-in templates (found ${tenantTemplates.length})`,
    );
  }
});

test('getTemplatesForTenant strictly isolates engineering tenant from lawyer and dentist templates', () => {
  const engineeringTemplates = getTemplatesForTenant('energia_solar');
  assert.ok(engineeringTemplates.length >= 5, 'Should provide rich engineering/solar templates');

  const combinedText = engineeringTemplates
    .map((t) => `${t.title} ${t.body} ${t.ethicsNote}`.toLowerCase())
    .join(' ');

  assert.ok(
    combinedText.includes('conta de luz') || combinedText.includes('fotovoltaico') || combinedText.includes('homologação'),
    'Engineering templates should speak engineering & solar language',
  );
  assert.equal(combinedText.includes('oab'), false, 'Engineering tenant must NEVER see OAB/lawyer templates');
  assert.equal(combinedText.includes('petição'), false, 'Engineering tenant must NEVER see petition templates');
  assert.equal(combinedText.includes('odontológ'), false, 'Engineering tenant must NEVER see dental templates');
  assert.equal(combinedText.includes('profilaxia'), false, 'Engineering tenant must NEVER see dental templates');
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

test('filterTemplateGallery filters by nicheId, audience, category, and Portuguese search terms', () => {
  const onlySolar = filterTemplateGallery(WHATSAPP_TEMPLATE_GALLERY, {
    nicheId: 'energia_solar',
    category: 'agendamento',
    search: 'vistoria',
  });
  assert.ok(onlySolar.length >= 1);
  assert.ok(onlySolar.every((t) => t.nicheId === 'energia_solar'));

  const onlyPetitions = filterTemplateGallery(WHATSAPP_TEMPLATE_GALLERY, {
    audience: 'advogados',
    category: 'peticao_protocolo',
    search: 'protocolo',
  });
  assert.ok(onlyPetitions.length >= 2);
  assert.ok(onlyPetitions.every((t) => t.audience === 'advogados' && t.category === 'peticao_protocolo'));
});

test('buildDefaultVariableValues pre-fills lead name and active company name accurately', () => {
  const tpl = WHATSAPP_TEMPLATE_GALLERY.find((t) => t.id === 'tpl-solar-visita-tecnica')!;
  const values = buildDefaultVariableValues(tpl, {
    companyName: 'Solarix Engenharia',
    lead: {
      id: 'sol-1',
      name: 'Eduardo Bastos',
      phone: '+55 19 99744-5521',
      jid: '5519997445521@s.whatsapp.net',
      category: 'comercial',
      creditAmount: 54000,
      termMonths: 60,
      stage: 'qualificado',
      aiPaused: false,
      lastInteraction: 'Hoje',
      notes: '',
      messages: [],
    },
  });

  assert.equal(values.cliente, 'Eduardo');
  assert.equal(values.empresa, 'Solarix Engenharia');
  assert.ok(values.endereco.length > 5);
});

test('validateCustomTemplateInput accepts any tenant nicheId and preserves AI-generated metadata', () => {
  const invalid = validateCustomTemplateInput({
    title: 'Oi',
    body: 'Curto',
    nicheId: 'energia_solar',
    category: 'agendamento',
  });
  assert.equal(invalid.valid, false);

  const valid = validateCustomTemplateInput({
    title: 'Aviso de Medidor Bidirecional Instalado',
    body: 'Olá {{cliente}}, a {{empresa}} confirma que o medidor bidirecional da {{concessionaria}} já foi ativado!',
    nicheId: 'energia_solar',
    category: 'acompanhamento',
    timingHint: 'Logo após a troca do medidor pela concessionária',
    aiGenerated: true,
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.template.isCustom, true);
    assert.equal(valid.template.nicheId, 'energia_solar');
    assert.equal(valid.template.aiGenerated, true);
    assert.deepEqual(
      valid.template.variables.map((v) => v.key),
      ['cliente', 'empresa', 'concessionaria'],
    );
  }
});
