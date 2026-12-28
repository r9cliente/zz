import {
  formatBRL,
  type Invoice,
  type Lead,
  type LeadActivityEntry,
  type LeadStage,
} from './consortium.js';
import type {
  FollowUpConfig,
  FollowUpHistoryItem,
  StageFollowUpRule,
} from './agentPlatform.js';
import { isLeadLost, CRM_STAGE_ORDER } from './crm.js';
import { isLeadWaitingReply, sanitizeLeadTags } from './inbox.js';

export type FollowUpRuleStage = 'novo' | 'qualificado' | 'simulacao' | 'proposta';

export const FOLLOWUP_RULE_STAGES: FollowUpRuleStage[] = [
  'novo',
  'qualificado',
  'simulacao',
  'proposta',
];

export const DEFAULT_SLA_WARNING_MIN = 15;
export const DEFAULT_SLA_CRITICAL_MIN = 60;
export const DEFAULT_BULK_COOLDOWN_MIN = 120;
export const MAX_LEAD_ACTIVITY_ENTRIES = 30;
export const MAX_BULK_LEAD_IDS = 50;
export const MAX_BULK_FOLLOWUP_IDS = 25;
export const MAX_CREDIT_AMOUNT_BRL = 50_000_000;
export const MAX_TERM_MONTHS = 240;
export const MAX_MESSAGE_TEXT_LEN = 4000;
export const MAX_FOLLOWUP_MESSAGE_LEN = 2000;
export const MAX_MEDIA_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
]);

export const DEFAULT_STAGE_FOLLOWUP_RULES: Record<FollowUpRuleStage, StageFollowUpRule> = {
  novo: {
    enabled: true,
    delayHours: 2,
    template:
      'Olá {{nome}}! Aqui é da {{empresa}}. Vi seu interesse em {{categoria}} ({{valor}}). Posso te passar as melhores opções ainda hoje?',
  },
  qualificado: {
    enabled: true,
    delayHours: 6,
    template:
      'Oi {{nome}}, tudo bem? Preparei condições personalizadas para {{categoria}} ({{valor}}) para avançarmos no seu atendimento. Qual o melhor horário para conversarmos?',
  },
  simulacao: {
    enabled: true,
    delayHours: 12,
    template:
      'Olá {{nome}}! Ficou alguma dúvida sobre os valores de {{valor}} em {{categoria}}? Consigo ajustar prazo ou entrada para caber no seu planejamento.',
  },
  proposta: {
    enabled: true,
    delayHours: 24,
    template:
      'Oi {{nome}}! Passando para validar se recebeu certinho nossa proposta de {{valor}} ({{categoria}}). Se aprovar hoje, já agilizo os próximos passos por aqui!',
  },
};

export function stripControlChars(raw: string): string {
  // Remove NUL and ASCII control chars while preserving \n and \t
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function isValidPhoneInput(phone: string): boolean {
  const digits = normalizePhoneDigits(phone);
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidTimeHHMM(raw: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.trim());
}

export function isValidFollowUpDateInput(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return true;
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?Z?)?)?$/.test(clean)) {
    return false;
  }
  const parsed = Date.parse(clean);
  return Number.isFinite(parsed);
}

export function isWithinQuietHours(
  startHHMM: string,
  endHHMM: string,
  now: Date = new Date(),
): boolean {
  if (!isValidTimeHHMM(startHHMM) || !isValidTimeHHMM(endHHMM)) return false;
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return nowMin >= startMin && nowMin < endMin;
  }
  return nowMin >= startMin || nowMin < endMin;
}

export interface ValidationFailure {
  ok: false;
  error: string;
}

export type ValidationResult<T> = { ok: true; value: T } | ValidationFailure;

export interface ValidatedLeadCreate {
  name: string;
  phone: string;
  creditAmount: number;
  termMonths: number;
  category: string;
  notes: string;
  assignee?: string;
  tags: string[];
  followUpAt?: string;
  allowDuplicate: boolean;
  customFields?: Record<string, string>;
}

