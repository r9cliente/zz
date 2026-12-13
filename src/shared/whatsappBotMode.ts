import { normalizeWhatsAppDigits } from './consortium.js';

export type WhatsAppConnectionMode = 'own_number' | 'dedicated_bot';

export type BotCommanderRole = 'admin' | 'gestor' | 'operacao';

export const MAX_BOT_COMMANDER_NUMBERS = 3;
export const MAX_COMMANDER_INSTRUCTIONS = 25;
export const MAX_COMMAND_HISTORY = 30;

export interface BotCommanderNumber {
  id: string;
  label: string;
  phone: string;
  normalizedDigits: string;
  role: BotCommanderRole;
  addedAt: string;
}

export interface BotCommanderNumberInput {
  id?: string;
  label?: string;
  phone: string;
  role?: BotCommanderRole;
}

export type BotCommandType =
  | 'instrucao'
  | 'informacao'
  | 'pausar_ia'
  | 'retomar_ia'
  | 'status'
  | 'limpar_instrucoes';

export interface BotCommandLogEntry {
  id: string;
  commanderPhone: string;
  commanderLabel: string;
  commandType: BotCommandType;
  rawText: string;
  appliedSummary: string;
  createdAt: string;
}

export interface WhatsAppBotModeConfig {
  mode: WhatsAppConnectionMode;
  isPrimaryAccount: boolean;
  commanderNumbers: BotCommanderNumber[];
  commanderInstructions: string[];
  commandHistory: BotCommandLogEntry[];
}

export interface WhatsAppBotModeUpdateInput {
  mode: WhatsAppConnectionMode;
  commanderNumbers?: BotCommanderNumberInput[];
}

export interface CommanderValidationResult {
  valid: boolean;
  error?: string;
  commanders?: BotCommanderNumber[];
}

export interface ParsedBotCommand {
  type: BotCommandType;
  content: string;
  summary: string;
}

export const BOT_COMMANDER_ROLE_LABELS: Record<BotCommanderRole, string> = {
  admin: 'Administrador',
  gestor: 'Gestor',
  operacao: 'Operação',
};

export function isValidWhatsAppConnectionMode(value: unknown): value is WhatsAppConnectionMode {
  return value === 'own_number' || value === 'dedicated_bot';
}

export function isValidCommanderRole(value: unknown): value is BotCommanderRole {
  return value === 'admin' || value === 'gestor' || value === 'operacao';
}

export function createDefaultWhatsAppBotModeConfig(
  mode: WhatsAppConnectionMode = 'own_number',
): WhatsAppBotModeConfig {
  return {
    mode,
    isPrimaryAccount: mode === 'dedicated_bot',
    commanderNumbers: [],
    commanderInstructions: [],
    commandHistory: [],
  };
}

export function formatCommanderPhoneDisplay(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  if (clean.startsWith('55') && clean.length === 13) {
    return `+55 (${clean.slice(2, 4)}) ${clean.slice(4, 9)}-${clean.slice(9)}`;
  }
  if (clean.startsWith('55') && clean.length === 12) {
    return `+55 (${clean.slice(2, 4)}) ${clean.slice(4, 8)}-${clean.slice(8)}`;
  }
  return clean ? `+${clean}` : '';
}

/**
 * Validates and normalizes up to 3 authorized WhatsApp numbers that can send
 * commands, operational information, and instructions to the dedicated bot.
 */
export function validateCommanderNumbersInput(
  rawList: ReadonlyArray<BotCommanderNumberInput> | undefined,
  nowIso = new Date().toISOString(),
): CommanderValidationResult {
  if (!rawList || rawList.length === 0) {
    return { valid: true, commanders: [] };
  }

  const nonEmpty = rawList.filter((item) => item && item.phone.trim().length > 0);
  if (nonEmpty.length > MAX_BOT_COMMANDER_NUMBERS) {
    return {
      valid: false,
      error: `É possível cadastrar no máximo ${MAX_BOT_COMMANDER_NUMBERS} números autorizados para comandar o bot.`,
    };
  }

  const seenDigits = new Set<string>();
  const commanders: BotCommanderNumber[] = [];

  for (let idx = 0; idx < nonEmpty.length; idx += 1) {
    const item = nonEmpty[idx];
    const rawDigits = item.phone.replace(/\D/g, '');
    if (rawDigits.length < 10 || rawDigits.length > 15) {
      return {
        valid: false,
        error: `O número #${idx + 1} ("${item.phone.trim()}") precisa ter DDD + telefone válidos (10 a 15 dígitos).`,
      };
    }

    const normalizedDigits = normalizeWhatsAppDigits(rawDigits);
    if (seenDigits.has(normalizedDigits)) {
      return {
        valid: false,
        error: `O número ${formatCommanderPhoneDisplay(normalizedDigits)} está duplicado na lista de comandantes.`,
      };
    }
    seenDigits.add(normalizedDigits);

    const role: BotCommanderRole = isValidCommanderRole(item.role)
      ? item.role
      : idx === 0
        ? 'admin'
        : 'gestor';

    const cleanLabel =
      item.label?.trim().slice(0, 40) ||
      (idx === 0 ? 'Comandante Principal' : `Comandante ${idx + 1}`);

    commanders.push({
      id: item.id?.trim() || `cmd-${normalizedDigits.slice(-6)}-${idx + 1}`,
      label: cleanLabel,
      phone: formatCommanderPhoneDisplay(normalizedDigits),
      normalizedDigits,
      role,
      addedAt: nowIso,
    });
  }

  return { valid: true, commanders };
}

