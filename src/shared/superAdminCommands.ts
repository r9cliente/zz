import { formatBRL } from './consortium.js';
import type {
  BillingTransactionRecord,
  CommissionRecord,
  MrrAnalyticsSummary,
  PartnerAffiliateRecord,
} from './billing.js';
import type { TelemetryEvent, TenantRecord } from './tenants.js';
import type { FleetUpdatePolicy, VpsBlueprintRecord } from './superAdminStudio.js';
import type {
  FleetDiagnosticsReport,
  SuperAdminAiAction,
  SuperAdminAiConfig,
  SuperAdminAutonomyMode,
} from './superAdminAi.js';
import {
  buildDailyPriorityPlaybook,
  computeNicheAndPlanPerformance,
  computePartnerRoiInsights,
  computeRevenueForecast,
  computeUnitEconomics,
  detectFleetAnomalies,
  simulateWhatIfScenario,
} from './superAdminIntelligence.js';

export type VegaCommandCategory = 'consulta' | 'acao' | 'motor';

export interface VegaCommandItemMetric {
  label: string;
  value: string;
  tone?: 'neutral' | 'good' | 'warn' | 'bad';
}

export interface VegaCommandDefinition {
  command: string;
  aliases: string[];
  category: VegaCommandCategory;
  label: string;
  description: string;
  usage: string;
  mutatesState: boolean;
}

export interface ParsedVegaCommand {
  command: string;
  args: string[];
  rawArgs: string;
  raw: string;
  explicitSlash: boolean;
}

export interface VegaCommandExecutionResult {
  ok: boolean;
  command: string;
  title: string;
  summary: string;
  source: 'comando_local';
  stateChanged: boolean;
  executedAt: string;
  items?: VegaCommandItemMetric[];
  suggestedFollowUps?: string[];
}

export interface VegaCommandContext {
  config: SuperAdminAiConfig;
  diagnostics: FleetDiagnosticsReport;
  mrrAnalytics: MrrAnalyticsSummary;
  billingTransactions?: BillingTransactionRecord[];
  tenants: TenantRecord[];
  commissions: CommissionRecord[];
  partners: PartnerAffiliateRecord[];
  telemetryEvents: TelemetryEvent[];
  activeGateways: string[];
  fleetPolicy: FleetUpdatePolicy;
  vpsBlueprints: VpsBlueprintRecord[];
}

export interface VegaCommandEffects {
  runAudit: () => { diagnostics: FleetDiagnosticsReport; headline: string };
  runAutopilot: () => {
    executedCount: number;
    skippedApprovalCount: number;
    executedTitles: string[];
  };
  executeAction: (actionId: string) => { ok: boolean; message: string; action?: SuperAdminAiAction };
  dismissAction: (
    actionId: string,
    reason?: string,
  ) => { ok: boolean; message: string; action?: SuperAdminAiAction };
  approveCommission: (commissionId: string) => { ok: boolean; partnerName?: string };
  renewTenant: (tenantId: string, days: number) => { ok: boolean; companyName?: string };
  extendTenantGrace: (tenantId: string, hours: number) => { ok: boolean; companyName?: string };
  suspendTenant: (tenantId: string) => { ok: boolean; companyName?: string };
  setAutonomyMode: (mode: SuperAdminAutonomyMode) => { ok: boolean; mode: SuperAdminAutonomyMode };
  triggerOta: (
    mode: 'canary_first' | 'promote_all' | 'pause',
  ) => { ok: boolean; error?: string; affectedNodes?: number; targetVersionTag?: string };
}

