/**
 * Pure deterministic audit engine for the Super Admin License Fleet:
 * evaluates registered company machines, Cloudflare Tunnel & LICENSE_ONLY_MODE
 * hardening, Instabox on-demand cost-saving posture, Studio VPS nodes, and
 * tenant license integrity.
 */

import type { InstaboxStatusResponse } from './instabox.js';
import {
  getLicenseDeployProviderSpec,
  isValidDeployProviderId,
} from './licenseDeployProviders.js';
import type {
  CompanyLicenseMachine,
  LicenseTunnelProbeResult,
  LicenseTunnelPublicConfig,
} from './licenseTunnel.js';
import type { VpsBlueprintRecord } from './superAdminStudio.js';
import { evaluateLicenseStatus, type TenantRecord } from './tenants.js';

export type FleetAuditSeverity = 'critical' | 'warning' | 'info' | 'ok';

export type FleetAuditCategory =
  | 'tunnel_security'
  | 'company_machines'
  | 'instabox'
  | 'vps_nodes'
  | 'tenant_licenses';

export interface FleetAuditFinding {
  id: string;
  category: FleetAuditCategory;
  severity: FleetAuditSeverity;
  title: string;
  detail: string;
  recommendation: string;
}

export interface AuditedMachineItem {
  id: string;
  source: 'license_fleet' | 'instabox' | 'studio_vps';
  label: string;
  hostname: string;
  osOrProvider: string;
  role: string;
  status: 'online' | 'standby' | 'degraded' | 'offline' | 'unconfigured';
  healthScore: number;
  lastSeenAt: string | null;
  issues: string[];
}

export interface LicenseFleetAuditReport {
  auditId: string;
  executedAt: string;
  overallScore: number;
  overallGrade: 'saudavel' | 'atencao' | 'critico';
  summary: {
    totalMachinesAndNodes: number;
    onlineNodes: number;
    standbyNodes: number;
    offlineOrUnconfiguredNodes: number;
    vpsNodesCount: number;
    tenantsTotal: number;
    tenantsActiveOrTrial: number;
    tenantsGraceOrBlocked: number;
    criticalCount: number;
    warningCount: number;
    passedChecks: number;
  };
  tunnelAudit: {
    enabled: boolean;
    deployProvider: string;
    subdomain: string | null;
    licenseOnlyMode: boolean;
    requireNodeToken: boolean;
    nodeTokenConfigured: boolean;
    cloudflareTokenConfigured: boolean;
    probe: LicenseTunnelProbeResult | null;
  };
  instaboxAudit: {
    configured: boolean;
    licenseEnabled: boolean;
    machineName: string;
    machineState: string;
    shutdownMode: string;
    autoStopSeconds: number;
    activeLeases: number;
  };
  auditedNodes: AuditedMachineItem[];
  findings: FleetAuditFinding[];
}

export interface LicenseFleetAuditInput {
  nowMs?: number;
  config: LicenseTunnelPublicConfig;
  machines: CompanyLicenseMachine[];
  probe: LicenseTunnelProbeResult | null;
  instabox: InstaboxStatusResponse;
  vpsNodes: VpsBlueprintRecord[];
  tenants: TenantRecord[];
}

