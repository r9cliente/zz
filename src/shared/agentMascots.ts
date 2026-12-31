import {
  TTS_VOICE_TONE_SPECS,
  clampTtsSpeed,
  describeTtsSpeed,
  isValidTtsTone,
  isValidTtsVoice,
  type TtsVoiceName,
  type TtsVoiceTone,
} from './consortium.js';

export type AgentMascotId =
  | 'emerald'
  | 'orange'
  | 'sky'
  | 'violet'
  | 'rose'
  | 'amber'
  | 'teal'
  | 'lime'
  | 'indigo'
  | 'coral';

export interface MascotVoiceProfile {
  speechTone: TtsVoiceTone;
  ttsVoice: TtsVoiceName;
  ttsSpeed: number;
  speechStyleNote: string;
}

export interface AgentMascotPreset {
  id: AgentMascotId;
  name: string;
  colorLabel: string;
  colorHex: string;
  softBgHex: string;
  borderHex: string;
  textHex: string;
  faceSpec: string;
  personality: string;
  defaultVoice: TtsVoiceName;
  defaultTone: TtsVoiceTone;
  defaultSpeed: number;
}

/**
 * Curated 10-color mascot family sharing the same friendly visual DNA
 * (radial shading, expressive eyes, accessories, and animated little feet).
 */
export const AGENT_MASCOT_PRESETS: readonly AgentMascotPreset[] = [
  {
    id: 'emerald',
    name: 'Verdinho',
    colorLabel: 'Verde Esmeralda',
    colorHex: '#34d399',
    softBgHex: '#ecfdf5',
    borderHex: '#a7f3d0',
    textHex: '#047857',
    faceSpec: 'rosto:circulo.34d399.redondos.sorriso.fone.liso.1',
    personality: 'Acolhedor e ágil na recepção',
    defaultVoice: 'Kore',
    defaultTone: 'amigavel',
    defaultSpeed: 1.05,
  },
  {
    id: 'sky',
    name: 'Azulzinho',
    colorLabel: 'Azul Celeste',
    colorHex: '#38bdf8',
    softBgHex: '#f0f9ff',
    borderHex: '#bae6fd',
    textHex: '#0369a1',
    faceSpec: 'rosto:gota.38bdf8.grandes.sorriso.antena.liso.1',
    personality: 'Consultivo e preciso em propostas',
    defaultVoice: 'Puck',
    defaultTone: 'consultivo',
    defaultSpeed: 1.0,
  },
  {
    id: 'violet',
    name: 'Roxinho',
    colorLabel: 'Violeta',
    colorHex: '#a78bfa',
    softBgHex: '#f5f3ff',
    borderHex: '#ddd6fe',
    textHex: '#6d28d9',
    faceSpec: 'rosto:quadrado.a78bfa.piscando.gatinho.óculos.bolinhas.1',
    personality: 'Organizado em agenda e pós-venda',
    defaultVoice: 'Zephyr',
    defaultTone: 'calmo',
    defaultSpeed: 0.95,
  },
  {
    id: 'orange',
    name: 'Laranjinha',
    colorLabel: 'Laranja Solar',
    colorHex: '#fb923c',
    softBgHex: '#fff7ed',
    borderHex: '#fed7aa',
    textHex: '#c2410c',
    faceSpec: 'rosto:estrela.fb923c.ciclope.aberta.coroa.liso.1',
    personality: 'Energético e focado em fechamento',
    defaultVoice: 'Puck',
    defaultTone: 'entusiasmado',
    defaultSpeed: 1.15,
  },
  {
    id: 'rose',
    name: 'Rosinha',
    colorLabel: 'Rosa Framboesa',
    colorHex: '#fb7185',
    softBgHex: '#fff1f2',
    borderHex: '#fecdd3',
    textHex: '#be123c',
    faceSpec: 'rosto:circulo.fb7185.felizes.sorriso.laço.liso.1',
    personality: 'Empático no cuidado ao cliente',
    defaultVoice: 'Kore',
    defaultTone: 'calmo',
    defaultSpeed: 0.95,
  },
  {
    id: 'amber',
    name: 'Douradinho',
    colorLabel: 'Amarelo Dourado',
    colorHex: '#facc15',
    softBgHex: '#fefce8',
    borderHex: '#fef08a',
    textHex: '#a16207',
    faceSpec: 'rosto:capsula.facc15.grandes.aberta.topete.listras.1',
    personality: 'Criativo em ofertas e campanhas',
    defaultVoice: 'Zephyr',
    defaultTone: 'entusiasmado',
    defaultSpeed: 1.1,
  },
  {
    id: 'teal',
    name: 'Turquesinha',
    colorLabel: 'Turquesa',
    colorHex: '#2dd4bf',
    softBgHex: '#f0fdfa',
    borderHex: '#99f6e4',
    textHex: '#0f766e',
    faceSpec: 'rosto:gota.2dd4bf.redondos.gatinho.boné.liso.1',
    personality: 'Prático em suporte e logística',
    defaultVoice: 'Fenrir',
    defaultTone: 'profissional',
    defaultSpeed: 1.0,
  },
  {
    id: 'indigo',
    name: 'Índigo',
    colorLabel: 'Azul Índigo',
    colorHex: '#818cf8',
    softBgHex: '#eef2ff',
    borderHex: '#c7d2fe',
    textHex: '#4338ca',
    faceSpec: 'rosto:estrela.818cf8.oculos.sorriso.fone.liso.1',
    personality: 'Estratégico para contas VIP',
    defaultVoice: 'Fenrir',
    defaultTone: 'profissional',
    defaultSpeed: 0.95,
  },
  {
    id: 'lime',
    name: 'Limãozinho',
    colorLabel: 'Verde Lima',
    colorHex: '#a3e635',
    softBgHex: '#f7fee7',
    borderHex: '#d9f99d',
    textHex: '#4d7c0f',
    faceSpec: 'rosto:quadrado.a3e635.grandes.sorriso.antena.bolinhas.1',
    personality: 'Rápido em triagem e qualificação',
    defaultVoice: 'Puck',
    defaultTone: 'amigavel',
    defaultSpeed: 1.15,
  },
  {
    id: 'coral',
    name: 'Magentinha',
    colorLabel: 'Rosa Magenta',
    colorHex: '#f472b6',
    softBgHex: '#fdf2f8',
    borderHex: '#fbcfe8',
    textHex: '#be185d',
    faceSpec: 'rosto:capsula.f472b6.piscando.aberta.coroa.liso.1',
    personality: 'Carismático em retenção e fidelidade',
    defaultVoice: 'Kore',
    defaultTone: 'entusiasmado',
    defaultSpeed: 1.05,
  },
] as const;