export const VEGA_COMMANDS: VegaCommandDefinition[] = [
  {
    command: '/mrr',
    aliases: ['receita', 'faturamento', 'arr'],
    category: 'consulta',
    label: 'MRR',
    description: 'Snapshot em tempo real de MRR, ARR, ARPA, receita 30d e risco financeiro.',
    usage: '/mrr',
    mutatesState: false,
  },
  {
    command: '/churn',
    aliases: ['risco', 'vencendo', 'atencao'],
    category: 'consulta',
    label: 'Churn',
    description: 'Lista os tenants com maior risco de churn, vencimento ou saúde baixa.',
    usage: '/churn',
    mutatesState: false,
  },
  {
    command: '/upsell',
    aliases: ['expansao', 'cota', 'upgrade'],
    category: 'consulta',
    label: 'Upsell',
    description: 'Mostra tenants próximos do limite de cota e trials engajados para upgrade.',
    usage: '/upsell',
    mutatesState: false,
  },
  {
    command: '/licencas',
    aliases: ['tenants', 'empresas', 'clientes'],
    category: 'consulta',
    label: 'Licenças',
    description: 'Lista licenças reais com filtro opcional (ativas, trial, vencidas, suspensas ou nome).',
    usage: '/licencas [filtro]',
    mutatesState: false,
  },
  {
    command: '/telemetria',
    aliases: ['saude', 'frota', 'status'],
    category: 'consulta',
    label: 'Telemetria',
    description: 'Exibe saúde da frota, sessões WhatsApp, alertas e gateways ativos.',
    usage: '/telemetria',
    mutatesState: false,
  },
  {
    command: '/comissoes',
    aliases: ['parceiros', 'afiliados'],
    category: 'consulta',
    label: 'Comissões',
    description: 'Mostra comissões pendentes, parceiros ativos e teto automático.',
    usage: '/comissoes',
    mutatesState: false,
  },
  {
    command: '/acoes',
    aliases: ['fila', 'pendencias'],
    category: 'consulta',
    label: 'Fila',
    description: 'Lista ações pendentes numeradas (#1, #2...) prontas para /executar ou /dispensar.',
    usage: '/acoes',
    mutatesState: false,
  },
  {
    command: '/auditar',
    aliases: ['audit', 'auditoria'],
    category: 'acao',
    label: 'Auditar',
    description: 'Executa auditoria completa da frota agora usando motor determinístico (sem IA).',
    usage: '/auditar',
    mutatesState: true,
  },
  {
    command: '/autopilot',
    aliases: ['piloto', 'rotina'],
    category: 'acao',
    label: 'Autopilot',
    description: 'Executa imediatamente todas as rotinas elegíveis conforme o modo de autonomia.',
    usage: '/autopilot',
    mutatesState: true,
  },
  {
    command: '/aprovar-comissoes',
    aliases: ['aprovar_comissoes'],
    category: 'acao',
    label: 'Aprovar Comissões',
    description: 'Aprova todas as comissões pendentes dentro do teto configurado.',
    usage: '/aprovar-comissoes',
    mutatesState: true,
  },
  {
    command: '/executar',
    aliases: ['run', 'aprovar'],
    category: 'acao',
    label: 'Executar Ação',
    description: 'Executa uma ação pendente da fila por número (#1), ID ou parte do título.',
    usage: '/executar <1 | id | termo>',
    mutatesState: true,
  },
  {
    command: '/dispensar',
    aliases: ['ignorar', 'dismiss'],
    category: 'acao',
    label: 'Dispensar Ação',
    description: 'Dispensa uma ação pendente da fila por número (#1), ID ou parte do título.',
    usage: '/dispensar <1 | id | termo>',
    mutatesState: true,
  },
  {
    command: '/renovar',
    aliases: ['renew'],
    category: 'acao',
    label: 'Renovar',
    description: 'Renova a licença de um tenant real (padrão +30 dias, até 365).',
    usage: '/renovar <empresa> [dias]',
    mutatesState: true,
  },
  {
    command: '/carencia',
    aliases: ['grace'],
    category: 'acao',
    label: 'Carência',
    description: 'Estende o prazo de carência de um tenant real (padrão +48h, até 168h).',
    usage: '/carencia <empresa> [horas]',
    mutatesState: true,
  },
  {
    command: '/suspender',
    aliases: ['suspend', 'bloquear'],
    category: 'acao',
    label: 'Suspender',
    description: 'Suspende imediatamente a licença de um tenant.',
    usage: '/suspender <empresa>',
    mutatesState: true,
  },
  {
    command: '/modo',
    aliases: ['autonomia'],
    category: 'acao',
    label: 'Modo',
    description: 'Altera o modo de autonomia (supervisionado, hibrido ou autonomo_total).',
    usage: '/modo <supervisionado | hibrido | autonomo_total>',
    mutatesState: true,
  },
  {
    command: '/ota',
    aliases: ['deploy', 'rollout'],
    category: 'acao',
    label: 'OTA Frota',
    description: 'Consulta status ou dispara ação OTA na frota VPS (status, canary, promover, pausar).',
    usage: '/ota [status | canary | promover | pausar]',
    mutatesState: true,
  },
  {
    command: '/previsao',
    aliases: ['forecast', 'projecao', 'curva'],
    category: 'motor',
    label: 'Previsão 90d',
    description: 'Motor estatístico de projeção de MRR 30/60/90d (Conservador, Base e Expansão) e NRR.',
    usage: '/previsao',
    mutatesState: false,
  },
  {
    command: '/anomalias',
    aliases: ['outliers', 'alertas', 'zscore'],
    category: 'motor',
    label: 'Anomalias',
    description: 'Motor de z-score e regras para detectar outliers de latência, uptime, WhatsApp, versão e VPS.',
    usage: '/anomalias',
    mutatesState: false,
  },
  {
    command: '/nichos',
    aliases: ['segmentos', 'planos'],
    category: 'motor',
    label: 'Nichos',
    description: 'Motor de segmentação de MRR, ARPA, saúde e cota por nicho e plano.',
    usage: '/nichos',
    mutatesState: false,
  },
  {
    command: '/roi-parceiros',
    aliases: ['roi', 'canais', 'ranking-parceiros'],
    category: 'motor',
    label: 'ROI Parceiros',
    description: 'Motor de ROI e concentração do canal de afiliados com receita gerada vs comissão.',
    usage: '/roi-parceiros',
    mutatesState: false,
  },
  {
    command: '/simular',
    aliases: ['whatif', 'cenario'],
    category: 'motor',
    label: 'Simulador',
    description: 'Simulador What-If de impacto no MRR/ARR: churn reduzido %, upsell % e reajuste preço %.',
    usage: '/simular [churn%] [upsell%] [preco%]',
    mutatesState: false,
  },
  {
    command: '/unit-economics',
    aliases: ['margem', 'economia', 'ltv'],
    category: 'motor',
    label: 'Unit Economics',
    description: 'Motor de margem líquida após taxas/comissões, LTV estimado e risco de concentração.',
    usage: '/unit-economics',
    mutatesState: false,
  },
  {
    command: '/playbook',
    aliases: ['prioridades', 'hoje', 'plano'],
    category: 'motor',
    label: 'Playbook',
    description: 'Motor de priorização financeira que ranqueia o plano do dia com comandos de 1 clique.',
    usage: '/playbook',
    mutatesState: false,
  },
  {
    command: '/ajuda',
    aliases: ['help', 'comandos'],
    category: 'consulta',
    label: 'Ajuda',
    description: 'Exibe todos os comandos executáveis disponíveis sem precisar de IA.',
    usage: '/ajuda',
    mutatesState: false,
  },
];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function tokenizeArgs(rawArgs: string): string[] {
  const tokens: string[] = [];
  const regex = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null = regex.exec(rawArgs);
  while (match !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3] ?? '');
    match = regex.exec(rawArgs);
  }
  return tokens;
}

function findCommandDef(token: string): VegaCommandDefinition | undefined {
  const norm = normalizeText(token).replace(/^\/+/, '');
  if (!norm) return undefined;
  return VEGA_COMMANDS.find((def) => {
    const base = normalizeText(def.command).replace(/^\/+/, '');
    if (base === norm) return true;
    return def.aliases.some((alias) => normalizeText(alias) === norm);
  });
}

export function parseVegaCommand(input: string): ParsedVegaCommand | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) return null;
  const firstSpace = trimmed.search(/\s/);
  const head = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const rawArgs = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1).trim();
  const def = findCommandDef(head);
  return {
    command: def ? def.command : `/${normalizeText(head).replace(/^\/+/, '')}`,
    args: rawArgs ? tokenizeArgs(rawArgs) : [],
    rawArgs,
    raw: trimmed,
    explicitSlash: true,
  };
}