export function validateLeadCreateInput(
  raw: Record<string, unknown>,
  validCategories: readonly string[],
): ValidationResult<ValidatedLeadCreate> {
  const name = stripControlChars(typeof raw.name === 'string' ? raw.name.trim() : '');
  const phone = stripControlChars(typeof raw.phone === 'string' ? raw.phone.trim() : '');
  const creditAmount = Number(raw.creditAmount);
  const rawTerm = raw.termMonths === undefined || raw.termMonths === '' ? 12 : Number(raw.termMonths);
  const notes = stripControlChars(typeof raw.notes === 'string' ? raw.notes.trim() : '');
  const requestedCat = typeof raw.category === 'string' ? raw.category.trim() : '';
  const assignee = stripControlChars(typeof raw.assignee === 'string' ? raw.assignee.trim() : '').slice(0, 80);
  const followUpAt = typeof raw.followUpAt === 'string' ? raw.followUpAt.trim().slice(0, 40) : '';

  if (name.length < 2 || name.length > 100) {
    return { ok: false, error: 'Informe um nome válido (entre 2 e 100 caracteres).' };
  }
  if (!isValidPhoneInput(phone)) {
    return {
      ok: false,
      error: 'Informe um número de WhatsApp válido com DDD (10 a 15 dígitos).',
    };
  }
  if (!Number.isFinite(creditAmount) || creditAmount <= 0 || creditAmount > MAX_CREDIT_AMOUNT_BRL) {
    return {
      ok: false,
      error: `Informe um valor estimado entre R$ 0,01 e R$ ${MAX_CREDIT_AMOUNT_BRL.toLocaleString('pt-BR')}.`,
    };
  }
  if (!Number.isFinite(rawTerm) || rawTerm < 1 || rawTerm > MAX_TERM_MONTHS) {
    return { ok: false, error: `O prazo deve estar entre 1 e ${MAX_TERM_MONTHS} meses.` };
  }
  if (notes.length > 800) {
    return { ok: false, error: 'As observações devem ter no máximo 800 caracteres.' };
  }
  if (followUpAt && !isValidFollowUpDateInput(followUpAt)) {
    return { ok: false, error: 'Data/hora de retorno inválida. Use o formato AAAA-MM-DDTHH:mm.' };
  }

  let customFields: Record<string, string> | undefined;
  if (raw.customFields && typeof raw.customFields === 'object' && !Array.isArray(raw.customFields)) {
    const entries = Object.entries(raw.customFields as Record<string, unknown>);
    if (entries.length <= 40) {
      const normalized: Record<string, string> = {};
      for (const [k, v] of entries) {
        const cleanKey = stripControlChars(k)
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 48);
        if (!cleanKey) continue;
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          const val = stripControlChars(String(v)).trim().slice(0, 400);
          if (val) normalized[cleanKey] = val;
        }
      }
      if (Object.keys(normalized).length > 0) {
        customFields = normalized;
      }
    }
  }

  const category = validCategories.includes(requestedCat)
    ? requestedCat
    : validCategories[0] ?? 'geral';

  return {
    ok: true,
    value: {
      name,
      phone: phone.slice(0, 40),
      creditAmount: Math.round(creditAmount * 100) / 100,
      termMonths: Math.round(rawTerm),
      category,
      notes,
      ...(assignee ? { assignee } : {}),
      tags: sanitizeLeadTags(raw.tags),
      ...(followUpAt ? { followUpAt } : {}),
      allowDuplicate: Boolean(raw.allowDuplicate),
      ...(customFields ? { customFields } : {}),
    },
  };
}

export interface ValidatedLeadPatch {
  name?: string;
  phone?: string;
  category?: string;
  stage?: LeadStage;
  aiPaused?: boolean;
  assignee?: string; // empty string clears assignee
  tags?: string[];
  followUpAt?: string; // empty string clears followUpAt
  notes?: string;
  creditAmount?: number;
  termMonths?: number;
  proposalNote?: string;
  customFields?: Record<string, string>;
}