const PRESET_BY_ID: Record<string, AgentMascotPreset> = Object.fromEntries(
  AGENT_MASCOT_PRESETS.map((preset) => [preset.id, preset]),
);

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getAgentMascotPreset(mascotId?: string | null): AgentMascotPreset | null {
  if (!mascotId) return null;
  return PRESET_BY_ID[mascotId.trim().toLowerCase()] ?? null;
}

export interface AgentMascotRef {
  id: string;
  name?: string;
  mascotId?: string;
  mascotFaceSpec?: string;
  speechTone?: TtsVoiceTone;
  ttsVoice?: TtsVoiceName;
  ttsSpeed?: number;
  speechStyleNote?: string;
}

/**
 * Picks the next unused mascot color preset for a newly created agent so each
 * agent in the team receives its own distinct color before cycling.
 */
export function pickNextAvailableMascotPreset(
  existingAgents: readonly AgentMascotRef[],
  seedKey?: string,
): AgentMascotPreset {
  const usedIds = new Set<string>();
  existingAgents.forEach((agent, index) => {
    const resolved = resolveAgentMascot(agent, index);
    usedIds.add(resolved.id);
  });

  const unused = AGENT_MASCOT_PRESETS.filter((preset) => !usedIds.has(preset.id));
  if (unused.length > 0) {
    return unused[0];
  }

  const offset = seedKey
    ? stableHash(seedKey) % AGENT_MASCOT_PRESETS.length
    : existingAgents.length % AGENT_MASCOT_PRESETS.length;
  return AGENT_MASCOT_PRESETS[offset];
}

/**
 * Deterministically resolves the mascot preset for any agent (including legacy
 * agents created before `mascotId` existed), ensuring distinct colors per slot.
 */
export function resolveAgentMascot(
  agent: AgentMascotRef | null | undefined,
  fallbackIndex = 0,
): AgentMascotPreset {
  if (agent?.mascotId) {
    const explicit = getAgentMascotPreset(agent.mascotId);
    if (explicit) return explicit;
  }
  if (agent?.mascotFaceSpec) {
    const matchedBySpec = AGENT_MASCOT_PRESETS.find((p) => p.faceSpec === agent.mascotFaceSpec);
    if (matchedBySpec) return matchedBySpec;
  }

  const safeIndex = Math.max(0, Math.floor(fallbackIndex));
  if (safeIndex < AGENT_MASCOT_PRESETS.length) {
    return AGENT_MASCOT_PRESETS[safeIndex];
  }
  const seed = agent?.id || agent?.name || String(safeIndex);
  return AGENT_MASCOT_PRESETS[stableHash(seed) % AGENT_MASCOT_PRESETS.length];
}

