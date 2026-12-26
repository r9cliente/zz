export type ScaleTierId = '1k' | '10k' | '100k' | '1m';

export type ScaleBlueprintKind =
  | 'cloudrun'
  | 'kubernetes'
  | 'docker_compose'
  | 'nginx'
  | 'dockerfile';

export interface ScaleTierSpec {
  id: ScaleTierId;
  label: string;
  concurrentUsers: string;
  monthlyActiveUsers: string;
  estRequestsPerSec: string;
  targetP95LatencyMs: number;
  appReplicas: string;
  computePerNode: string;
  databasePlan: string;
  poolerPlan: string;
  cachePlan: string;
  storageCdnPlan: string;
  searchPlan: string;
  workersPlan: string;
  recommendedEnv: Record<string, string>;
  keyActions: string[];
}

export interface ScaleChecklistItem {
  id: string;
  title: string;
  category: 'runtime' | 'database' | 'cache' | 'storage' | 'security';
  status: 'ready' | 'attention' | 'required_for_scale';
  detail: string;
  actionTab?: 'data_stack' | 'env_config';
}

export const SCALE_TIER_LIST: ScaleTierSpec[] = [
  {
    id: '1k',
    label: '1K Simultâneos',
    concurrentUsers: '1.000',
    monthlyActiveUsers: '~25.000 MAU',
    estRequestsPerSec: '150–400 req/s',
    targetP95LatencyMs: 120,
    appReplicas: '2 instâncias (HA básica)',
    computePerNode: '2 vCPU · 2–4 GB RAM',
    databasePlan: 'PostgreSQL / Supabase Pro (4 vCPU, 8 GB RAM) + Firestore para painel',
    poolerPlan: 'PgBouncer em modo transaction (pool 40–60)',
    cachePlan: 'Upstash Redis Serverless ou Redis 1 GB',
    storageCdnPlan: 'Cloudflare R2 / S3 / GCS + CDN global',
    searchPlan: 'Índices PostgreSQL GIN / Busca local',
    workersPlan: '1 worker dedicado de filas (concorrência 16)',
    recommendedEnv: {
      SCALE_TARGET_TIER: '1k',
      MAX_CONCURRENT_REQUESTS: '1000',
      ENABLE_HTTP_COMPRESSION: 'true',
      SCALE_PERSIST_DEBOUNCE_MS: '150',
      SCALE_COMPACT_PERSIST: 'true',
      SCALE_MAX_EVENT_LOOP_LAG_MS: '250',
      SCALE_MAX_SSE_CONNECTIONS: '1500',
      HTTP_KEEP_ALIVE_TIMEOUT_MS: '65000',
      HTTP_HEADERS_TIMEOUT_MS: '66000',
      HTTP_REQUEST_TIMEOUT_MS: '30000',
      QUEUE_CONCURRENCY: '16',
      CLUSTER_WORKERS: '2',
      DB_POOL_MAX: '20',
      TRUST_PROXY_HOPS: '1',
    },
    keyActions: [
      'Ativar compressão HTTP Brotli/Gzip e cache imutável em /assets/*.',
      'Usar persistência assíncrona atômica (já ativa) e migrar dados críticos para PostgreSQL/Supabase.',
      'Mover mídias e backups para R2/S3/GCS com CDN.',
      'Ativar ENFORCE_TENANT_AUTH=true em produção.',
    ],
  },
  {
    id: '10k',
    label: '10K Simultâneos',
    concurrentUsers: '10.000',
    monthlyActiveUsers: '~250.000 MAU',
    estRequestsPerSec: '1.500–4.000 req/s',
    targetP95LatencyMs: 100,
    appReplicas: '6–12 pods stateless (autoscaling)',
    computePerNode: '2–4 vCPU · 4 GB RAM',
    databasePlan: 'PostgreSQL HA (8 vCPU, 32 GB RAM) + 1 réplica de leitura',
    poolerPlan: 'PgBouncer dedicado (max_client_conn=2000)',
    cachePlan: 'Redis gerenciado HA (4–8 GB) para rate limit e sessões',
    storageCdnPlan: 'Cloudflare R2 / GCS + CDN multi-PoP + Signed URLs',
    searchPlan: 'Meilisearch / Typesense (2 nós)',
    workersPlan: '4 workers assíncronos (concorrência 32)',
    recommendedEnv: {
      SCALE_TARGET_TIER: '10k',
      MAX_CONCURRENT_REQUESTS: '2000',
      ENABLE_HTTP_COMPRESSION: 'true',
      SCALE_PERSIST_DEBOUNCE_MS: '250',
      SCALE_COMPACT_PERSIST: 'true',
      SCALE_MAX_EVENT_LOOP_LAG_MS: '180',
      SCALE_MAX_SSE_CONNECTIONS: '3000',
      HTTP_KEEP_ALIVE_TIMEOUT_MS: '65000',
      HTTP_HEADERS_TIMEOUT_MS: '66000',
      HTTP_REQUEST_TIMEOUT_MS: '20000',
      QUEUE_CONCURRENCY: '32',
      CLUSTER_WORKERS: '4',
      DB_POOL_MAX: '30',
      TRUST_PROXY_HOPS: '1',
    },
    keyActions: [
      'Tornar todas as réplicas API 100% stateless (zero estado crítico em .data/ local).',
      'Usar Redis compartilhado para rate limit distribuído, locks e pub/sub de SSE.',
      'Separar leituras pesadas de analytics para Read Replica.',
      'Isolar Baileys/WhatsApp e webhooks em workers dedicados.',
    ],
  },
  {
    id: '100k',
    label: '100K Simultâneos',
    concurrentUsers: '100.000',
    monthlyActiveUsers: '~2.000.000 MAU',
    estRequestsPerSec: '15.000–40.000 req/s',
    targetP95LatencyMs: 85,
    appReplicas: '30–80 pods em múltiplas zonas (GKE / Cloud Run)',
    computePerNode: '4 vCPU · 8 GB RAM',
    databasePlan: 'PostgreSQL particionado por tenant_id (16–32 vCPU) + 3 réplicas de leitura',
    poolerPlan: 'PgBouncer em cluster / Cloud SQL Proxy sidecar',
    cachePlan: 'Redis Cluster (3 shards primários + réplicas)',
    storageCdnPlan: 'Multi-CDN + Edge Cache para assets e uploads diretos via Presigned URL',
    searchPlan: 'Typesense / Meilisearch Cluster (3 nós)',
    workersPlan: '20+ workers com filas particionadas (BullMQ / Cloud Tasks / Kafka)',
    recommendedEnv: {
      SCALE_TARGET_TIER: '100k',
      MAX_CONCURRENT_REQUESTS: '3500',
      ENABLE_HTTP_COMPRESSION: 'true',
      SCALE_PERSIST_DEBOUNCE_MS: '500',
      SCALE_COMPACT_PERSIST: 'true',
      SCALE_MAX_EVENT_LOOP_LAG_MS: '120',
      SCALE_MAX_SSE_CONNECTIONS: '5000',
      HTTP_KEEP_ALIVE_TIMEOUT_MS: '65000',
      HTTP_HEADERS_TIMEOUT_MS: '66000',
      HTTP_REQUEST_TIMEOUT_MS: '15000',
      QUEUE_CONCURRENCY: '64',
      CLUSTER_WORKERS: '8',
      DB_POOL_MAX: '40',
      TRUST_PROXY_HOPS: '2',
    },
    keyActions: [
      'Aplicar sharding lógico / particionamento por tenant_id em mensagens, leads e eventos.',
      'Mover uploads direto do navegador para o bucket usando Presigned URLs.',
      'Desacoplar ingestão de webhooks e IA via filas (BullMQ / Pub/Sub / Kafka).',
      'Ativar circuit breakers e observabilidade OpenTelemetry.',
    ],
  },
  {
    id: '1m',
    label: '1M+ Usuários',
    concurrentUsers: '1.000.000+',
    monthlyActiveUsers: '10M+ MAU',
    estRequestsPerSec: '100.000+ req/s',
    targetP95LatencyMs: 75,
    appReplicas: '100–400+ pods multi-região (Active-Active)',
    computePerNode: '4–8 vCPU · 8–16 GB RAM',
    databasePlan: 'PostgreSQL Distributed/Citus ou CockroachDB + sharding regional por tenant',
    poolerPlan: 'PgBouncer/Odyssey regional por célula (cell-based architecture)',
    cachePlan: 'Redis Cluster multi-região + cache L1 em memória (TTL curto)',
    storageCdnPlan: 'Edge Global CDN (Cloudflare Enterprise / Cloud CDN) + buckets regionais',
    searchPlan: 'OpenSearch / Typesense distribuído com shards por região',
    workersPlan: 'Autoscaling de 100+ workers via Kafka / Pub/Sub com DLQ e replay',
    recommendedEnv: {
      SCALE_TARGET_TIER: '1m',
      MAX_CONCURRENT_REQUESTS: '5000',
      ENABLE_HTTP_COMPRESSION: 'true',
      SCALE_PERSIST_DEBOUNCE_MS: '500',
      SCALE_COMPACT_PERSIST: 'true',
      SCALE_MAX_EVENT_LOOP_LAG_MS: '100',
      SCALE_MAX_SSE_CONNECTIONS: '10000',
      HTTP_KEEP_ALIVE_TIMEOUT_MS: '65000',
      HTTP_HEADERS_TIMEOUT_MS: '66000',
      HTTP_REQUEST_TIMEOUT_MS: '12000',
      QUEUE_CONCURRENCY: '128',
      CLUSTER_WORKERS: '16',
      DB_POOL_MAX: '50',
      TRUST_PROXY_HOPS: '2',
    },
    keyActions: [
      'Adotar arquitetura celular (células isoladas de 50k–100k tenants cada) para conter falhas.',
      'Replicação multi-região (ex: sa-east1 + us-east1) com DNS Anycast / Global LB.',
      'Telemetria e logs de alta vazão em ClickHouse / BigQuery fora do banco transacional.',
      'Testes de carga contínuos (k6 / Locust) e caos programado antes de cada janela de crescimento.',
    ],
  },
];

