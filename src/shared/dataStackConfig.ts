import type { EnvVarPublicItem } from './envConfig.js';

export type DataStackProviderId =
  | 'firestore'
  | 'supabase'
  | 'postgres'
  | 'storage'
  | 'cache'
  | 'search'
  | 'mongodb'
  | 'sqlite_libsql';

export type DataStackReadiness = 'ready' | 'partial' | 'local_default' | 'unconfigured';

export interface DataStackProviderMeta {
  id: DataStackProviderId;
  name: string;
  roleLabel: string;
  summary: string;
  bestFor: string;
  keys: string[];
  requiredKeys: string[];
  secretKeys: string[];
  modeKey?: string;
  localModeValue?: string;
}

export interface DataStackPreset {
  id: string;
  name: string;
  description: string;
  badge: string;
  values: Record<string, string>;
}

export interface DataStackProbeResult {
  providerId: DataStackProviderId;
  ok: boolean;
  status: 'online' | 'configured' | 'partial' | 'offline' | 'error';
  message: string;
  latencyMs: number;
  checkedAt: string;
}

export const DATA_STACK_ROUTING_KEYS = [
  'PRIMARY_DATA_BACKEND',
  'ANALYTICS_DB_BACKEND',
  'STORAGE_PROVIDER',
  'CACHE_PROVIDER',
  'SEARCH_PROVIDER',
  'DESKTOP_DB_ENGINE',
] as const;

