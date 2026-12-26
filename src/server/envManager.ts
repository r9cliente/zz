import fs from 'node:fs';
import path from 'node:path';
import {
  ENV_CATEGORY_LIST,
  ENV_VAR_SPECS,
  ENV_VAR_SPEC_MAP,
  isBlockedEnvKey,
  isSensitiveEnvKey,
  isValidEnvVarKey,
  maskEnvSecretValue,
  parseDotEnvContent,
  serializeDotEnvUpdate,
  validateEnvVarValue,
  type EnvCategoryMeta,
  type EnvVarPublicItem,
  type EnvVarSource,
} from '../shared/envConfig.js';
import { resetFirebaseProjectIdCache } from './auth.js';
import { notifyStoreChanged, store } from './store.js';
import { reloadTrialSigningConfig } from './trialLicenseStore.js';

const WORKSPACE_ROOT = path.resolve(process.cwd());
const ENV_FILE_PATH = path.resolve(WORKSPACE_ROOT, '.env');

function assertSafeEnvPath(targetPath: string): void {
  const normalized = path.resolve(targetPath);
  if (normalized !== ENV_FILE_PATH || !normalized.startsWith(WORKSPACE_ROOT + path.sep)) {
    throw new Error('Caminho do arquivo .env fora do diretório autorizado.');
  }
}

function readEnvFileRaw(): { exists: boolean; content: string; updatedAt: string | null } {
  assertSafeEnvPath(ENV_FILE_PATH);
  try {
    if (!fs.existsSync(ENV_FILE_PATH)) {
      return { exists: false, content: '', updatedAt: null };
    }
    const stat = fs.statSync(ENV_FILE_PATH);
    const content = fs.readFileSync(ENV_FILE_PATH, 'utf8');
    return {
      exists: true,
      content,
      updatedAt: stat.mtime.toISOString(),
    };
  } catch {
    return { exists: false, content: '', updatedAt: null };
  }
}

function writeEnvFileRaw(content: string): string {
  assertSafeEnvPath(ENV_FILE_PATH);
  const tmpPath = `${ENV_FILE_PATH}.tmp-${process.pid}-${Date.now()}`;
  if (!tmpPath.startsWith(WORKSPACE_ROOT + path.sep)) {
    throw new Error('Caminho temporário inválido.');
  }
  fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, ENV_FILE_PATH);
  try {
    fs.chmodSync(ENV_FILE_PATH, 0o600);
  } catch {
    // ignore chmod error on platforms that do not support POSIX modes
  }
  return new Date().toISOString();
}

export interface SuperAdminEnvSnapshot {
  envFileExists: boolean;
  envFileUpdatedAt: string | null;
  categories: EnvCategoryMeta[];
  items: EnvVarPublicItem[];
  summary: {
    total: number;
    configured: number;
    secretsConfigured: number;
    customCount: number;
  };
}