export const SCALE_CONFIG_KEYS = [
  'SCALE_TARGET_TIER',
  'MAX_CONCURRENT_REQUESTS',
  'HTTP_KEEP_ALIVE_TIMEOUT_MS',
  'HTTP_HEADERS_TIMEOUT_MS',
  'HTTP_REQUEST_TIMEOUT_MS',
  'ENABLE_HTTP_COMPRESSION',
  'SCALE_PERSIST_DEBOUNCE_MS',
  'SCALE_COMPACT_PERSIST',
  'SCALE_MAX_EVENT_LOOP_LAG_MS',
  'SCALE_MAX_SSE_CONNECTIONS',
  'TRUST_PROXY_HOPS',
  'CLUSTER_WORKERS',
  'QUEUE_CONCURRENCY',
  'CDN_BASE_URL',
] as const;

export function isScaleTierId(value: string): value is ScaleTierId {
  return SCALE_TIER_LIST.some((t) => t.id === value);
}

export function getScaleTierSpec(id: string | undefined): ScaleTierSpec {
  return SCALE_TIER_LIST.find((t) => t.id === id) ?? SCALE_TIER_LIST[0];
}

export function evaluateScaleReadinessChecklist(input: {
  primaryDataBackend: string;
  cacheProvider: string;
  storageProvider: string;
  searchProvider: string;
  compressionEnabled: boolean;
  compactPersistEnabled: boolean;
  enforceTenantAuth: boolean;
  trustProxyHops: number;
  cdnConfigured: boolean;
  targetTier: ScaleTierId;
}): ScaleChecklistItem[] {
  const needsExternalDb = true;
  const isExternalPrimary = ['supabase', 'postgres', 'mongodb', 'hybrid', 'firestore'].includes(
    input.primaryDataBackend,
  );
  const isHighSqlReady = ['supabase', 'postgres', 'mongodb'].includes(input.primaryDataBackend);

  return [
    {
      id: 'atomic_persist',
      title: 'Persistência assíncrona atômica (zero lock de Event Loop)',
      category: 'runtime',
      status: input.compactPersistEnabled ? 'ready' : 'attention',
      detail: input.compactPersistEnabled
        ? 'Ativa com debounce, serialização compacta e flush automático no SIGTERM.'
        : 'Ative SCALE_COMPACT_PERSIST=true para reduzir CPU e tamanho dos snapshots.',
      actionTab: 'env_config',
    },
    {
      id: 'compression',
      title: 'Compressão HTTP (Brotli / Gzip) e cache imutável',
      category: 'runtime',
      status: input.compressionEnabled ? 'ready' : 'attention',
      detail: input.compressionEnabled
        ? 'Ativa para respostas JSON/CSS/JS >= 1 KB e cache de 1 ano em /assets/*.'
        : 'Ative ENABLE_HTTP_COMPRESSION=true para suportar picos de banda.',
      actionTab: 'env_config',
    },
    {
      id: 'proxy_hops',
      title: 'Trust Proxy configurado para Load Balancer',
      category: 'runtime',
      status: input.trustProxyHops >= 1 ? 'ready' : 'attention',
      detail:
        input.trustProxyHops >= 1
          ? `TRUST_PROXY_HOPS=${input.trustProxyHops} garante IP real do cliente no rate limit.`
          : 'Defina TRUST_PROXY_HOPS=1 (ou 2 com CDN) atrás de Cloud Run / Nginx / Cloudflare.',
      actionTab: 'env_config',
    },
    {
      id: 'tenant_auth',
      title: 'Isolamento estrito multi-tenant (ENFORCE_TENANT_AUTH)',
      category: 'security',
      status: input.enforceTenantAuth ? 'ready' : 'required_for_scale',
      detail: input.enforceTenantAuth
        ? 'Cada alteração em /api/tenants/:id/* valida Super Admin ou e-mail Google verificado.'
        : 'Recomendado ativar ENFORCE_TENANT_AUTH=true antes de abrir tráfego público massivo.',
      actionTab: 'env_config',
    },
    {
      id: 'primary_db',
      title: 'Banco externo para múltiplas instâncias stateless',
      category: 'database',
      status:
        needsExternalDb && isHighSqlReady
          ? 'ready'
          : isExternalPrimary
            ? 'attention'
            : 'required_for_scale',
      detail: isHighSqlReady
        ? `Motor principal "${input.primaryDataBackend}" pronto para escalar horizontalmente com réplicas.`
        : `Atualmente em "${input.primaryDataBackend || 'local_json'}". Para 1K–1M+ simultâneos, migre o transacional para PostgreSQL/Supabase/MongoDB.`,
      actionTab: 'data_stack',
    },
    {
      id: 'redis_cache',
      title: 'Cache & rate limit distribuído (Redis / Upstash)',
      category: 'cache',
      status:
        input.cacheProvider === 'redis' || input.cacheProvider === 'upstash'
          ? 'ready'
          : input.targetTier === '1k'
            ? 'attention'
            : 'required_for_scale',
      detail:
        input.cacheProvider === 'redis' || input.cacheProvider === 'upstash'
          ? `Provedor distribuído "${input.cacheProvider}" selecionado.`
          : 'Memória local funciona em 1 instância; acima de 1 réplica ative Redis/Upstash.',
      actionTab: 'data_stack',
    },
    {
      id: 'object_storage',
      title: 'Storage de objetos + CDN para mídia/backups',
      category: 'storage',
      status:
        input.storageProvider !== 'local' && input.cdnConfigured
          ? 'ready'
          : input.storageProvider !== 'local'
            ? 'attention'
            : 'required_for_scale',
      detail:
        input.storageProvider !== 'local'
          ? `Bucket "${input.storageProvider}" configurado${input.cdnConfigured ? ' com CDN.' : ' (adicione CDN_BASE_URL).'}`
          : 'Arquivos locais não compartilham estado entre réplicas. Configure R2, S3, GCS ou Supabase Storage.',
      actionTab: 'data_stack',
    },
    {
      id: 'search_engine',
      title: 'Motor de busca dedicado (10K → 1M+)',
      category: 'database',
      status:
        input.searchProvider !== 'local'
          ? 'ready'
          : input.targetTier === '1k'
            ? 'attention'
            : 'required_for_scale',
      detail:
        input.searchProvider !== 'local'
          ? `Busca externa "${input.searchProvider}" selecionada.`
          : 'Busca local atende bem até ~1K simultâneos; para 10K+ ative Meilisearch ou Typesense.',
      actionTab: 'data_stack',
    },
  ];
}

