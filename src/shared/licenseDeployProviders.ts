import {
  buildLicenseNodeScript,
  DEFAULT_LICENSE_TUNNEL_PORT,
  validateLicenseNodePort,
  validateSafeHttpsUrl,
  validateTunnelName,
  validateTunnelSubdomain,
  type LicenseNodeScriptTarget,
  type LicenseTunnelConfig,
} from './licenseTunnel.js';

export type LicenseDeployProviderId =
  | 'company_machine'
  | 'cloudflare_workers'
  | 'vercel'
  | 'netlify'
  | 'fly_io'
  | 'cloud_run'
  | 'oracle_cloud'
  | 'aws_lambda'
  | 'instabox';

export type ExtendedLicenseScriptTarget =
  | LicenseNodeScriptTarget
  | 'cf_worker_wrangler'
  | 'cf_worker_ts'
  | 'vercel_json'
  | 'vercel_api_ts'
  | 'netlify_toml'
  | 'netlify_fn_ts'
  | 'fly_toml'
  | 'cloud_run_dockerfile'
  | 'cloud_run_deploy_sh'
  | 'oracle_oci_sh'
  | 'aws_sam_yaml'
  | 'aws_lambda_mjs';

export interface ProviderFileSpec {
  target: ExtendedLicenseScriptTarget;
  label: string;
}

export interface LicenseDeployProviderSpec {
  id: LicenseDeployProviderId;
  name: string;
  shortBadge: string;
  category: 'serverless' | 'auto_stop' | 'vm_tunnel';
  costSummary: string;
  needsCloudflareTunnel: boolean;
  description: string;
  quickSteps: string[];
  files: ProviderFileSpec[];
}

export const ALL_LICENSE_DEPLOY_PROVIDER_IDS: LicenseDeployProviderId[] = [
  'company_machine',
  'cloudflare_workers',
  'vercel',
  'netlify',
  'fly_io',
  'cloud_run',
  'oracle_cloud',
  'aws_lambda',
  'instabox',
];

export const ALL_EXTENDED_SCRIPT_TARGETS: ExtendedLicenseScriptTarget[] = [
  'windows_ps1',
  'linux_sh',
  'docker_compose',
  'cloudflared_yml',
  'cf_worker_wrangler',
  'cf_worker_ts',
  'vercel_json',
  'vercel_api_ts',
  'netlify_toml',
  'netlify_fn_ts',
  'fly_toml',
  'cloud_run_dockerfile',
  'cloud_run_deploy_sh',
  'oracle_oci_sh',
  'aws_sam_yaml',
  'aws_lambda_mjs',
];

export function isValidDeployProviderId(raw: unknown): raw is LicenseDeployProviderId {
  return (
    typeof raw === 'string' &&
    ALL_LICENSE_DEPLOY_PROVIDER_IDS.includes(raw as LicenseDeployProviderId)
  );
}

export function isValidExtendedScriptTarget(raw: unknown): raw is ExtendedLicenseScriptTarget {
  return (
    typeof raw === 'string' &&
    ALL_EXTENDED_SCRIPT_TARGETS.includes(raw as ExtendedLicenseScriptTarget)
  );
}

