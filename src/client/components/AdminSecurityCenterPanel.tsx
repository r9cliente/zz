import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Flag,
  KeyRound,
  Link2,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { ContentSafetyReport } from '../../shared/contentSafety';
import {
  blockAdminIpApi,
  fetchAdminSecurityOverviewApi,
  resolveAdminSecurityReportApi,
  scanAdminTextSafetyApi,
  unblockAdminIpApi,
  updateAdminSecurityConfigApi,
  verifyAdminAuditChainApi,
  type AdminAuditChainVerification,
  type AdminSecurityOverviewPayload,
} from '../api';

const EVENT_LABELS: Record<string, string> = {
  invalid_license: 'Chave de licença inválida',
  invalid_webhook_sig: 'Assinatura de webhook inválida',
  blocked_content: 'Conteúdo suspeito bloqueado',
  anti_fraud_block: 'Tentativa de duplicidade / autoindicação',
  ip_auto_blocked: 'IP bloqueado automaticamente',
  ip_manual_blocked: 'IP bloqueado manualmente',
  ip_unblocked: 'IP desbloqueado',
  unauthorized_admin: 'Acesso administrativo negado',
  escrow_risk_hold: 'Pagamento retido por alto risco',
  pix_config_change: 'Configuração PIX / webhook alterada',
  partner_payout_change: 'Dados de pagamento de parceiro alterados',
  content_report_submitted: 'Denúncia da comunidade registrada',
  content_quarantined: 'Item colocado em quarentena automática',
  content_report_resolved: 'Denúncia revisada pelo Super Admin',
};

const TARGET_TYPE_LABELS: Record<string, string> = {
  shift: 'Chamado público',
  job: 'Vaga',
  freelancer: 'Perfil freelancer',
};