export function evaluateCompleteLicenseFleetAudit(
  input: LicenseFleetAuditInput,
): LicenseFleetAuditReport {
  const nowMs = input.nowMs ?? Date.now();
  const executedAt = new Date(nowMs).toISOString();
  const findings: FleetAuditFinding[] = [];
  const auditedNodes: AuditedMachineItem[] = [];

  const providerId = isValidDeployProviderId(input.config.deployProvider)
    ? input.config.deployProvider
    : 'company_machine';
  const providerSpec = getLicenseDeployProviderSpec(providerId);

  let penalty = 0;
  let passedChecks = 0;

  const pushFinding = (finding: FleetAuditFinding, scoreDeduction = 0) => {
    findings.push(finding);
    if (finding.severity === 'ok') {
      passedChecks += 1;
    } else {
      penalty += scoreDeduction;
    }
  };

  // 1. Tunnel & Isolation Checks
  if (!input.config.licenseOnlyMode) {
    pushFinding(
      {
        id: 'tunnel-license-only-disabled',
        category: 'tunnel_security',
        severity: 'critical',
        title: 'LICENSE_ONLY_MODE desativado na configuração do nó',
        detail:
          'Sem LICENSE_ONLY_MODE=true, o subdomínio exposto pode responder rotas do CRM, WhatsApp ou painel em vez de apenas licenças.',
        recommendation:
          'Ative "Modo Exclusivo de Licenças (LICENSE_ONLY_MODE)" e reexporte o script da máquina/provedor.',
      },
      25,
    );
  } else {
    pushFinding({
      id: 'tunnel-license-only-ok',
      category: 'tunnel_security',
      severity: 'ok',
      title: 'Isolamento exclusivo de licenças ativo (LICENSE_ONLY_MODE=true)',
      detail:
        'As configurações de deploy bloqueiam CRM, WhatsApp, IA e painel administrativo no nó de licenças.',
      recommendation: 'Mantenha LICENSE_ONLY_MODE=true em todos os nós públicos de apuração.',
    });
  }

  if (!input.config.subdomain) {
    pushFinding(
      {
        id: 'tunnel-subdomain-missing',
        category: 'tunnel_security',
        severity: input.config.enabled ? 'critical' : 'warning',
        title: 'Subdomínio dedicado de licenças ainda não configurado',
        detail:
          'Nenhum subdomínio público (ex: licencas.suaempresa.com.br) foi definido na configuração do Super Admin.',
        recommendation:
          'Informe o subdomínio exclusivo na seção 1 e clique em "Salvar configuração do túnel".',
      },
      input.config.enabled ? 20 : 12,
    );
  } else {
    pushFinding({
      id: 'tunnel-subdomain-configured',
      category: 'tunnel_security',
      severity: 'ok',
      title: `Subdomínio configurado: ${input.config.subdomain}`,
      detail: `Endpoint público de apuração: https://${input.config.subdomain}/api/licenses/validate.`,
      recommendation: 'Execute o teste de subdomínio após subir o túnel ou publicar no provedor.',
    });
  }

  if (input.config.requireNodeToken && !input.config.nodeTokenConfigured) {
    pushFinding(
      {
        id: 'tunnel-node-token-missing',
        category: 'tunnel_security',
        severity: 'critical',
        title: 'Exigência de X-License-Node-Token ativa sem token gerado',
        detail:
          'O nó exige autenticação via cabeçalho X-License-Node-Token, mas LICENSE_NODE_TOKEN não está definido no servidor.',
        recommendation:
          'Clique em "Gerar / rotacionar token do nó" para criar o segredo e configure-o na máquina de licenças.',
      },
      20,
    );
  } else if (input.config.requireNodeToken && input.config.nodeTokenConfigured) {
    pushFinding({
      id: 'tunnel-node-token-ok',
      category: 'tunnel_security',
      severity: 'ok',
      title: 'Autenticação por X-License-Node-Token configurada',
      detail: `Segredo compartilhado ativo no servidor (${input.config.nodeTokenMasked || 'configurado'}).`,
      recommendation: 'Rotacione o token periodicamente e nunca o salve em repositórios.',
    });
  } else {
    pushFinding(
      {
        id: 'tunnel-node-token-optional',
        category: 'tunnel_security',
        severity: 'info',
        title: 'Token adicional do nó (X-License-Node-Token) opcional',
        detail:
          'Validações em /api/licenses/validate aceitam chamadas sem token de nó; auditoria de resumo e rotas admin continuam protegidas.',
        recommendation:
          'Ative "Exigir cabeçalho X-License-Node-Token" se quiser restringir chamadas apenas aos seus clientes/gateways.',
      },
      0,
    );
  }

  if (
    providerSpec.needsCloudflareTunnel &&
    input.config.tunnelAuthMode === 'token' &&
    !input.config.cloudflareTokenConfigured
  ) {
    pushFinding(
      {
        id: 'tunnel-cf-token-missing',
        category: 'tunnel_security',
        severity: 'warning',
        title: 'CLOUDFLARE_TUNNEL_TOKEN ainda não configurado no servidor',
        detail: `O provedor "${providerSpec.name}" usa Cloudflare Tunnel em modo token, mas o token Zero Trust não foi salvo.`,
        recommendation:
          'Crie um túnel no Cloudflare Zero Trust e salve o token no campo "Cloudflare Tunnel Token" (ou em Variáveis .env).',
      },
      10,
    );
  } else if (providerSpec.needsCloudflareTunnel && input.config.cloudflareTokenConfigured) {
    pushFinding({
      id: 'tunnel-cf-token-ok',
      category: 'tunnel_security',
      severity: 'ok',
      title: 'Token Cloudflare Zero Trust configurado',
      detail: `Token salvo de forma segura no servidor (${input.config.cloudflareTokenMasked}).`,
      recommendation: 'Use $CLOUDFLARE_TUNNEL_TOKEN como variável de ambiente na máquina que rodar o túnel.',
    });
  }

  if (
    providerSpec.category === 'serverless' &&
    !input.config.syncSuperAdminUrl
  ) {
    pushFinding(
      {
        id: 'serverless-upstream-missing',
        category: 'tunnel_security',
        severity: 'warning',
        title: `Provedor serverless (${providerSpec.name}) sem URL do Super Admin de origem`,
        detail:
          'Funções serverless precisam da variável LICENSE_UPSTREAM_URL apontando para seu Super Admin principal.',
        recommendation:
          'Preencha "URL do Super Admin (para Serverless)" na seção 1 antes de gerar os arquivos de deploy.',
      },
      8,
    );
  }

  if (input.probe) {
    if (input.probe.ok && input.probe.licenseOnlyConfirmed) {
      pushFinding({
        id: 'tunnel-probe-healthy',
        category: 'tunnel_security',
        severity: 'ok',
        title: `Subdomínio online e isolado (${input.probe.latencyMs}ms)`,
        detail: input.probe.message,
        recommendation: 'Monitoramento contínuo saudável.',
      });
    } else if (input.probe.ok && !input.probe.licenseOnlyConfirmed) {
      pushFinding(
        {
          id: 'tunnel-probe-not-isolated',
          category: 'tunnel_security',
          severity: 'warning',
          title: 'Subdomínio respondeu sem LICENSE_ONLY_MODE ativo no processo remoto',
          detail: input.probe.message,
          recommendation:
            'Reinicie o nó remoto com LICENSE_ONLY_MODE=true para bloquear rotas do SaaS no subdomínio.',
        },
        15,
      );
    } else {
      pushFinding(
        {
          id: 'tunnel-probe-failed',
          category: 'tunnel_security',
          severity: 'warning',
          title: 'Teste de conectividade do subdomínio falhou',
          detail: input.probe.message,
          recommendation:
            'Verifique se o servidor local e o cloudflared (ou provedor serverless) estão publicados no DNS.',
        },
        12,
      );
    }
  }

  // 2. Company Machines Fleet Audit
  if (input.machines.length === 0) {
    pushFinding(
      {
        id: 'company-machines-empty',
        category: 'company_machines',
        severity: 'warning',
        title: 'Nenhuma máquina da empresa cadastrada na frota de licenças',
        detail:
          'Não há máquinas locais nem nós de backup registrados para assumir a validação caso necessário.',
        recommendation:
          'Cadastre pelo menos 1 máquina principal (ou servidor/provedor) na seção "Máquinas Disponíveis na Empresa".',
      },
      10,
    );
  }

  let onlineLicenseMachines = 0;
  for (const machine of input.machines) {
    const issues: string[] = [];
    let score = 100;
    let effectiveStatus: AuditedMachineItem['status'] = machine.status;

    if (machine.localPort < 1024 || machine.localPort > 65535) {
      issues.push(`Porta local fora da faixa segura (${machine.localPort}).`);
      score -= 25;
    }

    if (!machine.lastHeartbeatAt) {
      issues.push('Nunca enviou heartbeat ao Super Admin.');
      score -= machine.role === 'ondemand' ? 10 : 20;
    } else {
      const ageMs = nowMs - Date.parse(machine.lastHeartbeatAt);
      if (Number.isFinite(ageMs) && ageMs > 5 * 60_000) {
        effectiveStatus = 'offline';
        const mins = Math.round(ageMs / 60_000);
        issues.push(`Último heartbeat há ${mins} min (acima do limite de 5 min).`);
        score -= 35;
      } else {
        effectiveStatus = 'online';
        onlineLicenseMachines += 1;
      }
    }

    if (
      input.config.subdomain &&
      machine.lastSubdomainReported &&
      machine.lastSubdomainReported.toLowerCase() !== input.config.subdomain.toLowerCase()
    ) {
      issues.push(
        `Subdomínio reportado (${machine.lastSubdomainReported}) diverge do configurado (${input.config.subdomain}).`,
      );
      score -= 20;
    }

    auditedNodes.push({
      id: machine.id,
      source: 'license_fleet',
      label: machine.label,
      hostname: machine.hostname,
      osOrProvider: machine.os.toUpperCase(),
      role: machine.role,
      status: effectiveStatus,
      healthScore: Math.max(0, score),
      lastSeenAt: machine.lastHeartbeatAt,
      issues,
    });
  }

  if (input.machines.length > 0 && onlineLicenseMachines === 0) {
    pushFinding(
      {
        id: 'company-machines-none-online',
        category: 'company_machines',
        severity: 'warning',
        title: `Nenhuma das ${input.machines.length} máquina(s) cadastrada(s) enviou heartbeat recente`,
        detail:
          'Todas as máquinas registradas estão em standby ou offline (sem comunicação nos últimos 5 minutos).',
        recommendation:
          'Inicie o script em uma máquina disponível da empresa ou configure um provedor serverless/auto-stop.',
      },
      10,
    );
  } else if (onlineLicenseMachines > 0) {
    pushFinding({
      id: 'company-machines-online-ok',
      category: 'company_machines',
      severity: 'ok',
      title: `${onlineLicenseMachines} máquina(s) da frota online e reportando heartbeat`,
      detail: `Total de ${input.machines.length} máquina(s) cadastrada(s) na frota de apuração de licenças.`,
      recommendation: 'Mantenha ao menos 1 máquina backup cadastrada para contingência.',
    });
  }

  // 3. Instabox On-Demand Machine Audit
  const ibxCfg = input.instabox.config;
  const ibxIssues: string[] = [];
  let ibxScore = 100;
  let ibxStatus: AuditedMachineItem['status'] = 'unconfigured';

  if (!ibxCfg.configured) {
    ibxIssues.push('INSTABOX_API_KEY não configurada no servidor.');
    ibxScore -= 40;
    pushFinding(
      {
        id: 'instabox-key-missing',
        category: 'instabox',
        severity: providerId === 'instabox' ? 'critical' : 'info',
        title: `Máquina Instabox "${ibxCfg.machineName}" aguardando INSTABOX_API_KEY`,
        detail:
          'Os endpoints de ligar/desligar sob demanda estão prontos, mas a chave da API Instabox ainda não foi configurada no servidor.',
        recommendation:
          'Adicione INSTABOX_API_KEY em Super Admin → Variáveis (.env) ou Settings → Secrets para ativar o controle remoto.',
      },
      providerId === 'instabox' ? 20 : 0,
    );
  } else {
    const state = input.instabox.machine?.state ?? 'unknown';
    ibxStatus =
      state === 'running'
        ? 'online'
        : state === 'stopped' || state === 'paused' || state === 'suspended'
          ? 'standby'
          : 'degraded';

    if (ibxCfg.shutdownMode !== 'stop') {
      ibxIssues.push(`Modo de desligamento configurado como "${ibxCfg.shutdownMode}" (recomendado: stop).`);
      ibxScore -= 15;
    }
    if (ibxCfg.autoStopSeconds > 0) {
      ibxIssues.push(`Espera de ${ibxCfg.autoStopSeconds}s antes de desligar (0s economiza mais).`);
      ibxScore -= 10;
    }
    if (state === 'running' && input.instabox.activeLeases === 0 && !input.instabox.idleTimerArmed) {
      ibxIssues.push('Máquina ligada sem validações ativas e sem temporizador de desligamento!');
      ibxScore -= 30;
      pushFinding(
        {
          id: 'instabox-running-idle',
          category: 'instabox',
          severity: 'warning',
          title: `Máquina Instabox "${ibxCfg.machineName}" está ligada sem uso ativo`,
          detail: 'Há custo de execução ocorrendo sem nenhuma validação em andamento.',
          recommendation: 'Clique em "Desligar agora" para interromper o consumo imediatamente.',
        },
        15,
      );
    } else {
      pushFinding({
        id: 'instabox-economy-ok',
        category: 'instabox',
        severity: 'ok',
        title: `Política de economia Instabox ativa (${ibxCfg.shutdownMode}, ${ibxCfg.autoStopSeconds}s)`,
        detail: `Máquina "${ibxCfg.machineName}" configurada para desligar automaticamente ao concluir cada validação.`,
        recommendation: 'Mantenha shutdownMode=stop e autoStopSeconds=0 para custo mínimo.',
      });
    }
  }

  auditedNodes.push({
    id: `instabox-${ibxCfg.machineName}`,
    source: 'instabox',
    label: `Instabox (${ibxCfg.machineName})`,
    hostname: `${ibxCfg.machineName}.instabox.sh`,
    osOrProvider: 'INSTABOX API',
    role: 'ondemand',
    status: ibxStatus,
    healthScore: Math.max(0, ibxScore),
    lastSeenAt: input.instabox.machine?.updatedAt ?? null,
    issues: ibxIssues,
  });

  // 4. Studio VPS Fleet Nodes Audit
  let vpsDegradedOrOffline = 0;
  let vpsPendingOta = 0;

  for (const vps of input.vpsNodes) {
    const issues: string[] = [];
    let score = 100;
    const status: AuditedMachineItem['status'] =
      vps.telemetry.status === 'online'
        ? 'online'
        : vps.telemetry.status === 'degradado'
          ? 'degraded'
          : vps.telemetry.status === 'aguardando_setup'
            ? 'standby'
            : 'offline';

    if (status === 'degraded' || status === 'offline') {
      vpsDegradedOrOffline += 1;
      issues.push(`Status da VPS: ${vps.telemetry.status}.`);
      score -= status === 'offline' ? 40 : 20;
    } else if (status === 'standby') {
      issues.push('VPS aguardando setup inicial.');
      score -= 10;
    }
    if (vps.telemetry.cpuPercent >= 85) {
      issues.push(`CPU alta (${vps.telemetry.cpuPercent}%).`);
      score -= 15;
    }
    if (vps.telemetry.ramPercent >= 85) {
      issues.push(`RAM alta (${vps.telemetry.ramPercent}%).`);
      score -= 15;
    }
    if (vps.telemetry.diskPercent >= 85) {
      issues.push(`Disco quase cheio (${vps.telemetry.diskPercent}%).`);
      score -= 15;
    }
    if (vps.telemetry.otaStatus === 'erro' || vps.telemetry.otaStatus === 'rollback_automatico') {
      vpsPendingOta += 1;
      issues.push(`Erro/rollback no último OTA${vps.telemetry.lastOtaError ? `: ${vps.telemetry.lastOtaError}` : ''}.`);
      score -= 20;
    } else if (vps.telemetry.otaStatus === 'atualizacao_pendente') {
      vpsPendingOta += 1;
      issues.push('Atualização OTA pendente.');
      score -= 5;
    }

    auditedNodes.push({
      id: vps.id,
      source: 'studio_vps',
      label: vps.name,
      hostname: vps.domain,
      osOrProvider: vps.provider.toUpperCase(),
      role: vps.role,
      status,
      healthScore: Math.max(0, score),
      lastSeenAt: vps.telemetry.lastHeartbeatAt ?? null,
      issues,
    });
  }

  if (vpsDegradedOrOffline > 0) {
    pushFinding(
      {
        id: 'vps-fleet-degraded',
        category: 'vps_nodes',
        severity: 'warning',
        title: `${vpsDegradedOrOffline} nó(s) VPS do Studio degradado(s) ou offline`,
        detail: `Foram auditados ${input.vpsNodes.length} nó(s) VPS registrados no Super Admin Studio.`,
        recommendation: 'Verifique a aba "Studio, Deploy & VPS" para inspecionar logs e recursos de cada nó.',
      },
      10,
    );
  } else if (input.vpsNodes.length > 0) {
    pushFinding({
      id: 'vps-fleet-ok',
      category: 'vps_nodes',
      severity: 'ok',
      title: `Todos os ${input.vpsNodes.length} nós VPS do Studio estão online`,
      detail:
        vpsPendingOta > 0
          ? `${vpsPendingOta} nó(s) com atualização OTA pendente ou alerta.`
          : 'CPU, RAM, disco e status de sincronização dentro dos limites normais.',
      recommendation: 'Continue acompanhando os heartbeats da frota.',
    });
  }

  // 5. Tenant Licenses Base Integrity Audit
  const seenKeys = new Set<string>();
  const duplicateKeys = new Set<string>();
  let tenantsActiveOrTrial = 0;
  let tenantsGraceOrBlocked = 0;

  for (const tenant of input.tenants) {
    const key = tenant.licenseKey.trim().toUpperCase();
    if (seenKeys.has(key)) {
      duplicateKeys.add(key);
    } else {
      seenKeys.add(key);
    }

    const evalRes = evaluateLicenseStatus(tenant);
    if (evalRes.effectiveStatus === 'ativa' || evalRes.effectiveStatus === 'trial') {
      tenantsActiveOrTrial += 1;
    } else {
      tenantsGraceOrBlocked += 1;
    }
  }

  if (duplicateKeys.size > 0) {
    pushFinding(
      {
        id: 'licenses-duplicate-keys',
        category: 'tenant_licenses',
        severity: 'critical',
        title: `Detectada(s) ${duplicateKeys.size} chave(s) de licença duplicada(s)`,
        detail: `Chaves duplicadas comprometem a unicidade na apuração: ${Array.from(duplicateKeys).join(', ')}.`,
        recommendation: 'Regenere imediatamente a chave de licença dos tenants afetados na aba Tenants & Licenças.',
      },
      30,
    );
  } else {
    pushFinding({
      id: 'licenses-integrity-ok',
      category: 'tenant_licenses',
      severity: 'ok',
      title: `Integridade da base de licenças verificada (${input.tenants.length} tenants)`,
      detail: `${tenantsActiveOrTrial} ativa(s)/trial · ${tenantsGraceOrBlocked} em carência/suspensa(s)/expirada(s) · 0 chaves duplicadas.`,
      recommendation: 'Base consistente e pronta para validação via nó dedicado ou provedor serverless.',
    });
  }

  const overallScore = Math.max(0, Math.min(100, 100 - penalty));
  const criticalCount = findings.filter((f) => f.severity === 'critical').length;
  const warningCount = findings.filter((f) => f.severity === 'warning').length;
  const overallGrade: LicenseFleetAuditReport['overallGrade'] =
    criticalCount > 0 || overallScore < 60
      ? 'critico'
      : warningCount > 0 || overallScore < 85
        ? 'atencao'
        : 'saudavel';

  const onlineNodes = auditedNodes.filter((n) => n.status === 'online').length;
  const standbyNodes = auditedNodes.filter((n) => n.status === 'standby').length;
  const offlineOrUnconfiguredNodes = auditedNodes.filter(
    (n) => n.status === 'offline' || n.status === 'degraded' || n.status === 'unconfigured',
  ).length;

  return {
    auditId: `audit-${nowMs}`,
    executedAt,
    overallScore,
    overallGrade,
    summary: {
      totalMachinesAndNodes: auditedNodes.length,
      onlineNodes,
      standbyNodes,
      offlineOrUnconfiguredNodes,
      vpsNodesCount: input.vpsNodes.length,
      tenantsTotal: input.tenants.length,
      tenantsActiveOrTrial,
      tenantsGraceOrBlocked,
      criticalCount,
      warningCount,
      passedChecks,
    },
    tunnelAudit: {
      enabled: input.config.enabled,
      deployProvider: providerId,
      subdomain: input.config.subdomain || null,
      licenseOnlyMode: input.config.licenseOnlyMode,
      requireNodeToken: input.config.requireNodeToken,
      nodeTokenConfigured: input.config.nodeTokenConfigured,
      cloudflareTokenConfigured: input.config.cloudflareTokenConfigured,
      probe: input.probe,
    },
    instaboxAudit: {
      configured: ibxCfg.configured,
      licenseEnabled: ibxCfg.licenseEnabled,
      machineName: ibxCfg.machineName,
      machineState: input.instabox.machine?.state ?? 'unknown',
      shutdownMode: ibxCfg.shutdownMode,
      autoStopSeconds: ibxCfg.autoStopSeconds,
      activeLeases: input.instabox.activeLeases,
    },
    auditedNodes,
    findings,
  };
}
