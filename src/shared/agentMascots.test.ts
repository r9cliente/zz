import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AGENT_MASCOT_PRESETS,
  MASCOT_REACTION_OPTIONS,
  getAgentMascotPreset,
  getMascotReactionMeta,
  nextMascotReaction,
  parseMascotFaceSpec,
  pickNextAvailableMascotPreset,
  randomizeMascotFaceTraits,
  resolveAgentMascot,
  serializeMascotFaceTraits,
} from './agentMascots.js';
import { createDefaultPlatformConfig } from './agentPlatform.js';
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

