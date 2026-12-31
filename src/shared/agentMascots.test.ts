import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AGENT_MASCOT_PRESETS,
  MASCOT_REACTION_OPTIONS,
  buildMascotVoicePromptBlock,
  getAgentMascotPreset,
  getMascotReactionMeta,
  getPresetDefaultVoiceProfile,
  nextMascotReaction,
  parseMascotFaceSpec,
  pickNextAvailableMascotPreset,
  randomizeMascotFaceTraits,
  resolveAgentMascot,
  resolveAgentVoiceProfile,
  sanitizeMascotVoicePatch,
  serializeMascotFaceTraits,
} from './agentMascots.js';
import { createDefaultPlatformConfig } from './agentPlatform.js';
import { describeAgentDiff } from './agentVersioningAndSchedule.js';
import { isValidTtsTone, isValidTtsVoice } from './consortium.js';
import { NICHE_PRESETS } from './niches.js';
import { synthesizeAgentFromCreator } from './agentCreator.js';

test('AGENT_MASCOT_PRESETS defines 10 unique colors, names, and valid face specs', () => {
  assert.equal(AGENT_MASCOT_PRESETS.length, 10);
  const ids = new Set(AGENT_MASCOT_PRESETS.map((p) => p.id));
  const hexes = new Set(AGENT_MASCOT_PRESETS.map((p) => p.colorHex.toLowerCase()));
  const names = new Set(AGENT_MASCOT_PRESETS.map((p) => p.name));

  assert.equal(ids.size, 10);
  assert.equal(hexes.size, 10);
  assert.equal(names.size, 10);

  for (const preset of AGENT_MASCOT_PRESETS) {
    assert.ok(preset.faceSpec.startsWith('rosto:'), `Expected valid faceSpec for ${preset.id}`);
    assert.equal(getAgentMascotPreset(preset.id)?.id, preset.id);
  }
});

test('pickNextAvailableMascotPreset assigns a distinct color to every created agent until palette exhaustion', () => {
  const created: Array<{ id: string; mascotId: string }> = [];

  for (let i = 0; i < AGENT_MASCOT_PRESETS.length; i += 1) {
    const next = pickNextAvailableMascotPreset(created, `agent-${i}`);
    assert.equal(
      created.some((a) => a.mascotId === next.id),
      false,
      `Expected unused mascot for agent #${i + 1}, got duplicate ${next.id}`,
    );
    created.push({ id: `agent-${i}`, mascotId: next.id });
  }

  assert.equal(new Set(created.map((a) => a.mascotId)).size, 10);

  // 11th agent gracefully wraps to a valid preset
  const overflow = pickNextAvailableMascotPreset(created, 'agent-10');
  assert.ok(getAgentMascotPreset(overflow.id));
});

test('resolveAgentMascot respects explicit mascotId and gives legacy agents distinct fallback colors', () => {
  const explicit = resolveAgentMascot({ id: 'a1', mascotId: 'rose' }, 0);
  assert.equal(explicit.id, 'rose');
  assert.equal(explicit.name, 'Rosinha');

  const legacy0 = resolveAgentMascot({ id: 'legacy-0' }, 0);
  const legacy1 = resolveAgentMascot({ id: 'legacy-1' }, 1);
  const legacy2 = resolveAgentMascot({ id: 'legacy-2' }, 2);
  assert.equal(new Set([legacy0.id, legacy1.id, legacy2.id]).size, 3);
});

