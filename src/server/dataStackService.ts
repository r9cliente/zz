import fs from 'node:fs';
import path from 'node:path';
import {
  DATA_STACK_PRESETS,
  DATA_STACK_PROVIDERS,
  DATA_STACK_ROUTING_KEYS,
  evaluateDataStackProviderStatus,
  isSafeExternalProbeUrl,
  validateProviderConnectionUri,
  type DataStackPreset,
  type DataStackProbeResult,
  type DataStackProviderId,
  type DataStackProviderMeta,
  type ProviderEvaluation,
} from '../shared/dataStackConfig.js';
import { parseDotEnvContent, type EnvVarPublicItem } from '../shared/envConfig.js';
import { listSuperAdminEnvVars } from './envManager.js';

export interface DataStackSnapshot {
  envFileExists: boolean;
  envFileUpdatedAt: string | null;
  routing: Record<string, string>;
  providers: Array<DataStackProviderMeta & { evaluation: ProviderEvaluation }>;
  presets: DataStackPreset[];
  itemsByKey: Record<string, EnvVarPublicItem>;
  firebaseMeta: {
    projectId: string | null;
    firestoreDatabaseId: string | null;
  };
  localStorageStats: {
    dotDataFiles: number;
    dotDataBytes: number;
    dataFiles: number;
    backupsCount: number;
  };
  summary: {
    totalProviders: number;
    readyCount: number;
    localDefaultCount: number;
    partialCount: number;
    unconfiguredCount: number;
  };
}

function readDotEnvSecretMap(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), '.env');
  try {
    if (!fs.existsSync(envPath)) return {};
    return parseDotEnvContent(fs.readFileSync(envPath, 'utf8'));
  } catch {
    return {};
  }
}

function readSecretValue(key: string, fileMap: Record<string, string>): string {
  const fromFile = fileMap[key];
  if (typeof fromFile === 'string' && fromFile.trim()) return fromFile.trim();
  const fromEnv = process.env[key];
  if (typeof fromEnv === 'string' && fromEnv.trim()) return fromEnv.trim();
  return '';
}

function readFirebaseConfigMeta(): { projectId: string | null; firestoreDatabaseId: string | null } {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return { projectId: null, firestoreDatabaseId: null };
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    return {
      projectId: parsed.projectId ?? null,
      firestoreDatabaseId: parsed.firestoreDatabaseId ?? null,
    };
  } catch {
    return { projectId: null, firestoreDatabaseId: null };
  }
}