export function validateLeadPatchInput(raw: Record<string, unknown>): ValidationResult<ValidatedLeadPatch> {
  const patch: ValidatedLeadPatch = {};

  if (raw.name !== undefined) {
    if (typeof raw.name !== 'string') return { ok: false, error: 'Nome inválido.' };
    const clean = stripControlChars(raw.name.trim());
    if (clean.length < 2 || clean.length > 100) {
      return { ok: false, error: 'O nome deve ter entre 2 e 100 caracteres.' };
    }
    patch.name = clean;
  }

  if (raw.phone !== undefined) {
    if (typeof raw.phone !== 'string') return { ok: false, error: 'Telefone inválido.' };
    const clean = stripControlChars(raw.phone.trim());
    if (!isValidPhoneInput(clean)) {
      return { ok: false, error: 'WhatsApp inválido. Informe entre 10 e 15 dígitos com DDD.' };
    }
    patch.phone = clean.slice(0, 40);
  }

  if (raw.category !== undefined) {
    if (typeof raw.category !== 'string' || !raw.category.trim()) {
      return { ok: false, error: 'Categoria inválida.' };
    }
    patch.category = stripControlChars(raw.category.trim()).slice(0, 60);
  }

  if (raw.stage !== undefined) {
    if (typeof raw.stage !== 'string' || !CRM_STAGE_ORDER.includes(raw.stage as LeadStage)) {
      return { ok: false, error: 'Etapa do funil inválida.' };
    }
    patch.stage = raw.stage as LeadStage;
  }

  if (raw.aiPaused !== undefined) {
    if (typeof raw.aiPaused !== 'boolean') {
      return { ok: false, error: 'Valor inválido para status da IA.' };
    }
    patch.aiPaused = raw.aiPaused;
  }

  if (raw.assignee !== undefined) {
    if (typeof raw.assignee !== 'string') {
      return { ok: false, error: 'Responsável inválido.' };
    }
    patch.assignee = stripControlChars(raw.assignee.trim()).slice(0, 80);
  }

  if (raw.tags !== undefined) {
    if (!Array.isArray(raw.tags)) {
      return { ok: false, error: 'Tags devem ser enviadas como lista.' };
    }
    patch.tags = sanitizeLeadTags(raw.tags);
  }

  if (raw.followUpAt !== undefined) {
    if (typeof raw.followUpAt !== 'string') {
      return { ok: false, error: 'Data de follow-up inválida.' };
    }
    const clean = raw.followUpAt.trim().slice(0, 40);
    if (clean && !isValidFollowUpDateInput(clean)) {
      return { ok: false, error: 'Formato de data/hora de follow-up inválido.' };
    }
    patch.followUpAt = clean;
  }

  if (raw.notes !== undefined) {
    if (typeof raw.notes !== 'string') {
      return { ok: false, error: 'Observações inválidas.' };
    }
    patch.notes = stripControlChars(raw.notes.trim()).slice(0, 800);
  }

  if (raw.creditAmount !== undefined) {
    const num = Number(raw.creditAmount);
    if (!Number.isFinite(num) || num <= 0 || num > MAX_CREDIT_AMOUNT_BRL) {
      return {
        ok: false,
        error: `Valor inválido. Informe entre R$ 0,01 e R$ ${MAX_CREDIT_AMOUNT_BRL.toLocaleString('pt-BR')}.`,
      };
    }
    patch.creditAmount = Math.round(num * 100) / 100;
  }

  if (raw.termMonths !== undefined) {
    const num = Number(raw.termMonths);
    if (!Number.isFinite(num) || num < 1 || num > MAX_TERM_MONTHS) {
      return { ok: false, error: `Prazo inválido. Informe entre 1 e ${MAX_TERM_MONTHS} meses.` };
    }
    patch.termMonths = Math.round(num);
  }

  if (raw.proposalNote !== undefined) {
    if (typeof raw.proposalNote !== 'string') {
      return { ok: false, error: 'Nota da proposta inválida.' };
    }
    const clean = stripControlChars(raw.proposalNote.trim()).slice(0, 1500);
    if (clean) patch.proposalNote = clean;
  }

  if (raw.customFields !== undefined) {
    if (!raw.customFields || typeof raw.customFields !== 'object' || Array.isArray(raw.customFields)) {
      return { ok: false, error: 'Campos personalizados devem ser enviados como objeto.' };
    }
    const entries = Object.entries(raw.customFields as Record<string, unknown>);
    if (entries.length > 40) {
      return { ok: false, error: 'Limite máximo de 40 campos personalizados por lead.' };
    }
    const normalized: Record<string, string> = {};
    for (const [k, v] of entries) {
      const cleanKey = stripControlChars(k)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48);
      if (!cleanKey) continue;
      if (v === null || v === undefined) {
        normalized[cleanKey] = '';
      } else if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        normalized[cleanKey] = stripControlChars(String(v)).trim().slice(0, 400);
      } else {
        return { ok: false, error: `Valor inválido para o campo "${cleanKey}".` };
      }
    }
    patch.customFields = normalized;
  }

  return { ok: true, value: patch };
}

export interface ValidatedMessagePayload {
  text: string;
  sender: 'cliente' | 'corretor';
  isInternalNote: boolean;
  authorName?: string;
  triggerAi: boolean;
  sendAsVoiceTts: boolean;
  mediaType: 'text' | 'image' | 'audio';
  mediaBase64: string;
  mediaMimeType: string;
}