export function buildScaleBlueprint(
  kind: ScaleBlueprintKind,
  tierId: ScaleTierId,
): { filename: string; language: string; content: string } {
  const tier = getScaleTierSpec(tierId);
  const minReplicas = tierId === '1k' ? 2 : tierId === '10k' ? 6 : tierId === '100k' ? 30 : 100;
  const maxReplicas = tierId === '1k' ? 10 : tierId === '10k' ? 30 : tierId === '100k' ? 120 : 400;
  const concurrency = tierId === '1k' ? 100 : tierId === '10k' ? 150 : 200;

  if (kind === 'dockerfile') {
    return {
      filename: 'Dockerfile',
      language: 'dockerfile',
      content: `# ZapSaaSPro — Produção Escalável (${tier.label})
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --legacy-peer-deps
COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
COPY --from=builder /app/package*.json ./
RUN npm ci --omit=dev --legacy-peer-deps
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
RUN mkdir -p /app/data /app/.data && chown -R appuser:appgroup /app
USER appuser
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=15s --retries=3 \\
  CMD wget -qO- http://127.0.0.1:3000/api/ready || exit 1
CMD ["node", "dist/index.js"]
`,
    };
  }

  if (kind === 'cloudrun') {
    return {
      filename: `cloudrun-${tier.id}.yaml`,
      language: 'yaml',
      content: `# Google Cloud Run v2 — Perfil ${tier.label} (${tier.monthlyActiveUsers})
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: zapsaaspro-api
spec:
  template:
    metadata:
      annotations:
        autoscaling.knative.dev/minScale: "${minReplicas}"
        autoscaling.knative.dev/maxScale: "${maxReplicas}"
        run.googleapis.com/cpu-throttling: "false"
        run.googleapis.com/startup-cpu-boost: "true"
    spec:
      containerConcurrency: ${concurrency}
      timeoutSeconds: 300
      containers:
        - image: REGION-docker.pkg.dev/PROJECT_ID/zapsaaspro/app:latest
          ports:
            - containerPort: 3000
          resources:
            limits:
              cpu: "2"
              memory: 4Gi
          env:
            - name: NODE_ENV
              value: "production"
            - name: SCALE_TARGET_TIER
              value: "${tier.id}"
            - name: MAX_CONCURRENT_REQUESTS
              value: "${tier.recommendedEnv.MAX_CONCURRENT_REQUESTS}"
            - name: ENABLE_HTTP_COMPRESSION
              value: "true"
            - name: TRUST_PROXY_HOPS
              value: "1"
            - name: ENFORCE_TENANT_AUTH
              value: "true"
          startupProbe:
            httpGet:
              path: /api/health
              port: 3000
            failureThreshold: 10
            periodSeconds: 3
          livenessProbe:
            httpGet:
              path: /api/health
              port: 3000
            periodSeconds: 15
`,
    };
  }

  if (kind === 'kubernetes') {
    return {
      filename: `k8s-hpa-${tier.id}.yaml`,
      language: 'yaml',
      content: `# Kubernetes Deployment + Service + HPA (${tier.label})
apiVersion: apps/v1
kind: Deployment
metadata:
  name: zapsaaspro-api
spec:
  replicas: ${minReplicas}
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 25%
  selector:
    matchLabels:
      app: zapsaaspro-api
  template:
    metadata:
      labels:
        app: zapsaaspro-api
    spec:
      terminationGracePeriodSeconds: 35
      containers:
        - name: api
          image: ghcr.io/ORG/zapsaaspro:latest
          ports:
            - containerPort: 3000
          envFrom:
            - secretRef:
                name: zapsaaspro-env
          readinessProbe:
            httpGet:
              path: /api/ready
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 5
          livenessProbe:
            httpGet:
              path: /api/health
              port: 3000
            initialDelaySeconds: 15
            periodSeconds: 15
          resources:
            requests:
              cpu: "1"
              memory: 2Gi
            limits:
              cpu: "4"
              memory: 4Gi
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: zapsaaspro-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: zapsaaspro-api
  minReplicas: ${minReplicas}
  maxReplicas: ${maxReplicas}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 65
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 75
`,
    };
  }

  if (kind === 'docker_compose') {
    return {
      filename: `docker-compose.scale-${tier.id}.yml`,
      language: 'yaml',
      content: `# Docker Compose — Stack Completa (${tier.label})
services:
  nginx:
    image: nginx:1.27-alpine
    ports:
      - "80:80"
    volumes:
      - ./nginx-lb.conf:/etc/nginx/conf.d/default.conf:ro
    depends_on:
      - app

  app:
    build: .
    deploy:
      replicas: ${Math.min(minReplicas, 6)}
    env_file:
      - .env
    environment:
      SCALE_TARGET_TIER: "${tier.id}"
      ENABLE_HTTP_COMPRESSION: "true"
      DB_POOL_MAX: "${tier.recommendedEnv.DB_POOL_MAX}"
    depends_on:
      - pgbouncer
      - redis
    restart: unless-stopped

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: zapsaaspro
      POSTGRES_USER: app
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:-CHANGE_ME}
    volumes:
      - pgdata:/var/lib/postgresql/data
    restart: unless-stopped

  pgbouncer:
    image: edoburu/pgbouncer:latest
    environment:
      DB_HOST: postgres
      POOL_MODE: transaction
      MAX_CLIENT_CONN: "2000"
      DEFAULT_POOL_SIZE: "40"
    depends_on:
      - postgres
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes", "--maxmemory-policy", "allkeys-lru"]
    restart: unless-stopped

  meilisearch:
    image: getmeili/meilisearch:v1.11
    environment:
      MEILI_MASTER_KEY: \${SEARCH_API_KEY:-CHANGE_ME}
    restart: unless-stopped

volumes:
  pgdata:
`,
    };
  }

  return {
    filename: 'nginx-lb.conf',
    language: 'nginx',
    content: `# Nginx Load Balancer — Keep-Alive, SSE & Alta Concorrência (${tier.label})
upstream zapsaaspro_backend {
    least_conn;
    server app:3000 max_fails=3 fail_timeout=10s;
    keepalive 256;
}

limit_req_zone $binary_remote_addr zone=api_limit:20m rate=100r/s;

server {
    listen 80;
    server_tokens off;
    client_max_body_size 25m;

    location /assets/ {
        proxy_pass http://zapsaaspro_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location ~* /stream$ {
        proxy_pass http://zapsaaspro_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 3600s;
    }

    location / {
        limit_req zone=api_limit burst=200 nodelay;
        proxy_pass http://zapsaaspro_backend;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Connection "";
        proxy_connect_timeout 5s;
        proxy_read_timeout 30s;
    }
}
`,
  };
}
