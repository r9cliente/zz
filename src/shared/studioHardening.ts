import { stripControlChars, type ValidationResult } from './teamOps.js';
import type {
  MascotDirectCommand,
  SalesObjectionPlaybook,
} from './mascotSalesBrain.js';
import type { TrainingQaItem } from './agentPlatform.js';
import type { WhatsAppMessageTemplate } from './messageTemplates.js';

export const ALLOWED_MASCOT_UPLOAD_EXTS: ReadonlySet<string> = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.json',
  '.pdf',
]);

export const MAX_MASCOT_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_MASCOT_UPLOAD_BASE64_CHARS = Math.ceil((MAX_MASCOT_UPLOAD_BYTES * 4) / 3) + 256;
export const MAX_BULK_STUDIO_IDS = 50;

export function sanitizeStudioText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return stripControlChars(raw).trim().slice(0, maxLen);
}

export function extractFileExtension(fileName: string): string {
  const base = fileName.replace(/\\/g, '/').split('/').pop() ?? '';
  const idx = base.lastIndexOf('.');
  if (idx <= 0) return '';
  return base.slice(idx).toLowerCase();
}

export function validateMascotUploadInput(raw: {
  fileName: unknown;
  mimeType?: unknown;
  base64Content: unknown;
}): ValidationResult<{
  fileName: string;
  extension: string;
  mimeType: string;
  base64Clean: string;
}> {
  const rawName = sanitizeStudioText(raw.fileName, 140);
  const safeBaseName = rawName.replace(/\\/g, '/').split('/').pop()?.trim() || '';
  if (!safeBaseName) {
    return { ok: false, error: 'Informe um nome de arquivo válido.' };
  }
  const extension = extractFileExtension(safeBaseName);
  if (!ALLOWED_MASCOT_UPLOAD_EXTS.has(extension)) {
    return {
      ok: false,
      error: 'Formato não permitido. Envie apenas arquivos .txt, .md, .csv, .json ou .pdf.',
    };
  }
  if (typeof raw.base64Content !== 'string') {
    return { ok: false, error: 'Conteúdo do arquivo inválido.' };
  }
  const stripped = raw.base64Content.replace(/^data:[^;]+;base64,/, '').trim();
  if (!stripped) {
    return { ok: false, error: 'O arquivo enviado está vazio.' };
  }
  if (stripped.length > MAX_MASCOT_UPLOAD_BASE64_CHARS) {
    return { ok: false, error: 'O arquivo excede o limite máximo de 2 MB por upload.' };
  }
  const mimeType = sanitizeStudioText(raw.mimeType, 100) || 'text/plain';
  return {
    ok: true,
    value: {
      fileName: safeBaseName,
      extension,
      mimeType,
      base64Clean: stripped,
    },
  };
}

export function isAllowedTrainingContentType(contentType: string): boolean {
  const normalized = contentType.trim().toLowerCase();
  if (!normalized) return true; // some static servers omit header; caller strips HTML safely
  const mime = normalized.split(';')[0]?.trim() || '';
  return (
    mime === 'text/html' ||
    mime === 'text/plain' ||
    mime === 'text/markdown' ||
    mime === 'application/xhtml+xml'
  );
}

export type TrainingDecisionStatus = 'approved' | 'dismissed' | 'pending';

export function isValidTrainingDecisionStatus(raw: unknown): raw is TrainingDecisionStatus {
  return raw === 'approved' || raw === 'dismissed' || raw === 'pending';
}

export function validateTrainingQaCreateInput(raw: {
  question?: unknown;
  suggestedAnswer?: unknown;
  category?: unknown;
}): ValidationResult<{ question: string; suggestedAnswer: string; category: string }> {
  const question = sanitizeStudioText(raw.question, 240);
  const suggestedAnswer = sanitizeStudioText(raw.suggestedAnswer, 800);
  const category = sanitizeStudioText(raw.category, 40) || 'Geral';
  if (question.length < 4 || suggestedAnswer.length < 4) {
    return {
      ok: false,
      error: 'Informe pergunta e resposta com pelo menos 4 caracteres.',
    };
  }
  return { ok: true, value: { question, suggestedAnswer, category } };
}

export type BulkToggleDeleteAction = 'enable' | 'disable' | 'delete';
export type BulkTrainingAction = 'approve' | 'dismiss' | 'pending' | 'delete';