export function listSuperAdminEnvVars(): SuperAdminEnvSnapshot {
  const fileInfo = readEnvFileRaw();
  const parsedFile = parseDotEnvContent(fileInfo.content);
  const items: EnvVarPublicItem[] = [];
  const seenKeys = new Set<string>();

  for (const spec of ENV_VAR_SPECS) {
    seenKeys.add(spec.key);
    const hasFileEntry = Object.prototype.hasOwnProperty.call(parsedFile, spec.key);
    const fileValue = hasFileEntry ? parsedFile[spec.key] : '';
    const processValue = process.env[spec.key] ?? '';

    let effectiveValue = '';
    let source: EnvVarSource = 'unset';

    if (hasFileEntry && fileValue !== '') {
      effectiveValue = fileValue;
      source = 'env_file';
    } else if (processValue !== '') {
      effectiveValue = processValue;
      source = 'process_env';
    } else if (spec.defaultValue) {
      effectiveValue = spec.defaultValue;
      source = 'default';
    }

    const configured = effectiveValue.trim().length > 0 && source !== 'default';

    items.push({
      key: spec.key,
      label: spec.label,
      description: spec.description,
      category: spec.category,
      isSecret: spec.isSecret,
      isCustom: false,
      inputType: spec.inputType,
      options: spec.options,
      defaultValue: spec.defaultValue,
      placeholder: spec.placeholder,
      requiresRestart: Boolean(spec.requiresRestart),
      configured,
      source,
      value: spec.isSecret ? '' : effectiveValue,
      maskedValue: spec.isSecret && configured ? maskEnvSecretValue(effectiveValue) : '',
    });
  }

  // Append any custom keys currently present in .env (ignoring blocked runtime keys)
  for (const [key, rawValue] of Object.entries(parsedFile)) {
    if (seenKeys.has(key) || isBlockedEnvKey(key) || !isValidEnvVarKey(key)) continue;
    seenKeys.add(key);
    const isSecret = isSensitiveEnvKey(key);
    const effectiveValue = rawValue !== '' ? rawValue : (process.env[key] ?? '');
    const configured = effectiveValue.trim().length > 0;
    const source: EnvVarSource = rawValue !== '' ? 'env_file' : configured ? 'process_env' : 'unset';

    items.push({
      key,
      label: key,
      description: 'Variável personalizada armazenada no arquivo .env do servidor.',
      category: 'custom',
      isSecret,
      isCustom: true,
      inputType: isSecret ? 'password' : 'text',
      placeholder: isSecret ? 'Segredo oculto' : 'Valor da variável',
      requiresRestart: false,
      configured,
      source,
      value: isSecret ? '' : effectiveValue,
      maskedValue: isSecret && configured ? maskEnvSecretValue(effectiveValue) : '',
    });
  }

  const configuredCount = items.filter((i) => i.configured).length;
  const secretsConfigured = items.filter((i) => i.isSecret && i.configured).length;
  const customCount = items.filter((i) => i.isCustom).length;

  return {
    envFileExists: fileInfo.exists,
    envFileUpdatedAt: fileInfo.updatedAt,
    categories: ENV_CATEGORY_LIST,
    items,
    summary: {
      total: items.length,
      configured: configuredCount,
      secretsConfigured,
      customCount,
    },
  };
}

function syncRuntimeSideEffects(changedKeys: Set<string>): void {
  if (changedKeys.has('FIREBASE_PROJECT_ID')) {
    resetFirebaseProjectIdCache();
  }

  let storeMutated = false;
  if (changedKeys.has('AI_SELECTED')) {
    const val = (process.env.AI_SELECTED || '').trim().toUpperCase();
    if (val === 'OPENAI' || val === 'GEMINI') {
      store.settings.aiProvider = val;
      storeMutated = true;
    }
  }
  if (changedKeys.has('GEMINI_MODEL') && process.env.GEMINI_MODEL?.trim()) {
    store.settings.geminiModel = process.env.GEMINI_MODEL.trim();
    storeMutated = true;
  }
  if (changedKeys.has('SUPER_ADMIN_URL') && process.env.SUPER_ADMIN_URL?.trim()) {
    store.settings.publicBaseUrl = process.env.SUPER_ADMIN_URL.trim();
    storeMutated = true;
  } else if (
    changedKeys.has('APP_URL') &&
    !process.env.SUPER_ADMIN_URL?.trim() &&
    process.env.APP_URL?.trim()
  ) {
    store.settings.publicBaseUrl = process.env.APP_URL.trim();
    storeMutated = true;
  }
  if (changedKeys.has('GEMINI_PROMPT') && process.env.GEMINI_PROMPT !== undefined) {
    if (process.env.GEMINI_PROMPT.trim()) {
      store.settings.systemPrompt = process.env.GEMINI_PROMPT;
      storeMutated = true;
    }
  }
  if (
    changedKeys.has('TRIAL_SIGNING_PRIVATE_KEY_PEM') ||
    changedKeys.has('TRIAL_HMAC_PEPPER') ||
    changedKeys.has('TENANT_KEY_ENCRYPTION_SECRET')
  ) {
    reloadTrialSigningConfig();
  }
  if (storeMutated) {
    notifyStoreChanged();
  }
}

