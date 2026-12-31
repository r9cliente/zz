import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildMascotSalesBrainPromptBlock,
  chunkTextIntoPassages,
  computeMascotReadiness,
  countWords,
  createDefaultMascotSalesBrain,
  extractReadableTextFromUploadedFile,
  normalizeSearchTokens,
  SALES_BOOK_PRESETS,
  type MascotCommandCategory,
  type MascotCommandPriority,
  type MascotDirectCommand,
  type MascotReadinessReport,
  type MascotSalesProfile,
  type MascotTrainingMaterial,
  type SalesAggressionLevel,
  type SalesConversionGoal,
  type SalesFrameworkId,
  type SalesObjectionPlaybook,
  type SparringTurnRecord,
  type TenantMascotSalesBrain,
  type TrainingMaterialType,
} from '../shared/mascotSalesBrain.js';
import {
  sanitizeMascotVoicePatch,
  type AgentMascotId,
} from '../shared/agentMascots.js';
import { extractStructuredSignalsFromHtml } from '../shared/tenantKnowledge.js';
import { assertPublicHttpsEndpoint } from './networkGuard.js';
import {
  isAllowedTrainingContentType,
  sanitizeStudioText,
  validateMascotUploadInput,
  type BulkToggleDeleteAction,
} from '../shared/studioHardening.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.join(DATA_DIR, 'mascot-sales-brains.json');
const MAX_MATERIALS_PER_TENANT = 40;
const MAX_COMMANDS_PER_TENANT = 40;
const MAX_OBJECTIONS_PER_TENANT = 30;
const MAX_SPARRING_HISTORY = 30;
const MAX_WEB_FETCH_BYTES = 350 * 1024; // 350 KB
const WEB_FETCH_TIMEOUT_MS = 7500;

const VALID_MASCOT_IDS = new Set<AgentMascotId>([
  'emerald',
  'orange',
  'sky',
  'violet',
  'rose',
  'amber',
  'teal',
  'lime',
  'indigo',
  'coral',
]);

const VALID_AGGRESSION = new Set<SalesAggressionLevel>([
  'consultivo',
  'equilibrado',
  'closer_agressivo',
]);

const VALID_FRAMEWORKS = new Set<SalesFrameworkId>([
  'spin_selling',
  'bant',
  'aida',
  'gatilhos_cialdini',
  'ancoragem_preco',
  'fechamento_assumido',
  'quebra_objecao_3_passos',
]);

const VALID_GOALS = new Set<SalesConversionGoal>([
  'fechar_pix_agora',
  'enviar_link_checkout',
  'agendar_reuniao_qualificada',
  'gerar_proposta_formal',
]);

const VALID_PRIORITIES = new Set<MascotCommandPriority>(['critica', 'alta', 'normal']);

const VALID_CATEGORIES = new Set<MascotCommandCategory>([
  'abertura',
  'qualificacao',
  'objecao',
  'fechamento',
  'pos_venda',
  'regra',
]);

const VALID_MATERIAL_TYPES = new Set<TrainingMaterialType>([
  'livro',
  'arquivo',
  'site',
  'texto',
  'script_vendas',
  'catalogo_precos',
]);

let brainsByTenant: Record<string, TenantMascotSalesBrain> = loadAll();

function loadAll(): Record<string, TenantMascotSalesBrain> {
  try {
    if (!fs.existsSync(STORE_FILE)) return {};
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, TenantMascotSalesBrain>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveAll(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(brainsByTenant, null, 2), { mode: 0o600 });
    fs.renameSync(tmpFile, STORE_FILE);
  } catch {
    // ignore disk persistence failures in restricted environments
  }
}

function ensureBrain(tenantId: string, companyName?: string): TenantMascotSalesBrain {
  let existing = brainsByTenant[tenantId];
  if (!existing) {
    existing = createDefaultMascotSalesBrain(tenantId, companyName);
    brainsByTenant[tenantId] = existing;
    saveAll();
  }
  return existing;
}

export function getTenantMascotBrainWithReadiness(
  tenantId: string,
  companyName?: string,
): { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId, companyName);
  return {
    brain: structuredClone(brain),
    readiness: computeMascotReadiness(brain),
  };
}