export const LICENSE_DEPLOY_PROVIDERS: LicenseDeployProviderSpec[] = [
  {
    id: 'company_machine',
    name: 'Máquina da Empresa',
    shortBadge: 'Cloudflare Tunnel',
    category: 'vm_tunnel',
    costSummary: 'Custo zero (usa PC ou servidor local)',
    needsCloudflareTunnel: true,
    description:
      'Inicie em qualquer Windows, Linux, Mac ou Docker disponível na empresa com túnel Cloudflare no subdomínio.',
    quickSteps: [
      'Exporte CLOUDFLARE_TUNNEL_TOKEN na máquina escolhida.',
      'Baixe o script do sistema operacional (Windows .ps1, Linux .sh ou Docker Compose).',
      'Execute na pasta do projeto: o nó sobe em LICENSE_ONLY_MODE=true expondo só licenças.',
    ],
    files: [
      { target: 'windows_ps1', label: 'Windows (.ps1)' },
      { target: 'linux_sh', label: 'Linux / macOS (.sh)' },
      { target: 'docker_compose', label: 'Docker Compose' },
      { target: 'cloudflared_yml', label: 'Cloudflare config.yml' },
    ],
  },
  {
    id: 'cloudflare_workers',
    name: 'Cloudflare Workers',
    shortBadge: '100k/dia grátis',
    category: 'serverless',
    costSummary: 'Grátis até 100 mil validações/dia · sem servidor',
    needsCloudflareTunnel: false,
    description:
      'Roda nativamente na borda da Cloudflare direto no seu subdomínio configurado, sem precisar manter máquina ligada.',
    quickSteps: [
      'Salve wrangler.toml e worker-licenses.ts em uma pasta vazia e execute: npx wrangler secret put LICENSE_UPSTREAM_URL',
      'Se exigir token, execute: npx wrangler secret put LICENSE_NODE_TOKEN',
      'Publique com: npx wrangler deploy (a Cloudflare configura o SSL no subdomínio automaticamente).',
    ],
    files: [
      { target: 'cf_worker_wrangler', label: 'wrangler.toml' },
      { target: 'cf_worker_ts', label: 'worker-licenses.ts' },
    ],
  },
  {
    id: 'vercel',
    name: 'Vercel Serverless',
    shortBadge: 'Scale-to-zero',
    category: 'serverless',
    costSummary: 'Plano Hobby grátis · executa só por requisição',
    needsCloudflareTunnel: false,
    description:
      'Função serverless que só consome execução nos milissegundos da validação de licença, com HTTPS automático no subdomínio.',
    quickSteps: [
      'Adicione vercel.json e api/licenses/validate.ts ao projeto (ou pasta dedicada).',
      'Configure LICENSE_UPSTREAM_URL (e LICENSE_NODE_TOKEN opcional) em Project Settings → Environment Variables.',
      'Rode npx vercel --prod e associe o subdomínio na aba Domains da Vercel.',
    ],
    files: [
      { target: 'vercel_json', label: 'vercel.json' },
      { target: 'vercel_api_ts', label: 'api/licenses/validate.ts' },
    ],
  },
  {
    id: 'netlify',
    name: 'Netlify Functions',
    shortBadge: 'Scale-to-zero',
    category: 'serverless',
    costSummary: '125k invocações/mês grátis · HTTPS nativo',
    needsCloudflareTunnel: false,
    description:
      'Roteia apenas /api/licenses/validate e /api/license-node/health via Netlify Functions e retorna 403 no restante.',
    quickSteps: [
      'Coloque netlify.toml e netlify/functions/validate-license.ts na pasta de deploy.',
      'Cadastre LICENSE_UPSTREAM_URL (e LICENSE_NODE_TOKEN se ativo) em Site configuration → Environment variables.',
      'Publique com npx netlify deploy --prod e aponte o CNAME do subdomínio no DNS.',
    ],
    files: [
      { target: 'netlify_toml', label: 'netlify.toml' },
      { target: 'netlify_fn_ts', label: 'validate-license.ts' },
    ],
  },
  {
    id: 'fly_io',
    name: 'Fly.io (Auto-Stop)',
    shortBadge: 'Desliga sozinho',
    category: 'auto_stop',
    costSummary: 'min_machines_running = 0 (acorda só ao validar)',
    needsCloudflareTunnel: false,
    description:
      'Executa o próprio servidor Express em LICENSE_ONLY_MODE=true, desliga a máquina automaticamente ao ficar ociosa e religa em ~1s na próxima requisição.',
    quickSteps: [
      'Salve o fly.toml na raiz do projeto e crie o app: fly launch --no-deploy',
      'Defina os segredos: fly secrets set LICENSE_NODE_TOKEN="seu_token"',
      'Publique com fly deploy e vincule o subdomínio: fly certs add <subdomínio>.',
    ],
    files: [
      { target: 'fly_toml', label: 'fly.toml' },
      { target: 'cloud_run_dockerfile', label: 'Dockerfile.license-node' },
    ],
  },
  {
    id: 'cloud_run',
    name: 'Google Cloud Run',
    shortBadge: 'Scale-to-zero',
    category: 'auto_stop',
    costSummary: '2 milhões req/mês grátis · nativo com Firebase',
    needsCloudflareTunnel: false,
    description:
      'Sobe o container do projeto em LICENSE_ONLY_MODE=true na região São Paulo (southamerica-east1) e escala para 0 instâncias quando ocioso.',
    quickSteps: [
      'Salve Dockerfile.license-node e deploy-cloud-run.sh na raiz do projeto.',
      'Autentique no Google Cloud (gcloud auth login) e defina GCP_PROJECT_ID.',
      'Execute bash deploy-cloud-run.sh para publicar com min-instances=0 e mapear o subdomínio.',
    ],
    files: [
      { target: 'cloud_run_deploy_sh', label: 'deploy-cloud-run.sh' },
      { target: 'cloud_run_dockerfile', label: 'Dockerfile.license-node' },
    ],
  },
  {
    id: 'oracle_cloud',
    name: 'Oracle Cloud (OCI)',
    shortBadge: 'VM Always Free',
    category: 'vm_tunnel',
    costSummary: 'VM Linux Always Free 24/7 + Cloudflare Tunnel',
    needsCloudflareTunnel: true,
    description:
      'Provisiona o nó de licenças como serviço systemd permanente em uma VM gratuita Oracle Cloud (ARM64/AMD64) protegida por Cloudflare Tunnel.',
    quickSteps: [
      'Crie uma instância Ubuntu/Oracle Linux Always Free na OCI (sem abrir portas no firewall público!).',
      'Exporte CLOUDFLARE_TUNNEL_TOKEN na VM e execute setup-oracle-oci-license-node.sh.',
      'Os serviços systemd zap-license-node e zap-license-tunnel sobem isolados em modo exclusivo de licenças.',
    ],
    files: [
      { target: 'oracle_oci_sh', label: 'setup-oracle-oci.sh' },
      { target: 'cloudflared_yml', label: 'Cloudflare config.yml' },
    ],
  },
  {
    id: 'aws_lambda',
    name: 'AWS Lambda (SAM)',
    shortBadge: '1M req/mês grátis',
    category: 'serverless',
    costSummary: 'Paga por milissegundos · sem máquina ligada',
    needsCloudflareTunnel: false,
    description:
      'Stack AWS SAM com Lambda Function URL (Node.js 20) expondo exclusivamente a apuração e saúde de licenças.',
    quickSteps: [
      'Coloque template.yaml e handler-license.mjs em uma pasta dedicada.',
      'Execute sam build && sam deploy --guided informando LicenseUpstreamUrl.',
      'Conecte seu subdomínio via CloudFront ou Cloudflare CNAME apontando para a Function URL.',
    ],
    files: [
      { target: 'aws_sam_yaml', label: 'template.yaml (SAM)' },
      { target: 'aws_lambda_mjs', label: 'handler-license.mjs' },
    ],
  },
  {
    id: 'instabox',
    name: 'Instabox Sob Demanda',
    shortBadge: 'Liga & Desliga API',
    category: 'auto_stop',
    costSummary: 'Desliga automaticamente ao terminar cada validação',
    needsCloudflareTunnel: true,
    description:
      'Usa os endpoints de ligar e desligar a máquina cheff no Instabox via API, garantindo desligamento automático após apurar cada licença.',
    quickSteps: [
      'Configure INSTABOX_API_KEY e INSTABOX_MACHINE_NAME=cheff em Super Admin → Variáveis (.env).',
      'Use os botões Ligar/Desligar e Validar via Instabox nesta mesma tela.',
      'Opcionalmente rode iniciar-licencas-tunnel.sh dentro da máquina Instabox para expor no subdomínio.',
    ],
    files: [
      { target: 'linux_sh', label: 'iniciar-licencas-tunnel.sh' },
      { target: 'cloudflared_yml', label: 'Cloudflare config.yml' },
    ],
  },
];

export function getLicenseDeployProviderSpec(
  id: LicenseDeployProviderId,
): LicenseDeployProviderSpec {
  return (
    LICENSE_DEPLOY_PROVIDERS.find((p) => p.id === id) ?? LICENSE_DEPLOY_PROVIDERS[0]
  );
}

function resolveSafeValues(config: LicenseTunnelConfig) {
  const subCheck = validateTunnelSubdomain(config.subdomain);
  const safeSubdomain = subCheck.valid && subCheck.hostname ? subCheck.hostname : 'licencas.seudominio.com.br';
  const tunnelCheck = validateTunnelName(config.tunnelName);
  const safeTunnelName = tunnelCheck.valid ? tunnelCheck.tunnelName : 'zap-licencas';
  const portCheck = validateLicenseNodePort(config.localPort);
  const safePort = portCheck.valid ? portCheck.port : DEFAULT_LICENSE_TUNNEL_PORT;
  const upstreamCheck = validateSafeHttpsUrl(config.syncSuperAdminUrl, 'URL do Super Admin');
  const safeUpstreamUrl =
    upstreamCheck.valid && upstreamCheck.url
      ? upstreamCheck.url
      : 'https://SEU-SUPER-ADMIN.exemplo.com';
  const safeServiceName = safeTunnelName.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 42) || 'zap-licencas';

  return {
    safeSubdomain,
    safeTunnelName,
    safeServiceName,
    safePort,
    safeUpstreamUrl,
    strictModeStr: config.licenseOnlyMode ? 'true' : 'false',
    requireTokenStr: config.requireNodeToken ? 'true' : 'false',
  };
}