export function updateSuperAdminEnvVars(input: {
  updates?: Record<string, unknown>;
  clearKeys?: unknown;
}):
  | {
      ok: true;
      snapshot: SuperAdminEnvSnapshot;
      appliedKeys: string[];
      clearedKeys: string[];
      requiresRestartKeys: string[];
    }
  | { ok: false; error: string } {
  const rawUpdates =
    input.updates && typeof input.updates === 'object' && !Array.isArray(input.updates)
      ? input.updates
      : {};
  const rawClearKeys = Array.isArray(input.clearKeys) ? input.clearKeys : [];

  const validatedUpdates: Record<string, string> = {};
  const validatedClears: string[] = [];

  for (const rawKey of rawClearKeys) {
    if (typeof rawKey !== 'string') continue;
    const key = rawKey.trim().toUpperCase();
    if (!isValidEnvVarKey(key)) {
      return { ok: false, error: `Nome de variável inválido: "${rawKey}".` };
    }
    if (isBlockedEnvKey(key)) {
      return {
        ok: false,
        error: `A variável de sistema "${key}" é protegida e não pode ser alterada pelo painel.`,
      };
    }
    validatedClears.push(key);
  }

  for (const [rawKey, rawVal] of Object.entries(rawUpdates)) {
    const key = rawKey.trim().toUpperCase();
    if (!isValidEnvVarKey(key)) {
      return {
        ok: false,
        error: `Nome de variável inválido ("${rawKey}"). Use apenas LETRAS MAIÚSCULAS, números e underscore.`,
      };
    }
    if (isBlockedEnvKey(key)) {
      return {
        ok: false,
        error: `A variável de sistema "${key}" é protegida e não pode ser modificada pelo painel.`,
      };
    }

    if (rawVal === null) {
      validatedClears.push(key);
      continue;
    }

    if (typeof rawVal !== 'string') {
      return { ok: false, error: `O valor da variável "${key}" deve ser texto.` };
    }

    const valueCheck = validateEnvVarValue(key, rawVal);
    if (!valueCheck.valid) {
      return { ok: false, error: valueCheck.error };
    }

    validatedUpdates[key] = valueCheck.value;
  }

  const clearSet = new Set(validatedClears);
  for (const key of clearSet) {
    delete validatedUpdates[key];
  }

  const appliedKeys = Object.keys(validatedUpdates);
  const clearedKeys = Array.from(clearSet);

  if (appliedKeys.length === 0 && clearedKeys.length === 0) {
    return {
      ok: true,
      snapshot: listSuperAdminEnvVars(),
      appliedKeys: [],
      clearedKeys: [],
      requiresRestartKeys: [],
    };
  }

  const fileInfo = readEnvFileRaw();
  const nextContent = serializeDotEnvUpdate(fileInfo.content, validatedUpdates, clearedKeys);
  writeEnvFileRaw(nextContent);

  const changedKeys = new Set<string>();
  for (const [key, value] of Object.entries(validatedUpdates)) {
    if (value === '') {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
    changedKeys.add(key);
  }

  for (const key of clearedKeys) {
    delete process.env[key];
    changedKeys.add(key);
  }

  syncRuntimeSideEffects(changedKeys);

  const requiresRestartKeys = Array.from(changedKeys).filter(
    (k) => Boolean(ENV_VAR_SPEC_MAP[k]?.requiresRestart),
  );

  return {
    ok: true,
    snapshot: listSuperAdminEnvVars(),
    appliedKeys,
    clearedKeys,
    requiresRestartKeys,
  };
}

export function deleteSuperAdminEnvVar(
  rawKey: string,
): { ok: true; snapshot: SuperAdminEnvSnapshot } | { ok: false; error: string } {
  const res = updateSuperAdminEnvVars({ clearKeys: [rawKey] });
  if (!res.ok) return res;
  return { ok: true, snapshot: res.snapshot };
}