export function getMascotSalesBrainPromptForTenant(
  tenantId: string,
  incomingMessage: string,
  companyName?: string,
): {
  promptBlock: string;
  citedMaterialTitles: string[];
  matchedObjections: string[];
  appliedCommandsCount: number;
} {
  const brain = brainsByTenant[tenantId];
  if (!brain) {
    // Even if tenant hasn't customized yet, don't force bloat unless initialized; or return empty so default prompt runs cleanly
    if (!companyName) {
      return {
        promptBlock: '',
        citedMaterialTitles: [],
        matchedObjections: [],
        appliedCommandsCount: 0,
      };
    }
    return {
      promptBlock: '',
      citedMaterialTitles: [],
      matchedObjections: [],
      appliedCommandsCount: 0,
    };
  }
  return buildMascotSalesBrainPromptBlock(brain, incomingMessage);
}

export function updateTenantMascotProfile(
  tenantId: string,
  patch: Partial<MascotSalesProfile>,
  companyName?: string,
): { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId, companyName);

  if (typeof patch.mascotName === 'string') {
    const clean = sanitizeStudioText(patch.mascotName, 80);
    if (clean.length < 2) {
      throw new Error('O nome do mascote deve ter pelo menos 2 caracteres.');
    }
    brain.profile.mascotName = clean;
  }
  if (patch.mascotId && VALID_MASCOT_IDS.has(patch.mascotId)) {
    brain.profile.mascotId = patch.mascotId;
  }
  if (typeof patch.customFaceSpec === 'string') {
    brain.profile.customFaceSpec = sanitizeStudioText(patch.customFaceSpec, 160);
  }
  if (typeof patch.roleTitle === 'string') {
    const clean = sanitizeStudioText(patch.roleTitle, 100);
    if (clean.length < 2) {
      throw new Error('O cargo/função do mascote deve ter pelo menos 2 caracteres.');
    }
    brain.profile.roleTitle = clean;
  }
  if (patch.aggressionLevel && VALID_AGGRESSION.has(patch.aggressionLevel)) {
    brain.profile.aggressionLevel = patch.aggressionLevel;
  }
  if (Array.isArray(patch.salesFrameworks)) {
    brain.profile.salesFrameworks = Array.from(
      new Set(patch.salesFrameworks.filter((f): f is SalesFrameworkId => VALID_FRAMEWORKS.has(f))),
    );
  }
  if (patch.conversionGoal && VALID_GOALS.has(patch.conversionGoal)) {
    brain.profile.conversionGoal = patch.conversionGoal;
  }
  if (typeof patch.closingOfferHook === 'string') {
    brain.profile.closingOfferHook = sanitizeStudioText(patch.closingOfferHook, 400);
  }
  if (typeof patch.checkoutOrPixInstruction === 'string') {
    brain.profile.checkoutOrPixInstruction = sanitizeStudioText(patch.checkoutOrPixInstruction, 500);
  }
  if (Array.isArray(patch.forbiddenTopics)) {
    brain.profile.forbiddenTopics = Array.from(
      new Set(
        patch.forbiddenTopics
          .filter((t): t is string => typeof t === 'string')
          .map((t) => sanitizeStudioText(t, 180))
          .filter(Boolean),
      ),
    ).slice(0, 12);
  }

  if (typeof patch.enabled === 'boolean') {
    brain.profile.enabled = patch.enabled;
  }

  const voicePatch = sanitizeMascotVoicePatch(patch);
  if (voicePatch.speechTone !== undefined) {
    brain.profile.speechTone = voicePatch.speechTone;
  }
  if (voicePatch.ttsVoice !== undefined) {
    brain.profile.ttsVoice = voicePatch.ttsVoice;
  }
  if (voicePatch.ttsSpeed !== undefined) {
    brain.profile.ttsSpeed = voicePatch.ttsSpeed;
  }
  if (voicePatch.speechStyleNote !== undefined) {
    brain.profile.speechStyleNote = voicePatch.speechStyleNote;
  }

  brain.updatedAt = new Date().toISOString();
  saveAll();
  return getTenantMascotBrainWithReadiness(tenantId, companyName);
}