export const DATA_STACK_PROVIDERS: DataStackProviderMeta[] = [
  {
    id: 'firestore',
    name: 'Firebase Firestore',
    roleLabel: 'Tempo real & Painel Super Admin',
    summary: 'Banco NoSQL já conectado ao login Google para sincronizar snapshots, regras e automações.',
    bestFor: 'Sincronização em tempo real do painel e configurações rápidas.',
    keys: ['FIREBASE_PROJECT_ID', 'FIRESTORE_DATABASE_ID', 'FIRESTORE_SYNC_ENABLED'],
    requiredKeys: ['FIRESTORE_DATABASE_ID'],
    secretKeys: [],
  },
  {
    id: 'supabase',
    name: 'Supabase (PostgreSQL + RLS)',
    roleLabel: 'SQL Multi-Tenant & Storage',
    summary: 'Alternativa completa com SQL, Row-Level Security por tenant e kits pré-configurados para instaladores.',
    bestFor: 'Consolidar tenants, cobranças, auth e RLS em um só lugar.',
    keys: ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
    requiredKeys: ['SUPABASE_URL', 'SUPABASE_ANON_KEY'],
    secretKeys: ['SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
  },
  {
    id: 'postgres',
    name: 'Cloud SQL / PostgreSQL / Neon',
    roleLabel: 'Relacional & Relatórios',
    summary: 'Banco relacional para conciliação financeira, joins complexos, faturas e comissões em escala.',
    bestFor: 'Operações financeiras, auditoria SQL e crescimento multi-tenant.',
    keys: ['DATABASE_URL', 'CLOUD_SQL_INSTANCE_CONNECTION_NAME', 'DB_POOL_MAX', 'DB_SSL_MODE'],
    requiredKeys: ['DATABASE_URL'],
    secretKeys: ['DATABASE_URL'],
  },
  {
    id: 'storage',
    name: 'Storage de Objetos (GCS / R2 / S3)',
    roleLabel: 'Mídias, APKs & Backups',
    summary: 'Armazena áudios, imagens, PDFs, instaladores e snapshots fora dos documentos do banco.',
    bestFor: 'Arquivos binários grandes com CDN e custo baixo.',
    keys: [
      'STORAGE_PROVIDER',
      'STORAGE_BUCKET',
      'STORAGE_ENDPOINT',
      'STORAGE_REGION',
      'STORAGE_ACCESS_KEY_ID',
      'STORAGE_SECRET_ACCESS_KEY',
      'STORAGE_PUBLIC_BASE_URL',
    ],
    requiredKeys: ['STORAGE_BUCKET'],
    secretKeys: ['STORAGE_ACCESS_KEY_ID', 'STORAGE_SECRET_ACCESS_KEY'],
    modeKey: 'STORAGE_PROVIDER',
    localModeValue: 'local',
  },
  {
    id: 'cache',
    name: 'Redis / Upstash',
    roleLabel: 'Cache & Filas',
    summary: 'Acelera consultas, protege rate limit distribuído e coordena filas de disparo/webhooks.',
    bestFor: 'Múltiplas instâncias em nuvem com picos de tráfego.',
    keys: [
      'CACHE_PROVIDER',
      'REDIS_URL',
      'UPSTASH_REDIS_REST_URL',
      'UPSTASH_REDIS_REST_TOKEN',
      'CACHE_TTL_SECONDS',
    ],
    requiredKeys: ['REDIS_URL', 'UPSTASH_REDIS_REST_URL'],
    secretKeys: ['REDIS_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    modeKey: 'CACHE_PROVIDER',
    localModeValue: 'memory',
  },
  {
    id: 'search',
    name: 'Meilisearch / Typesense / Algolia',
    roleLabel: 'Busca Dedicada',
    summary: 'Pesquisa instantânea com tolerância a erros de digitação em catálogos, leads e conversas.',
    bestFor: 'Bases grandes de produtos e históricos extensos.',
    keys: ['SEARCH_PROVIDER', 'SEARCH_HOST', 'SEARCH_API_KEY', 'SEARCH_INDEX_PREFIX'],
    requiredKeys: ['SEARCH_HOST', 'SEARCH_API_KEY'],
    secretKeys: ['SEARCH_API_KEY'],
    modeKey: 'SEARCH_PROVIDER',
    localModeValue: 'local',
  },
  {
    id: 'mongodb',
    name: 'MongoDB Atlas',
    roleLabel: 'NoSQL Alternativo',
    summary: 'Banco documental flexível para substituir ou complementar o Firestore com consultas agregadas.',
    bestFor: 'Equipes que preferem documentos JSON gerenciados.',
    keys: ['MONGODB_URI', 'MONGODB_DB_NAME'],
    requiredKeys: ['MONGODB_URI'],
    secretKeys: ['MONGODB_URI'],
  },
  {
    id: 'sqlite_libsql',
    name: 'SQLite / LibSQL (Turso)',
    roleLabel: 'Modo Desktop & Local',
    summary: 'Banco leve em arquivo único ou sincronizado na borda para os instaladores Windows/Linux.',
    bestFor: 'Execução local offline-first com backup simples.',
    keys: ['DESKTOP_DB_ENGINE', 'SQLITE_DATABASE_PATH', 'LIBSQL_URL', 'LIBSQL_AUTH_TOKEN'],
    requiredKeys: ['LIBSQL_URL', 'LIBSQL_AUTH_TOKEN'],
    secretKeys: ['LIBSQL_AUTH_TOKEN'],
    modeKey: 'DESKTOP_DB_ENGINE',
    localModeValue: 'json',
  },
];

export const DATA_STACK_PRESETS: DataStackPreset[] = [
  {
    id: 'hybrid_recommended',
    name: 'Híbrido Recomendado',
    description: 'Mantém Firestore para o painel, ativa PostgreSQL/Supabase para relatórios e libera R2/Redis sob demanda.',
    badge: 'Recomendado',
    values: {
      PRIMARY_DATA_BACKEND: 'hybrid',
      ANALYTICS_DB_BACKEND: 'postgres',
      FIRESTORE_SYNC_ENABLED: 'true',
      STORAGE_PROVIDER: 'r2',
      CACHE_PROVIDER: 'upstash',
      SEARCH_PROVIDER: 'local',
      DESKTOP_DB_ENGINE: 'sqlite',
    },
  },
  {
    id: 'supabase_all_in_one',
    name: 'Tudo no Supabase',
    description: 'Consolida banco relacional, analytics e storage no Supabase com RLS multi-tenant.',
    badge: 'Unificado',
    values: {
      PRIMARY_DATA_BACKEND: 'supabase',
      ANALYTICS_DB_BACKEND: 'supabase',
      FIRESTORE_SYNC_ENABLED: 'false',
      STORAGE_PROVIDER: 'supabase',
      CACHE_PROVIDER: 'memory',
      SEARCH_PROVIDER: 'local',
      DESKTOP_DB_ENGINE: 'sqlite',
    },
  },
  {
    id: 'cloudsql_firebase',
    name: 'Cloud SQL + Firebase Auth',
    description: 'Mantém login Google e Firestore no painel, levando faturamento e analytics para Cloud SQL PostgreSQL.',
    badge: 'GCP',
    values: {
      PRIMARY_DATA_BACKEND: 'hybrid',
      ANALYTICS_DB_BACKEND: 'postgres',
      FIRESTORE_SYNC_ENABLED: 'true',
      STORAGE_PROVIDER: 'gcs',
      CACHE_PROVIDER: 'redis',
      SEARCH_PROVIDER: 'typesense',
      DESKTOP_DB_ENGINE: 'sqlite',
    },
  },
  {
    id: 'lean_local',
    name: 'Enxuto / Local',
    description: 'Custo zero de infraestrutura externa: arquivos em .data/, cache em memória e busca local.',
    badge: 'Econômico',
    values: {
      PRIMARY_DATA_BACKEND: 'local_json',
      ANALYTICS_DB_BACKEND: 'local_json',
      FIRESTORE_SYNC_ENABLED: 'true',
      STORAGE_PROVIDER: 'local',
      CACHE_PROVIDER: 'memory',
      SEARCH_PROVIDER: 'local',
      DESKTOP_DB_ENGINE: 'json',
    },
  },
];

export interface ProviderEvaluation {
  id: DataStackProviderId;
  readiness: DataStackReadiness;
  configuredKeys: number;
  totalKeys: number;
  missingRequired: string[];
  activeMode: string | null;
}

export function isDataStackProviderId(value: string): value is DataStackProviderId {
  return DATA_STACK_PROVIDERS.some((p) => p.id === value);
}

export function evaluateDataStackProviderStatus(
  provider: DataStackProviderMeta,
  itemMap: Record<string, EnvVarPublicItem | undefined>,
  fallbackConfiguredKeys: Set<string> = new Set(),
): ProviderEvaluation {
  const isKeyConfigured = (key: string): boolean => {
    const item = itemMap[key];
    if (item) {
      if (item.configured) return true;
      if (item.source === 'default' && Boolean(item.value) && key === 'FIRESTORE_DATABASE_ID') {
        return true;
      }
    }
    return fallbackConfiguredKeys.has(key);
  };

  const activeMode = provider.modeKey
    ? itemMap[provider.modeKey]?.value || itemMap[provider.modeKey]?.defaultValue || null
    : null;

  const configuredKeys = provider.keys.filter((k) => isKeyConfigured(k)).length;

  // Determine effective required keys based on active mode
  let effectiveRequired = provider.requiredKeys;
  if (provider.id === 'cache') {
    if (activeMode === 'upstash') {
      effectiveRequired = ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'];
    } else if (activeMode === 'redis') {
      effectiveRequired = ['REDIS_URL'];
    } else {
      return {
        id: provider.id,
        readiness: 'local_default',
        configuredKeys,
        totalKeys: provider.keys.length,
        missingRequired: [],
        activeMode,
      };
    }
  } else if (provider.id === 'storage') {
    if (activeMode === 'local' || !activeMode) {
      return {
        id: provider.id,
        readiness: 'local_default',
        configuredKeys,
        totalKeys: provider.keys.length,
        missingRequired: [],
        activeMode,
      };
    }
    if (activeMode === 'r2') {
      effectiveRequired = ['STORAGE_BUCKET', 'STORAGE_ENDPOINT', 'STORAGE_ACCESS_KEY_ID', 'STORAGE_SECRET_ACCESS_KEY'];
    } else if (activeMode === 's3') {
      effectiveRequired = ['STORAGE_BUCKET', 'STORAGE_ACCESS_KEY_ID', 'STORAGE_SECRET_ACCESS_KEY'];
    } else if (activeMode === 'gcs') {
      effectiveRequired = ['STORAGE_BUCKET'];
    } else if (activeMode === 'supabase') {
      effectiveRequired = ['STORAGE_BUCKET'];
    }
  } else if (provider.id === 'search') {
    if (activeMode === 'local' || !activeMode) {
      return {
        id: provider.id,
        readiness: 'local_default',
        configuredKeys,
        totalKeys: provider.keys.length,
        missingRequired: [],
        activeMode,
      };
    }
  } else if (provider.id === 'sqlite_libsql') {
    if (activeMode === 'json' || !activeMode) {
      return {
        id: provider.id,
        readiness: 'local_default',
        configuredKeys,
        totalKeys: provider.keys.length,
        missingRequired: [],
        activeMode,
      };
    }
    if (activeMode === 'sqlite') {
      const hasPath = Boolean(
        itemMap.SQLITE_DATABASE_PATH?.value || itemMap.SQLITE_DATABASE_PATH?.defaultValue,
      );
      return {
        id: provider.id,
        readiness: hasPath ? 'ready' : 'partial',
        configuredKeys,
        totalKeys: provider.keys.length,
        missingRequired: hasPath ? [] : ['SQLITE_DATABASE_PATH'],
        activeMode,
      };
    }
  }

  const missingRequired = effectiveRequired.filter((k) => !isKeyConfigured(k));

  let readiness: DataStackReadiness = 'unconfigured';
  if (missingRequired.length === 0 && effectiveRequired.length > 0) {
    readiness = 'ready';
  } else if (configuredKeys > 0) {
    readiness = 'partial';
  }

  return {
    id: provider.id,
    readiness,
    configuredKeys,
    totalKeys: provider.keys.length,
    missingRequired,
    activeMode,
  };
}

export function isSafeExternalProbeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function validateProviderConnectionUri(
  schemeType: 'postgres' | 'redis' | 'mongodb' | 'libsql',
  rawUri: string,
): { valid: boolean; reason?: string } {
  const trimmed = rawUri.trim();
  if (!trimmed) return { valid: false, reason: 'URI não informada.' };
  const rules: Record<typeof schemeType, { regex: RegExp; hint: string }> = {
    postgres: {
      regex: /^postgres(ql)?:\/\/.+/i,
      hint: 'Use postgresql://usuario:senha@host:5432/banco.',
    },
    redis: {
      regex: /^rediss?:\/\/.+/i,
      hint: 'Use redis:// ou rediss://usuario:senha@host:6379.',
    },
    mongodb: {
      regex: /^mongodb(\+srv)?:\/\/.+/i,
      hint: 'Use mongodb+srv://usuario:senha@cluster.mongodb.net.',
    },
    libsql: {
      regex: /^(libsql|https?):\/\/.+/i,
      hint: 'Use libsql://seu-banco.turso.io ou https://...',
    },
  };
  const rule = rules[schemeType];
  if (!rule.regex.test(trimmed)) {
    return { valid: false, reason: rule.hint };
  }
  return { valid: true };
}