export function validateMessagePayload(
  raw: Record<string, unknown>,
): ValidationResult<ValidatedMessagePayload> {
  const text = stripControlChars(typeof raw.text === 'string' ? raw.text.trim() : '');
  const sender: 'cliente' | 'corretor' = raw.sender === 'corretor' ? 'corretor' : 'cliente';
  const isInternalNote = Boolean(raw.isInternalNote);
  const authorName =
    typeof raw.authorName === 'string' && raw.authorName.trim()
      ? stripControlChars(raw.authorName.trim()).slice(0, 60)
      : undefined;
  const triggerAi = !isInternalNote && Boolean(raw.triggerAi);
  const sendAsVoiceTts = !isInternalNote && Boolean(raw.sendAsVoiceTts);
  const mediaType: 'text' | 'image' | 'audio' =
    raw.mediaType === 'image' || raw.mediaType === 'audio' ? raw.mediaType : 'text';
  const mediaBase64 = typeof raw.mediaBase64 === 'string' ? raw.mediaBase64.trim() : '';
  const rawMime = typeof raw.mediaMimeType === 'string' ? raw.mediaMimeType.trim().toLowerCase().split(';')[0] : '';

  if (isInternalNote) {
    if (!text) {
      return { ok: false, error: 'Digite o conteúdo da nota interna antes de salvar.' };
    }
    if (text.length > 1500) {
      return { ok: false, error: 'A nota interna deve ter no máximo 1.500 caracteres.' };
    }
    return {
      ok: true,
      value: {
        text,
        sender: 'corretor',
        isInternalNote: true,
        ...(authorName ? { authorName } : {}),
        triggerAi: false,
        sendAsVoiceTts: false,
        mediaType: 'text',
        mediaBase64: '',
        mediaMimeType: '',
      },
    };
  }

  if (!text && !mediaBase64) {
    return { ok: false, error: 'Digite uma mensagem ou anexe uma imagem/áudio antes de enviar.' };
  }
  if (text.length > MAX_MESSAGE_TEXT_LEN) {
    return {
      ok: false,
      error: `A mensagem excede o limite de ${MAX_MESSAGE_TEXT_LEN} caracteres.`,
    };
  }

  let resolvedMime = '';
  if (mediaBase64) {
    if (mediaType === 'text') {
      return { ok: false, error: 'Tipo de mídia inválido para o anexo enviado.' };
    }
    resolvedMime =
      rawMime || (mediaType === 'image' ? 'image/png' : 'audio/webm');
    const allowed = mediaType === 'image' ? ALLOWED_IMAGE_MIMES : ALLOWED_AUDIO_MIMES;
    if (!allowed.has(resolvedMime)) {
      return {
        ok: false,
        error: `Formato de ${mediaType === 'image' ? 'imagem' : 'áudio'} não suportado (${resolvedMime}).`,
      };
    }
    const cleanB64 = mediaBase64.includes(',') ? mediaBase64.split(',')[1] ?? '' : mediaBase64;
    if (!cleanB64 || !/^[A-Za-z0-9+/=\r\n]+$/.test(cleanB64)) {
      return { ok: false, error: 'O anexo enviado está corrompido ou em formato inválido.' };
    }
    const approxBytes = Math.floor((cleanB64.replace(/\s+/g, '').length * 3) / 4);
    if (approxBytes === 0 || approxBytes > MAX_MEDIA_BYTES) {
      return {
        ok: false,
        error: 'O anexo excede o limite máximo permitido de 5 MB.',
      };
    }
  }

  return {
    ok: true,
    value: {
      text,
      sender,
      isInternalNote: false,
      ...(authorName ? { authorName } : {}),
      triggerAi,
      sendAsVoiceTts,
      mediaType,
      mediaBase64,
      mediaMimeType: resolvedMime,
    },
  };
}

export type BulkLeadAction =
  | 'set_stage'
  | 'assign'
  | 'add_tags'
  | 'remove_tags'
  | 'pause_ai'
  | 'resume_ai'
  | 'mark_lost'
  | 'reopen'
  | 'schedule_followup'
  | 'delete';

const VALID_BULK_ACTIONS: ReadonlySet<BulkLeadAction> = new Set([
  'set_stage',
  'assign',
  'add_tags',
  'remove_tags',
  'pause_ai',
  'resume_ai',
  'mark_lost',
  'reopen',
  'schedule_followup',
  'delete',
]);

export interface ValidatedBulkLeadAction {
  leadIds: string[];
  action: BulkLeadAction;
  stage?: LeadStage;
  assignee?: string;
  tags?: string[];
  followUpAt?: string;
}

export function validateBulkLeadActionInput(
  raw: Record<string, unknown>,
): ValidationResult<ValidatedBulkLeadAction> {
  if (!Array.isArray(raw.leadIds) || raw.leadIds.length === 0) {
    return { ok: false, error: 'Selecione pelo menos um lead para a ação em lote.' };
  }
  const uniqueIds = Array.from(
    new Set(
      raw.leadIds
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter((id) => id.length > 0 && id.length <= 100),
    ),
  );
  if (uniqueIds.length === 0) {
    return { ok: false, error: 'Nenhum identificador de lead válido informado.' };
  }
  if (uniqueIds.length > MAX_BULK_LEAD_IDS) {
    return {
      ok: false,
      error: `Limite excedido: execute ações em lote para no máximo ${MAX_BULK_LEAD_IDS} leads por vez.`,
    };
  }

  const action = raw.action as BulkLeadAction;
  if (!VALID_BULK_ACTIONS.has(action)) {
    return { ok: false, error: 'Ação em lote não reconhecida.' };
  }

  if (action === 'set_stage') {
    if (typeof raw.stage !== 'string' || !CRM_STAGE_ORDER.includes(raw.stage as LeadStage)) {
      return { ok: false, error: 'Selecione uma etapa válida para mover os leads.' };
    }
    return { ok: true, value: { leadIds: uniqueIds, action, stage: raw.stage as LeadStage } };
  }

  if (action === 'assign') {
    if (typeof raw.assignee !== 'string') {
      return { ok: false, error: 'Informe um responsável válido (ou vazio para remover).' };
    }
    const assignee = stripControlChars(raw.assignee.trim()).slice(0, 80);
    return { ok: true, value: { leadIds: uniqueIds, action, assignee } };
  }

  if (action === 'add_tags' || action === 'remove_tags') {
    const tags = sanitizeLeadTags(raw.tags);
    if (tags.length === 0) {
      return { ok: false, error: 'Informe ao menos uma tag válida.' };
    }
    return { ok: true, value: { leadIds: uniqueIds, action, tags } };
  }

  if (action === 'schedule_followup') {
    const followUpAt = typeof raw.followUpAt === 'string' ? raw.followUpAt.trim().slice(0, 40) : '';
    if (followUpAt && !isValidFollowUpDateInput(followUpAt)) {
      return { ok: false, error: 'Data/hora de retorno inválida.' };
    }
    return { ok: true, value: { leadIds: uniqueIds, action, followUpAt } };
  }

  return { ok: true, value: { leadIds: uniqueIds, action } };
}