export function addTenantMascotCommand(
  tenantId: string,
  input: {
    commandText: string;
    priority?: MascotCommandPriority;
    category?: MascotCommandCategory;
  },
  companyName?: string,
): { command: MascotDirectCommand; brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId, companyName);
  const text = sanitizeStudioText(input.commandText, 420);
  if (text.length < 5) {
    throw new Error('Digite uma ordem ou instrução com pelo menos 5 caracteres para o mascote.');
  }
  const priority: MascotCommandPriority =
    input.priority && VALID_PRIORITIES.has(input.priority) ? input.priority : 'alta';
  const category: MascotCommandCategory =
    input.category && VALID_CATEGORIES.has(input.category) ? input.category : 'fechamento';

  const command: MascotDirectCommand = {
    id: `mcmd_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    commandText: text,
    priority,
    category,
    active: true,
    createdAt: new Date().toISOString(),
  };

  brain.commands = [command, ...brain.commands].slice(0, MAX_COMMANDS_PER_TENANT);
  brain.updatedAt = command.createdAt;
  saveAll();
  return {
    command,
    ...getTenantMascotBrainWithReadiness(tenantId, companyName),
  };
}

export function updateTenantMascotCommand(
  tenantId: string,
  commandId: string,
  patch: { active?: boolean; priority?: MascotCommandPriority; commandText?: string },
): { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  const target = brain.commands.find((c) => c.id === commandId);
  if (!target) throw new Error('Ordem não encontrada.');
  if (typeof patch.active === 'boolean') target.active = patch.active;
  if (patch.priority && VALID_PRIORITIES.has(patch.priority)) target.priority = patch.priority;
  if (typeof patch.commandText === 'string') {
    const clean = sanitizeStudioText(patch.commandText, 420);
    if (clean.length < 5) {
      throw new Error('A ordem precisa ter pelo menos 5 caracteres.');
    }
    target.commandText = clean;
  }
  brain.updatedAt = new Date().toISOString();
  saveAll();
  return getTenantMascotBrainWithReadiness(tenantId);
}

export function deleteTenantMascotCommand(
  tenantId: string,
  commandId: string,
): { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  brain.commands = brain.commands.filter((c) => c.id !== commandId);
  brain.updatedAt = new Date().toISOString();
  saveAll();
  return getTenantMascotBrainWithReadiness(tenantId);
}

export function bulkUpdateTenantMascotCommands(
  tenantId: string,
  ids: readonly string[],
  action: BulkToggleDeleteAction,
): { affectedCount: number; brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  const idSet = new Set(ids);
  let affectedCount = 0;
  if (action === 'delete') {
    const before = brain.commands.length;
    brain.commands = brain.commands.filter((c) => !idSet.has(c.id));
    affectedCount = before - brain.commands.length;
  } else {
    const nextActive = action === 'enable';
    for (const cmd of brain.commands) {
      if (idSet.has(cmd.id) && cmd.active !== nextActive) {
        cmd.active = nextActive;
        affectedCount += 1;
      }
    }
  }
  if (affectedCount > 0) {
    brain.updatedAt = new Date().toISOString();
    saveAll();
  }
  return { affectedCount, ...getTenantMascotBrainWithReadiness(tenantId) };
}

function storeMaterialInBrain(
  brain: TenantMascotSalesBrain,
  params: {
    title: string;
    type: TrainingMaterialType;
    sourceLabel: string;
    sourceUrl?: string;
    mimeType?: string;
    summary?: string;
    content: string;
  },
): MascotTrainingMaterial {
  const cleanContent = params.content.replace(/\u0000/g, '').trim().slice(0, 60_000);
  if (cleanContent.length < 20) {
    throw new Error('O conteúdo precisa ter pelo menos 20 caracteres úteis para o mascote aprender.');
  }
  const chunks = chunkTextIntoPassages(cleanContent);
  if (chunks.length === 0) {
    throw new Error('Não foi possível indexar trechos legíveis neste conteúdo.');
  }

  const nowIso = new Date().toISOString();
  const material: MascotTrainingMaterial = {
    id: `mat_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    title: params.title.trim().slice(0, 140),
    type: VALID_MATERIAL_TYPES.has(params.type) ? params.type : 'texto',
    sourceLabel: params.sourceLabel.trim().slice(0, 160),
    sourceUrl: params.sourceUrl,
    mimeType: params.mimeType,
    summary:
      (params.summary?.trim() || cleanContent.slice(0, 180).replace(/\s+/g, ' ')).slice(0, 220),
    content: cleanContent,
    wordCount: countWords(cleanContent),
    charCount: cleanContent.length,
    chunks,
    enabled: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  brain.materials = [material, ...brain.materials].slice(0, MAX_MATERIALS_PER_TENANT);
  brain.updatedAt = nowIso;
  saveAll();
  return material;
}