export function resolveCommandForText(input: string): ParsedVegaCommand | null {
  const slash = parseVegaCommand(input);
  if (slash) return slash;

  const norm = normalizeText(input);
  if (!norm) return null;

  // Direct exact alias match (e.g., "mrr", "churn", "auditar", "comissoes", "ajuda")
  const exactDef = findCommandDef(norm);
  if (exactDef) {
    return {
      command: exactDef.command,
      args: [],
      rawArgs: '',
      raw: input.trim(),
      explicitSlash: false,
    };
  }

  // Smart Portuguese phrase matching so quick prompts work deterministically without AI
  if (/\b(ajuda|comandos|o que voce faz|quais comandos)\b/.test(norm)) {
    return { command: '/ajuda', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(aprovar comissoes|aprova comissoes)\b/.test(norm)) {
    return {
      command: '/aprovar-comissoes',
      args: [],
      rawArgs: '',
      raw: input.trim(),
      explicitSlash: false,
    };
  }
  if (/\b(rodar|executar|disparar)\s+(piloto|autopilot|rotina|delegada)\b/.test(norm)) {
    return { command: '/autopilot', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(rodar|executar|fazer)\s+(auditoria|diagnostico)\b|\bauditar\s+frota\b/.test(norm)) {
    return { command: '/auditar', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(churn|risco de churn|vencendo|inadimpl|maior risco)\b/.test(norm)) {
    return { command: '/churn', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(upsell|upgrade|expansao|saturacao de cota)\b/.test(norm)) {
    return { command: '/upsell', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(comissoes|comissao|parceiro|afiliado|repasse)\b/.test(norm)) {
    return { command: '/comissoes', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(telemetria|latencia|saude da frota|resumo executivo)\b/.test(norm)) {
    return { command: '/telemetria', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(mrr|arr|receita|faturamento|arpa)\b/.test(norm)) {
    return { command: '/mrr', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(fila|pendencia|acoes pendentes|delegar com seguranca)\b/.test(norm)) {
    return { command: '/acoes', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(licencas|tenants|empresas ativas)\b/.test(norm)) {
    return { command: '/licencas', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(previsao|forecast|projecao|90 dias|60 dias|nrr)\b/.test(norm)) {
    return { command: '/previsao', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(anomalia|outlier|z-score|zscore|desvio)\b/.test(norm)) {
    return { command: '/anomalias', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(nicho|segmento|por plano|melhor nicho)\b/.test(norm)) {
    return { command: '/nichos', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(roi|ranking de parceiro|performance de afiliado|canal de parceiro)\b/.test(norm)) {
    return { command: '/roi-parceiros', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(simular|what-if|whatif|cenario|reajuste de preco)\b/.test(norm)) {
    return { command: '/simular', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(unit economics|margem liquida|ltv|concentracao de receita|taxa efetiva)\b/.test(norm)) {
    return { command: '/unit-economics', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(playbook|prioridade|o que fazer hoje|plano de acao|plano do dia)\b/.test(norm)) {
    return { command: '/playbook', args: [], rawArgs: '', raw: input.trim(), explicitSlash: false };
  }
  if (/\b(ota|rollout|canary)\b/.test(norm)) {
    return { command: '/ota', args: ['status'], rawArgs: 'status', raw: input.trim(), explicitSlash: false };
  }

  return null;
}

export function matchVegaAutocomplete(input: string): VegaCommandDefinition[] {
  const trimmed = input.trimStart();
  if (!trimmed.startsWith('/')) return [];
  const firstSpace = trimmed.search(/\s/);
  if (firstSpace !== -1) return [];
  const query = normalizeText(trimmed.slice(1));
  if (!query) return VEGA_COMMANDS;
  return VEGA_COMMANDS.filter((def) => {
    const cmd = normalizeText(def.command.slice(1));
    if (cmd.includes(query)) return true;
    if (def.aliases.some((alias) => normalizeText(alias).includes(query))) return true;
    if (normalizeText(def.label).includes(query)) return true;
    return false;
  });
}

export function findTenantMatch(tenants: TenantRecord[], query: string): {
  match?: TenantRecord;
  ambiguous: TenantRecord[];
} {
  const norm = normalizeText(query);
  if (!norm) return { ambiguous: [] };

  const exactId = tenants.find((t) => normalizeText(t.id) === norm);
  if (exactId) return { match: exactId, ambiguous: [] };

  const exactName = tenants.find(
    (t) => normalizeText(t.companyName) === norm || normalizeText(t.slug) === norm,
  );
  if (exactName) return { match: exactName, ambiguous: [] };

  const partials = tenants.filter(
    (t) =>
      normalizeText(t.companyName).includes(norm) ||
      normalizeText(t.slug).includes(norm) ||
      normalizeText(t.id).includes(norm),
  );
  if (partials.length === 1) return { match: partials[0], ambiguous: [] };
  return { ambiguous: partials };
}

export function resolvePendingActionTarget(
  actions: SuperAdminAiAction[],
  query: string,
): { match?: SuperAdminAiAction; ambiguous: SuperAdminAiAction[] } {
  const pending = actions.filter((a) => a.status === 'pendente');
  const trimmed = query.trim();
  if (!trimmed) return { ambiguous: [] };

  const indexMatch = /^#?(\d+)$/.exec(trimmed);
  if (indexMatch) {
    const idx = Number.parseInt(indexMatch[1], 10) - 1;
    if (idx >= 0 && idx < pending.length) {
      return { match: pending[idx], ambiguous: [] };
    }
    return { ambiguous: [] };
  }

  const norm = normalizeText(trimmed);
  const exactId = pending.find((a) => normalizeText(a.id) === norm);
  if (exactId) return { match: exactId, ambiguous: [] };

  const partials = pending.filter(
    (a) =>
      normalizeText(a.title).includes(norm) ||
      normalizeText(a.tenantName ?? '').includes(norm) ||
      normalizeText(a.id).includes(norm),
  );
  if (partials.length === 1) return { match: partials[0], ambiguous: [] };
  return { ambiguous: partials };
}

function parseTrailingNumber(args: string[]): { nameQuery: string; numberValue?: number } {
  if (args.length >= 2) {
    const last = args[args.length - 1];
    if (/^\d+$/.test(last)) {
      return {
        nameQuery: args.slice(0, -1).join(' ').trim(),
        numberValue: Number.parseInt(last, 10),
      };
    }
  }
  return { nameQuery: args.join(' ').trim() };
}

function makeResult(
  partial: Omit<VegaCommandExecutionResult, 'source' | 'executedAt'>,
): VegaCommandExecutionResult {
  return {
    ...partial,
    source: 'comando_local',
    executedAt: new Date().toISOString(),
  };
}

export function formatCommandResultAsText(result: VegaCommandExecutionResult): string {
  const lines = [`[${result.title}]`, result.summary];
  if (result.items && result.items.length > 0) {
    lines.push('');
    for (const item of result.items) {
      lines.push(`• ${item.label}: ${item.value}`);
    }
  }
  if (result.suggestedFollowUps && result.suggestedFollowUps.length > 0) {
    lines.push('');
    lines.push(`Próximos comandos: ${result.suggestedFollowUps.join('  |  ')}`);
  }
  return lines.join('\n');
}

export function executeVegaCommand(
  parsed: ParsedVegaCommand,
  ctx: VegaCommandContext,
  effects: VegaCommandEffects,
): VegaCommandExecutionResult {
  const { command, args, rawArgs } = parsed;
  const {
    config,
    diagnostics,
    mrrAnalytics,
    tenants,
    commissions,
    partners,
    telemetryEvents,
    activeGateways,
    fleetPolicy,
    vpsBlueprints,
  } = ctx;

  if (command === '/ajuda') {
    return makeResult({
      ok: true,
      command,
      title: `Comandos executáveis de ${config.employeeName} (sem IA)`,
      summary:
        'Use comandos com "/" para consultar dados reais ou executar operações imediatamente, mesmo sem GEMINI_API_KEY.',
      stateChanged: false,
      items: VEGA_COMMANDS.map((def) => ({
        label: def.usage,
        value: `${def.category === 'acao' ? '[Ação] ' : ''}${def.description}`,
        tone: def.category === 'acao' ? 'good' : 'neutral',
      })),
      suggestedFollowUps: ['/mrr', '/churn', '/acoes', '/auditar', '/autopilot'],
    });
  }

  if (command === '/mrr') {
    const netPositive = mrrAnalytics.netRevenue30dBRL > 0;
    return makeResult({
      ok: true,
      command,
      title: 'Resumo de MRR & Receita Real',
      summary: `${mrrAnalytics.payingTenantsCount} tenant(s) pagante(s) ativo(s) sustentam ${formatBRL(mrrAnalytics.mrrBrutoBRL)}/mês (${formatBRL(mrrAnalytics.arrBRL)} ARR projetado).`,
      stateChanged: false,
      items: [
        { label: 'MRR bruto', value: formatBRL(mrrAnalytics.mrrBrutoBRL), tone: 'good' },
        { label: 'ARR projetado', value: formatBRL(mrrAnalytics.arrBRL), tone: 'neutral' },
        {
          label: 'Receita líquida (30d)',
          value: formatBRL(mrrAnalytics.netRevenue30dBRL),
          tone: netPositive ? 'good' : 'neutral',
        },
        { label: 'Ticket médio (ARPA)', value: formatBRL(mrrAnalytics.arpaBRL), tone: 'neutral' },
        {
          label: 'MRR em risco',
          value: formatBRL(diagnostics.mrrAtRiskBRL),
          tone: diagnostics.mrrAtRiskBRL > 0 ? 'bad' : 'good',
        },
        {
          label: 'Potencial de upsell',
          value: `+${formatBRL(diagnostics.upsellPotentialBRL)}/mês`,
          tone: diagnostics.upsellPotentialBRL > 0 ? 'good' : 'neutral',
        },
      ],
      suggestedFollowUps: ['/churn', '/upsell', '/comissoes', '/auditar'],
    });
  }

  if (command === '/churn') {
    const sorted = [...diagnostics.tenantInsights].sort((a, b) => a.healthScore - b.healthScore);
    const risky = sorted.filter(
      (t) => t.riskLevel !== 'saudavel' || t.daysRemaining <= config.expiringSoonDays,
    );
    const list = (risky.length > 0 ? risky : sorted).slice(0, 8);
    return makeResult({
      ok: true,
      command,
      title: 'Radar de Risco de Churn',
      summary:
        risky.length > 0
          ? `${risky.length} empresa(s) exigem atenção imediata (${formatBRL(diagnostics.mrrAtRiskBRL)} em risco).`
          : 'Nenhum tenant em zona crítica de churn no momento. Exibindo as empresas com menor score de saúde.',
      stateChanged: false,
      items: list.map((t) => ({
        label: `${t.companyName} (${t.planId.toUpperCase()})`,
        value: `Saúde ${t.healthScore}/100 · ${t.effectiveStatus} · ${t.daysRemaining}d · ${t.flags.join(', ') || 'sem alertas'}`,
        tone: t.riskLevel === 'critico' ? 'bad' : t.riskLevel === 'atencao' ? 'warn' : 'good',
      })),
      suggestedFollowUps:
        list.length > 0
          ? [`/carencia "${list[0].companyName}" 48`, `/renovar "${list[0].companyName}" 30`, '/autopilot']
          : ['/mrr', '/auditar'],
    });
  }

  if (command === '/upsell') {
    const candidates = diagnostics.tenantInsights
      .filter((t) => t.quotaPercent >= config.quotaUpsellThresholdPercent || t.effectiveStatus === 'trial')
      .sort((a, b) => b.quotaPercent - a.quotaPercent)
      .slice(0, 8);
    return makeResult({
      ok: true,
      command,
      title: 'Oportunidades de Expansão & Upsell',
      summary:
        candidates.length > 0
          ? `${candidates.length} candidato(s) mapeado(s) com potencial estimado de +${formatBRL(diagnostics.upsellPotentialBRL)}/mês.`
          : `Nenhuma empresa atingiu ${config.quotaUpsellThresholdPercent}% da cota ou está em trial agora.`,
      stateChanged: false,
      items: candidates.map((t) => ({
        label: `${t.companyName} (${t.planId.toUpperCase()})`,
        value: `Cota ${t.quotaPercent}% · ${t.effectiveStatus} · ${t.daysRemaining}d restantes`,
        tone: t.quotaPercent >= 80 ? 'good' : 'neutral',
      })),
      suggestedFollowUps: ['/mrr', '/acoes', '/auditar'],
    });
  }

  if (command === '/licencas') {
    const filterNorm = normalizeText(rawArgs);
    const insightById = new Map(diagnostics.tenantInsights.map((i) => [i.tenantId, i]));
    const filtered = tenants.filter((t) => {
      if (!filterNorm || filterNorm === 'todas' || filterNorm === 'todos') return true;
      const insight = insightById.get(t.id);
      const eff = normalizeText(insight?.effectiveStatus ?? t.licenseStatus);
      if (filterNorm.startsWith('ativ')) return eff === 'ativa';
      if (filterNorm.startsWith('trial')) return eff === 'trial';
      if (filterNorm.startsWith('venc') || filterNorm.startsWith('expir')) return eff === 'expirada';
      if (filterNorm.startsWith('susp')) return eff === 'suspensa';
      if (filterNorm.startsWith('caren') || filterNorm.startsWith('grace')) return eff === 'carencia';
      return (
        normalizeText(t.companyName).includes(filterNorm) ||
        normalizeText(t.planId).includes(filterNorm) ||
        normalizeText(t.slug).includes(filterNorm)
      );
    });
    const shown = filtered.slice(0, 10);
    return makeResult({
      ok: true,
      command,
      title: `Licenças Reais (${filtered.length} encontrada${filtered.length === 1 ? '' : 's'})`,
      summary: filterNorm
        ? `Filtro aplicado: "${rawArgs}". Use /renovar, /carencia ou /suspender para agir direto.`
        : `Total de ${tenants.length} empresa(s) cadastradas na plataforma.`,
      stateChanged: false,
      items:
        shown.length > 0
          ? shown.map((t) => {
              const ins = insightById.get(t.id);
              const status = ins?.effectiveStatus ?? t.licenseStatus;
              const days = ins?.daysRemaining ?? 0;
              return {
                label: `${t.companyName} (${t.planId.toUpperCase()})`,
                value: `${status} · ${days}d restantes · Cota ${ins?.quotaPercent ?? 0}%`,
                tone:
                  status === 'ativa'
                    ? 'good'
                    : status === 'suspensa' || status === 'expirada'
                      ? 'bad'
                      : 'warn',
              };
            })
          : [{ label: 'Resultado', value: 'Nenhuma licença corresponde ao filtro.', tone: 'neutral' }],
      suggestedFollowUps: ['/licencas ativas', '/licencas trial', '/churn'],
    });
  }

  if (command === '/telemetria') {
    const activeSessions = tenants.reduce((sum, t) => sum + (t.telemetry?.activeSessions ?? 0), 0);
    const avgLatency =
      tenants.length > 0
        ? Math.round(
            tenants.reduce((sum, t) => sum + (t.telemetry?.avgLatencyMs ?? 0), 0) / tenants.length,
          )
        : 0;
    const avgUptime =
      tenants.length > 0
        ? (
            tenants.reduce((sum, t) => sum + (t.telemetry?.uptimePercent ?? 100), 0) / tenants.length
          ).toFixed(1)
        : '100.0';
    return makeResult({
      ok: true,
      command,
      title: 'Telemetria & Saúde da Frota',
      summary: `Score global em ${diagnostics.fleetHealthScore}/100 com ${activeSessions} sessão(ões) WhatsApp ativa(s) e ${diagnostics.criticalCount} alerta(s) crítico(s).`,
      stateChanged: false,
      items: [
        {
          label: 'Saúde da frota',
          value: `${diagnostics.fleetHealthScore}/100`,
          tone:
            diagnostics.fleetHealthScore >= 82
              ? 'good'
              : diagnostics.fleetHealthScore >= 60
                ? 'warn'
                : 'bad',
        },
        { label: 'Sessões ativas', value: String(activeSessions), tone: activeSessions > 0 ? 'good' : 'warn' },
        {
          label: 'Latência média',
          value: `${avgLatency} ms`,
          tone: avgLatency <= config.maxLatencyAlertMs ? 'good' : 'warn',
        },
        {
          label: 'Alertas críticos / atenção',
          value: `${diagnostics.criticalCount} crítico(s) · ${diagnostics.warningCount} atenção`,
          tone: diagnostics.criticalCount > 0 ? 'bad' : diagnostics.warningCount > 0 ? 'warn' : 'good',
        },
        {
          label: 'Uptime médio / eventos',
          value: `${avgUptime}% · ${telemetryEvents.length} evento(s)`,
          tone: Number(avgUptime) >= 98 ? 'good' : 'warn',
        },
        {
          label: 'Gateways ativos',
          value: activeGateways.length > 0 ? activeGateways.join(', ') : 'nenhum configurado',
          tone: activeGateways.length > 0 ? 'good' : 'warn',
        },
      ],
      suggestedFollowUps: ['/auditar', '/ota status', '/churn'],
    });
  }

  if (command === '/comissoes') {
    const pending = commissions.filter((c) => c.status === 'pendente');
    const approved = commissions.filter((c) => c.status === 'aprovada');
    const eligible = pending.filter(
      (c) => c.commissionAmountBRL <= config.maxAutoApproveCommissionBRL,
    );
    return makeResult({
      ok: true,
      command,
      title: 'Comissões & Parceiros',
      summary: `${pending.length} comissão(ões) pendente(s) (${formatBRL(diagnostics.pendingCommissionsBRL)}). ${eligible.length} dentro do teto automático de ${formatBRL(config.maxAutoApproveCommissionBRL)}.`,
      stateChanged: false,
      items: [
        { label: 'Parceiros cadastrados', value: String(partners.length), tone: 'neutral' },
        {
          label: 'Pendentes',
          value: `${pending.length} (${formatBRL(diagnostics.pendingCommissionsBRL)})`,
          tone: pending.length > 0 ? 'warn' : 'good',
        },
        { label: 'Elegíveis ao teto', value: String(eligible.length), tone: eligible.length > 0 ? 'good' : 'neutral' },
        { label: 'Aprovadas p/ repasse', value: String(approved.length), tone: 'neutral' },
        ...pending.slice(0, 4).map((c) => ({
          label: `${c.partnerName} · ${c.companyName}`,
          value: `${formatBRL(c.commissionAmountBRL)}${c.commissionAmountBRL <= config.maxAutoApproveCommissionBRL ? ' (no teto)' : ' (acima do teto)'}`,
          tone: (c.commissionAmountBRL <= config.maxAutoApproveCommissionBRL ? 'good' : 'warn') as
            | 'good'
            | 'warn',
        })),
      ],
      suggestedFollowUps: eligible.length > 0 ? ['/aprovar-comissoes', '/acoes'] : ['/mrr', '/acoes'],
    });
  }

  if (command === '/acoes') {
    const pending = config.actions.filter((a) => a.status === 'pendente');
    const autoReady = pending.filter((a) => !a.requiresApproval).length;
    return makeResult({
      ok: true,
      command,
      title: `Fila de Ações Pendentes (${pending.length})`,
      summary:
        pending.length > 0
          ? `${autoReady} rotina(s) pronta(s) para /autopilot e ${pending.length - autoReady} aguardando aprovação. Use /executar 1 ou /dispensar 1.`
          : 'Nenhuma ação pendente na fila agora. Rode /auditar para reavaliar a frota.',
      stateChanged: false,
      items: pending.slice(0, 10).map((a, idx) => ({
        label: `#${idx + 1} [${a.severity}] ${a.title}`,
        value: `${a.impactBRL > 0 ? `${formatBRL(a.impactBRL)} · ` : ''}${a.requiresApproval ? 'Aprovação' : 'Auto'}`,
        tone: a.severity === 'critico' ? 'bad' : a.severity === 'atencao' ? 'warn' : 'good',
      })),
      suggestedFollowUps:
        pending.length > 0
          ? ['/executar 1', '/autopilot', '/auditar']
          : ['/auditar', '/mrr'],
    });
  }

  if (command === '/auditar') {
    const res = effects.runAudit();
    return makeResult({
      ok: true,
      command,
      title: 'Auditoria da Frota Concluída (sem IA)',
      summary: res.headline,
      stateChanged: true,
      items: [
        {
          label: 'Saúde da frota',
          value: `${res.diagnostics.fleetHealthScore}/100`,
          tone:
            res.diagnostics.fleetHealthScore >= 82
              ? 'good'
              : res.diagnostics.fleetHealthScore >= 60
                ? 'warn'
                : 'bad',
        },
        {
          label: 'Ações propostas',
          value: String(res.diagnostics.proposedActions.length),
          tone: res.diagnostics.proposedActions.length > 0 ? 'warn' : 'good',
        },
        {
          label: 'MRR em risco',
          value: formatBRL(res.diagnostics.mrrAtRiskBRL),
          tone: res.diagnostics.mrrAtRiskBRL > 0 ? 'bad' : 'good',
        },
        {
          label: 'Potencial de upsell',
          value: `+${formatBRL(res.diagnostics.upsellPotentialBRL)}/mês`,
          tone: res.diagnostics.upsellPotentialBRL > 0 ? 'good' : 'neutral',
        },
      ],
      suggestedFollowUps: ['/acoes', '/autopilot', '/churn'],
    });
  }

  if (command === '/autopilot') {
    const res = effects.runAutopilot();
    return makeResult({
      ok: true,
      command,
      title: 'Piloto Automático Executado',
      summary:
        res.executedCount > 0
          ? `${res.executedCount} rotina(s) executada(s) sem IA e gravada(s) na auditoria.${res.skippedApprovalCount > 0 ? ` ${res.skippedApprovalCount} ação(ões) continuam aguardando confirmação.` : ''}`
          : res.skippedApprovalCount > 0
            ? `Nenhuma rotina elegível para execução automática no modo "${config.autonomyMode}". ${res.skippedApprovalCount} ação(ões) aguardam /executar.`
            : 'Tudo em dia! Não havia pendências para executar.',
      stateChanged: true,
      items:
        res.executedTitles.length > 0
          ? res.executedTitles.map((title, idx) => ({
              label: `Executada #${idx + 1}`,
              value: title,
              tone: 'good',
            }))
          : [
              { label: 'Executadas', value: '0', tone: 'neutral' },
              {
                label: 'Aguardando aprovação',
                value: String(res.skippedApprovalCount),
                tone: res.skippedApprovalCount > 0 ? 'warn' : 'good',
              },
            ],
      suggestedFollowUps: res.skippedApprovalCount > 0 ? ['/acoes', '/executar 1'] : ['/mrr', '/telemetria'],
    });
  }

  if (command === '/aprovar-comissoes') {
    const eligible = commissions.filter(
      (c) => c.status === 'pendente' && c.commissionAmountBRL <= config.maxAutoApproveCommissionBRL,
    );
    if (eligible.length === 0) {
      return makeResult({
        ok: true,
        command,
        title: 'Nenhuma comissão elegível',
        summary: `Não há comissões pendentes até o teto automático de ${formatBRL(config.maxAutoApproveCommissionBRL)}.`,
        stateChanged: false,
        suggestedFollowUps: ['/comissoes', '/acoes'],
      });
    }
    let approvedCount = 0;
    let totalBRL = 0;
    const approvedItems: VegaCommandItemMetric[] = [];
    for (const c of eligible) {
      const res = effects.approveCommission(c.id);
      if (res.ok) {
        approvedCount += 1;
        totalBRL += c.commissionAmountBRL;
        approvedItems.push({
          label: `${c.partnerName} · ${c.companyName}`,
          value: `${formatBRL(c.commissionAmountBRL)} aprovada`,
          tone: 'good',
        });
      }
    }
    return makeResult({
      ok: true,
      command,
      title: `${approvedCount} Comissão(ões) Aprovada(s)`,
      summary: `Total de ${formatBRL(totalBRL)} liberado para o próximo repasse PIX.`,
      stateChanged: approvedCount > 0,
      items: approvedItems.slice(0, 8),
      suggestedFollowUps: ['/comissoes', '/mrr'],
    });
  }

  if (command === '/executar' || command === '/dispensar') {
    if (!rawArgs) {
      return makeResult({
        ok: false,
        command,
        title: 'Informe qual ação deseja processar',
        summary: `Uso correto: ${command} <número #1 | id | nome da empresa>. Rode /acoes para ver a fila numerada.`,
        stateChanged: false,
        suggestedFollowUps: ['/acoes'],
      });
    }
    const lookup = resolvePendingActionTarget(config.actions, rawArgs);
    if (!lookup.match) {
      if (lookup.ambiguous.length > 1) {
        return makeResult({
          ok: false,
          command,
          title: 'Mais de uma ação corresponde ao termo',
          summary: 'Especifique pelo número (#1, #2...) ou ID exato:',
          stateChanged: false,
          items: lookup.ambiguous.slice(0, 5).map((a) => ({
            label: a.id,
            value: a.title,
            tone: 'warn',
          })),
          suggestedFollowUps: ['/acoes'],
        });
      }
      return makeResult({
        ok: false,
        command,
        title: 'Ação pendente não encontrada',
        summary: `Nenhuma ação pendente corresponde a "${rawArgs}".`,
        stateChanged: false,
        suggestedFollowUps: ['/acoes', '/auditar'],
      });
    }
    const target = lookup.match;
    const outcome =
      command === '/executar'
        ? effects.executeAction(target.id)
        : effects.dismissAction(target.id, 'Dispensada via comando executável de Vega');
    return makeResult({
      ok: outcome.ok,
      command,
      title: outcome.ok
        ? command === '/executar'
          ? 'Ação Executada com Sucesso'
          : 'Ação Dispensada'
        : 'Falha ao processar ação',
      summary: outcome.message,
      stateChanged: outcome.ok,
      items: [
        { label: 'Ação', value: target.title, tone: outcome.ok ? 'good' : 'bad' },
        { label: 'Alvo', value: target.tenantName || 'Frota Global', tone: 'neutral' },
      ],
      suggestedFollowUps: ['/acoes', '/mrr'],
    });
  }

  if (command === '/renovar' || command === '/carencia' || command === '/suspender') {
    const parsedTarget =
      command === '/suspender' ? { nameQuery: rawArgs } : parseTrailingNumber(args);
    if (!parsedTarget.nameQuery) {
      const hint =
        command === '/renovar'
          ? '/renovar <empresa> [dias]'
          : command === '/carencia'
            ? '/carencia <empresa> [horas]'
            : '/suspender <empresa>';
      return makeResult({
        ok: false,
        command,
        title: 'Informe a empresa alvo',
        summary: `Uso correto: ${hint}`,
        stateChanged: false,
        suggestedFollowUps: ['/licencas'],
      });
    }
    const found = findTenantMatch(tenants, parsedTarget.nameQuery);
    if (!found.match) {
      return makeResult({
        ok: false,
        command,
        title:
          found.ambiguous.length > 1
            ? 'Mais de uma empresa encontrada'
            : 'Empresa não encontrada',
        summary:
          found.ambiguous.length > 1
            ? `Seja mais específico para "${parsedTarget.nameQuery}":`
            : `Nenhum tenant corresponde a "${parsedTarget.nameQuery}".`,
        stateChanged: false,
        items:
          found.ambiguous.length > 1
            ? found.ambiguous.slice(0, 5).map((t) => ({
                label: t.companyName,
                value: `${t.planId.toUpperCase()} · ${t.id}`,
                tone: 'warn',
              }))
            : undefined,
        suggestedFollowUps: ['/licencas'],
      });
    }

    const tenant = found.match;
    if (command === '/renovar') {
      const days = Math.min(365, Math.max(1, parsedTarget.numberValue ?? 30));
      const res = effects.renewTenant(tenant.id, days);
      return makeResult({
        ok: res.ok,
        command,
        title: res.ok ? `Licença Renovada (+${days}d)` : 'Falha ao renovar licença',
        summary: res.ok
          ? `${res.companyName ?? tenant.companyName} renovada por +${days} dias com status ativa.`
          : 'Não foi possível renovar a licença selecionada.',
        stateChanged: res.ok,
        items: [
          { label: 'Empresa', value: tenant.companyName, tone: res.ok ? 'good' : 'bad' },
          { label: 'Dias adicionados', value: `+${days}`, tone: 'good' },
        ],
        suggestedFollowUps: ['/licencas', '/mrr'],
      });
    }

    if (command === '/carencia') {
      const hours = Math.min(168, Math.max(12, parsedTarget.numberValue ?? 48));
      const res = effects.extendTenantGrace(tenant.id, hours);
      return makeResult({
        ok: res.ok,
        command,
        title: res.ok ? `Carência Ajustada (${hours}h)` : 'Falha ao ajustar carência',
        summary: res.ok
          ? `Carência de ${res.companyName ?? tenant.companyName} definida para ${hours}h.`
          : 'Não foi possível ajustar a carência.',
        stateChanged: res.ok,
        items: [
          { label: 'Empresa', value: tenant.companyName, tone: res.ok ? 'good' : 'bad' },
          { label: 'Carência', value: `${hours}h`, tone: 'warn' },
        ],
        suggestedFollowUps: ['/churn', '/licencas'],
      });
    }

    const res = effects.suspendTenant(tenant.id);
    return makeResult({
      ok: res.ok,
      command,
      title: res.ok ? 'Licença Suspensa' : 'Falha ao suspender licença',
      summary: res.ok
        ? `A licença de ${res.companyName ?? tenant.companyName} foi marcada como suspensa.`
        : 'Não foi possível suspender a licença.',
      stateChanged: res.ok,
      items: [
        { label: 'Empresa', value: tenant.companyName, tone: res.ok ? 'warn' : 'bad' },
        { label: 'Novo status', value: 'suspensa', tone: 'bad' },
      ],
      suggestedFollowUps: [`/renovar "${tenant.companyName}" 30`, '/licencas'],
    });
  }

  if (command === '/modo') {
    const modeNorm = normalizeText(rawArgs);
    const modeMap: Record<string, SuperAdminAutonomyMode> = {
      supervisionado: 'supervisionado',
      superv: 'supervisionado',
      hibrido: 'hibrido',
      autonomo: 'autonomo_total',
      autonomo_total: 'autonomo_total',
      total: 'autonomo_total',
    };
    const nextMode = modeMap[modeNorm];
    if (!nextMode) {
      return makeResult({
        ok: false,
        command,
        title: 'Modo de autonomia inválido',
        summary: `Modo atual: "${config.autonomyMode}". Use /modo supervisionado, /modo hibrido ou /modo autonomo_total.`,
        stateChanged: false,
        suggestedFollowUps: ['/modo supervisionado', '/modo hibrido', '/modo autonomo_total'],
      });
    }
    const res = effects.setAutonomyMode(nextMode);
    return makeResult({
      ok: res.ok,
      command,
      title: 'Modo de Autonomia Atualizado',
      summary: `Governança de ${config.employeeName} alterada para "${nextMode}". Fila recalculada imediatamente.`,
      stateChanged: res.ok,
      items: [{ label: 'Novo modo', value: nextMode, tone: 'good' }],
      suggestedFollowUps: ['/acoes', '/autopilot'],
    });
  }

  if (command === '/ota') {
    const sub = normalizeText(args[0] ?? 'status');
    if (!sub || sub === 'status') {
      const outdated = vpsBlueprints.filter(
        (v) =>
          Boolean(fleetPolicy.targetCommitSha) &&
          v.telemetry.runningCommitSha &&
          v.telemetry.runningCommitSha.toLowerCase() !== fleetPolicy.targetCommitSha.toLowerCase(),
      ).length;
      return makeResult({
        ok: true,
        command,
        title: 'Status OTA da Frota VPS',
        summary: `Canal alvo: ${fleetPolicy.targetVersionTag || 'latest'} (${fleetPolicy.targetCommitSha ? fleetPolicy.targetCommitSha.slice(0, 7) : 'não definido'}) · Estado: ${fleetPolicy.waveStatus}.`,
        stateChanged: false,
        items: [
          { label: 'VPS cadastradas', value: String(vpsBlueprints.length), tone: 'neutral' },
          {
            label: 'Desatualizadas',
            value: String(outdated),
            tone: outdated > 0 ? 'warn' : 'good',
          },
          { label: 'Fase do rollout', value: fleetPolicy.waveStatus, tone: 'neutral' },
        ],
        suggestedFollowUps: ['/ota canary', '/ota promover', '/ota pausar'],
      });
    }

    const mode =
      sub === 'canary'
        ? 'canary_first'
        : sub === 'promover' || sub === 'promote' || sub === 'all'
          ? 'promote_all'
          : sub === 'pausar' || sub === 'pause'
            ? 'pause'
            : null;

    if (!mode) {
      return makeResult({
        ok: false,
        command,
        title: 'Subcomando OTA inválido',
        summary: 'Use: /ota status, /ota canary, /ota promover ou /ota pausar.',
        stateChanged: false,
        suggestedFollowUps: ['/ota status', '/ota canary', '/ota promover', '/ota pausar'],
      });
    }

    const res = effects.triggerOta(mode);
    return makeResult({
      ok: res.ok,
      command,
      title: res.ok ? `OTA: ${sub.toUpperCase()} Executado` : 'Não foi possível executar OTA',
      summary: res.ok
        ? `Rollout "${mode}" aplicado para ${res.affectedNodes ?? 0} VPS (${res.targetVersionTag || 'release atual'}).`
        : res.error || 'Verifique se há commit/versão alvo configurada para a frota.',
      stateChanged: res.ok,
      suggestedFollowUps: ['/ota status', '/telemetria'],
    });
  }

  if (
    command === '/previsao' ||
    command === '/anomalias' ||
    command === '/nichos' ||
    command === '/roi-parceiros' ||
    command === '/simular' ||
    command === '/unit-economics' ||
    command === '/playbook'
  ) {
    const engineInput = {
      tenants,
      diagnostics,
      mrrAnalytics,
      billingTransactions: ctx.billingTransactions ?? [],
      commissions,
      partners,
      vpsBlueprints,
      config,
    };

    if (command === '/previsao') {
      const r = computeRevenueForecast(engineInput);
      return makeResult({
        ok: true,
        command,
        title: 'Motor de Previsão 30/60/90d',
        summary: r.headline,
        stateChanged: false,
        items: [
          { label: 'MRR atual', value: formatBRL(r.currentMrrBRL), tone: 'neutral' },
          {
            label: 'NRR projetado (30d)',
            value: `${r.projectedNrrPercent}%`,
            tone: r.projectedNrrPercent >= 100 ? 'good' : 'warn',
          },
          {
            label: 'Renovação próx. 7d / 30d',
            value: `${formatBRL(r.renewingNext7dBRL)} / ${formatBRL(r.renewingNext30dBRL)}`,
            tone: 'neutral',
          },
          ...r.horizons.map((h) => ({
            label: `Horizonte ${h.label} (Cons. · Base · Exp.)`,
            value: `${formatBRL(h.conservativeBRL)} · ${formatBRL(h.baseBRL)} · ${formatBRL(h.expansionBRL)}`,
            tone: (h.baseBRL >= r.currentMrrBRL ? 'good' : 'warn') as 'good' | 'warn',
          })),
        ],
        suggestedFollowUps: ['/simular 10 30 5', '/churn', '/upsell', '/unit-economics'],
      });
    }

    if (command === '/anomalias') {
      const r = detectFleetAnomalies(engineInput);
      return makeResult({
        ok: true,
        command,
        title: 'Motor de Detecção de Anomalias',
        summary: `${r.headline} Baseline de latência: ${r.baselineLatencyMs} ms (σ ${r.latencyStdDevMs} ms).`,
        stateChanged: false,
        items:
          r.anomalies.length > 0
            ? r.anomalies.slice(0, 8).map((a) => ({
                label: `[${a.severity.toUpperCase()}] ${a.targetName} · ${a.metric}`,
                value: `${a.observedValue} (base: ${a.baselineValue}) → ${a.recommendedCommand}`,
                tone: a.severity === 'critica' ? 'bad' : a.severity === 'alta' ? 'warn' : 'neutral',
              }))
            : [{ label: 'Status da frota', value: '0 outliers detectados', tone: 'good' }],
        suggestedFollowUps: ['/playbook', '/telemetria', '/auditar'],
      });
    }

    if (command === '/nichos') {
      const r = computeNicheAndPlanPerformance(engineInput);
      return makeResult({
        ok: true,
        command,
        title: 'Motor de Performance por Nicho & Plano',
        summary: r.headline,
        stateChanged: false,
        items: [
          ...r.byNiche.slice(0, 6).map((n) => ({
            label: `Nicho: ${n.nicheId} (${n.tenantsCount} emp.)`,
            value: `${formatBRL(n.mrrBRL)}/mês (${n.sharePercent}%) · Saúde ${n.avgHealthScore} · Cota ${n.avgQuotaPercent}%`,
            tone: (n.avgHealthScore >= 80 ? 'good' : n.avgHealthScore >= 60 ? 'warn' : 'bad') as
              | 'good'
              | 'warn'
              | 'bad',
          })),
          ...r.byPlan.slice(0, 4).map((p) => ({
            label: `Plano ${p.planId.toUpperCase()} (${p.tenantsCount})`,
            value: `${formatBRL(p.mrrBRL)}/mês (${p.sharePercent}%)`,
            tone: 'neutral' as const,
          })),
        ],
        suggestedFollowUps: ['/unit-economics', '/upsell', '/previsao'],
      });
    }

    if (command === '/roi-parceiros') {
      const r = computePartnerRoiInsights(engineInput);
      return makeResult({
        ok: true,
        command,
        title: 'Motor de ROI de Parceiros & Afiliados',
        summary: r.headline,
        stateChanged: false,
        items:
          r.ranking.length > 0
            ? r.ranking.slice(0, 8).map((p, idx) => ({
                label: `#${idx + 1} ${p.partnerName} (${p.referralCode})`,
                value: `${formatBRL(p.grossRevenueBRL)} gerados · ROI ${p.roiMultiple}x · Pend. ${formatBRL(p.pendingCommissionBRL)}`,
                tone: p.pendingCommissionBRL > 0 ? 'warn' : 'good',
              }))
            : [{ label: 'Canal', value: 'Sem parceiros ou comissões registradas.', tone: 'neutral' }],
        suggestedFollowUps: ['/comissoes', '/aprovar-comissoes', '/unit-economics'],
      });
    }

    if (command === '/simular') {
      const nums = args.map((v) => Number(v.replace('%', '').replace(',', '.'))).filter(Number.isFinite);
      const r = simulateWhatIfScenario(engineInput, {
        churnReductionPct: nums[0],
        upsellConversionPct: nums[1],
        priceIncreasePct: nums[2],
      });
      return makeResult({
        ok: true,
        command,
        title: `Simulador What-If (${r.params.churnReductionPct}% churn · ${r.params.upsellConversionPct}% upsell · ${r.params.priceIncreasePct}% preço)`,
        summary: r.headline,
        stateChanged: false,
        items: [
          { label: 'MRR atual → simulado', value: `${formatBRL(r.currentMrrBRL)} → ${formatBRL(r.simulatedMrrBRL)}`, tone: r.deltaMrrBRL >= 0 ? 'good' : 'bad' },
          { label: 'Delta ARR projetado', value: `${r.deltaArrBRL >= 0 ? '+' : ''}${formatBRL(r.deltaArrBRL)}/ano`, tone: r.deltaArrBRL >= 0 ? 'good' : 'bad' },
          { label: 'Ganho por retenção', value: `+${formatBRL(r.retentionGainBRL)}/mês`, tone: 'good' },
          { label: 'Ganho por upsell', value: `+${formatBRL(r.upsellGainBRL)}/mês`, tone: 'good' },
          { label: 'Efeito de preço', value: `${r.priceGainBRL >= 0 ? '+' : ''}${formatBRL(r.priceGainBRL)}/mês`, tone: r.priceGainBRL >= 0 ? 'neutral' : 'bad' },
          { label: 'ARPA atual → simulado', value: `${formatBRL(r.currentArpaBRL)} → ${formatBRL(r.simulatedArpaBRL)}`, tone: 'neutral' },
        ],
        suggestedFollowUps: ['/simular 15 40 10', '/simular 10 20 0', '/previsao', '/playbook'],
      });
    }

    if (command === '/unit-economics') {
      const r = computeUnitEconomics(engineInput);
      return makeResult({
        ok: true,
        command,
        title: `Motor de Unit Economics (${r.healthLabel})`,
        summary: r.headline,
        stateChanged: false,
        items: [
          {
            label: 'Margem líquida',
            value: `${r.netMarginPercent}%`,
            tone: r.netMarginPercent >= 65 ? 'good' : 'warn',
          },
          { label: 'LTV estimado', value: formatBRL(r.estimatedLtvBRL), tone: 'good' },
          {
            label: 'Taxa efetiva gateway',
            value: `${r.effectiveGatewayFeePercent}% (${formatBRL(r.totalGatewayFeesBRL)})`,
            tone: 'neutral',
          },
          {
            label: 'Taxa efetiva comissão',
            value: `${r.effectiveCommissionPercent}% (${formatBRL(r.totalCommissionsBRL)})`,
            tone: 'neutral',
          },
          {
            label: 'Concentração Top 1',
            value: `${r.topTenantName} (${r.topTenantSharePercent}%)`,
            tone: r.topTenantSharePercent >= 50 ? 'bad' : 'good',
          },
          {
            label: 'Churn mensal estimado',
            value: `${r.estimatedMonthlyChurnPercent}%`,
            tone: r.estimatedMonthlyChurnPercent <= 5 ? 'good' : 'warn',
          },
        ],
        suggestedFollowUps: ['/nichos', '/roi-parceiros', '/previsao'],
      });
    }

    const r = buildDailyPriorityPlaybook(engineInput);
    return makeResult({
      ok: true,
      command,
      title: 'Playbook Prioritário do Dia (sem IA)',
      summary: r.headline,
      stateChanged: false,
      items:
        r.items.length > 0
          ? r.items.map((item) => ({
              label: `#${item.rank} [${item.bucketLabel}] ${item.title}`,
              value: `${item.impactBRL > 0 ? `${formatBRL(item.impactBRL)} · ` : ''}Execute: ${item.command}`,
              tone: item.bucket === 'agora' ? 'bad' : item.bucket === 'hoje' ? 'warn' : 'good',
            }))
          : [{ label: 'Status', value: 'Nenhuma ação pendente no playbook.', tone: 'good' }],
      suggestedFollowUps:
        r.items.length > 0
          ? [...new Set(r.items.slice(0, 4).map((i) => i.command))]
          : ['/auditar', '/previsao', '/anomalias'],
    });
  }

  return makeResult({
    ok: false,
    command,
    title: `Comando desconhecido: ${command}`,
    summary: 'Digite /ajuda para listar todos os comandos executáveis sem precisar de IA.',
    stateChanged: false,
    suggestedFollowUps: ['/ajuda', '/playbook', '/previsao', '/anomalias', '/simular'],
  });
}
