import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  getEscrowCountdownLabel,
  type DisputeResolution,
} from '../../shared/publicFreelanceEscrow';
import {
  fetchAdminEscrowOverviewApi,
  resolveAdminEscrowShiftApi,
  runAdminEscrowSweepApi,
  updateAdminEscrowConfigApi,
  type AdminEscrowOverviewPayload,
} from '../api';

function formatBRL(v: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    Number.isFinite(v) ? v : 0,
  );
}

export const AdminFreelanceEscrowPanel: React.FC = () => {
  const [data, setData] = useState<AdminEscrowOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // Editable config fields
  const [enabled, setEnabled] = useState(true);
  const [allowPublicListing, setAllowPublicListing] = useState(true);
  const [autoReleaseEnabled, setAutoReleaseEnabled] = useState(true);
  const [holdDays, setHoldDays] = useState('3');
  const [platformFeePercent, setPlatformFeePercent] = useState('10');
  const [minShiftRateBRL, setMinShiftRateBRL] = useState('60');
  const [maxWorkersPerRequest, setMaxWorkersPerRequest] = useState('20');
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});

  const syncForm = (ov: AdminEscrowOverviewPayload) => {
    setEnabled(ov.config.enabled);
    setAllowPublicListing(ov.config.allowPublicListing);
    setAutoReleaseEnabled(ov.config.autoReleaseEnabled);
    setHoldDays(String(ov.config.holdDays));
    setPlatformFeePercent(String(ov.config.platformFeePercent));
    setMinShiftRateBRL(String(ov.config.minShiftRateBRL));
    setMaxWorkersPerRequest(String(ov.config.maxWorkersPerRequest));
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const ov = await fetchAdminEscrowOverviewApi();
      setData(ov);
      syncForm(ov);
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Falha ao carregar configurações de Escrow.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await updateAdminEscrowConfigApi({
        enabled,
        allowPublicListing,
        autoReleaseEnabled,
        holdDays: Number(holdDays),
        platformFeePercent: Number(platformFeePercent),
        minShiftRateBRL: Number(minShiftRateBRL),
        maxWorkersPerRequest: Number(maxWorkersPerRequest),
      });
      setData(res.overview);
      syncForm(res.overview);
      setNotice({
        tone: 'ok',
        text: `Configurações salvas! Retenção atual: ${res.config.holdDays} dia(s), taxa ${res.config.platformFeePercent}%.`,
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar regras.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleResolve = async (shiftId: string, resolution: DisputeResolution) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await resolveAdminEscrowShiftApi(shiftId, {
        resolution,
        adminNote: adminNotes[shiftId] || undefined,
      });
      setData(res.overview);
      setNotice({ tone: 'ok', text: 'Movimentação financeira atualizada com sucesso.' });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao resolver Escrow.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSweep = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await runAdminEscrowSweepApi();
      setData(res.overview);
      const heldCount = res.sweep.heldForRiskIds?.length ?? 0;
      setNotice({
        tone: heldCount > 0 ? 'error' : 'ok',
        text:
          res.sweep.releasedCount > 0 || heldCount > 0
            ? `${res.sweep.releasedCount} pagamento(s) liberado(s) automaticamente e ${heldCount} retido(s) por alto risco para revisão manual.`
            : 'Nenhum pagamento vencido aguardando liberação no momento.',
      });
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao executar liberação automática.',
      });
    } finally {
      setBusy(false);
    }
  };

  const actionShifts = (data?.shifts ?? []).filter(
    (s) => s.escrowStatus === 'em_disputa' || s.escrowStatus === 'retido',
  );

  return (
    <div className="space-y-6" data-testid="admin-freelance-escrow-panel">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <span>Marketplace Público de Freelas & Retenção (Escrow)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure o prazo de retenção anti-fraude (padrão 3 dias), liberação automática, taxas e disputas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSweep()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Executar Liberação Auto</span>
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            notice.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Retido na plataforma</p>
          <p className="text-xl font-bold text-amber-600 font-mono mt-1">
            {formatBRL(data?.totals.heldAmountBRL ?? 0)}
          </p>
          <p className="text-[11px] text-slate-400">{data?.totals.heldCount ?? 0} chamado(s)</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Em disputa</p>
          <p className="text-xl font-bold text-rose-600 font-mono mt-1">
            {formatBRL(data?.totals.disputedAmountBRL ?? 0)}
          </p>
          <p className="text-[11px] text-slate-400">{data?.totals.disputedCount ?? 0} aberta(s)</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Liberados auto</p>
          <p className="text-xl font-bold text-emerald-600 font-mono mt-1">
            {data?.totals.autoReleasedCount ?? 0}
          </p>
          <p className="text-[11px] text-slate-400">{data?.totals.openPublicShifts ?? 0} abertos agora</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Receita de taxas</p>
          <p className="text-xl font-bold text-sky-600 font-mono mt-1">
            {formatBRL(data?.totals.platformFeeRevenueBRL ?? 0)}
          </p>
          <p className="text-[11px] text-slate-400">Taxa atual: {data?.config.platformFeePercent ?? 10}%</p>
        </div>
      </div>

      {/* Config Form */}
      <form
        onSubmit={handleSaveConfig}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-emerald-600" />
          <span>Regras Globais de Retenção & Marketplace Público</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
            <span className="text-xs font-semibold">Marketplace ativo</span>
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
          </label>
          <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
            <span className="text-xs font-semibold">Exibir em /freelas</span>
            <input type="checkbox" checked={allowPublicListing} onChange={(e) => setAllowPublicListing(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
          </label>
          <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer">
            <span className="text-xs font-semibold">Liberação automática</span>
            <input type="checkbox" checked={autoReleaseEnabled} onChange={(e) => setAutoReleaseEnabled(e.target.checked)} className="w-4 h-4 accent-emerald-600" />
          </label>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Dias de retenção (1–30)</span>
            <input
              type="number"
              min={1}
              max={30}
              value={holdDays}
              onChange={(e) => setHoldDays(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Taxa plataforma (%)</span>
            <input
              type="number"
              step="0.5"
              min={0}
              max={30}
              value={platformFeePercent}
              onChange={(e) => setPlatformFeePercent(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Diária mínima (R$)</span>
            <input
              type="number"
              min={20}
              max={2000}
              value={minShiftRateBRL}
              onChange={(e) => setMinShiftRateBRL(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Máx. pessoas/chamado</span>
            <input
              type="number"
              min={1}
              max={50}
              value={maxWorkersPerRequest}
              onChange={(e) => setMaxWorkersPerRequest(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
          >
            {busy ? 'Salvando...' : 'Salvar Regras de Escrow'}
          </button>
        </div>
      </form>

      {/* Dispute & Held Escrow Queue */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-500" />
          <span>Fila de Retenção & Disputas ({actionShifts.length})</span>
        </h3>
        {actionShifts.length === 0 ? (
          <p className="text-xs text-slate-400">Nenhum valor retido ou disputa pendente.</p>
        ) : (
          <div className="space-y-3">
            {actionShifts.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{s.roleTitle}</p>
                    <p className="text-xs text-slate-500">
                      {s.tenantName} · Bruto {formatBRL(s.grossTotalBRL)} · Repasse {formatBRL(s.netPayoutBRL)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {s.riskAssessment && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold font-mono ${
                          s.riskAssessment.level === 'alto'
                            ? 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300'
                            : s.riskAssessment.level === 'medio'
                              ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        }`}
                      >
                        Risco {s.riskAssessment.score}/100 ({s.riskAssessment.level})
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                        s.escrowStatus === 'em_disputa'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {s.escrowStatus === 'em_disputa' ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Em disputa</span>
                        </>
                      ) : (
                        <span>{getEscrowCountdownLabel(s.holdReleaseAt) || 'Retido'}</span>
                      )}
                    </span>
                  </div>
                </div>
                {s.riskAssessment && s.riskAssessment.reasons.length > 0 && (
                  <p className="text-[11px] bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 rounded-lg px-3 py-1.5">
                    <strong>Sinais de risco:</strong> {s.riskAssessment.reasons.join(' · ')}
                  </p>
                )}
                {s.dispute?.reason && (
                  <p className="text-xs bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 rounded-lg px-3 py-2">
                    <strong>Motivo ({s.dispute.openedBy}):</strong> {s.dispute.reason}
                  </p>
                )}
                <input
                  value={adminNotes[s.id] ?? ''}
                  onChange={(e) => setAdminNotes((p) => ({ ...p, [s.id]: e.target.value }))}
                  placeholder="Nota administrativa opcional..."
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResolve(s.id, 'liberar_freela')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Liberar ao Freela
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResolve(s.id, 'dividir_50_50')}
                    className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Dividir 50/50
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResolve(s.id, 'reembolsar_tenant')}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Reembolsar Empresa
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ledger */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Histórico de Movimentações Escrow ({data?.ledger.length ?? 0})
        </h3>
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {(data?.ledger ?? []).map((entry) => (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{entry.shiftTitle}</p>
                <p className="text-[11px] text-slate-500">{entry.note}</p>
              </div>
              <div className="text-right font-mono shrink-0">
                <p className="font-bold text-slate-900 dark:text-white">{formatBRL(entry.grossAmountBRL)}</p>
                <p className="text-[10px] text-emerald-600">Taxa {formatBRL(entry.platformFeeBRL)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