export function addTenantTextOrPresetMaterial(
  tenantId: string,
  input: {
    presetId?: string;
    title?: string;
    type?: TrainingMaterialType;
    summary?: string;
    content?: string;
  },
  companyName?: string,
): { material: MascotTrainingMaterial; brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId, companyName);

  if (input.presetId) {
    const preset = SALES_BOOK_PRESETS.find((p) => p.id === input.presetId);
    if (!preset) throw new Error('Livro/manual clássico não encontrado.');
    const existing = brain.materials.find((m) => m.title === preset.title);
    if (existing) {
      existing.enabled = true;
      existing.updatedAt = new Date().toISOString();
      saveAll();
      return {
        material: structuredClone(existing),
        ...getTenantMascotBrainWithReadiness(tenantId, companyName),
      };
    }
    const material = storeMaterialInBrain(brain, {
      title: preset.title,
      type: preset.type,
      sourceLabel: preset.author,
      summary: preset.summary,
      content: preset.content,
    });
    return {
      material,
      ...getTenantMascotBrainWithReadiness(tenantId, companyName),
    };
  }

  const title = String(input.title || '').trim();
  if (title.length < 3) {
    throw new Error('Informe um título com pelo menos 3 caracteres para este material.');
  }
  const material = storeMaterialInBrain(brain, {
    title,
    type: input.type || 'texto',
    sourceLabel: 'Texto / Script manual',
    summary: input.summary,
    content: String(input.content || ''),
  });
  return {
    material,
    ...getTenantMascotBrainWithReadiness(tenantId, companyName),
  };
}

export function ingestTenantUploadedFile(
  tenantId: string,
  input: {
    fileName: string;
    mimeType?: string;
    base64Content: string;
    title?: string;
    type?: TrainingMaterialType;
  },
  companyName?: string,
): { material: MascotTrainingMaterial; brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId, companyName);
  const checked = validateMascotUploadInput({
    fileName: input.fileName,
    mimeType: input.mimeType,
    base64Content: input.base64Content,
  });
  if (!checked.ok) {
    throw new Error(checked.error);
  }
  const { fileName, mimeType, base64Clean } = checked.value;
  const buffer = Buffer.from(base64Clean, 'base64');
  if (buffer.byteLength === 0) {
    throw new Error('O arquivo enviado não contém dados.');
  }
  const extracted = extractReadableTextFromUploadedFile({
    fileName,
    mimeType,
    buffer,
  });

  if (extracted.text.length < 20) {
    throw new Error(
      'Não foi possível extrair texto legível deste arquivo (PDF escaneado em imagem precisa de texto copiável ou formato .txt/.md/.csv).',
    );
  }

  const inferredType: TrainingMaterialType =
    input.type && VALID_MATERIAL_TYPES.has(input.type)
      ? input.type
      : fileName.toLowerCase().endsWith('.pdf')
        ? 'livro'
        : fileName.toLowerCase().endsWith('.csv')
          ? 'catalogo_precos'
          : 'arquivo';

  const material = storeMaterialInBrain(brain, {
    title: input.title?.trim() || fileName,
    type: inferredType,
    sourceLabel: `${fileName} (${extracted.detectedFormat})`,
    mimeType,
    content: extracted.text,
  });

  return {
    material,
    ...getTenantMascotBrainWithReadiness(tenantId, companyName),
  };
}