/**
 * Generates safe, zero-secret-embedding deployment files for any supported license provider.
 */
export function buildProviderDeployFile(
  config: LicenseTunnelConfig,
  target: ExtendedLicenseScriptTarget,
): { filename: string; contentType: string; content: string } {
  if (
    target === 'windows_ps1' ||
    target === 'linux_sh' ||
    target === 'docker_compose' ||
    target === 'cloudflared_yml'
  ) {
    return buildLicenseNodeScript(config, target);
  }

  const {
    safeSubdomain,
    safeServiceName,
    safePort,
    safeUpstreamUrl,
    strictModeStr,
    requireTokenStr,
  } = resolveSafeValues(config);

  if (target === 'cf_worker_wrangler') {
    const content = [
      `# Cloudflare Worker — Apuracao Exclusiva de Licencas`,
      `# Subdominio nativo: https://${safeSubdomain} (sem precisar de tunnel nem servidor ligado)`,
      `name = "${safeServiceName}"`,
      `main = "worker-licenses.ts"`,
      `compatibility_date = "2025-01-15"`,
      ``,
      `routes = [`,
      `  { pattern = "${safeSubdomain}", custom_domain = true }`,
      `]`,
      ``,
      `[vars]`,
      `LICENSE_ONLY_MODE = "${strictModeStr}"`,
      `LICENSE_NODE_REQUIRE_TOKEN = "${requireTokenStr}"`,
      `LICENSE_TUNNEL_SUBDOMAIN = "${safeSubdomain}"`,
      ``,
      `# Configure os segredos via CLI (nunca commite valores reais aqui):`,
      `#   npx wrangler secret put LICENSE_UPSTREAM_URL   # ex: ${safeUpstreamUrl}`,
      `#   npx wrangler secret put LICENSE_NODE_TOKEN     # opcional se LICENSE_NODE_REQUIRE_TOKEN=true`,
      ``,
    ].join('\n');

    return {
      filename: 'wrangler.toml',
      contentType: 'text/plain; charset=utf-8',
      content,
    };
  }

  if (target === 'cf_worker_ts') {
    const content = [
      `// Cloudflare Worker — Nó Exclusivo de Apuração de Licenças (${safeSubdomain})`,
      `// Expõe apenas GET /api/license-node/health e POST /api/licenses/validate.`,
      `export interface Env {`,
      `  LICENSE_UPSTREAM_URL: string;`,
      `  LICENSE_NODE_TOKEN?: string;`,
      `  LICENSE_NODE_REQUIRE_TOKEN?: string;`,
      `  LICENSE_TUNNEL_SUBDOMAIN?: string;`,
      `}`,
      ``,
      `function json(data: unknown, status = 200): Response {`,
      `  return new Response(JSON.stringify(data), {`,
      `    status,`,
      `    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },`,
      `  });`,
      `}`,
      ``,
      `function timingSafeEqualStr(a: string, b: string): boolean {`,
      `  if (a.length !== b.length) return false;`,
      `  let diff = 0;`,
      `  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);`,
      `  return diff === 0;`,
      `}`,
      ``,
      `export default {`,
      `  async fetch(request: Request, env: Env): Promise<Response> {`,
      `    const url = new URL(request.url);`,
      `    const path = url.pathname.replace(/\\/+$/, '') || '/';`,
      ``,
      `    if (request.method === 'GET' && (path === '/api/license-node/health' || path === '/healthz')) {`,
      `      return json({`,
      `        ok: true,`,
      `        mode: 'license_only',`,
      `        provider: 'cloudflare_workers',`,
      `        subdomain: env.LICENSE_TUNNEL_SUBDOMAIN || '${safeSubdomain}',`,
      `        timestamp: new Date().toISOString(),`,
      `      });`,
      `    }`,
      ``,
      `    if (request.method !== 'POST' || path !== '/api/licenses/validate') {`,
      `      return json({ error: 'Servidor exclusivo de apuracao de licencas (LICENSE_ONLY_MODE).' }, 403);`,
      `    }`,
      ``,
      `    if (env.LICENSE_NODE_REQUIRE_TOKEN === 'true') {`,
      `      const supplied = (request.headers.get('x-license-node-token') || '').trim();`,
      `      const expected = (env.LICENSE_NODE_TOKEN || '').trim();`,
      `      if (!expected || !supplied || !timingSafeEqualStr(supplied, expected)) {`,
      `        return json({ error: 'Token do no de licencas invalido ou ausente.' }, 401);`,
      `      }`,
      `    }`,
      ``,
      `    const upstreamBase = (env.LICENSE_UPSTREAM_URL || '').trim().replace(/\\/+$/, '');`,
      `    if (!upstreamBase.startsWith('https://')) {`,
      `      return json({ error: 'Configure LICENSE_UPSTREAM_URL via wrangler secret put.' }, 503);`,
      `    }`,
      ``,
      `    const body = await request.text();`,
      `    const upstream = await fetch(\`\${upstreamBase}/api/licenses/validate\`, {`,
      `      method: 'POST',`,
      `      headers: { 'Content-Type': 'application/json' },`,
      `      body,`,
      `    });`,
      `    return new Response(await upstream.text(), {`,
      `      status: upstream.status,`,
      `      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },`,
      `    });`,
      `  },`,
      `};`,
      ``,
    ].join('\n');

    return {
      filename: 'worker-licenses.ts',
      contentType: 'text/typescript; charset=utf-8',
      content,
    };
  }

  if (target === 'vercel_json') {
    const content = JSON.stringify(
      {
        version: 2,
        rewrites: [
          { source: '/api/license-node/health', destination: '/api/licenses/validate?health=1' },
          { source: '/healthz', destination: '/api/licenses/validate?health=1' },
          { source: '/api/licenses/validate', destination: '/api/licenses/validate' },
        ],
        headers: [
          {
            source: '/api/(.*)',
            headers: [
              { key: 'Cache-Control', value: 'no-store' },
              { key: 'X-Content-Type-Options', value: 'nosniff' },
            ],
          },
        ],
      },
      null,
      2,
    );

    return {
      filename: 'vercel.json',
      contentType: 'application/json; charset=utf-8',
      content: `${content}\n`,
    };
  }

  if (target === 'vercel_api_ts') {
    const content = [
      `// Vercel Serverless Function — Apuração Exclusiva de Licenças (${safeSubdomain})`,
      `// Configure LICENSE_UPSTREAM_URL e LICENSE_NODE_TOKEN (opcional) nas variáveis de ambiente da Vercel.`,
      `import crypto from 'node:crypto';`,
      ``,
      `function checkToken(supplied: string, expected: string): boolean {`,
      `  const a = Buffer.from(supplied.trim());`,
      `  const b = Buffer.from(expected.trim());`,
      `  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);`,
      `}`,
      ``,
      `export default async function handler(req: any, res: any) {`,
      `  if (req.method === 'GET' && (req.query?.health === '1' || req.url?.includes('health'))) {`,
      `    return res.status(200).json({`,
      `      ok: true,`,
      `      mode: 'license_only',`,
      `      provider: 'vercel',`,
      `      subdomain: process.env.LICENSE_TUNNEL_SUBDOMAIN || '${safeSubdomain}',`,
      `      timestamp: new Date().toISOString(),`,
      `    });`,
      `  }`,
      ``,
      `  if (req.method !== 'POST') {`,
      `    return res.status(403).json({ error: 'Modo exclusivo de apuracao de licencas (LICENSE_ONLY_MODE).' });`,
      `  }`,
      ``,
      `  if ((process.env.LICENSE_NODE_REQUIRE_TOKEN || '${requireTokenStr}') === 'true') {`,
      `    const supplied = String(req.headers['x-license-node-token'] || '');`,
      `    const expected = String(process.env.LICENSE_NODE_TOKEN || '');`,
      `    if (!checkToken(supplied, expected)) {`,
      `      return res.status(401).json({ error: 'Token do no de licencas invalido ou ausente.' });`,
      `    }`,
      `  }`,
      ``,
      `  const upstreamBase = String(process.env.LICENSE_UPSTREAM_URL || '').trim().replace(/\\/+$/, '');`,
      `  if (!upstreamBase.startsWith('https://')) {`,
      `    return res.status(503).json({ error: 'Defina LICENSE_UPSTREAM_URL nas variaveis da Vercel.' });`,
      `  }`,
      ``,
      `  const upstream = await fetch(\`\${upstreamBase}/api/licenses/validate\`, {`,
      `    method: 'POST',`,
      `    headers: { 'Content-Type': 'application/json' },`,
      `    body: JSON.stringify(req.body ?? {}),`,
      `  });`,
      `  const payload = await upstream.json();`,
      `  return res.status(upstream.status).json(payload);`,
      `}`,
      ``,
    ].join('\n');

    return {
      filename: 'validate.ts',
      contentType: 'text/typescript; charset=utf-8',
      content,
    };
  }

  if (target === 'netlify_toml') {
    const content = [
      `# Netlify — Nó Exclusivo de Apuração de Licenças (${safeSubdomain})`,
      `[functions]`,
      `  directory = "netlify/functions"`,
      `  node_bundler = "esbuild"`,
      ``,
      `[[redirects]]`,
      `  from = "/api/license-node/health"`,
      `  to = "/.netlify/functions/validate-license?health=1"`,
      `  status = 200`,
      ``,
      `[[redirects]]`,
      `  from = "/api/licenses/validate"`,
      `  to = "/.netlify/functions/validate-license"`,
      `  status = 200`,
      ``,
      `[[redirects]]`,
      `  from = "/*"`,
      `  to = "/.netlify/functions/validate-license?blocked=1"`,
      `  status = 403`,
      ``,
    ].join('\n');

    return {
      filename: 'netlify.toml',
      contentType: 'text/plain; charset=utf-8',
      content,
    };
  }

  if (target === 'netlify_fn_ts') {
    const content = [
      `// Netlify Function — Apuração Exclusiva de Licenças (${safeSubdomain})`,
      `import crypto from 'node:crypto';`,
      ``,
      `function checkToken(supplied: string, expected: string): boolean {`,
      `  const a = Buffer.from(supplied.trim());`,
      `  const b = Buffer.from(expected.trim());`,
      `  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);`,
      `}`,
      ``,
      `export const handler = async (event: any) => {`,
      `  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };`,
      ``,
      `  if (event.httpMethod === 'GET' && event.queryStringParameters?.health === '1') {`,
      `    return {`,
      `      statusCode: 200,`,
      `      headers,`,
      `      body: JSON.stringify({`,
      `        ok: true,`,
      `        mode: 'license_only',`,
      `        provider: 'netlify',`,
      `        subdomain: process.env.LICENSE_TUNNEL_SUBDOMAIN || '${safeSubdomain}',`,
      `        timestamp: new Date().toISOString(),`,
      `      }),`,
      `    };`,
      `  }`,
      ``,
      `  if (event.httpMethod !== 'POST' || event.queryStringParameters?.blocked === '1') {`,
      `    return {`,
      `      statusCode: 403,`,
      `      headers,`,
      `      body: JSON.stringify({ error: 'Servidor exclusivo de apuracao de licencas (LICENSE_ONLY_MODE).' }),`,
      `    };`,
      `  }`,
      ``,
      `  if ((process.env.LICENSE_NODE_REQUIRE_TOKEN || '${requireTokenStr}') === 'true') {`,
      `    const supplied = String(event.headers?.['x-license-node-token'] || '');`,
      `    const expected = String(process.env.LICENSE_NODE_TOKEN || '');`,
      `    if (!checkToken(supplied, expected)) {`,
      `      return { statusCode: 401, headers, body: JSON.stringify({ error: 'Token invalido.' }) };`,
      `    }`,
      `  }`,
      ``,
      `  const upstreamBase = String(process.env.LICENSE_UPSTREAM_URL || '').trim().replace(/\\/+$/, '');`,
      `  if (!upstreamBase.startsWith('https://')) {`,
      `    return { statusCode: 503, headers, body: JSON.stringify({ error: 'Configure LICENSE_UPSTREAM_URL no Netlify.' }) };`,
      `  }`,
      ``,
      `  const upstream = await fetch(\`\${upstreamBase}/api/licenses/validate\`, {`,
      `    method: 'POST',`,
      `    headers: { 'Content-Type': 'application/json' },`,
      `    body: event.body || '{}',`,
      `  });`,
      `  return { statusCode: upstream.status, headers, body: await upstream.text() };`,
      `};`,
      ``,
    ].join('\n');

    return {
      filename: 'validate-license.ts',
      contentType: 'text/typescript; charset=utf-8',
      content,
    };
  }

  if (target === 'fly_toml') {
    const content = [
      `# Fly.io — Servidor de Licenças com Auto-Stop & Auto-Start nativo`,
      `# Subdomínio: https://${safeSubdomain}  (Execute: fly certs add ${safeSubdomain})`,
      `app = "${safeServiceName}"`,
      `primary_region = "gru" # Sao Paulo`,
      ``,
      `[build]`,
      `  dockerfile = "Dockerfile.license-node"`,
      ``,
      `[env]`,
      `  NODE_ENV = "production"`,
      `  PORT = "${safePort}"`,
      `  LICENSE_ONLY_MODE = "${strictModeStr}"`,
      `  LICENSE_NODE_REQUIRE_TOKEN = "${requireTokenStr}"`,
      `  LICENSE_TUNNEL_SUBDOMAIN = "${safeSubdomain}"`,
      ``,
      `[http_service]`,
      `  internal_port = ${safePort}`,
      `  force_https = true`,
      `  auto_stop_machines = "stop"`,
      `  auto_start_machines = true`,
      `  min_machines_running = 0`,
      `  processes = ["app"]`,
      ``,
      `  [[http_service.checks]]`,
      `    interval = "30s"`,
      `    timeout = "5s"`,
      `    method = "GET"`,
      `    path = "/api/license-node/health"`,
      ``,
      `[[vm]]`,
      `  memory = "256mb"`,
      `  cpu_kind = "shared"`,
      `  cpus = 1`,
      ``,
    ].join('\n');

    return {
      filename: 'fly.toml',
      contentType: 'text/plain; charset=utf-8',
      content,
    };
  }

  if (target === 'cloud_run_dockerfile') {
    const content = [
      `# Dockerfile — Nó Exclusivo de Apuração de Licenças (Cloud Run / Fly.io / Docker)`,
      `FROM node:20-alpine`,
      `WORKDIR /app`,
      ``,
      `COPY package*.json ./`,
      `RUN npm ci`,
      `COPY . .`,
      `RUN npm run build`,
      ``,
      `ENV NODE_ENV=production`,
      `ENV PORT=${safePort}`,
      `ENV LICENSE_ONLY_MODE=${strictModeStr}`,
      `ENV LICENSE_NODE_REQUIRE_TOKEN=${requireTokenStr}`,
      `ENV LICENSE_TUNNEL_SUBDOMAIN=${safeSubdomain}`,
      ``,
      `EXPOSE ${safePort}`,
      `CMD ["node", "dist/index.js"]`,
      ``,
    ].join('\n');

    return {
      filename: 'Dockerfile.license-node',
      contentType: 'text/plain; charset=utf-8',
      content,
    };
  }

  if (target === 'cloud_run_deploy_sh') {
    const content = [
      `#!/usr/bin/env bash`,
      `# ==============================================================================`,
      `# Google Cloud Run — Nó Exclusivo de Licenças (Scale-to-Zero: min-instances=0)`,
      `# Subdomínio alvo: https://${safeSubdomain}`,
      `# ==============================================================================`,
      `set -euo pipefail`,
      ``,
      `PROJECT_ID="\${GCP_PROJECT_ID:?Defina GCP_PROJECT_ID antes de rodar}"`,
      `REGION="\${GCP_REGION:-southamerica-east1}"`,
      `SERVICE_NAME="${safeServiceName}"`,
      ``,
      `gcloud config set project "$PROJECT_ID"`,
      `gcloud run deploy "$SERVICE_NAME" \\`,
      `  --source . \\`,
      `  --region "$REGION" \\`,
      `  --allow-unauthenticated \\`,
      `  --min-instances 0 \\`,
      `  --max-instances 5 \\`,
      `  --memory 256Mi \\`,
      `  --port "${safePort}" \\`,
      `  --set-env-vars "NODE_ENV=production,LICENSE_ONLY_MODE=${strictModeStr},LICENSE_NODE_REQUIRE_TOKEN=${requireTokenStr},LICENSE_TUNNEL_SUBDOMAIN=${safeSubdomain}"`,
      ``,
      `echo "Para vincular seu subdominio customizado:"`,
      `echo "  gcloud beta run domain-mappings create --service $SERVICE_NAME --domain ${safeSubdomain} --region $REGION"`,
      ``,
    ].join('\n');

    return {
      filename: 'deploy-cloud-run.sh',
      contentType: 'text/x-shellscript; charset=utf-8',
      content,
    };
  }

  if (target === 'oracle_oci_sh') {
    const content = [
      `#!/usr/bin/env bash`,
      `# ==============================================================================`,
      `# Oracle Cloud (OCI Always Free) — Nó Exclusivo de Licenças + Cloudflare Tunnel`,
      `# Instala serviços systemd isolados sem precisar abrir portas no firewall público.`,
      `# Subdomínio: https://${safeSubdomain}`,
      `# ==============================================================================`,
      `set -euo pipefail`,
      ``,
      `APP_DIR="\${APP_DIR:-$(pwd)}"`,
      `if [ -z "\${CLOUDFLARE_TUNNEL_TOKEN:-}" ]; then`,
      `  echo "ERRO: exporte CLOUDFLARE_TUNNEL_TOKEN antes de executar." >&2`,
      `  exit 1`,
      `fi`,
      ``,
      `echo "[1/3] Garantindo cloudflared instalado..."`,
      `if ! command -v cloudflared >/dev/null 2>&1; then`,
      `  ARCH="$(uname -m)"`,
      `  if [ "$ARCH" = "aarch64" ]; then`,
      `    curl -fsSL https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64 -o /usr/local/bin/cloudflared`,
      `  else`,
      `    curl -fsSL https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o /usr/local/bin/cloudflared`,
      `  fi`,
      `  chmod +x /usr/local/bin/cloudflared`,
      `fi`,
      ``,
      `echo "[2/3] Gravando segredos do servico em /etc/zap-license-node.env (chmod 600)..."`,
      `cat <<EOF | sudo tee /etc/zap-license-node.env >/dev/null`,
      `NODE_ENV=production`,
      `PORT=${safePort}`,
      `LICENSE_ONLY_MODE=${strictModeStr}`,
      `LICENSE_NODE_REQUIRE_TOKEN=${requireTokenStr}`,
      `LICENSE_TUNNEL_SUBDOMAIN=${safeSubdomain}`,
      `CLOUDFLARE_TUNNEL_TOKEN=\${CLOUDFLARE_TUNNEL_TOKEN}`,
      `LICENSE_NODE_TOKEN=\${LICENSE_NODE_TOKEN:-}`,
      `EOF`,
      `sudo chmod 600 /etc/zap-license-node.env`,
      ``,
      `echo "[3/3] Criando e iniciando systemd zap-license-node e zap-license-tunnel..."`,
      `cat <<EOF | sudo tee /etc/systemd/system/zap-license-node.service >/dev/null`,
      `[Unit]`,
      `Description=ZapSaaSPro License-Only Node`,
      `After=network-online.target`,
      ``,
      `[Service]`,
      `WorkingDirectory=\${APP_DIR}`,
      `EnvironmentFile=/etc/zap-license-node.env`,
      `ExecStart=/usr/bin/npx tsx src/index.ts`,
      `Restart=always`,
      `RestartSec=5`,
      ``,
      `[Install]`,
      `WantedBy=multi-user.target`,
      `EOF`,
      ``,
      `cat <<EOF | sudo tee /etc/systemd/system/zap-license-tunnel.service >/dev/null`,
      `[Unit]`,
      `Description=Cloudflare Tunnel for License-Only Node (${safeSubdomain})`,
      `After=network-online.target zap-license-node.service`,
      ``,
      `[Service]`,
      `EnvironmentFile=/etc/zap-license-node.env`,
      `ExecStart=/usr/local/bin/cloudflared tunnel --no-autoupdate run --token \${CLOUDFLARE_TUNNEL_TOKEN}`,
      `Restart=always`,
      `RestartSec=5`,
      ``,
      `[Install]`,
      `WantedBy=multi-user.target`,
      `EOF`,
      ``,
      `sudo systemctl daemon-reload`,
      `sudo systemctl enable --now zap-license-node zap-license-tunnel`,
      `echo "Pronto! Verifique com: sudo systemctl status zap-license-node zap-license-tunnel"`,
      ``,
    ].join('\n');

    return {
      filename: 'setup-oracle-oci-license-node.sh',
      contentType: 'text/x-shellscript; charset=utf-8',
      content,
    };
  }

  if (target === 'aws_sam_yaml') {
    const content = [
      `AWSTemplateFormatVersion: '2010-09-09'`,
      `Transform: AWS::Serverless-2016-10-31`,
      `Description: ZapSaaSPro — AWS Lambda Exclusiva para Apuracao de Licencas (${safeSubdomain})`,
      ``,
      `Parameters:`,
      `  LicenseUpstreamUrl:`,
      `    Type: String`,
      `    Default: "${safeUpstreamUrl}"`,
      `    Description: URL HTTPS do servidor Super Admin de origem`,
      `  LicenseNodeToken:`,
      `    Type: String`,
      `    NoEcho: true`,
      `    Default: ""`,
      `    Description: Token secreto opcional X-License-Node-Token`,
      ``,
      `Resources:`,
      `  LicenseValidatorFunction:`,
      `    Type: AWS::Serverless::Function`,
      `    Properties:`,
      `      FunctionName: "${safeServiceName}"`,
      `      Runtime: nodejs20.x`,
      `      Handler: handler-license.handler`,
      `      CodeUri: ./`,
      `      MemorySize: 128`,
      `      Timeout: 10`,
      `      FunctionUrlConfig:`,
      `        AuthType: NONE`,
      `      Environment:`,
      `        Variables:`,
      `          LICENSE_ONLY_MODE: "${strictModeStr}"`,
      `          LICENSE_NODE_REQUIRE_TOKEN: "${requireTokenStr}"`,
      `          LICENSE_TUNNEL_SUBDOMAIN: "${safeSubdomain}"`,
      `          LICENSE_UPSTREAM_URL: !Ref LicenseUpstreamUrl`,
      `          LICENSE_NODE_TOKEN: !Ref LicenseNodeToken`,
      ``,
      `Outputs:`,
      `  LicenseFunctionUrl:`,
      `    Description: Endpoint HTTPS da AWS Lambda (aponte o CNAME/CloudFront de ${safeSubdomain})`,
      `    Value: !GetAtt LicenseValidatorFunctionUrl.FunctionUrl`,
      ``,
    ].join('\n');

    return {
      filename: 'template.yaml',
      contentType: 'text/yaml; charset=utf-8',
      content,
    };
  }

  // aws_lambda_mjs
  const content = [
    `// AWS Lambda Handler (Node 20) — Apuração Exclusiva de Licenças (${safeSubdomain})`,
    `import crypto from 'node:crypto';`,
    ``,
    `function json(statusCode, payload) {`,
    `  return {`,
    `    statusCode,`,
    `    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },`,
    `    body: JSON.stringify(payload),`,
    `  };`,
    `}`,
    ``,
    `function checkToken(supplied, expected) {`,
    `  const a = Buffer.from(String(supplied || '').trim());`,
    `  const b = Buffer.from(String(expected || '').trim());`,
    `  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);`,
    `}`,
    ``,
    `export const handler = async (event) => {`,
    `  const method = (event.requestContext?.http?.method || event.httpMethod || 'GET').toUpperCase();`,
    `  const path = (event.rawPath || event.path || '/').replace(/\\/+$/, '') || '/';`,
    ``,
    `  if (method === 'GET' && (path === '/api/license-node/health' || path === '/healthz')) {`,
    `    return json(200, {`,
    `      ok: true,`,
    `      mode: 'license_only',`,
    `      provider: 'aws_lambda',`,
    `      subdomain: process.env.LICENSE_TUNNEL_SUBDOMAIN || '${safeSubdomain}',`,
    `      timestamp: new Date().toISOString(),`,
    `    });`,
    `  }`,
    ``,
    `  if (method !== 'POST' || path !== '/api/licenses/validate') {`,
    `    return json(403, { error: 'Servidor exclusivo de apuracao de licencas (LICENSE_ONLY_MODE).' });`,
    `  }`,
    ``,
    `  if ((process.env.LICENSE_NODE_REQUIRE_TOKEN || '${requireTokenStr}') === 'true') {`,
    `    const supplied = event.headers?.['x-license-node-token'] || event.headers?.['X-License-Node-Token'] || '';`,
    `    const expected = process.env.LICENSE_NODE_TOKEN || '';`,
    `    if (!checkToken(supplied, expected)) {`,
    `      return json(401, { error: 'Token do no de licencas invalido ou ausente.' });`,
    `    }`,
    `  }`,
    ``,
    `  const upstreamBase = String(process.env.LICENSE_UPSTREAM_URL || '').trim().replace(/\\/+$/, '');`,
    `  if (!upstreamBase.startsWith('https://')) {`,
    `    return json(503, { error: 'Configure LICENSE_UPSTREAM_URL na AWS Lambda.' });`,
    `  }`,
    ``,
    `  const upstream = await fetch(\`\${upstreamBase}/api/licenses/validate\`, {`,
    `    method: 'POST',`,
    `    headers: { 'Content-Type': 'application/json' },`,
    `    body: event.body || '{}',`,
    `  });`,
    `  return {`,
    `    statusCode: upstream.status,`,
    `    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },`,
    `    body: await upstream.text(),`,
    `  };`,
    `};`,
    ``,
  ].join('\n');

  return {
    filename: 'handler-license.mjs',
    contentType: 'text/javascript; charset=utf-8',
    content,
  };
}