export interface MascotFaceTraits {
  shape: 'circulo' | 'quadrado' | 'gota' | 'capsula' | 'estrela';
  color: string;
  eyes: 'redondos' | 'grandes' | 'felizes' | 'piscando' | 'ciclope' | 'oculos';
  mouth: 'sorriso' | 'aberta' | 'gatinho' | 'reta' | 'uau';
  accessory: 'nenhum' | 'fone' | 'coroa' | 'antena' | 'óculos' | 'boné' | 'laço' | 'topete';
  pattern: 'liso' | 'listras' | 'bolinhas';
  blush: boolean;
}

export const MASCOT_SHAPE_OPTIONS: ReadonlyArray<{ id: MascotFaceTraits['shape']; label: string }> = [
  { id: 'circulo', label: 'Redondo' },
  { id: 'quadrado', label: 'Quadrado' },
  { id: 'gota', label: 'Gotinha' },
  { id: 'capsula', label: 'Cápsula' },
  { id: 'estrela', label: 'Estrela' },
];

export const MASCOT_EYE_OPTIONS: ReadonlyArray<{ id: MascotFaceTraits['eyes']; label: string }> = [
  { id: 'redondos', label: 'Redondos' },
  { id: 'grandes', label: 'Grandes' },
  { id: 'felizes', label: 'Felizes' },
  { id: 'piscando', label: 'Piscando' },
  { id: 'ciclope', label: 'Ciclope' },
  { id: 'oculos', label: 'Com Lentes' },
];

export const MASCOT_MOUTH_OPTIONS: ReadonlyArray<{ id: MascotFaceTraits['mouth']; label: string }> = [
  { id: 'sorriso', label: 'Sorriso' },
  { id: 'aberta', label: 'Animada' },
  { id: 'gatinho', label: 'Gatinho' },
  { id: 'reta', label: 'Séria' },
  { id: 'uau', label: 'Surpresa' },
];

export const MASCOT_ACCESSORY_OPTIONS: ReadonlyArray<{
  id: MascotFaceTraits['accessory'];
  label: string;
}> = [
  { id: 'nenhum', label: 'Nenhum' },
  { id: 'fone', label: 'Headset' },
  { id: 'coroa', label: 'Coroa' },
  { id: 'antena', label: 'Antena' },
  { id: 'óculos', label: 'Óculos' },
  { id: 'boné', label: 'Boné' },
  { id: 'laço', label: 'Laço' },
  { id: 'topete', label: 'Topete' },
];

export const MASCOT_PATTERN_OPTIONS: ReadonlyArray<{
  id: MascotFaceTraits['pattern'];
  label: string;
}> = [
  { id: 'liso', label: 'Liso' },
  { id: 'listras', label: 'Listras' },
  { id: 'bolinhas', label: 'Bolinhas' },
];