export async function ingestTenantWebsiteUrl(
  tenantId: string,
  input: { url: string; title?: string; type?: TrainingMaterialType },
  companyName?: string,
): Promise<{
  material: MascotTrainingMaterial;
  brain: TenantMascotSalesBrain;
  readiness: MascotReadinessReport;
}> {
  const brain = ensureBrain(tenantId, companyName);
  const rawUrl = String(input.url || '').trim();
  const normalizedInput = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  const safeUrl = await assertPublicHttpsEndpoint(normalizedInput, {
    label: 'Site / Página de treinamento do Mascote',
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEB_FETCH_TIMEOUT_MS);
  let bodyText = '';
  let contentType = '';
  try {
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ZapSaaSPro-MascotTrainer/1.0)',
        Accept: 'text/html,text/plain,application/xhtml+xml;q=0.9,*/*;q=0.5',
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.6',
      },
    });
    if (!res.ok) {
      throw new Error(`O site retornou HTTP ${res.status}. Verifique se a página é pública.`);
    }
    contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!isAllowedTrainingContentType(contentType)) {
      throw new Error(
        `Tipo de conteúdo não suportado (${contentType.split(';')[0] || 'desconhecido'}). Informe uma página HTML ou texto público.`,
      );
    }
    const reader = res.body?.getReader();
    if (!reader) {
      bodyText = (await res.text()).slice(0, MAX_WEB_FETCH_BYTES);
    } else {
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        while (total < MAX_WEB_FETCH_BYTES) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          const remaining = MAX_WEB_FETCH_BYTES - total;
          chunks.push(value.byteLength <= remaining ? value : value.subarray(0, remaining));
          total += Math.min(value.byteLength, remaining);
        }
      } finally {
        await reader.cancel().catch(() => undefined);
      }
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      bodyText = new TextDecoder('utf-8', { fatal: false }).decode(merged);
    }
  } catch (err) {
    throw new Error(
      err instanceof Error ? err.message : 'Falha ao ler a página informada.',
    );
  } finally {
    clearTimeout(timer);
  }

  let finalTitle = input.title?.trim() || '';
  let summary = '';
  let extractedContent = '';

  if (contentType.includes('text/plain') || contentType.includes('markdown')) {
    extractedContent = bodyText.trim();
    finalTitle = finalTitle || `Página: ${safeUrl.hostname}`;
    summary = extractedContent.slice(0, 180);
  } else {
    const signals = extractStructuredSignalsFromHtml(bodyText);
    const plainStripped = bodyText
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    finalTitle = finalTitle || signals.title || `Site: ${safeUrl.hostname}`;
    summary = signals.description || signals.excerpt || plainStripped.slice(0, 180);
    extractedContent = [
      signals.title ? `Título: ${signals.title}` : '',
      signals.description ? `Descrição: ${signals.description}` : '',
      signals.headings.length ? `Tópicos principais: ${signals.headings.join(' · ')}` : '',
      plainStripped.slice(0, 24_000),
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  const material = storeMaterialInBrain(brain, {
    title: finalTitle,
    type: input.type || 'site',
    sourceLabel: safeUrl.hostname,
    sourceUrl: safeUrl.toString(),
    summary,
    content: extractedContent,
  });

  return {
    material,
    ...getTenantMascotBrainWithReadiness(tenantId, companyName),
  };
}

export function toggleTenantMaterial(
  tenantId: string,
  materialId: string,
  enabled: boolean,
): { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  const target = brain.materials.find((m) => m.id === materialId);
  if (!target) throw new Error('Material não encontrado.');
  target.enabled = enabled;
  target.updatedAt = new Date().toISOString();
  brain.updatedAt = target.updatedAt;
  saveAll();
  return getTenantMascotBrainWithReadiness(tenantId);
}

export function deleteTenantMaterial(
  tenantId: string,
  materialId: string,
): { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  brain.materials = brain.materials.filter((m) => m.id !== materialId);
  brain.updatedAt = new Date().toISOString();
  saveAll();
  return getTenantMascotBrainWithReadiness(tenantId);
}

export function bulkUpdateTenantMaterials(
  tenantId: string,
  ids: readonly string[],
  action: BulkToggleDeleteAction,
): { affectedCount: number; brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  const idSet = new Set(ids);
  let affectedCount = 0;
  const nowIso = new Date().toISOString();
  if (action === 'delete') {
    const before = brain.materials.length;
    brain.materials = brain.materials.filter((m) => !idSet.has(m.id));
    affectedCount = before - brain.materials.length;
  } else {
    const nextEnabled = action === 'enable';
    for (const mat of brain.materials) {
      if (idSet.has(mat.id) && mat.enabled !== nextEnabled) {
        mat.enabled = nextEnabled;
        mat.updatedAt = nowIso;
        affectedCount += 1;
      }
    }
  }
  if (affectedCount > 0) {
    brain.updatedAt = nowIso;
    saveAll();
  }
  return { affectedCount, ...getTenantMascotBrainWithReadiness(tenantId) };
}

export function addTenantObjection(
  tenantId: string,
  input: {
    triggerPhrase: string;
    triggerKeywords?: string[];
    winningResponse: string;
    closingQuestion?: string;
  },
  companyName?: string,
): { objection: SalesObjectionPlaybook; brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId, companyName);
  const triggerPhrase = sanitizeStudioText(input.triggerPhrase, 160);
  const winningResponse = sanitizeStudioText(input.winningResponse, 600);
  if (triggerPhrase.length < 3 || winningResponse.length < 10) {
    throw new Error('Informe a objeção do cliente e a resposta vencedora de conversão.');
  }

  const keywords =
    Array.isArray(input.triggerKeywords) && input.triggerKeywords.length > 0
      ? input.triggerKeywords
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 15)
      : normalizeSearchTokens(triggerPhrase).slice(0, 12);

  const nowIso = new Date().toISOString();
  const objection: SalesObjectionPlaybook = {
    id: `obj_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    triggerPhrase,
    triggerKeywords: keywords,
    winningResponse,
    closingQuestion: String(input.closingQuestion || '').trim().slice(0, 240),
    enabled: true,
    createdAt: nowIso,
  };

  brain.objections = [objection, ...brain.objections].slice(0, MAX_OBJECTIONS_PER_TENANT);
  brain.updatedAt = nowIso;
  saveAll();
  return {
    objection,
    ...getTenantMascotBrainWithReadiness(tenantId, companyName),
  };
}

export function toggleTenantObjection(
  tenantId: string,
  objectionId: string,
  enabled: boolean,
): { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  const target = brain.objections.find((o) => o.id === objectionId);
  if (!target) throw new Error('Objeção não encontrada.');
  target.enabled = enabled;
  brain.updatedAt = new Date().toISOString();
  saveAll();
  return getTenantMascotBrainWithReadiness(tenantId);
}

export function deleteTenantObjection(
  tenantId: string,
  objectionId: string,
): { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  brain.objections = brain.objections.filter((o) => o.id !== objectionId);
  brain.updatedAt = new Date().toISOString();
  saveAll();
  return getTenantMascotBrainWithReadiness(tenantId);
}

export function bulkUpdateTenantObjections(
  tenantId: string,
  ids: readonly string[],
  action: BulkToggleDeleteAction,
): { affectedCount: number; brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  const idSet = new Set(ids);
  let affectedCount = 0;
  if (action === 'delete') {
    const before = brain.objections.length;
    brain.objections = brain.objections.filter((o) => !idSet.has(o.id));
    affectedCount = before - brain.objections.length;
  } else {
    const nextEnabled = action === 'enable';
    for (const obj of brain.objections) {
      if (idSet.has(obj.id) && obj.enabled !== nextEnabled) {
        obj.enabled = nextEnabled;
        affectedCount += 1;
      }
    }
  }
  if (affectedCount > 0) {
    brain.updatedAt = new Date().toISOString();
    saveAll();
  }
  return { affectedCount, ...getTenantMascotBrainWithReadiness(tenantId) };
}

export function recordTenantSparringTurn(
  tenantId: string,
  turn: Omit<SparringTurnRecord, 'id' | 'createdAt'>,
  companyName?: string,
): { turn: SparringTurnRecord; brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId, companyName);
  const record: SparringTurnRecord = {
    id: `spar_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    createdAt: new Date().toISOString(),
    ...turn,
  };
  brain.sparringHistory = [record, ...brain.sparringHistory].slice(0, MAX_SPARRING_HISTORY);
  brain.updatedAt = record.createdAt;
  saveAll();
  return {
    turn: record,
    ...getTenantMascotBrainWithReadiness(tenantId, companyName),
  };
}

export function clearTenantSparringHistory(
  tenantId: string,
): { brain: TenantMascotSalesBrain; readiness: MascotReadinessReport } {
  const brain = ensureBrain(tenantId);
  brain.sparringHistory = [];
  brain.updatedAt = new Date().toISOString();
  saveAll();
  return getTenantMascotBrainWithReadiness(tenantId);
}