test('default agent teams and synthesizeAgentFromCreator assign unique mascots per agent', () => {
  const niche = NICHE_PRESETS[0];
  const cfg = createDefaultPlatformConfig(niche, 'Loja Demo');
  const defaultMascotIds = cfg.agentTeam.map((a, idx) => resolveAgentMascot(a, idx).id);
  assert.equal(new Set(defaultMascotIds).size, cfg.agentTeam.length);

  // Creating a new agent without explicit mascotId picks an unused color
  const createdAuto = synthesizeAgentFromCreator({
    companyName: 'Loja Demo',
    agentName: 'Luna Pós-Venda',
    role: 'Fidelização',
    promptText: 'Atenda clientes pós-venda e agende retornos na minha agenda.',
    existingConfig: cfg,
  });
  assert.ok(createdAuto.newAgentMember.mascotId);
  assert.equal(
    new Set<string>(defaultMascotIds).has(createdAuto.newAgentMember.mascotId!),
    false,
    'Newly synthesized agent should pick a color not used by existing team members',
  );

  // Creating a new agent with explicit mascotId honors the chosen mascot
  const createdExplicit = synthesizeAgentFromCreator({
    companyName: 'Loja Demo',
    agentName: 'Beto VIP',
    role: 'Contas Enterprise',
    promptText: 'Atenda clientes VIP com catálogo e PIX.',
    mascotId: 'indigo',
    existingConfig: cfg,
  });
  assert.equal(createdExplicit.newAgentMember.mascotId, 'indigo');
  assert.equal(createdExplicit.newAgentMember.mascotFaceSpec, getAgentMascotPreset('indigo')?.faceSpec);
});

test('parseMascotFaceSpec, serializeMascotFaceTraits, and randomizeMascotFaceTraits round-trip safely', () => {
  const customSpec = serializeMascotFaceTraits({
    shape: 'estrela',
    color: '818cf8',
    eyes: 'oculos',
    mouth: 'gatinho',
    accessory: 'coroa',
    pattern: 'bolinhas',
    blush: true,
  });
  assert.equal(customSpec, 'rosto:estrela.818cf8.oculos.gatinho.coroa.bolinhas.1');

  const parsed = parseMascotFaceSpec(customSpec);
  assert.equal(parsed.shape, 'estrela');
  assert.equal(parsed.color, '818cf8');
  assert.equal(parsed.accessory, 'coroa');
  assert.equal(parsed.blush, true);

  // Invalid inputs fall back cleanly
  const fallback = parseMascotFaceSpec('rosto:invalid.ffffff.bad.bad.bad.bad.0', '38bdf8');
  assert.equal(fallback.shape, 'circulo');
  assert.equal(fallback.color, '38bdf8');
  assert.equal(fallback.blush, false);

  // Randomizer preserves requested color
  const randomKeep = randomizeMascotFaceTraits('seed-42', 'fb923c');
  assert.equal(randomKeep.color, 'fb923c');
  assert.ok(serializeMascotFaceTraits(randomKeep).startsWith('rosto:'));
});

test('MASCOT_REACTION_OPTIONS and reaction helpers support wink, wave, and celebrate', () => {
  assert.deepEqual(
    MASCOT_REACTION_OPTIONS.map((r) => r.id),
    ['wink', 'wave', 'celebrate'],
  );

  for (const item of MASCOT_REACTION_OPTIONS) {
    assert.ok(item.label.length > 0);
    assert.ok(item.stageMessage.length > 0);
    assert.ok(item.durationMs >= 1000);
    assert.equal(getMascotReactionMeta(item.id)?.id, item.id);
  }

  assert.equal(getMascotReactionMeta('none'), null);
  assert.equal(getMascotReactionMeta(null), null);
  assert.equal(getMascotReactionMeta('unknown'), null);

  assert.equal(nextMascotReaction('none'), 'wink');
  assert.equal(nextMascotReaction('wink'), 'wave');
  assert.equal(nextMascotReaction('wave'), 'celebrate');
  assert.equal(nextMascotReaction('celebrate'), 'wink');
});