function formatDateBR(iso: string | null): string {
  if (!iso) return 'Permanente';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminSecurityCenterPanel() {
  const [overview, setOverview] = useState<AdminSecurityOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingCfg, setSavingCfg] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [blockIpInput, setBlockIpInput] = useState('');
  const [blockReasonInput, setBlockReasonInput] = useState('');
  const [blockDurationInput, setBlockDurationInput] = useState('60');
  const [blocking, setBlocking] = useState(false);
  const [unblockingIp, setUnblockingIp] = useState<string | null>(null);

  const [scanText, setScanText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ContentSafetyReport | null>(null);

  const [draftThreshold, setDraftThreshold] = useState('8');
  const [draftDuration, setDraftDuration] = useState('15');
  const [draftWindow, setDraftWindow] = useState('10');
  const [draftQuarantine, setDraftQuarantine] = useState('3');

  const [verifyingChain, setVerifyingChain] = useState(false);
  const [chainCheck, setChainCheck] = useState<AdminAuditChainVerification | null>(null);
  const [resolvingReportId, setResolvingReportId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminSecurityOverviewApi();
      setOverview(data);
      setChainCheck(data.auditChainStatus ?? null);
      setDraftThreshold(String(data.config.autoBlockThreshold));
      setDraftDuration(String(data.config.autoBlockDurationMinutes));
      setDraftWindow(String(data.config.windowMinutes));
      setDraftQuarantine(String(data.config.autoQuarantineThreshold ?? 3));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar Central de Segurança.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleToggleAutoBlock = async () => {
    if (!overview || savingCfg) return;
    setSavingCfg(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await updateAdminSecurityConfigApi({
        autoBlockEnabled: !overview.config.autoBlockEnabled,
      });
      setOverview(res.overview);
      setFeedback(
        res.config.autoBlockEnabled
          ? 'Bloqueio automático de IPs ativado.'
          : 'Bloqueio automático de IPs pausado.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar configuração.');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleSaveThresholds = async (e: FormEvent) => {
    e.preventDefault();
    if (savingCfg) return;
    setSavingCfg(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await updateAdminSecurityConfigApi({
        autoBlockThreshold: Number(draftThreshold),
        autoBlockDurationMinutes: Number(draftDuration),
        windowMinutes: Number(draftWindow),
        autoQuarantineThreshold: Number(draftQuarantine),
      });
      setOverview(res.overview);
      setDraftThreshold(String(res.config.autoBlockThreshold));
      setDraftDuration(String(res.config.autoBlockDurationMinutes));
      setDraftWindow(String(res.config.windowMinutes));
      setDraftQuarantine(String(res.config.autoQuarantineThreshold ?? 3));
      setFeedback('Limites de proteção automática e quarentena atualizados.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar limites.');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleVerifyChain = async () => {
    setVerifyingChain(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const result = await verifyAdminAuditChainApi();
      setChainCheck(result);
      setFeedback(
        result.valid
          ? `Integridade confirmada: ${result.checkedCount} registro(s) encadeado(s) sem alteração.`
          : `Alerta: possível adulteração detectada no registro #${result.brokenAtSeq ?? '?'}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao verificar integridade dos registros.');
    } finally {
      setVerifyingChain(false);
    }
  };

  const handleResolveReport = async (reportId: string, decision: 'approve' | 'remove') => {
    setResolvingReportId(reportId);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await resolveAdminSecurityReportApi(reportId, decision);
      setOverview(res.overview);
      setChainCheck(res.overview.auditChainStatus ?? null);
      setFeedback(
        decision === 'approve'
          ? 'Denúncia encerrada e item liberado novamente na listagem.'
          : 'Denúncia confirmada e item mantido oculto por segurança.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao resolver denúncia.');
    } finally {
      setResolvingReportId(null);
    }
  };

  const handleManualBlock = async (e: FormEvent) => {
    e.preventDefault();
    if (blocking || !blockIpInput.trim()) return;
    setBlocking(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const dur = blockDurationInput === 'permanent' ? null : Number(blockDurationInput);
      const res = await blockAdminIpApi({
        ip: blockIpInput.trim(),
        reason: blockReasonInput.trim() || 'Bloqueado manualmente pelo Super Admin.',
        durationMinutes: Number.isFinite(dur) ? dur : null,
      });
      setOverview(res.overview);
      setBlockIpInput('');
      setBlockReasonInput('');
      setFeedback(`Endereço ${res.entry.ip} adicionado à lista de bloqueio.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao bloquear IP.');
    } finally {
      setBlocking(false);
    }
  };

  const handleUnblock = async (ip: string) => {
    setUnblockingIp(ip);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await unblockAdminIpApi(ip);
      setOverview(res.overview);
      setFeedback(`Endereço ${ip} desbloqueado com sucesso.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao desbloquear IP.');
    } finally {
      setUnblockingIp(null);
    }
  };

  const handleScanText = async (e: FormEvent) => {
    e.preventDefault();
    if (!scanText.trim() || scanning) return;
    setScanning(true);
    setErrorMsg(null);
    try {
      const report = await scanAdminTextSafetyApi(scanText);
      setScanResult(report);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao analisar texto.');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="admin-security-center-panel">
      {/* Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#009966] dark:text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            Proteção Fase 2 Ativa
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950 dark:text-slate-50">
            Central de Segurança, Antifraude e Rede
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
            Monitore bloqueios de IPs, integridade encadeada da auditoria, retenções automáticas por risco de pagamento, denúncias com quarentena e filtro de conteúdo suspeito.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </section>

      {feedback && (
        <div
          role="status"
          className="px-4 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-2.5 text-xs font-medium text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {overview && (
        <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">IPs bloqueados</p>
            <p className="text-lg font-extrabold font-mono text-slate-900 dark:text-slate-50 tabular-nums mt-0.5">
              {overview.stats.activeBlocks}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Eventos (24h)</p>
            <p className="text-lg font-extrabold font-mono text-slate-900 dark:text-slate-50 tabular-nums mt-0.5">
              {overview.stats.eventsLast24h}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Fraudes barradas</p>
            <p className="text-lg font-extrabold font-mono text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
              {overview.stats.blockedContentLast24h}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Licenças inválidas</p>
            <p className="text-lg font-extrabold font-mono text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
              {overview.stats.invalidLicensesLast24h}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Retidos por risco</p>
            <p className="text-lg font-extrabold font-mono text-red-600 dark:text-red-400 tabular-nums mt-0.5">
              {overview.stats.heldForRiskLast24h ?? 0}
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Denúncias abertas</p>
            <p className="text-lg font-extrabold font-mono text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">
              {overview.stats.openReports ?? 0}
            </p>
          </div>
        </section>
      )}

      {/* Phase 2: Audit Chain Integrity & PIX/Escrow safeguards */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-[#009966] dark:text-emerald-400" />
                Auditoria Encadeada (À Prova de Adulteração)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Cada evento de segurança é ligado ao anterior por assinatura digital, permitindo detectar qualquer edição manual no histórico.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleVerifyChain()}
              disabled={verifyingChain}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#009966] hover:bg-emerald-800 rounded-lg cursor-pointer shrink-0 disabled:opacity-50"
            >
              {verifyingChain ? 'Verificando...' : 'Verificar integridade'}
            </button>
          </div>
          {chainCheck && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-col gap-1 ${
                chainCheck.valid
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-red-300 bg-red-50/80 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
              }`}
            >
              <span className="font-bold flex items-center gap-1.5">
                {chainCheck.valid ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                )}
                {chainCheck.valid
                  ? `Histórico íntegro (${chainCheck.checkedCount} registro(s) verificado(s))`
                  : `Falha de integridade no registro #${chainCheck.brokenAtSeq ?? '?'}`}
              </span>
              <span className="text-[11px] font-mono opacity-80 truncate">
                Assinatura atual: {chainCheck.headHash.slice(0, 24)}…
              </span>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-[#009966] dark:text-emerald-400" />
            Risco de Escrow & Confirmação Extra PIX
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Pagamentos automáticos de freelas com pontuação de risco elevada (≥ 70/100) são pausados automaticamente e movidos para revisão manual antes da liberação.
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Alterações sensíveis em webhook PIX e dados de pagamento de parceiros registram evento crítico na auditoria encadeada e suportam confirmação extra por código único de 6 dígitos (validade de 10 minutos e limite de tentativas).
          </p>
        </div>
      </section>

      {/* Active protections overview */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Auto-block rules */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Bloqueio Automático de IPs Abusivos
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Suspende temporariamente IPs que repetirem tentativas inválidas de licença, conteúdo malicioso ou abuso de cadastro.
              </p>
            </div>
            {overview && (
              <button
                type="button"
                disabled={savingCfg}
                onClick={() => void handleToggleAutoBlock()}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
                  overview.config.autoBlockEnabled
                    ? 'bg-[#009966] text-white hover:bg-emerald-800'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300'
                }`}
              >
                {overview.config.autoBlockEnabled ? 'Ativo' : 'Pausado'}
              </button>
            )}
          </div>

          <form onSubmit={handleSaveThresholds} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <span>Tentativas</span>
              <input
                type="number"
                min={3}
                max={100}
                value={draftThreshold}
                onChange={(e) => setDraftThreshold(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </label>
            <label className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <span>Janela (min)</span>
              <input
                type="number"
                min={1}
                max={120}
                value={draftWindow}
                onChange={(e) => setDraftWindow(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </label>
            <label className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <span>Bloqueio (min)</span>
              <input
                type="number"
                min={1}
                max={1440}
                value={draftDuration}
                onChange={(e) => setDraftDuration(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </label>
            <label className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <span>Quarentena</span>
              <input
                type="number"
                min={2}
                max={20}
                value={draftQuarantine}
                onChange={(e) => setDraftQuarantine(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </label>
            <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Limite JSON global em <strong>2 MB</strong>; quarentena automática após <strong>{draftQuarantine}</strong> denúncias distintas.
              </span>
              <button
                type="submit"
                disabled={savingCfg}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
              >
                Salvar limites
              </button>
            </div>
          </form>
        </div>

        {/* Manual IP Block form */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Ban className="w-4 h-4 text-red-600 dark:text-red-400" />
              Bloquear IP Manualmente
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Super Admins autenticados continuam com acesso garantido para evitar bloqueio acidental.
            </p>
          </div>

          <form onSubmit={handleManualBlock} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={blockIpInput}
                onChange={(e) => setBlockIpInput(e.target.value)}
                placeholder="Ex: 203.0.113.42"
                className="px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              <select
                value={blockDurationInput}
                onChange={(e) => setBlockDurationInput(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                <option value="15">15 minutos</option>
                <option value="60">1 hora</option>
                <option value="1440">24 horas</option>
                <option value="10080">7 dias</option>
                <option value="permanent">Permanente</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={blockReasonInput}
                onChange={(e) => setBlockReasonInput(e.target.value)}
                placeholder="Motivo do bloqueio (opcional)"
                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              <button
                type="submit"
                disabled={blocking || !blockIpInput.trim()}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
              >
                {blocking ? 'Bloqueando...' : 'Bloquear'}
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Blocked IP list */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            IPs bloqueados ativos ({overview?.blockedIps.length ?? 0})
          </h3>
        </div>
        {!overview || overview.blockedIps.length === 0 ? (
          <p className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
            Nenhum IP bloqueado neste momento.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {overview.blockedIps.map((entry) => (
              <li
                key={entry.ip}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {entry.ip}
                    </code>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {entry.source === 'auto' ? 'Automático' : 'Manual'}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Expira: {formatDateBR(entry.expiresAt)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{entry.reason}</p>
                </div>
                <button
                  type="button"
                  disabled={unblockingIp === entry.ip}
                  onClick={() => void handleUnblock(entry.ip)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg hover:bg-emerald-100 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Trash2 className="w-3 h-3" />
                  {unblockingIp === entry.ip ? 'Liberando...' : 'Desbloquear'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Community Reports & Auto-Quarantine Queue */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Flag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Fila de Denúncias & Quarentena ({overview?.stats.openReports ?? 0} aberta(s) · {overview?.stats.quarantinedItems ?? 0} oculto(s))
          </h3>
        </div>
        {!overview || (overview.reports ?? []).length === 0 ? (
          <p className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
            Nenhuma denúncia registrada até o momento.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {overview.reports.map((rep) => (
              <li
                key={rep.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {TARGET_TYPE_LABELS[rep.targetType] || rep.targetType}: {rep.targetLabel}
                    </span>
                    {rep.quarantined && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">
                        Em quarentena
                      </span>
                    )}
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {rep.status === 'open'
                        ? 'Aguardando revisão'
                        : rep.status === 'approved_kept'
                          ? 'Liberado'
                          : 'Removido'}
                    </span>
                    <span className="text-[11px] text-slate-400">{formatDateBR(rep.createdAt)}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{rep.reason}</p>
                  {rep.details && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{rep.details}</p>
                  )}
                </div>
                {rep.status === 'open' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={resolvingReportId === rep.id}
                      onClick={() => void handleResolveReport(rep.id, 'approve')}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                    >
                      Aprovar / Liberar
                    </button>
                    <button
                      type="button"
                      disabled={resolvingReportId === rep.id}
                      onClick={() => void handleResolveReport(rep.id, 'remove')}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg hover:bg-red-100 cursor-pointer disabled:opacity-50"
                    >
                      Remover
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Live Content Safety Tester */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ScanSearch className="w-4 h-4 text-[#009966] dark:text-emerald-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Testador do Filtro de Golpes, Links Suspeitos e Dados Sensíveis
          </h3>
        </div>
        <form onSubmit={handleScanText} className="space-y-2.5">
          <textarea
            rows={2}
            value={scanText}
            onChange={(e) => setScanText(e.target.value)}
            placeholder="Cole um texto, vaga ou mensagem para testar se o filtro automático detectaria links suspeitos, golpes, CPF ou cartão..."
            className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Ativo automaticamente em vagas, perfis de freelancers, chamados públicos e cadastro de afiliados.
            </span>
            <button
              type="submit"
              disabled={scanning || !scanText.trim()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#009966] hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
            >
              {scanning ? 'Analisando...' : 'Analisar texto'}
            </button>
          </div>
        </form>
        {scanResult && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1 ${
              scanResult.blocked
                ? 'border-red-300 bg-red-50/80 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
                : !scanResult.safe
                  ? 'border-amber-300 bg-amber-50/80 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                  : 'border-emerald-300 bg-emerald-50/80 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
            }`}
          >
            <p className="font-bold flex items-center gap-1.5">
              {scanResult.blocked ? (
                <ShieldAlert className="w-4 h-4" />
              ) : !scanResult.safe ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {scanResult.blocked
                ? `Bloqueado automaticamente (risco ${scanResult.riskScore}/100)`
                : !scanResult.safe
                  ? `Alerta moderado (risco ${scanResult.riskScore}/100)`
                  : 'Texto seguro — nenhum risco encontrado.'}
            </p>
            {scanResult.findings.map((f, i) => (
              <p key={i} className="text-[11px]">
                • {f.message}
              </p>
            ))}
          </div>
        )}
      </section>

      {/* Recent Security Events */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Últimos eventos de segurança ({overview?.events.length ?? 0})
          </h3>
        </div>
        {!overview || overview.events.length === 0 ? (
          <p className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
            Nenhum evento registrado até o momento.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {overview.events.slice(0, 40).map((ev) => (
              <li key={ev.id} className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        ev.severity === 'critical'
                          ? 'bg-red-500'
                          : ev.severity === 'warning'
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                    />
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {EVENT_LABELS[ev.kind] || ev.kind}
                    </span>
                    <code className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {ev.ip}
                    </code>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {ev.summary}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {formatDateBR(ev.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