export function validateFollowUpConfigPatch(
  raw: Record<string, unknown>,
  existingHistory: FollowUpHistoryItem[],
): ValidationResult<FollowUpConfig> {
  const enabled = Boolean(raw.enabled);
  const stalledThresholdHours = Number(raw.stalledThresholdHours);
  const maxAttempts = Number(raw.maxAttempts);
  const quietHoursStart = typeof raw.quietHoursStart === 'string' ? raw.quietHoursStart.trim() : '';
  const quietHoursEnd = typeof raw.quietHoursEnd === 'string' ? raw.quietHoursEnd.trim() : '';
  const strategyPrompt = stripControlChars(
    typeof raw.strategyPrompt === 'string' ? raw.strategyPrompt.trim() : '',
  );
  const slaWarningMinutes =
    raw.slaWarningMinutes === undefined ? DEFAULT_SLA_WARNING_MIN : Number(raw.slaWarningMinutes);
  const slaCriticalMinutes =
    raw.slaCriticalMinutes === undefined ? DEFAULT_SLA_CRITICAL_MIN : Number(raw.slaCriticalMinutes);
  const bulkCooldownMinutes =
    raw.bulkCooldownMinutes === undefined
      ? DEFAULT_BULK_COOLDOWN_MIN
      : Number(raw.bulkCooldownMinutes);

  if (!Number.isFinite(stalledThresholdHours) || stalledThresholdHours < 1 || stalledThresholdHours > 168) {
    return { ok: false, error: 'Horas parado deve estar entre 1 e 168 horas.' };
  }
  if (!Number.isFinite(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) {
    return { ok: false, error: 'Máximo de tentativas deve estar entre 1 e 10.' };
  }
  if (!isValidTimeHHMM(quietHoursStart) || !isValidTimeHHMM(quietHoursEnd)) {
    return { ok: false, error: 'Horário de silêncio inválido. Use o formato HH:MM.' };
  }
  if (strategyPrompt.length > 1500) {
    return { ok: false, error: 'A instrução de abordagem deve ter no máximo 1.500 caracteres.' };
  }
  if (!Number.isFinite(slaWarningMinutes) || slaWarningMinutes < 1 || slaWarningMinutes > 1440) {
    return { ok: false, error: 'Alerta de SLA (atenção) deve estar entre 1 e 1440 minutos.' };
  }
  if (!Number.isFinite(slaCriticalMinutes) || slaCriticalMinutes <= slaWarningMinutes || slaCriticalMinutes > 2880) {
    return {
      ok: false,
      error: 'SLA crítico deve ser maior que o SLA de atenção e no máximo 2880 minutos.',
    };
  }
  if (!Number.isFinite(bulkCooldownMinutes) || bulkCooldownMinutes < 5 || bulkCooldownMinutes > 10080) {
    return {
      ok: false,
      error: 'Cooldown anti-duplicação deve estar entre 5 e 10080 minutos (7 dias).',
    };
  }

  const stageRules: Partial<Record<FollowUpRuleStage, StageFollowUpRule>> = {};
  if (raw.stageRules && typeof raw.stageRules === 'object') {
    const rawRules = raw.stageRules as Record<string, unknown>;
    for (const st of FOLLOWUP_RULE_STAGES) {
      const candidate = rawRules[st];
      if (!candidate || typeof candidate !== 'object') {
        stageRules[st] = { ...DEFAULT_STAGE_FOLLOWUP_RULES[st] };
        continue;
      }
      const ruleObj = candidate as Record<string, unknown>;
      const delayHours = Number(ruleObj.delayHours ?? DEFAULT_STAGE_FOLLOWUP_RULES[st].delayHours);
      const template = stripControlChars(
        typeof ruleObj.template === 'string'
          ? ruleObj.template.trim()
          : DEFAULT_STAGE_FOLLOWUP_RULES[st].template,
      );
      if (!Number.isFinite(delayHours) || delayHours < 1 || delayHours > 168) {
        return { ok: false, error: `Prazo do follow-up da etapa "${st}" deve estar entre 1 e 168h.` };
      }
      if (template.length < 5 || template.length > MAX_FOLLOWUP_MESSAGE_LEN) {
        return {
          ok: false,
          error: `Template da etapa "${st}" deve ter entre 5 e ${MAX_FOLLOWUP_MESSAGE_LEN} caracteres.`,
        };
      }
      stageRules[st] = {
        enabled: Boolean(ruleObj.enabled),
        delayHours: Math.round(delayHours),
        template,
      };
    }
  } else {
    for (const st of FOLLOWUP_RULE_STAGES) {
      stageRules[st] = { ...DEFAULT_STAGE_FOLLOWUP_RULES[st] };
    }
  }

  return {
    ok: true,
    value: {
      enabled,
      stalledThresholdHours: Math.round(stalledThresholdHours),
      maxAttempts: Math.round(maxAttempts),
      quietHoursStart,
      quietHoursEnd,
      strategyPrompt,
      slaWarningMinutes: Math.round(slaWarningMinutes),
      slaCriticalMinutes: Math.round(slaCriticalMinutes),
      bulkCooldownMinutes: Math.round(bulkCooldownMinutes),
      stageRules,
      history: existingHistory,
    },
  };
}

export function appendLeadActivity(
  lead: Lead,
  entry: Omit<LeadActivityEntry, 'id' | 'at'> & { at?: string },
): void {
  const next: LeadActivityEntry = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    action: entry.action,
    summary: stripControlChars(entry.summary).slice(0, 220),
    actor: stripControlChars(entry.actor || 'Sistema').slice(0, 60),
    at: entry.at ?? new Date().toISOString(),
  };
  const current = Array.isArray(lead.activityLog) ? lead.activityLog : [];
  lead.activityLog = [next, ...current].slice(0, MAX_LEAD_ACTIVITY_ENTRIES);
}