export type ProviderEaseLevel = 'facil' | 'medio' | 'avancado';

export interface ProviderOneClickConnectInfo {
  providerId: LicenseDeployProviderId;
  easeLevel: ProviderEaseLevel;
  easeLabel: 'Mais fácil' | 'Intermediário' | 'Avançado';
  setupTimeLabel: string;
  primaryActionLabel: string;
  primaryActionUrl: string;
  dashboardUrl: string;
  usesRepoClone: boolean;
  supportsRepoPreFill: boolean;
  quickCommand: string;
  envPairs: Array<{ key: string; value: string; note: string }>;
  oneClickTip: string;
}

const PROVIDER_EASE_META: Record<
  LicenseDeployProviderId,
  {
    easeLevel: ProviderEaseLevel;
    easeLabel: 'Mais fácil' | 'Intermediário' | 'Avançado';
    setupTimeLabel: string;
    dashboardUrl: string;
    supportsRepoPreFill: boolean;
  }
> = {
  vercel: {
    easeLevel: 'facil',
    easeLabel: 'Mais fácil',
    setupTimeLabel: '~1 min',
    dashboardUrl: 'https://vercel.com/new',
    supportsRepoPreFill: true,
  },
  netlify: {
    easeLevel: 'facil',
    easeLabel: 'Mais fácil',
    setupTimeLabel: '~1 min',
    dashboardUrl: 'https://app.netlify.com/start',
    supportsRepoPreFill: true,
  },
  cloudflare_workers: {
    easeLevel: 'facil',
    easeLabel: 'Mais fácil',
    setupTimeLabel: '~2 min',
    dashboardUrl: 'https://dash.cloudflare.com/?to=/:account/workers-and-pages/create',
    supportsRepoPreFill: false,
  },
  instabox: {
    easeLevel: 'facil',
    easeLabel: 'Mais fácil',
    setupTimeLabel: '~1 min',
    dashboardUrl: 'https://dash.cloudflare.com/',
    supportsRepoPreFill: false,
  },
  cloud_run: {
    easeLevel: 'medio',
    easeLabel: 'Intermediário',
    setupTimeLabel: '~3 min',
    dashboardUrl: 'https://console.cloud.google.com/run/create',
    supportsRepoPreFill: true,
  },
  fly_io: {
    easeLevel: 'medio',
    easeLabel: 'Intermediário',
    setupTimeLabel: '~3 min',
    dashboardUrl: 'https://fly.io/dashboard',
    supportsRepoPreFill: false,
  },
  company_machine: {
    easeLevel: 'medio',
    easeLabel: 'Intermediário',
    setupTimeLabel: '~3 min',
    dashboardUrl: 'https://one.dash.cloudflare.com/',
    supportsRepoPreFill: false,
  },
  oracle_cloud: {
    easeLevel: 'avancado',
    easeLabel: 'Avançado',
    setupTimeLabel: '~8 min',
    dashboardUrl: 'https://cloud.oracle.com/compute/instances',
    supportsRepoPreFill: false,
  },
  aws_lambda: {
    easeLevel: 'avancado',
    easeLabel: 'Avançado',
    setupTimeLabel: '~8 min',
    dashboardUrl: 'https://console.aws.amazon.com/lambda/home',
    supportsRepoPreFill: false,
  },
};

