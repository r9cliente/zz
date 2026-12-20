import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CREATOR_NICHE_PRESETS,
  CREATOR_TOOL_CATEGORIES,
  MAX_AGENT_TEAM_SIZE,
  computeAgentCreatorSummary,
  deriveSimpleModeAgentMeta,
  detectPromptTools,
  filterCreatorPresets,
  formatCatalogChipItems,
  normalizeCreatorInstagramHandle,
  normalizeCreatorWebsiteUrl,
  parseCatalogChipItems,
  replaceChipLabelInPrompt,
  segmentPromptWithToolChips,
  synthesizeAgentFromCreator,
  validateAgentCreatorInput,
} from './agentCreator';
import { createDefaultPlatformConfig } from './agentPlatform';
import { getNichePreset } from './niches';

describe('agentCreator pure logic', () => {
  it('provides 11 quick-start niche presets with valid tool chip overrides', () => {
    assert.equal(CREATOR_NICHE_PRESETS.length, 11);
    for (const preset of CREATOR_NICHE_PRESETS) {
      assert.ok(preset.id.length > 0);
      assert.ok(preset.label.length > 0);
      assert.ok(preset.promptText.length > 30);
      const detected = detectPromptTools(preset.promptText, {}, preset.chipOverrides);
      assert.ok(
        detected.length >= 3,
        `Expected preset ${preset.id} to detect at least 3 tools, got ${detected.length}`
      );
    }
  });

  it('detects catalog, address, payment, and calendar tools in the pizzaria demo prompt and switches options', () => {
    const pizzariaPreset = CREATOR_NICHE_PRESETS.find((p) => p.id === 'restaurante');
    assert.ok(pizzariaPreset);

    const detectedDefault = detectPromptTools(
      pizzariaPreset.promptText,
      {},
      pizzariaPreset.chipOverrides
    );
    const categories = detectedDefault.map((d) => d.categoryId);
    assert.deepEqual(categories, ['catalog', 'address', 'payment', 'calendar']);
    assert.equal(detectedDefault[0].selectedOption.id, 'native_catalog');
    assert.equal(detectedDefault[1].selectedOption.id, 'whatsapp_location');

    const detectedSwitched = detectPromptTools(
      pizzariaPreset.promptText,
      { catalog: 'shopify', address: 'correios_api' },
      pizzariaPreset.chipOverrides
    );
    assert.equal(detectedSwitched[0].selectedOption.name, 'Shopify');
    assert.equal(detectedSwitched[1].selectedOption.name, 'Correios API');
  });

  it('segments conversational prompt into plain text and highlighted tool chips', () => {
    const pizzariaPreset = CREATOR_NICHE_PRESETS[0];
    const detected = detectPromptTools(
      pizzariaPreset.promptText,
      {},
      pizzariaPreset.chipOverrides
    );
    const segments = segmentPromptWithToolChips(pizzariaPreset.promptText, detected);
    const chipSegments = segments.filter((s) => s.type === 'chip');

    assert.equal(chipSegments.length, 4);
    assert.deepEqual(
      chipSegments.map((c) => c.text),
      ['P 30, M 50 e G 70', 'endereço', 'mercado pago', 'marque na minha agenda']
    );
    assert.equal(
      segments.map((s) => s.text).join(''),
      pizzariaPreset.promptText
    );
  });

  it('synthesizes a complete entry agent, system prompt, and platformConfig patch', () => {
    const baseConfig = createDefaultPlatformConfig(getNichePreset('dentista'), 'Odonto Prime');
    const result = synthesizeAgentFromCreator({
      companyName: 'Odonto Prime',
      agentName: 'Secretária Virtual Odonto Prime',
      role: 'Triagem Odontológica e Agendamento',
      promptText:
        'Crie um agente para meu consultório que explique nossos procedimentos, envie o endereço da clínica, marque na minha agenda a avaliação e cobre via mercado pago.',
      websiteUrl: 'https://odontoprime.com.br',
      instagramHandle: '@odontoprime',
      selectedOptionByCategory: {
        catalog: 'native_catalog',
        calendar: 'google_calendar',
      },
      connectMercadoPago: true,
      connectGoogleCalendar: true,
      connectCompanySources: true,
      existingConfig: baseConfig,
    });

    assert.ok(result.systemPrompt.includes('Secretária Virtual Odonto Prime'));
    assert.ok(result.systemPrompt.includes('https://odontoprime.com.br'));
    assert.ok(result.systemPrompt.includes('Google Calendar'));
    assert.equal(result.newAgentMember.isEntryAgent, true);
    assert.equal(result.newAgentMember.enabled, true);
    assert.ok(
      (result.platformConfigPatch.agentTeam?.length ?? 0) === baseConfig.agentTeam.length + 1
    );
    assert.equal(result.platformConfigPatch.calendar?.connected, true);
  });

  it('supports add_specialist mode without replacing existing entry agent and forwards chipOverrides', () => {
    const baseConfig = createDefaultPlatformConfig(getNichePreset('dentista'), 'Odonto Prime');
    const existingEntry = baseConfig.agentTeam.find((m) => m.isEntryAgent);
    assert.ok(existingEntry);

    const pizzaria = CREATOR_NICHE_PRESETS[0];
    const result = synthesizeAgentFromCreator({
      companyName: 'Odonto Prime',
      agentName: 'Especialista Pós-Consulta',
      role: 'Retenção e Confirmações',
      promptText: pizzaria.promptText,
      chipOverrides: pizzaria.chipOverrides,
      activationMode: 'add_specialist',
      connectMercadoPago: false,
      connectGoogleCalendar: false,
      connectCompanySources: false,
      existingConfig: baseConfig,
    });

    assert.equal(result.newAgentMember.isEntryAgent, false);
    const preserved = result.platformConfigPatch.agentTeam?.find((m) => m.id === existingEntry.id);
    assert.equal(preserved?.isEntryAgent, true);
    assert.equal(result.platformConfigPatch.calendar?.connected, baseConfig.calendar.connected);
    assert.ok(result.summaryBullets[0].includes('especialista'));
  });

  it('exposes all tool options for every category', () => {
    assert.equal(CREATOR_TOOL_CATEGORIES.catalog.options.length, 4);
    assert.equal(CREATOR_TOOL_CATEGORIES.address.options.length, 3);
    assert.equal(CREATOR_TOOL_CATEGORIES.payment.options.length, 3);
    assert.equal(CREATOR_TOOL_CATEGORIES.calendar.options.length, 2);
  });

  it('filters presets by segment and accented search query', () => {
    assert.equal(filterCreatorPresets(CREATOR_NICHE_PRESETS, { segment: 'all' }).length, 11);
    const retail = filterCreatorPresets(CREATOR_NICHE_PRESETS, { segment: 'retail' });
    assert.ok(retail.length >= 3);
    assert.ok(retail.some((p) => p.id === 'restaurante'));

    const search = filterCreatorPresets(CREATOR_NICHE_PRESETS, { query: 'odontologico' });
    assert.equal(search.length, 1);
    assert.equal(search[0].id, 'consultorio');

    const empty = filterCreatorPresets(CREATOR_NICHE_PRESETS, { query: 'xyz_inexistente' });
    assert.equal(empty.length, 0);
  });

  it('normalizes and rejects unsafe website URLs and invalid Instagram handles', () => {
    const okWeb = normalizeCreatorWebsiteUrl('minhaempresa.com.br');
    assert.equal(okWeb.ok, true);
    if (okWeb.ok) assert.equal(okWeb.url, 'https://minhaempresa.com.br/');

    assert.equal(normalizeCreatorWebsiteUrl('').ok, true);
    assert.equal(normalizeCreatorWebsiteUrl('javascript:alert(1)').ok, false);
    assert.equal(normalizeCreatorWebsiteUrl('data:text/html,hi').ok, false);
    assert.equal(normalizeCreatorWebsiteUrl('http://localhost:3000').ok, false);
    assert.equal(normalizeCreatorWebsiteUrl('http://127.0.0.1/admin').ok, false);
    assert.equal(normalizeCreatorWebsiteUrl('http://192.168.0.1').ok, false);

    const okIg = normalizeCreatorInstagramHandle('https://instagram.com/minhaloja/');
    assert.equal(okIg.ok, true);
    if (okIg.ok) assert.equal(okIg.handle, '@minhaloja');
    assert.equal(normalizeCreatorInstagramHandle('javascript:alert(1)').ok, false);
    assert.equal(normalizeCreatorInstagramHandle('a').ok, false);
  });

  it('validates quick-creator payloads and enforces team size cap', () => {
    assert.equal(
      validateAgentCreatorInput({ agentName: 'A', role: 'Vendas', promptText: 'Prompt longo o suficiente aqui.' }).ok,
      false
    );
    assert.equal(
      validateAgentCreatorInput({ agentName: 'Ana', role: 'Vendas', promptText: 'curto' }).ok,
      false
    );
    assert.equal(
      validateAgentCreatorInput({
        agentName: 'Ana',
        role: 'Vendas',
        promptText: 'Atenda clientes e agende horários com mercado pago.',
        currentTeamSize: MAX_AGENT_TEAM_SIZE,
      }).ok,
      false
    );

    const valid = validateAgentCreatorInput({
      agentName: 'Ana\u0000 Sales',
      role: 'Consultora Comercial',
      promptText: 'Apresente nosso catálogo, colete endereço e marque na minha agenda.',
      websiteUrl: 'ana.com.br',
      instagramHandle: 'anasales',
      selectedOptionByCategory: { catalog: 'shopify', payment: 'invalid_option' },
      activationMode: 'add_specialist',
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.value.agentName, 'Ana Sales');
      assert.equal(valid.value.websiteUrl, 'https://ana.com.br/');
      assert.equal(valid.value.instagramHandle, '@anasales');
      assert.equal(valid.value.selectedOptionByCategory.catalog, 'shopify');
      assert.equal(valid.value.selectedOptionByCategory.payment, undefined);
      assert.equal(valid.value.activationMode, 'add_specialist');
    }
  });

  it('computes summary readiness KPIs accurately', () => {
    const baseConfig = createDefaultPlatformConfig(getNichePreset('dentista'), 'Odonto Prime');
    const metrics = computeAgentCreatorSummary({
      agentName: 'Bia',
      role: 'Vendas e Agenda',
      promptText: 'Crie um agente que mostre nosso catálogo, colete endereço e agende no calendário',
      websiteUrl: 'https://bia.com.br',
      instagramHandle: '@bia',
      detectedToolCount: 3,
      mpConnected: true,
      gcalConnected: true,
      sourcesConnected: true,
      selectedMascotId: 'unused-mascot-id',
      usedTeamMascotIds: ['other'],
      agentTeam: baseConfig.agentTeam,
    });
    assert.equal(metrics.readinessScore, 100);
    assert.equal(metrics.connectedIntegrationsCount, 3);
    assert.equal(metrics.hasUniqueMascot, true);
    assert.equal(metrics.teamLimitReached, false);
    assert.ok(metrics.hasEntryAgent);
  });

  it('parses, formats, and replaces inline catalog chip items accurately for Simple Mode', () => {
    const parsed = parseCatalogChipItems('P 30, M 50 e G 70');
    assert.deepEqual(
      parsed.map((i) => ({ name: i.name, price: i.price })),
      [
        { name: 'P', price: '30' },
        { name: 'M', price: '50' },
        { name: 'G', price: '70' },
      ]
    );

    const formatted = formatCatalogChipItems([
      { id: '1', name: 'P', price: '35' },
      { id: '2', name: 'M', price: '55' },
      { id: '3', name: 'GG', price: '85' },
    ]);
    assert.equal(formatted, 'P 35, M 55 e GG 85');

    const updatedPrompt = replaceChipLabelInPrompt(
      'Ofereça P 30, M 50 e G 70 no WhatsApp.',
      'P 30, M 50 e G 70',
      formatted
    );
    assert.equal(updatedPrompt, 'Ofereça P 35, M 55 e GG 85 no WhatsApp.');

    const meta = deriveSimpleModeAgentMeta('Atendimento para minha pizzaria com delivery', 'Bella Pizza');
    assert.match(meta.agentName, /Pizzaria/i);
  });
});