export interface SlaThresholds {
  warningMinutes: number;
  criticalMinutes: number;
}

export function getSlaThresholds(followUp?: Partial<FollowUpConfig>): SlaThresholds {
  const warning =
    typeof followUp?.slaWarningMinutes === 'number' && followUp.slaWarningMinutes >= 1
      ? followUp.slaWarningMinutes
      : DEFAULT_SLA_WARNING_MIN;
  const critical =
    typeof followUp?.slaCriticalMinutes === 'number' && followUp.slaCriticalMinutes > warning
      ? followUp.slaCriticalMinutes
      : Math.max(warning + 15, DEFAULT_SLA_CRITICAL_MIN);
  return { warningMinutes: warning, criticalMinutes: critical };
}

export type LeadSlaLevel = 'closed' | 'replied' | 'ok' | 'warning' | 'critical';

export interface LeadSlaStatus {
  level: LeadSlaLevel;
  waitingMinutes: number;
  waitingLabel: string;
  urgencyScore: number;
}

function estimateFallbackWaitingMinutes(lastInteraction: string): number {
  const lower = (lastInteraction || '').toLowerCase();
  if (/ontem/.test(lower)) return 18 * 60;
  const dayMatch = lower.match(/(\d+)\s*d/);
  if (dayMatch) return Number(dayMatch[1]) * 24 * 60;
  const hourMatch = lower.match(/(\d+)\s*h/);
  if (hourMatch) return Number(hourMatch[1]) * 60;
  const minMatch = lower.match(/(\d+)\s*min/);
  if (minMatch) return Number(minMatch[1]);
  return 10;
}