export function getProviderEaseMeta(providerId: LicenseDeployProviderId) {
  return PROVIDER_EASE_META[providerId];
}

function getValidatedHttpsRepoUrl(rawRepoUrl: string | undefined): string | null {
  const check = validateSafeHttpsUrl(String(rawRepoUrl ?? '').trim(), 'Repositório Git');
  if (!check.valid || !check.url) return null;
  try {
    const parsed = new URL(check.url);
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.pathname || parsed.pathname === '/') return null;
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function buildProviderOneClickConnectInfo(
  config: LicenseTunnelConfig,
  providerId: LicenseDeployProviderId,
): ProviderOneClickConnectInfo {
  const { safeSubdomain, safeUpstreamUrl, strictModeStr, requireTokenStr } =
    resolveSafeValues(config);
  const meta = PROVIDER_EASE_META[providerId];
  const validRepo = getValidatedHttpsRepoUrl(config.repoUrl);

  const envPairs: Array<{ key: string; value: string; note: string }> = [
    {
      key: 'LICENSE_ONLY_MODE',
      value: strictModeStr,
      note: 'Isola o servidor apenas para validar licenças',
    },
    {
      key: 'LICENSE_TUNNEL_SUBDOMAIN',
      value: safeSubdomain,
      note: 'Subdomínio público do nó',
    },
    {
      key: 'LICENSE_UPSTREAM_URL',
      value: safeUpstreamUrl,
      note: 'URL segura do seu painel Super Admin',
    },
  ];
  if (config.requireNodeToken) {
    envPairs.push({
      key: 'LICENSE_NODE_REQUIRE_TOKEN',
      value: requireTokenStr,
      note: 'Exige o token gerado acima (configure LICENSE_NODE_TOKEN no provedor)',
    });
  }

  let primaryActionLabel = 'Abrir painel do provedor';
  let primaryActionUrl = meta.dashboardUrl;
  let usesRepoClone = false;
  let quickCommand = '';
  let oneClickTip =
    'Baixe o kit completo (.zip) ou abra o provedor direto pelo botão ao lado.';

  if (providerId === 'vercel') {
    if (validRepo) {
      const envKeys = config.requireNodeToken
        ? 'LICENSE_ONLY_MODE,LICENSE_TUNNEL_SUBDOMAIN,LICENSE_UPSTREAM_URL,LICENSE_NODE_TOKEN'
        : 'LICENSE_ONLY_MODE,LICENSE_TUNNEL_SUBDOMAIN,LICENSE_UPSTREAM_URL';
      primaryActionUrl = `https://vercel.com/new/clone?repository-url=${encodeURIComponent(validRepo)}&env=${encodeURIComponent(envKeys)}&project-name=${encodeURIComponent('zap-licencas')}`;
      primaryActionLabel = 'Deploy 1 Clique na Vercel';
      usesRepoClone = true;
      oneClickTip =
        'Ao clicar, a Vercel já abre seu repositório pronto para conectar e pede apenas as variáveis.';
    } else {
      primaryActionLabel = 'Abrir deploy na Vercel';
      primaryActionUrl = 'https://vercel.com/new';
      oneClickTip =
        'Cole o link HTTPS do seu repositório GitHub abaixo para liberar o clone automático em 1 clique.';
    }
    quickCommand = 'npx vercel --prod';
  } else if (providerId === 'netlify') {
    if (validRepo) {
      primaryActionUrl = `https://app.netlify.com/start/deploy?repository=${encodeURIComponent(validRepo)}`;
      primaryActionLabel = 'Deploy 1 Clique no Netlify';
      usesRepoClone = true;
      oneClickTip =
        'Ao clicar, o Netlify importa seu repositório automaticamente e publica com HTTPS pronto.';
    } else {
      primaryActionLabel = 'Abrir deploy no Netlify';
      primaryActionUrl = 'https://app.netlify.com/start';
      oneClickTip =
        'Cole o link HTTPS do seu repositório GitHub abaixo para ativar o botão de deploy em 1 clique.';
    }
    quickCommand = 'npx netlify deploy --prod';
  } else if (providerId === 'cloudflare_workers') {
    primaryActionLabel = 'Abrir Cloudflare Workers';
    primaryActionUrl = meta.dashboardUrl;
    quickCommand = 'npx wrangler deploy';
    oneClickTip =
      'Grátis até 100 mil validações/dia direto na Cloudflare, sem precisar de servidor ligado.';
  } else if (providerId === 'cloud_run') {
    if (validRepo) {
      primaryActionUrl = `https://shell.cloud.google.com/cloudshell/editor?cloudshell_git_repo=${encodeURIComponent(validRepo)}`;
      primaryActionLabel = 'Abrir no Google Cloud Shell';
      usesRepoClone = true;
      oneClickTip =
        'Abre o editor do Google Cloud já com o seu repositório clonado — basta rodar bash deploy-cloud-run.sh.';
    } else {
      primaryActionLabel = 'Abrir Google Cloud Run';
      primaryActionUrl = meta.dashboardUrl;
      oneClickTip =
        'Cole seu repositório GitHub abaixo para abrir direto no Google Cloud Shell em 1 clique.';
    }
    quickCommand = 'bash deploy-cloud-run.sh';
  } else if (providerId === 'fly_io') {
    primaryActionLabel = 'Abrir painel Fly.io';
    quickCommand = 'fly launch --no-deploy && fly deploy';
    oneClickTip =
      'Liga em ~1s apenas quando chega validação e desliga sozinho quando ocioso.';
  } else if (providerId === 'company_machine') {
    primaryActionLabel = 'Abrir Cloudflare Zero Trust';
    quickCommand = 'powershell -ExecutionPolicy Bypass -File .\\iniciar-licencas-tunnel.ps1';
    oneClickTip =
      'Crie o túnel em 1 minuto no Cloudflare Zero Trust e rode o arquivo do kit .zip no seu PC ou VPS.';
  } else if (providerId === 'instabox') {
    primaryActionLabel = 'Gerenciar via painel acima';
    quickCommand = 'bash iniciar-licencas-tunnel.sh';
    oneClickTip =
      'No Instabox você controla tudo pelos botões Ligar/Desligar e Validar nesta mesma tela.';
  } else if (providerId === 'oracle_cloud') {
    primaryActionLabel = 'Abrir Oracle Cloud';
    quickCommand = 'bash setup-oracle-oci.sh';
    oneClickTip =
      'Ideal se você já usa uma VM gratuita Always Free da Oracle protegida pelo Cloudflare Tunnel.';
  } else if (providerId === 'aws_lambda') {
    primaryActionLabel = 'Abrir AWS Lambda';
    quickCommand = 'sam build && sam deploy --guided';
    oneClickTip =
      'Baixe o kit .zip com template.yaml e handler-license.mjs prontos para subir na AWS.';
  }

  return {
    providerId,
    easeLevel: meta.easeLevel,
    easeLabel: meta.easeLabel,
    setupTimeLabel: meta.setupTimeLabel,
    primaryActionLabel,
    primaryActionUrl,
    dashboardUrl: meta.dashboardUrl,
    usesRepoClone,
    supportsRepoPreFill: meta.supportsRepoPreFill,
    quickCommand,
    envPairs,
    oneClickTip,
  };
}

export function buildProviderReadmeText(
  config: LicenseTunnelConfig,
  providerId: LicenseDeployProviderId,
): string {
  const spec = getLicenseDeployProviderSpec(providerId);
  const info = buildProviderOneClickConnectInfo(config, providerId);
  const envBlock = info.envPairs.map((item) => `${item.key}=${item.value}`).join('\n');

  return [
    `Kit de Deploy — ${spec.name} (Apuração de Licenças ZapSaaSPro)`,
    `================================================================`,
    ``,
    `Nível: ${info.easeLabel} · Tempo estimado: ${info.setupTimeLabel}`,
    `Custo: ${spec.costSummary}`,
    ``,
    `1. Painel / Deploy em 1 clique:`,
    `   ${info.primaryActionUrl}`,
    ``,
    `2. Passo a passo rápido:`,
    ...spec.quickSteps.map((step, i) => `   ${i + 1}. ${step}`),
    ``,
    `3. Variáveis de ambiente (sem segredos embutidos):`,
    envBlock,
    ...(config.requireNodeToken
      ? [`LICENSE_NODE_TOKEN=COLE_AQUI_O_TOKEN_GERADO_NO_SUPER_ADMIN`]
      : []),
    ...(spec.needsCloudflareTunnel
      ? [`CLOUDFLARE_TUNNEL_TOKEN=COLE_AQUI_O_TOKEN_DO_TUNNEL_CLOUDFLARE`]
      : []),
    ``,
    `4. Comando único (caso prefira terminal):`,
    `   ${info.quickCommand}`,
    ``,
    `5. Depois de publicar:`,
    `   Volte ao Super Admin -> Tunnel (Licenças) e clique em "Salvar & Testar Conexão".`,
    ``,
  ].join('\n');
}