const VALID_SHAPES = new Set<string>(MASCOT_SHAPE_OPTIONS.map((o) => o.id));
const VALID_EYES = new Set<string>(MASCOT_EYE_OPTIONS.map((o) => o.id));
const VALID_MOUTHS = new Set<string>(MASCOT_MOUTH_OPTIONS.map((o) => o.id));
const VALID_ACCESSORIES = new Set<string>(MASCOT_ACCESSORY_OPTIONS.map((o) => o.id));
const VALID_PATTERNS = new Set<string>(MASCOT_PATTERN_OPTIONS.map((o) => o.id));
const VALID_COLOR_CODES = new Set<string>(
  AGENT_MASCOT_PRESETS.map((p) => p.colorHex.replace(/^#/, '').toLowerCase()),
);

export function getMascotPresetByColorCode(colorCode: string): AgentMascotPreset {
  const clean = colorCode.replace(/^#/, '').trim().toLowerCase();
  return (
    AGENT_MASCOT_PRESETS.find((p) => p.colorHex.replace(/^#/, '').toLowerCase() === clean) ??
    AGENT_MASCOT_PRESETS[0]
  );
}

export function parseMascotFaceSpec(
  spec?: string | null,
  fallbackColorCode = '34d399',
): MascotFaceTraits {
  const cleanFallbackColor = VALID_COLOR_CODES.has(fallbackColorCode.replace(/^#/, '').toLowerCase())
    ? fallbackColorCode.replace(/^#/, '').toLowerCase()
    : '34d399';

  const raw = (spec ?? '').trim();
  const body = raw.startsWith('rosto:') ? raw.slice(6) : raw;
  const [shape, color, eyes, mouth, accessory, pattern, blush] = body.split('.');
  const cleanColor = (color ?? '').replace(/^#/, '').toLowerCase();

  return {
    shape: (VALID_SHAPES.has(shape) ? shape : 'circulo') as MascotFaceTraits['shape'],
    color: VALID_COLOR_CODES.has(cleanColor) ? cleanColor : cleanFallbackColor,
    eyes: (VALID_EYES.has(eyes) ? eyes : 'redondos') as MascotFaceTraits['eyes'],
    mouth: (VALID_MOUTHS.has(mouth) ? mouth : 'sorriso') as MascotFaceTraits['mouth'],
    accessory: (VALID_ACCESSORIES.has(accessory)
      ? accessory
      : 'fone') as MascotFaceTraits['accessory'],
    pattern: (VALID_PATTERNS.has(pattern) ? pattern : 'liso') as MascotFaceTraits['pattern'],
    blush: blush !== '0',
  };
}

export function serializeMascotFaceTraits(traits: MascotFaceTraits): string {
  const safe = parseMascotFaceSpec(
    `rosto:${traits.shape}.${traits.color}.${traits.eyes}.${traits.mouth}.${traits.accessory}.${traits.pattern}.${traits.blush ? '1' : '0'}`,
  );
  return `rosto:${safe.shape}.${safe.color}.${safe.eyes}.${safe.mouth}.${safe.accessory}.${safe.pattern}.${safe.blush ? '1' : '0'}`;
}

export function randomizeMascotFaceTraits(
  seedInput: string,
  keepColorCode?: string,
): MascotFaceTraits {
  const h = stableHash(seedInput);
  const preset = keepColorCode
    ? getMascotPresetByColorCode(keepColorCode)
    : AGENT_MASCOT_PRESETS[h % AGENT_MASCOT_PRESETS.length];
  const color = preset.colorHex.replace(/^#/, '').toLowerCase();
  return {
    shape: MASCOT_SHAPE_OPTIONS[(h >>> 3) % MASCOT_SHAPE_OPTIONS.length].id,
    color,
    eyes: MASCOT_EYE_OPTIONS[(h >>> 6) % MASCOT_EYE_OPTIONS.length].id,
    mouth: MASCOT_MOUTH_OPTIONS[(h >>> 9) % MASCOT_MOUTH_OPTIONS.length].id,
    accessory: MASCOT_ACCESSORY_OPTIONS[(h >>> 12) % MASCOT_ACCESSORY_OPTIONS.length].id,
    pattern: MASCOT_PATTERN_OPTIONS[(h >>> 16) % MASCOT_PATTERN_OPTIONS.length].id,
    blush: ((h >>> 20) & 1) === 1,
  };
}

export type AgentMascotReaction = 'none' | 'wink' | 'wave' | 'celebrate';

export interface MascotReactionMeta {
  id: Exclude<AgentMascotReaction, 'none'>;
  label: string;
  shortHint: string;
  stageMessage: string;
  durationMs: number;
}

export const MASCOT_REACTION_OPTIONS: ReadonlyArray<MascotReactionMeta> = [
  {
    id: 'wink',
    label: 'Piscar',
    shortHint: 'Piscadinha simpática',
    stageMessage: 'Piscadinha enviada!',
    durationMs: 1200,
  },
  {
    id: 'wave',
    label: 'Acenar',
    shortHint: 'Dar oi ao cliente',
    stageMessage: 'Oi! Como posso ajudar?',
    durationMs: 1650,
  },
  {
    id: 'celebrate',
    label: 'Comemorar',
    shortHint: 'Celebrar conversão',
    stageMessage: 'Venda convertida!',
    durationMs: 2000,
  },
];

export function getMascotReactionMeta(
  reaction?: AgentMascotReaction | string | null,
): MascotReactionMeta | null {
  if (!reaction || reaction === 'none') return null;
  return MASCOT_REACTION_OPTIONS.find((item) => item.id === reaction) ?? null;
}

export function nextMascotReaction(
  current: AgentMascotReaction,
): Exclude<AgentMascotReaction, 'none'> {
  const idx = MASCOT_REACTION_OPTIONS.findIndex((item) => item.id === current);
  if (idx < 0) return MASCOT_REACTION_OPTIONS[0].id;
  return MASCOT_REACTION_OPTIONS[(idx + 1) % MASCOT_REACTION_OPTIONS.length].id;
}

export function sanitizeSpeechStyleNote(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 180);
}

export function sanitizeMascotVoicePatch(raw: {
  speechTone?: unknown;
  ttsVoice?: unknown;
  ttsSpeed?: unknown;
  speechStyleNote?: unknown;
}): Partial<MascotVoiceProfile> {
  const out: Partial<MascotVoiceProfile> = {};
  if (isValidTtsTone(raw.speechTone)) {
    out.speechTone = raw.speechTone;
  }
  if (isValidTtsVoice(raw.ttsVoice)) {
    out.ttsVoice = raw.ttsVoice;
  }
  if (raw.ttsSpeed !== undefined && raw.ttsSpeed !== null && raw.ttsSpeed !== '') {
    const num = typeof raw.ttsSpeed === 'number' ? raw.ttsSpeed : Number(raw.ttsSpeed);
    if (Number.isFinite(num)) {
      out.ttsSpeed = clampTtsSpeed(num);
    }
  }
  if (typeof raw.speechStyleNote === 'string') {
    out.speechStyleNote = sanitizeSpeechStyleNote(raw.speechStyleNote);
  }
  return out;
}

export function getPresetDefaultVoiceProfile(preset: AgentMascotPreset): MascotVoiceProfile {
  return {
    speechTone: preset.defaultTone,
    ttsVoice: preset.defaultVoice,
    ttsSpeed: preset.defaultSpeed,
    speechStyleNote: '',
  };
}

/**
 * Resolves the effective tone of speech, TTS voice, speed, and custom style note
 * for a specific agent/mascot. Explicit agent settings always override the mascot
 * preset defaults, which in turn fall back to optional tenant defaults.
 */
export function resolveAgentVoiceProfile(
  agent: AgentMascotRef | null | undefined,
  fallbackIndex = 0,
  tenantFallback?: {
    ttsVoice?: TtsVoiceName;
    ttsTone?: TtsVoiceTone;
    ttsSpeed?: number;
  },
): MascotVoiceProfile {
  const preset = resolveAgentMascot(agent, fallbackIndex);
  const speechTone: TtsVoiceTone = isValidTtsTone(agent?.speechTone)
    ? agent!.speechTone
    : preset.defaultTone ?? (isValidTtsTone(tenantFallback?.ttsTone) ? tenantFallback!.ttsTone : 'consultivo');
  const ttsVoice: TtsVoiceName = isValidTtsVoice(agent?.ttsVoice)
    ? agent!.ttsVoice
    : preset.defaultVoice ?? (isValidTtsVoice(tenantFallback?.ttsVoice) ? tenantFallback!.ttsVoice : 'Kore');
  const rawSpeed = agent?.ttsSpeed;
  const ttsSpeed =
    typeof rawSpeed === 'number' && Number.isFinite(rawSpeed)
      ? clampTtsSpeed(rawSpeed)
      : preset.defaultSpeed ??
        (typeof tenantFallback?.ttsSpeed === 'number' && Number.isFinite(tenantFallback.ttsSpeed)
          ? clampTtsSpeed(tenantFallback.ttsSpeed)
          : 1.0);
  const speechStyleNote = sanitizeSpeechStyleNote(agent?.speechStyleNote);

  return {
    speechTone,
    ttsVoice,
    ttsSpeed,
    speechStyleNote,
  };
}

export function getTtsToneLabel(tone: TtsVoiceTone): string {
  return TTS_VOICE_TONE_SPECS.find((spec) => spec.id === tone)?.label ?? 'Consultivo';
}

export function buildMascotVoicePromptBlock(
  agent: AgentMascotRef | null | undefined,
  fallbackIndex = 0,
): string {
  if (!agent) return '';
  const preset = resolveAgentMascot(agent, fallbackIndex);
  const voice = resolveAgentVoiceProfile(agent, fallbackIndex);
  const toneSpec =
    TTS_VOICE_TONE_SPECS.find((spec) => spec.id === voice.speechTone) ?? TTS_VOICE_TONE_SPECS[0];
  const lines = [
    `[TOM DE FALA E VOZ DO MASCOTE ${preset.name.toUpperCase()}]`,
    `- Mascote ativo: ${agent.name || preset.name} (${preset.name} · ${preset.personality}).`,
    `- Tom de fala obrigatório: ${toneSpec.label} — ${toneSpec.styleDirective}.`,
    `- Cadência/ritmo: ${describeTtsSpeed(voice.ttsSpeed)} (${voice.ttsSpeed.toFixed(2)}x) · Voz PTT configurada: ${voice.ttsVoice}.`,
  ];
  if (voice.speechStyleNote) {
    lines.push(`- Instrução individual de estilo de fala: ${voice.speechStyleNote}`);
  }
  return lines.join('\n');
}