export function formatWaitDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 1) return 'agora';
  if (safe < 60) return `${safe} min`;
  const hours = Math.floor(safe / 60);
  const remMin = safe % 60;
  if (hours < 24) return remMin > 0 ? `${hours}h ${remMin}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function computeLeadSlaStatus(
  lead: Lead,
  thresholds: SlaThresholds = { warningMinutes: DEFAULT_SLA_WARNING_MIN, criticalMinutes: DEFAULT_SLA_CRITICAL_MIN },
  nowMs: number = Date.now(),
): LeadSlaStatus {
  if (lead.stage === 'fechado' || isLeadLost(lead)) {
    return { level: 'closed', waitingMinutes: 0, waitingLabel: 'Encerrado', urgencyScore: 0 };
  }
  if (!isLeadWaitingReply(lead)) {
    return { level: 'replied', waitingMinutes: 0, waitingLabel: 'Respondido', urgencyScore: 1 };
  }

  let waitingMinutes = 0;
  const refIso = lead.waitingSinceIso || lead.lastClientMessageAt;
  if (refIso) {
    const refMs = Date.parse(refIso);
    if (Number.isFinite(refMs)) {
      waitingMinutes = Math.max(0, Math.round((nowMs - refMs) / 60_000));
    }
  } else {
    waitingMinutes = estimateFallbackWaitingMinutes(lead.lastInteraction);
  }

  const label = formatWaitDuration(waitingMinutes);
  if (waitingMinutes >= thresholds.criticalMinutes) {
    return {
      level: 'critical',
      waitingMinutes,
      waitingLabel: label,
      urgencyScore: 10_000 + waitingMinutes,
    };
  }
  if (waitingMinutes >= thresholds.warningMinutes) {
    return {
      level: 'warning',
      waitingMinutes,
      waitingLabel: label,
      urgencyScore: 1_000 + waitingMinutes,
    };
  }
  return {
    level: 'ok',
    waitingMinutes,
    waitingLabel: label,
    urgencyScore: 100 + waitingMinutes,
  };
}

export function sortLeadsBySlaUrgency(
  leads: Lead[],
  thresholds: SlaThresholds,
  nowMs: number = Date.now(),
): Lead[] {
  return [...leads].sort((a, b) => {
    const sa = computeLeadSlaStatus(a, thresholds, nowMs);
    const sb = computeLeadSlaStatus(b, thresholds, nowMs);
    if (sb.urgencyScore !== sa.urgencyScore) return sb.urgencyScore - sa.urgencyScore;
    return a.name.localeCompare(b.name);
  });
}

export interface SlaQueueSummary {
  waitingCount: number;
  okCount: number;
  warningCount: number;
  criticalCount: number;
  avgWaitMinutes: number;
  maxWaitMinutes: number;
}

export function computeSlaQueueSummary(
  leads: Lead[],
  thresholds: SlaThresholds,
  nowMs: number = Date.now(),
): SlaQueueSummary {
  let waitingCount = 0;
  let okCount = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let totalWait = 0;
  let maxWait = 0;

  for (const lead of leads) {
    const sla = computeLeadSlaStatus(lead, thresholds, nowMs);
    if (sla.level === 'closed' || sla.level === 'replied') continue;
    waitingCount += 1;
    totalWait += sla.waitingMinutes;
    if (sla.waitingMinutes > maxWait) maxWait = sla.waitingMinutes;
    if (sla.level === 'critical') criticalCount += 1;
    else if (sla.level === 'warning') warningCount += 1;
    else okCount += 1;
  }

  return {
    waitingCount,
    okCount,
    warningCount,
    criticalCount,
    avgWaitMinutes: waitingCount > 0 ? Math.round(totalWait / waitingCount) : 0,
    maxWaitMinutes: maxWait,
  };
}

export interface AssigneePerformanceRow {
  assignee: string;
  openLeads: number;
  closedLeads: number;
  lostLeads: number;
  waitingReply: number;
  slaBreaches: number;
  pipelineBRL: number;
  wonBRL: number;
  conversionRate: number;
}

export interface StageConversionRow {
  stage: LeadStage;
  count: number;
  volumeBRL: number;
  sharePercent: number;
}

export interface TeamOpsMetricsResponse {
  summary: {
    totalLeads: number;
    openLeads: number;
    closedLeads: number;
    lostLeads: number;
    unassignedLeads: number;
    conversionRate: number;
    avgFirstResponseMin: number | null;
    followUpsSent: number;
    followUpSuccessRate: number;
    paidRevenueBRL: number;
  };
  slaSummary: SlaQueueSummary;
  thresholds: SlaThresholds;
  assignees: AssigneePerformanceRow[];
  stageConversion: StageConversionRow[];
  generatedAt: string;
}

export function computeTeamOpsMetrics(
  leads: Lead[],
  invoices: Invoice[],
  followUpHistory: FollowUpHistoryItem[],
  thresholds: SlaThresholds,
  nowMs: number = Date.now(),
): TeamOpsMetricsResponse {
  let openLeads = 0;
  let closedLeads = 0;
  let lostLeads = 0;
  let unassignedLeads = 0;
  let frtSum = 0;
  let frtCount = 0;

  const assigneeMap = new Map<string, AssigneePerformanceRow>();
  const stageCounts = new Map<LeadStage, { count: number; volumeBRL: number }>();
  for (const st of CRM_STAGE_ORDER) {
    stageCounts.set(st, { count: 0, volumeBRL: 0 });
  }

  for (const lead of leads) {
    const lost = isLeadLost(lead);
    const closed = lead.stage === 'fechado' && !lost;
    const sla = computeLeadSlaStatus(lead, thresholds, nowMs);
    const key = lead.assignee?.trim() || 'Sem responsável';

    if (!lead.assignee?.trim() && !closed && !lost) unassignedLeads += 1;
    if (lost) lostLeads += 1;
    else if (closed) closedLeads += 1;
    else openLeads += 1;

    if (typeof lead.firstResponseTimeMin === 'number' && Number.isFinite(lead.firstResponseTimeMin)) {
      frtSum += lead.firstResponseTimeMin;
      frtCount += 1;
    }

    const stEntry = stageCounts.get(lead.stage);
    if (stEntry && !lost) {
      stEntry.count += 1;
      stEntry.volumeBRL += lead.creditAmount || 0;
    }

    const row = assigneeMap.get(key) ?? {
      assignee: key,
      openLeads: 0,
      closedLeads: 0,
      lostLeads: 0,
      waitingReply: 0,
      slaBreaches: 0,
      pipelineBRL: 0,
      wonBRL: 0,
      conversionRate: 0,
    };

    if (lost) {
      row.lostLeads += 1;
    } else if (closed) {
      row.closedLeads += 1;
      row.wonBRL += lead.creditAmount || 0;
    } else {
      row.openLeads += 1;
      row.pipelineBRL += lead.creditAmount || 0;
      if (sla.level !== 'replied' && sla.level !== 'closed') {
        row.waitingReply += 1;
        if (sla.level === 'warning' || sla.level === 'critical') {
          row.slaBreaches += 1;
        }
      }
    }
    assigneeMap.set(key, row);
  }

  const assignees = Array.from(assigneeMap.values())
    .map((row) => {
      const denom = row.closedLeads + row.openLeads + row.lostLeads;
      return {
        ...row,
        pipelineBRL: Math.round(row.pipelineBRL * 100) / 100,
        wonBRL: Math.round(row.wonBRL * 100) / 100,
        conversionRate: denom > 0 ? Math.round((row.closedLeads / denom) * 100) : 0,
      };
    })
    .sort((a, b) => {
      if (a.assignee === 'Sem responsável' && b.assignee !== 'Sem responsável') return 1;
      if (b.assignee === 'Sem responsável' && a.assignee !== 'Sem responsável') return -1;
      if (b.slaBreaches !== a.slaBreaches) return b.slaBreaches - a.slaBreaches;
      return b.pipelineBRL - a.pipelineBRL;
    });

  const totalNonLost = openLeads + closedLeads;
  const stageConversion: StageConversionRow[] = CRM_STAGE_ORDER.map((stage) => {
    const entry = stageCounts.get(stage) ?? { count: 0, volumeBRL: 0 };
    return {
      stage,
      count: entry.count,
      volumeBRL: Math.round(entry.volumeBRL * 100) / 100,
      sharePercent: totalNonLost > 0 ? Math.round((entry.count / totalNonLost) * 100) : 0,
    };
  });

  const sentCount = followUpHistory.filter((h) => h.status === 'sent').length;
  const totalFu = followUpHistory.length;
  const paidRevenueBRL = Math.round(
    invoices.filter((i) => i.status === 'pago').reduce((sum, i) => sum + (i.amount || 0), 0) * 100,
  ) / 100;

  return {
    summary: {
      totalLeads: leads.length,
      openLeads,
      closedLeads,
      lostLeads,
      unassignedLeads,
      conversionRate: leads.length > 0 ? Math.round((closedLeads / leads.length) * 100) : 0,
      avgFirstResponseMin: frtCount > 0 ? Math.round(frtSum / frtCount) : null,
      followUpsSent: sentCount,
      followUpSuccessRate: totalFu > 0 ? Math.round((sentCount / totalFu) * 100) : 100,
      paidRevenueBRL,
    },
    slaSummary: computeSlaQueueSummary(leads, thresholds, nowMs),
    thresholds,
    assignees,
    stageConversion,
    generatedAt: new Date(nowMs).toISOString(),
  };
}

export function resolveStageFollowUpDraft(params: {
  lead: Lead;
  companyName: string;
  categoryLabel: string;
  stageLabel: string;
  stageRules?: FollowUpConfig['stageRules'];
}): string {
  const { lead, companyName, categoryLabel, stageLabel, stageRules } = params;
  const ruleStage = (
    FOLLOWUP_RULE_STAGES.includes(lead.stage as FollowUpRuleStage) ? lead.stage : 'novo'
  ) as FollowUpRuleStage;
  const template =
    stageRules?.[ruleStage]?.template || DEFAULT_STAGE_FOLLOWUP_RULES[ruleStage].template;
  const firstName = lead.name.trim().split(/\s+/)[0] || lead.name;
  return template
    .replace(/\{\{nome\}\}/gi, firstName)
    .replace(/\{\{nome_completo\}\}/gi, lead.name)
    .replace(/\{\{valor\}\}/gi, formatBRL(lead.creditAmount))
    .replace(/\{\{categoria\}\}/gi, categoryLabel)
    .replace(/\{\{etapa\}\}/gi, stageLabel)
    .replace(/\{\{empresa\}\}/gi, companyName);
}

export function isLeadOnFollowUpCooldown(
  leadId: string,
  history: FollowUpHistoryItem[],
  cooldownMinutes: number,
  nowMs: number = Date.now(),
): { onCooldown: boolean; remainingMinutes: number } {
  const safeCooldown = Math.max(1, cooldownMinutes);
  let latestMs = 0;
  for (const item of history) {
    if (item.leadId !== leadId || item.status !== 'sent') continue;
    const ms = Date.parse(item.sentAt);
    if (Number.isFinite(ms) && ms > latestMs) latestMs = ms;
  }
  if (!latestMs) return { onCooldown: false, remainingMinutes: 0 };
  const elapsedMin = (nowMs - latestMs) / 60_000;
  if (elapsedMin >= safeCooldown) return { onCooldown: false, remainingMinutes: 0 };
  return { onCooldown: true, remainingMinutes: Math.max(1, Math.ceil(safeCooldown - elapsedMin)) };
}