function phonesMatchWithBrTolerance(aDigits: string, bDigits: string): boolean {
  if (!aDigits || !bDigits) return false;
  if (aDigits === bDigits) return true;

  // Handle Brazilian 9th digit differences (55 + 2-digit DDD + 8 vs 9 digits)
  const stripBr9 = (d: string) =>
    d.startsWith('55') && d.length === 13 && d[4] === '9'
      ? `${d.slice(0, 4)}${d.slice(5)}`
      : d;
  return stripBr9(aDigits) === stripBr9(bDigits);
}

/**
 * Checks whether an incoming WhatsApp JID or phone number belongs to one of the
 * up to 3 authorized commanders while the workspace is in dedicated_bot mode.
 */
export function matchAuthorizedCommander(
  senderJidOrPhone: string,
  config?: WhatsAppBotModeConfig | null,
): BotCommanderNumber | null {
  if (!config || config.mode !== 'dedicated_bot' || config.commanderNumbers.length === 0) {
    return null;
  }

  const basePart = senderJidOrPhone.split('@')[0]?.split(':')[0] ?? senderJidOrPhone;
  const senderDigits = normalizeWhatsAppDigits(basePart);
  if (senderDigits.length < 10) return null;

  for (const commander of config.commanderNumbers) {
    if (phonesMatchWithBrTolerance(senderDigits, commander.normalizedDigits)) {
      return commander;
    }
  }
  return null;
}

/**
 * Parses a command, operational information, or instruction sent over WhatsApp
 * by an authorized commander number to the dedicated bot primary account.
 */
export function parseBotCommanderMessage(rawText: string): ParsedBotCommand {
  const clean = rawText.trim();
  const lower = clean.toLowerCase();

  if (/^(\/status|status\b|resumo do bot|como est[aá] o bot)/i.test(lower)) {
    return {
      type: 'status',
      content: '',
      summary: 'Consulta de status operacional do bot',
    };
  }

  if (/^(\/limpar_instrucoes|\/limpar|limpar instru[cç][oõ]es)/i.test(lower)) {
    return {
      type: 'limpar_instrucoes',
      content: '',
      summary: 'Instruções temporárias limpas',
    };
  }

  if (/^(\/pausar|pausar atendimento|pausar bot|pausar ia)/i.test(lower)) {
    return {
      type: 'pausar_ia',
      content: clean,
      summary: 'Comando para pausar respostas automáticas da IA',
    };
  }

  if (/^(\/retomar|retomar atendimento|retomar bot|retomar ia|ativar ia)/i.test(lower)) {
    return {
      type: 'retomar_ia',
      content: clean,
      summary: 'Comando para retomar respostas automáticas da IA',
    };
  }

  const explicitInstructionMatch = clean.match(
    /^(?:\/instrucao|\/instru[cç][aã]o|instru[cç][aã]o\s*:|regra\s*:|comando\s*:)\s*(.+)$/is,
  );
  if (explicitInstructionMatch?.[1]) {
    const content = explicitInstructionMatch[1].trim().slice(0, 500);
    return {
      type: 'instrucao',
      content,
      summary: `Nova instrução aplicada: "${content.slice(0, 90)}${content.length > 90 ? '…' : ''}"`,
    };
  }

  const explicitInfoMatch = clean.match(
    /^(?:\/info|informa[cç][aã]o\s*:|aviso\s*:|atualiza[cç][aã]o\s*:)\s*(.+)$/is,
  );
  if (explicitInfoMatch?.[1]) {
    const content = explicitInfoMatch[1].trim().slice(0, 500);
    return {
      type: 'informacao',
      content,
      summary: `Informação operacional registrada: "${content.slice(0, 90)}${content.length > 90 ? '…' : ''}"`,
    };
  }

  const fallbackContent = clean.slice(0, 500);
  return {
    type: 'instrucao',
    content: fallbackContent,
    summary: `Instrução direta registrada: "${fallbackContent.slice(0, 90)}${fallbackContent.length > 90 ? '…' : ''}"`,
  };
}

/**
 * Builds the live instruction block injected into AI prompts whenever the
 * dedicated bot has instructions/information passed by its authorized commanders.
 */
export function buildCommanderInstructionsPromptBlock(
  config?: WhatsAppBotModeConfig | null,
): string {
  if (
    !config ||
    config.mode !== 'dedicated_bot' ||
    !config.commanderInstructions ||
    config.commanderInstructions.length === 0
  ) {
    return '';
  }

  const lines = [
    'INSTRUÇÕES E INFORMAÇÕES PRIORITÁRIAS DOS NÚMEROS COMANDANTES (CONTA PRINCIPAL DO BOT):',
    ...config.commanderInstructions.slice(-12).map((inst, idx) => `${idx + 1}. ${inst}`),
    'Siga estritamente essas atualizações ao responder clientes.',
  ];
  return lines.join('\n');
}