test('all 10 mascot presets define valid individual default voice, tone, and speed profiles', () => {
  for (const preset of AGENT_MASCOT_PRESETS) {
    assert.equal(isValidTtsVoice(preset.defaultVoice), true, `Invalid defaultVoice for ${preset.id}`);
    assert.equal(isValidTtsTone(preset.defaultTone), true, `Invalid defaultTone for ${preset.id}`);
    assert.ok(preset.defaultSpeed >= 0.75 && preset.defaultSpeed <= 1.5, `Out-of-range defaultSpeed for ${preset.id}`);
    const voiceProfile = getPresetDefaultVoiceProfile(preset);
    assert.equal(voiceProfile.ttsVoice, preset.defaultVoice);
    assert.equal(voiceProfile.speechTone, preset.defaultTone);
    assert.equal(voiceProfile.ttsSpeed, preset.defaultSpeed);
    assert.equal(voiceProfile.speechStyleNote, '');
  }
});

test('resolveAgentVoiceProfile prioritizes explicit agent overrides over preset defaults and tenant fallback', () => {
  const fromPreset = resolveAgentVoiceProfile(
    { id: 'a-teal', mascotId: 'teal' },
    0,
    { ttsVoice: 'Kore', ttsTone: 'amigavel', ttsSpeed: 1.0 },
  );
  assert.equal(fromPreset.ttsVoice, 'Fenrir');
  assert.equal(fromPreset.speechTone, 'profissional');
  assert.equal(fromPreset.ttsSpeed, 1.0);

  const overridden = resolveAgentVoiceProfile(
    {
      id: 'a-teal',
      mascotId: 'teal',
      ttsVoice: 'Zephyr',
      speechTone: 'calmo',
      ttsSpeed: 0.85,
      speechStyleNote: '  Fale devagar e com empatia.  ',
    },
    0,
    { ttsVoice: 'Kore', ttsTone: 'amigavel', ttsSpeed: 1.25 },
  );
  assert.equal(overridden.ttsVoice, 'Zephyr');
  assert.equal(overridden.speechTone, 'calmo');
  assert.equal(overridden.ttsSpeed, 0.85);
  assert.equal(overridden.speechStyleNote, 'Fale devagar e com empatia.');
});

test('sanitizeMascotVoicePatch validates voice/tone, clamps speed, and strips control chars', () => {
  const sanitized = sanitizeMascotVoicePatch({
    speechTone: 'entusiasmado',
    ttsVoice: 'Puck',
    ttsSpeed: 99,
    speechStyleNote: 'Direto\u0000 e\u0007 objetivo',
  });
  assert.equal(sanitized.speechTone, 'entusiasmado');
  assert.equal(sanitized.ttsVoice, 'Puck');
  assert.equal(sanitized.ttsSpeed, 1.5);
  assert.equal(sanitized.speechStyleNote, 'Direto e objetivo');

  const dropped = sanitizeMascotVoicePatch({
    speechTone: 'gritando',
    ttsVoice: 'RobotX',
    ttsSpeed: 'not-a-number',
  });
  assert.equal(dropped.speechTone, undefined);
  assert.equal(dropped.ttsVoice, undefined);
  assert.equal(dropped.ttsSpeed, undefined);
});

test('buildMascotVoicePromptBlock includes mascot identity, tone, cadence, voice, and custom style note', () => {
  const block = buildMascotVoicePromptBlock({
    id: 'agent-1',
    name: 'Clara VIP',
    mascotId: 'rose',
    speechTone: 'calmo',
    ttsVoice: 'Kore',
    ttsSpeed: 0.9,
    speechStyleNote: 'Use linguagem acolhedora e objetiva.',
  });
  assert.match(block, /ROSINHA/);
  assert.match(block, /Clara VIP/);
  assert.match(block, /Calmo/);
  assert.match(block, /0\.90x/);
  assert.match(block, /Kore/);
  assert.match(block, /Use linguagem acolhedora e objetiva\./);
});

test('describeAgentDiff detects changes to mascot tone and voice', () => {
  const baseCfg = createDefaultPlatformConfig(NICHE_PRESETS[0], 'Loja Demo');
  const before = baseCfg.agentTeam[0];
  const after = { ...before, speechTone: 'entusiasmado' as const, ttsVoice: 'Puck' as const };
  const diff = describeAgentDiff(before, after);
  assert.ok(diff, 'Expected non-null diff summary');
  assert.match(diff, /tom e voz/);
});


