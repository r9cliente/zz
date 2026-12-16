import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Info,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  AuditedMachineItem,
  FleetAuditFinding,
  LicenseFleetAuditReport,
} from '../../shared/licenseFleetAudit';

interface AdminLicenseFleetAuditCardProps {
  report: LicenseFleetAuditReport | null;
  running: boolean;
  onRunAudit: () => void;
}

const SOURCE_LABELS: Record<AuditedMachineItem['source'], string> = {
  license_fleet: 'Frota Licenças',
  instabox: 'Instabox API',
  studio_vps: 'VPS Studio',
};

function statusBadgeClass(status: AuditedMachineItem['status']): string {
  switch (status) {
    case 'online':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'standby':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'degraded':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'unconfigured':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    default:
      return 'bg-red-50 text-red-800 border-red-200';
  }
}

function statusLabel(status: AuditedMachineItem['status']): string {
  switch (status) {
    case 'online':
      return 'Online';
    case 'standby':
      return 'Standby';
    case 'degraded':
      return 'Degradado';
    case 'unconfigured':
      return 'Aguardando config';
    default:
      return 'Offline';
  }
}

function severityRowClass(severity: FleetAuditFinding['severity']): string {
  switch (severity) {
    case 'critical':
      return 'bg-red-50/80 border-red-200 text-red-950';
    case 'warning':
      return 'bg-amber-50/80 border-amber-200 text-amber-950';
    case 'ok':
      return 'bg-emerald-50/60 border-emerald-200 text-emerald-950';
    default:
      return 'bg-slate-50 border-slate-200 text-slate-800';
  }
}

export function AdminLicenseFleetAuditCard({
  report,
  running,
  onRunAudit,
}: AdminLicenseFleetAuditCardProps) {
  if (!report) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Auditoria Completa das Máquinas e Nós da Frota de Licenças
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Inspeciona isolamento LICENSE_ONLY_MODE, subdomínio Cloudflare, tokens, heartbeats das
            máquinas da empresa, máquina Instabox, nós VPS do Studio e integridade das chaves de
            licença.
          </p>
        </div>
        <button
          type="button"
          onClick={onRunAudit}
          disabled={running}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
          {running ? 'Auditando frota...' : 'Executar auditoria completa'}
        </button>
      </section>
    );
  }

  const gradeBadge =
    report.overallGrade === 'saudavel'
      ? { label: 'Frota Saudável', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' }
      : report.overallGrade === 'atencao'
        ? { label: 'Atenção Recomendada', cls: 'bg-amber-50 text-amber-900 border-amber-200' }
        : { label: 'Ação Crítica Necessária', cls: 'bg-red-50 text-red-800 border-red-200' };

  const orderedFindings = [...report.findings].sort((a, b) => {
    const rank: Record<FleetAuditFinding['severity'], number> = {
      critical: 0,
      warning: 1,
      info: 2,
      ok: 3,
    };
    return rank[a.severity] - rank[b.severity];
  });

  return (
    <section
      aria-label="Relatório de auditoria completa da frota de licenças"
      className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Relatório de Auditoria Completa — Máquinas & Nós de Licenças
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${gradeBadge.cls}`}
            >
              {gradeBadge.label} · {report.overallScore}/100
            </span>
          </div>
          <p className="text-[11px] text-slate-500 font-mono">
            Executada em {new Date(report.executedAt).toLocaleString('pt-BR')} · Provedor alvo:{' '}
            {report.tunnelAudit.deployProvider} · Subdomínio:{' '}
            {report.tunnelAudit.subdomain ?? 'não configurado'}
          </p>
        </div>

        <button
          type="button"
          onClick={onRunAudit}
          disabled={running}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${running ? 'animate-spin' : ''}`} />
          {running ? 'Reauditando...' : 'Reexecutar auditoria'}
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-[11px] text-slate-500">Máquinas & Nós Auditados</p>
          <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">
            {report.summary.totalMachinesAndNodes}
          </p>
          <p className="text-[11px] text-slate-600">
            {report.summary.onlineNodes} online · {report.summary.standbyNodes} standby ·{' '}
            {report.summary.offlineOrUnconfiguredNodes} alerta/off
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-[11px] text-slate-500">Base de Licenças (Tenants)</p>
          <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">
            {report.summary.tenantsActiveOrTrial} / {report.summary.tenantsTotal}
          </p>
          <p className="text-[11px] text-slate-600">
            {report.summary.tenantsGraceOrBlocked} carência/suspensa/expirada
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-[11px] text-slate-500">Achados de Segurança & Rede</p>
          <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">
            {report.summary.criticalCount} críticos · {report.summary.warningCount} alertas
          </p>
          <p className="text-[11px] text-emerald-700 font-medium">
            {report.summary.passedChecks} verificações aprovadas
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-[11px] text-slate-500">Isolamento & Instabox</p>
          <p className="text-sm font-bold text-slate-900 mt-1">
            {report.tunnelAudit.licenseOnlyMode ? 'LICENSE_ONLY ativo' : 'Isolamento desativado'}
          </p>
          <p className="text-[11px] text-slate-600 font-mono">
            Instabox ({report.instaboxAudit.machineName}):{' '}
            {report.instaboxAudit.configured ? report.instaboxAudit.machineState : 'sem chave API'}
          </p>
        </div>
      </div>

      {/* Audited Machines Table */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Server className="w-3.5 h-3.5 text-emerald-700" />
          <span>Inventário de Máquinas e Nós ({report.auditedNodes.length})</span>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                <th className="py-2 px-3 font-semibold">Máquina / Nó</th>
                <th className="py-2 px-3 font-semibold">Origem</th>
                <th className="py-2 px-3 font-semibold">Host / Domínio</th>
                <th className="py-2 px-3 font-semibold">Status</th>
                <th className="py-2 px-3 font-semibold">Saúde</th>
                <th className="py-2 px-3 font-semibold">Observações da Auditoria</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {report.auditedNodes.map((node) => (
                <tr key={`${node.source}-${node.id}`} className="hover:bg-slate-50/60">
                  <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                    {node.label}
                    <span className="ml-1.5 text-[10px] font-mono text-slate-400">
                      {node.osOrProvider}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-[11px] text-slate-600 whitespace-nowrap">
                    {SOURCE_LABELS[node.source]}
                  </td>
                  <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                    {node.hostname}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${statusBadgeClass(node.status)}`}
                    >
                      {statusLabel(node.status)}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-mono text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                    {node.healthScore}%
                  </td>
                  <td className="py-2 px-3 text-[11px] text-slate-600">
                    {node.issues.length === 0 ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Sem pendências
                      </span>
                    ) : (
                      <span>{node.issues.join(' ')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Findings Checklist */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-slate-800">
          Checklist & Recomendações ({orderedFindings.length} itens verificados)
        </p>
        <div className="space-y-2">
          {orderedFindings.map((item) => (
            <div
              key={item.id}
              className={`rounded-lg border p-3 text-xs flex items-start gap-2.5 ${severityRowClass(item.severity)}`}
            >
              {item.severity === 'critical' ? (
                <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              ) : item.severity === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              ) : item.severity === 'ok' ? (
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5 min-w-0">
                <p className="font-bold">{item.title}</p>
                <p className="opacity-90">{item.detail}</p>
                {item.severity !== 'ok' && (
                  <p className="text-[11px] font-semibold pt-0.5">
                    Ação recomendada: {item.recommendation}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