export function validateBulkStudioIds<TAction extends string>(
  raw: Record<string, unknown>,
  validActions: ReadonlySet<TAction>,
  label = 'itens',
): ValidationResult<{ ids: string[]; action: TAction }> {
  if (!Array.isArray(raw.ids) || raw.ids.length === 0) {
    return { ok: false, error: `Selecione pelo menos um registro em ${label}.` };
  }
  const uniqueIds = Array.from(
    new Set(
      raw.ids
        .filter((id): id is string => typeof id === 'string')
        .map((id) => sanitizeStudioText(id, 100))
        .filter(Boolean),
    ),
  );
  if (uniqueIds.length === 0) {
    return { ok: false, error: `Nenhum identificador válido foi informado para ${label}.` };
  }
  if (uniqueIds.length > MAX_BULK_STUDIO_IDS) {
    return {
      ok: false,
      error: `Execute ações em lote para no máximo ${MAX_BULK_STUDIO_IDS} ${label} por vez.`,
    };
  }
  const action = raw.action as TAction;
  if (!validActions.has(action)) {
    return { ok: false, error: `Ação em lote inválida para ${label}.` };
  }
  return { ok: true, value: { ids: uniqueIds, action } };
}

export function filterMascotCommands(
  commands: readonly MascotDirectCommand[],
  filters: { search: string; status: 'todos' | 'ativas' | 'pausadas' },
): MascotDirectCommand[] {
  const q = filters.search.trim().toLowerCase();
  return commands.filter((cmd) => {
    if (filters.status === 'ativas' && !cmd.active) return false;
    if (filters.status === 'pausadas' && cmd.active) return false;
    if (!q) return true;
    return (
      cmd.commandText.toLowerCase().includes(q) ||
      cmd.category.toLowerCase().includes(q) ||
      cmd.priority.toLowerCase().includes(q)
    );
  });
}

export function filterMascotObjections(
  objections: readonly SalesObjectionPlaybook[],
  filters: { search: string; status: 'todos' | 'ativas' | 'pausadas' },
): SalesObjectionPlaybook[] {
  const q = filters.search.trim().toLowerCase();
  return objections.filter((obj) => {
    if (filters.status === 'ativas' && !obj.enabled) return false;
    if (filters.status === 'pausadas' && obj.enabled) return false;
    if (!q) return true;
    return (
      obj.triggerPhrase.toLowerCase().includes(q) ||
      obj.winningResponse.toLowerCase().includes(q) ||
      obj.closingQuestion.toLowerCase().includes(q) ||
      obj.triggerKeywords.some((k) => k.toLowerCase().includes(q))
    );
  });
}

export function filterTrainingItems(
  items: readonly TrainingQaItem[],
  filters: { search: string; status: 'todos' | TrainingDecisionStatus },
): TrainingQaItem[] {
  const q = filters.search.trim().toLowerCase();
  return items.filter((item) => {
    if (filters.status !== 'todos' && item.status !== filters.status) return false;
    if (!q) return true;
    return (
      item.question.toLowerCase().includes(q) ||
      item.suggestedAnswer.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
}

function escapeCsvCell(raw: string | number | boolean | undefined): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes(';')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportTemplatesToCsv(templates: readonly WhatsAppMessageTemplate[]): string {
  const headers = [
    'ID',
    'Titulo',
    'Categoria',
    'Origem',
    'Quando_Usar',
    'Mensagem',
    'Variaveis',
  ];
  const rows = templates.map((tpl) =>
    [
      tpl.id,
      tpl.title,
      tpl.category,
      tpl.aiGenerated ? 'IA' : tpl.isCustom ? 'Personalizado' : 'Galeria',
      tpl.timingHint,
      tpl.body,
      tpl.variables.map((v) => v.key).join(' | '),
    ]
      .map(escapeCsvCell)
      .join(','),
  );
  return `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
}

export interface TemplateOpsMetrics {
  total: number;
  builtInCount: number;
  customCount: number;
  aiCount: number;
  categoriesCovered: number;
}

export function computeTemplateOpsMetrics(
  templates: readonly WhatsAppMessageTemplate[],
): TemplateOpsMetrics {
  let customCount = 0;
  let aiCount = 0;
  const categories = new Set<string>();

  for (const tpl of templates) {
    categories.add(tpl.category);
    if (tpl.isCustom) {
      customCount += 1;
      if (tpl.aiGenerated) aiCount += 1;
    }
  }

  return {
    total: templates.length,
    builtInCount: templates.length - customCount,
    customCount,
    aiCount,
    categoriesCovered: categories.size,
  };
}

