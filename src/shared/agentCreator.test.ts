import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CREATOR_NICHE_PRESETS,
  CREATOR_TOOL_CATEGORIES,
  detectPromptTools,
  segmentPromptWithToolChips,
  synthesizeAgentFromCreator,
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

  it('exposes all tool options for every category', () => {
    assert.equal(CREATOR_TOOL_CATEGORIES.catalog.options.length, 4);
    assert.equal(CREATOR_TOOL_CATEGORIES.address.options.length, 3);
    assert.equal(CREATOR_TOOL_CATEGORIES.payment.options.length, 3);
    assert.equal(CREATOR_TOOL_CATEGORIES.calendar.options.length, 2);
  });
});