function readLocalStorageStats(): DataStackSnapshot['localStorageStats'] {
  const dotDataDir = path.resolve(process.cwd(), '.data');
  const dataDir = path.resolve(process.cwd(), 'data');
  const backupsDir = path.join(dataDir, 'backups');
  let dotDataFiles = 0;
  let dotDataBytes = 0;
  let dataFiles = 0;
  let backupsCount = 0;

  try {
    if (fs.existsSync(dotDataDir)) {
      for (const entry of fs.readdirSync(dotDataDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        dotDataFiles += 1;
        dotDataBytes += fs.statSync(path.join(dotDataDir, entry.name)).size;
      }
    }
    if (fs.existsSync(dataDir)) {
      for (const entry of fs.readdirSync(dataDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        dataFiles += 1;
      }
    }
    if (fs.existsSync(backupsDir)) {
      for (const entry of fs.readdirSync(backupsDir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        backupsCount += 1;
      }
    }
  } catch {
    // ignore transient filesystem errors
  }

  return { dotDataFiles, dotDataBytes, dataFiles, backupsCount };
}

export function getDataStackSnapshot(): DataStackSnapshot {
  const envSnap = listSuperAdminEnvVars();
  const itemsByKey: Record<string, EnvVarPublicItem> = {};
  for (const item of envSnap.items) {
    itemsByKey[item.key] = item;
  }

  const firebaseMeta = readFirebaseConfigMeta();
  const fallbackKeys = new Set<string>();
  if (firebaseMeta.projectId) fallbackKeys.add('FIREBASE_PROJECT_ID');
  if (firebaseMeta.firestoreDatabaseId) fallbackKeys.add('FIRESTORE_DATABASE_ID');

  const routing: Record<string, string> = {};
  for (const key of DATA_STACK_ROUTING_KEYS) {
    const item = itemsByKey[key];
    routing[key] = item?.value || item?.defaultValue || '';
  }

  const providers = DATA_STACK_PROVIDERS.map((meta) => ({
    ...meta,
    evaluation: evaluateDataStackProviderStatus(meta, itemsByKey, fallbackKeys),
  }));

  let readyCount = 0;
  let localDefaultCount = 0;
  let partialCount = 0;
  let unconfiguredCount = 0;

  for (const p of providers) {
    if (p.evaluation.readiness === 'ready') readyCount += 1;
    else if (p.evaluation.readiness === 'local_default') localDefaultCount += 1;
    else if (p.evaluation.readiness === 'partial') partialCount += 1;
    else unconfiguredCount += 1;
  }

  return {
    envFileExists: envSnap.envFileExists,
    envFileUpdatedAt: envSnap.envFileUpdatedAt,
    routing,
    providers,
    presets: DATA_STACK_PRESETS,
    itemsByKey: Object.fromEntries(
      DATA_STACK_PROVIDERS.flatMap((p) => p.keys)
        .concat([...DATA_STACK_ROUTING_KEYS])
        .filter((k, idx, arr) => arr.indexOf(k) === idx && itemsByKey[k])
        .map((k) => [k, itemsByKey[k]]),
    ),
    firebaseMeta,
    localStorageStats: readLocalStorageStats(),
    summary: {
      totalProviders: providers.length,
      readyCount,
      localDefaultCount,
      partialCount,
      unconfiguredCount,
    },
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 6000,
): Promise<{ status: number; ok: boolean; latencyMs: number }> {
  const started = Date.now();
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { status: res.status, ok: res.ok, latencyMs: Date.now() - started };
}

export async function probeDataStackProvider(
  providerId: DataStackProviderId,
): Promise<DataStackProbeResult> {
  const started = Date.now();
  const checkedAt = new Date().toISOString();
  const fileMap = readDotEnvSecretMap();
  const firebaseMeta = readFirebaseConfigMeta();

  const makeResult = (
    ok: boolean,
    status: DataStackProbeResult['status'],
    message: string,
    latencyMs = Date.now() - started,
  ): DataStackProbeResult => ({
    providerId,
    ok,
    status,
    message,
    latencyMs,
    checkedAt,
  });

  try {
    if (providerId === 'firestore') {
      const dbId = readSecretValue('FIRESTORE_DATABASE_ID', fileMap) || firebaseMeta.firestoreDatabaseId || '';
      const projectId = readSecretValue('FIREBASE_PROJECT_ID', fileMap) || firebaseMeta.projectId || '';
      const syncRaw = readSecretValue('FIRESTORE_SYNC_ENABLED', fileMap) || 'true';
      if (!projectId || !dbId) {
        return makeResult(false, 'partial', 'Defina FIREBASE_PROJECT_ID e FIRESTORE_DATABASE_ID.');
      }
      return makeResult(
        true,
        syncRaw === 'false' ? 'configured' : 'online',
        syncRaw === 'false'
          ? `Firebase configurado (${projectId} / ${dbId}), mas sincronização está desativada.`
          : `Firebase pronto (${projectId} / ${dbId}). Faça login Google em /admin para sincronizar documentos.`,
      );
    }

    if (providerId === 'supabase') {
      const url = readSecretValue('SUPABASE_URL', fileMap).replace(/\/+$/, '');
      const anonKey = readSecretValue('SUPABASE_ANON_KEY', fileMap);
      if (!url) {
        return makeResult(false, 'partial', 'Informe SUPABASE_URL antes de testar a conexão.');
      }
      if (!isSafeExternalProbeUrl(url)) {
        return makeResult(false, 'error', 'URL do Supabase bloqueada por política de segurança (SSRF).');
      }
      const ping = await fetchWithTimeout(`${url}/rest/v1/`, {
        method: 'GET',
        headers: anonKey ? { apikey: anonKey, Authorization: `Bearer ${anonKey}` } : {},
      });
      if (ping.status >= 200 && ping.status < 500) {
        return makeResult(
          true,
          ping.ok ? 'online' : 'configured',
          `Endpoint Supabase respondeu HTTP ${ping.status} em ${ping.latencyMs}ms.`,
          ping.latencyMs,
        );
      }
      return makeResult(false, 'offline', `Supabase retornou HTTP ${ping.status}.`, ping.latencyMs);
    }

    if (providerId === 'postgres') {
      const dbUrl = readSecretValue('DATABASE_URL', fileMap);
      const instanceName = readSecretValue('CLOUD_SQL_INSTANCE_CONNECTION_NAME', fileMap);
      if (!dbUrl && !instanceName) {
        return makeResult(false, 'partial', 'Configure DATABASE_URL ou CLOUD_SQL_INSTANCE_CONNECTION_NAME.');
      }
      if (dbUrl) {
        const uriCheck = validateProviderConnectionUri('postgres', dbUrl);
        if (!uriCheck.valid) {
          return makeResult(false, 'error', uriCheck.reason || 'DATABASE_URL inválida.');
        }
      }
      return makeResult(
        true,
        'configured',
        'Credenciais PostgreSQL/Cloud SQL válidas e salvas. Conectividade TCP direta requer driver SQL no runtime de produção.',
      );
    }

    if (providerId === 'storage') {
      const provider = readSecretValue('STORAGE_PROVIDER', fileMap) || 'local';
      if (provider === 'local') {
        const stats = readLocalStorageStats();
        return makeResult(
          true,
          'online',
          `Storage local ativo (${stats.dotDataFiles} arquivos em .data/, ${stats.backupsCount} backup(s) em data/backups/).`,
        );
      }
      const bucket = readSecretValue('STORAGE_BUCKET', fileMap);
      const endpoint = readSecretValue('STORAGE_ENDPOINT', fileMap);
      const publicUrl = readSecretValue('STORAGE_PUBLIC_BASE_URL', fileMap);
      if (!bucket) {
        return makeResult(false, 'partial', `Defina STORAGE_BUCKET para ativar o provedor ${provider}.`);
      }
      const targetUrl = endpoint || publicUrl;
      if (targetUrl) {
        if (!isSafeExternalProbeUrl(targetUrl)) {
          return makeResult(false, 'error', 'Endpoint de Storage bloqueado por política SSRF.');
        }
        try {
          const ping = await fetchWithTimeout(targetUrl, { method: 'HEAD' });
          return makeResult(
            ping.status < 500,
            ping.status < 500 ? 'online' : 'offline',
            `Bucket "${bucket}" (${provider}) acessível — endpoint respondeu HTTP ${ping.status} em ${ping.latencyMs}ms.`,
            ping.latencyMs,
          );
        } catch (err) {
          return makeResult(
            false,
            'offline',
            `Não foi possível alcançar o endpoint do Storage: ${err instanceof Error ? err.message : 'erro de rede'}.`,
          );
        }
      }
      return makeResult(
        true,
        'configured',
        `Bucket "${bucket}" (${provider}) configurado com sucesso.`,
      );
    }

    if (providerId === 'cache') {
      const provider = readSecretValue('CACHE_PROVIDER', fileMap) || 'memory';
      if (provider === 'memory') {
        return makeResult(true, 'online', 'Cache local em memória Node.js ativo e operacional.');
      }
      if (provider === 'upstash') {
        const restUrl = readSecretValue('UPSTASH_REDIS_REST_URL', fileMap).replace(/\/+$/, '');
        const token = readSecretValue('UPSTASH_REDIS_REST_TOKEN', fileMap);
        if (!restUrl || !token) {
          return makeResult(false, 'partial', 'Informe UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN.');
        }
        if (!isSafeExternalProbeUrl(restUrl)) {
          return makeResult(false, 'error', 'URL do Upstash bloqueada por política SSRF.');
        }
        const ping = await fetchWithTimeout(`${restUrl}/ping`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        });
        return makeResult(
          ping.ok,
          ping.ok ? 'online' : 'error',
          ping.ok
            ? `Upstash Redis respondeu PONG (HTTP ${ping.status}) em ${ping.latencyMs}ms.`
            : `Upstash Redis retornou HTTP ${ping.status}. Verifique URL e token.`,
          ping.latencyMs,
        );
      }
      const redisUrl = readSecretValue('REDIS_URL', fileMap);
      const uriCheck = validateProviderConnectionUri('redis', redisUrl);
      if (!uriCheck.valid) {
        return makeResult(false, 'error', uriCheck.reason || 'REDIS_URL inválida.');
      }
      return makeResult(
        true,
        'configured',
        'REDIS_URL válida e salva. Teste TCP direto exige cliente Redis ativo no deploy.',
      );
    }

    if (providerId === 'search') {
      const provider = readSecretValue('SEARCH_PROVIDER', fileMap) || 'local';
      if (provider === 'local') {
        return makeResult(true, 'online', 'Busca local em memória ativa.');
      }
      const host = readSecretValue('SEARCH_HOST', fileMap).replace(/\/+$/, '');
      if (!host) {
        return makeResult(false, 'partial', `Defina SEARCH_HOST para testar ${provider}.`);
      }
      if (!isSafeExternalProbeUrl(host)) {
        return makeResult(false, 'error', 'Host de busca bloqueado por política SSRF.');
      }
      const healthPath = provider === 'meilisearch' || provider === 'typesense' ? '/health' : '/';
      const apiKey = readSecretValue('SEARCH_API_KEY', fileMap);
      const ping = await fetchWithTimeout(`${host}${healthPath}`, {
        method: 'GET',
        headers:
          provider === 'meilisearch' && apiKey
            ? { Authorization: `Bearer ${apiKey}` }
            : provider === 'typesense' && apiKey
              ? { 'X-TYPESENSE-API-KEY': apiKey }
              : {},
      });
      return makeResult(
        ping.status >= 200 && ping.status < 500,
        ping.ok ? 'online' : 'configured',
        `${provider} respondeu HTTP ${ping.status} em ${ping.latencyMs}ms.`,
        ping.latencyMs,
      );
    }

    if (providerId === 'mongodb') {
      const uri = readSecretValue('MONGODB_URI', fileMap);
      const check = validateProviderConnectionUri('mongodb', uri);
      if (!check.valid) {
        return makeResult(false, 'partial', check.reason || 'MONGODB_URI não configurada.');
      }
      return makeResult(
        true,
        'configured',
        'MONGODB_URI validada e salva. Use em conjunto ou como alternativa ao Firestore.',
      );
    }

    if (providerId === 'sqlite_libsql') {
      const engine = readSecretValue('DESKTOP_DB_ENGINE', fileMap) || 'json';
      if (engine === 'json') {
        const stats = readLocalStorageStats();
        return makeResult(
          true,
          'online',
          `Modo JSON local ativo (${stats.dotDataFiles} arquivos em .data/).`,
        );
      }
      if (engine === 'sqlite') {
        const dbPath = readSecretValue('SQLITE_DATABASE_PATH', fileMap) || '.data/zapsaaspro.sqlite';
        if (/(^|[\\/])\.\.([\\/]|$)/.test(dbPath)) {
          return makeResult(false, 'error', 'Caminho SQLite inválido (contém "..").');
        }
        return makeResult(true, 'configured', `Caminho SQLite validado: ${dbPath}`);
      }
      const libsqlUrl = readSecretValue('LIBSQL_URL', fileMap);
      const check = validateProviderConnectionUri('libsql', libsqlUrl);
      if (!check.valid) {
        return makeResult(false, 'partial', check.reason || 'LIBSQL_URL inválida.');
      }
      return makeResult(true, 'configured', 'LIBSQL_URL / Turso validada e pronta para sincronização edge.');
    }

    return makeResult(false, 'error', 'Provedor desconhecido.');
  } catch (err) {
    return makeResult(
      false,
      'offline',
      `Falha ao verificar provedor: ${err instanceof Error ? err.message : 'erro inesperado'}.`,
    );
  }
}
