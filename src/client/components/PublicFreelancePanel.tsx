import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  ON_DEMAND_CATEGORIES,
  ON_DEMAND_CATEGORY_MAP,
  calculateShiftEscrowAmounts,
  getEscrowCountdownLabel,
  type EscrowStatus,
  type OnDemandTradeCategory,
  type ShiftRequestRecord,
  type ShiftUrgency,
} from '../../shared/publicFreelanceEscrow';
import {
  acceptShiftWorkerApi,
  completeShiftIntoEscrowApi,
  createShiftRequestApi,
  fetchTenantShiftsApi,
  openShiftDisputeApi,
  type TenantFreelanceShiftsPayload,
} from '../api';

export interface PublicFreelancePanelProps {
  tenantId: string;
  companyName: string;
  isSuperAdmin: boolean;
  refreshSignal?: number;
  onStatsChange?: (stats: { openShifts: number }) => void;
  onNotify?: (tone: 'ok' | 'error', text: string) => void;
}

const URGENCY_META: Record<ShiftUrgency, { label: string; className: string }> = {
  urgente_hoje: {
    label: 'Urgente hoje',
    className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
  em_24h: {
    label: 'Em 24h',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  agendado: {
    label: 'Agendado',
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

const ESCROW_BADGE: Record<EscrowStatus, { label: string; className: string }> = {
  aguardando_inicio: {
    label: 'Aguardando',
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  em_garantia: {
    label: 'Garantia ativa',
    className: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  },
  retido: {
    label: 'Retido em Escrow',
    className: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300',
  },
  em_disputa: {
    label: 'Em disputa',
    className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  },
  liberado_auto: {
    label: 'Pago automaticamente',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  liberado_manual: {
    label: 'Liberado pelo Admin',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  reembolsado: {
    label: 'Reembolsado',
    className: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  dividido: {
    label: 'Dividido 50/50',
    className: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
  },
};

function formatBRL(v: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    Number.isFinite(v) ? v : 0,
  );
}

export const PublicFreelancePanel: React.FC<PublicFreelancePanelProps> = ({
  tenantId,
  companyName,
  isSuperAdmin,
  refreshSignal = 0,
  onStatsChange,
  onNotify,
}) => {
  const [data, setData] = useState<TenantFreelanceShiftsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<OnDemandTradeCategory | 'all'>('all');
  const [search, setSearch] = useState('');

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedShiftId, setSelectedShiftId] = useState<string | null>(null);
  const [disputeShift, setDisputeShift] = useState<ShiftRequestRecord | null>(null);
  const [disputeReason, setDisputeReason] = useState('');

  // Create Shift form
  const [category, setCategory] = useState<OnDemandTradeCategory>('restaurante_cozinha');
  const [roleTitle, setRoleTitle] = useState('');
  const [description, setDescription] = useState('');
  const [quantityNeeded, setQuantityNeeded] = useState('2');
  const [ratePerWorkerBRL, setRatePerWorkerBRL] = useState('180');
  const [shiftDate, setShiftDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shiftHours, setShiftHours] = useState('18:00 às 00:00');
  const [city, setCity] = useState('São Paulo, SP');
  const [neighborhood, setNeighborhood] = useState('');
  const [urgency, setUrgency] = useState<ShiftUrgency>('urgente_hoje');

  const notify = useCallback(
    (tone: 'ok' | 'error', text: string) => onNotify?.(tone, text),
    [onNotify],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await fetchTenantShiftsApi({ category: categoryFilter, search });
      setData(snap);
      onStatsChange?.({ openShifts: snap.stats.openShifts });
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Falha ao carregar chamados rápidos.');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, search, notify, onStatsChange]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadData();
    }, 150);
    return () => window.clearTimeout(t);
  }, [loadData, tenantId, refreshSignal]);

  const holdDays = data?.config.holdDays ?? 3;
  const feePercent = data?.config.platformFeePercent ?? 10;

  const escrowPreview = useMemo(
    () =>
      calculateShiftEscrowAmounts(
        Number(quantityNeeded || 1),
        Number(ratePerWorkerBRL || 0),
        feePercent,
      ),
    [quantityNeeded, ratePerWorkerBRL, feePercent],
  );

  const selectedShift = useMemo(
    () => (selectedShiftId ? (data?.shifts.find((s) => s.id === selectedShiftId) ?? null) : null),
    [data, selectedShiftId],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createShiftRequestApi({
        category,
        roleTitle: roleTitle.trim(),
        description: description.trim(),
        quantityNeeded: Number(quantityNeeded || 1),
        ratePerWorkerBRL: Number(ratePerWorkerBRL || 0),
        shiftDate,
        shiftHours: shiftHours.trim() || '09:00 às 17:00',
        city: city.trim(),
        neighborhood: neighborhood.trim() || 'Centro',
        urgency,
      });
      setCreateOpen(false);
      setRoleTitle('');
      setDescription('');
      setNeighborhood('');
      notify('ok', `Chamado publicado! Pagamento protegido com retenção de ${holdDays} dias.`);
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao solicitar colaboradores.');
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (shiftId: string, appId: string) => {
    setBusy(true);
    try {
      await acceptShiftWorkerApi(shiftId, appId);
      notify('ok', 'Colaborador confirmado no chamado!');
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao confirmar colaborador.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteToEscrow = async (shiftId: string) => {
    setBusy(true);
    try {
      await completeShiftIntoEscrowApi(shiftId);
      notify(
        'ok',
        `Serviço concluído! Valor retido na plataforma por ${holdDays} dias antes da liberação automática.`,
      );
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao encerrar chamado.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeShift) return;
    setBusy(true);
    try {
      await openShiftDisputeApi(disputeShift.id, disputeReason.trim());
      setDisputeShift(null);
      setDisputeReason('');
      notify('ok', 'Contestação aberta! A liberação automática foi pausada para análise do Super Admin.');
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao abrir contestação.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="public-freelance-panel">
      {/* Escrow Protection Banner */}
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Proteção Anti-Fraude · Retenção de {holdDays} dia{holdDays === 1 ? '' : 's'}
            </h2>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
              Solicite garçons, barbeiros, pintores, pedreiros ou ajudantes em minutos. O pagamento fica retido na plataforma por{' '}
              <strong>{holdDays} dia{holdDays === 1 ? '' : 's'}</strong> após a conclusão — se não houver contestação, é{' '}
              <strong>{data?.config.autoReleaseEnabled === false ? 'liberado manualmente' : 'liberado automaticamente'}</strong>.
              Taxa atual: <strong>{feePercent}%</strong>.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/freelas"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-800"
          >
            <span>Abrir Mural Público</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            data-testid="shift-new-btn"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Solicitar Colaborador</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Chamados abertos</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
            {data?.stats.openShifts ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Retido em Escrow</p>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 font-mono">
            {formatBRL(data?.stats.heldEscrowAmountBRL ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Em disputa</p>
          <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 font-mono">
            {data?.stats.disputedShifts ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Pagos / liberados</p>
          <p className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1 font-mono">
            {data?.stats.releasedShifts ?? 0}
          </p>
        </div>
      </div>

      {/* Search & Trade Categories */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar chamados por função, bairro, cidade ou empresa..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar chamados por profissão">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-emerald-600'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            Todas as áreas
          </button>
          {ON_DEMAND_CATEGORIES.map((c) => {
            const active = categoryFilter === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryFilter(c.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-emerald-600'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: active ? '#fff' : c.accentHex }} />
                <span>{c.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Shift Cards */}
      {loading && !data ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : (data?.shifts ?? []).length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <Users className="w-8 h-8 mx-auto text-slate-400" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Nenhum chamado encontrado para esta categoria.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {(data?.shifts ?? []).map((shift) => {
            const cat = ON_DEMAND_CATEGORY_MAP[shift.category];
            const urg = URGENCY_META[shift.urgency];
            const esc = ESCROW_BADGE[shift.escrowStatus];
            const isOwner = shift.ownerTenantId === tenantId || isSuperAdmin;
            const countdown = shift.escrowStatus === 'retido' ? getEscrowCountdownLabel(shift.holdReleaseAt) : '';

            return (
              <article
                key={shift.id}
                data-testid={`shift-card-${shift.id}`}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col gap-3.5 hover:border-emerald-400/60 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold"
                    style={{ backgroundColor: `${cat.accentHex}1A`, color: cat.accentHex }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cat.accentHex }} />
                    {cat.shortLabel}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${urg.className}`}>
                      {shift.urgency === 'urgente_hoje' && <Zap className="w-3 h-3" />}
                      {urg.label}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${esc.className}`}>
                      <Lock className="w-2.5 h-2.5" />
                      {esc.label}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {shift.roleTitle}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{shift.description}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-3 text-xs">
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-slate-400">Vagas</p>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {shift.acceptedCount}/{shift.quantityNeeded}
                    </p>
                    <p className="text-[10px] text-slate-500">{shift.applicationsCount} candidatos</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-slate-400">Diária / pessoa</p>
                    <p className="font-bold text-emerald-700 dark:text-emerald-400 font-mono">
                      {formatBRL(shift.ratePerWorkerBRL)}
                    </p>
                    <p className="text-[10px] text-slate-500">Total {formatBRL(shift.grossTotalBRL)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-slate-400">Retenção</p>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      {shift.holdDaysApplied} dias
                    </p>
                    {countdown && (
                      <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">{countdown}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {shift.neighborhood}, {shift.city}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {shift.shiftDate} · {shift.shiftHours}
                  </span>
                </div>

                {shift.dispute && !shift.dispute.resolvedAt && (
                  <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-[11px] text-rose-800 dark:text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span><strong>Disputa aberta:</strong> {shift.dispute.reason}</span>
                  </div>
                )}

                <div className="pt-2 mt-auto border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedShiftId(shift.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{isOwner ? 'Gerenciar Chamado' : 'Ver Detalhes'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {isOwner &&
                      (shift.status === 'aberto' || shift.status === 'em_andamento') &&
                      shift.acceptedCount > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCompleteToEscrow(shift.id)}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                        >
                          Concluir & Reter ({shift.holdDaysApplied}d)
                        </button>
                      )}
                    {isOwner && shift.escrowStatus === 'retido' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDisputeShift(shift);
                          setDisputeReason('');
                        }}
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        Contestar
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* MODAL: SOLICITAR COLABORADOR RÁPIDO */}
            {createOpen && (
              <div
                className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                aria-label="Solicitar colaborador rápido"
              >
                <form
                  onSubmit={handleCreate}
                  className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
                >
                  <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        Solicitar Colaborador Rápido
                      </h2>
                      <p className="text-xs text-slate-500">
                        Para {companyName} · publicado automaticamente no mural público /freelas
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      aria-label="Fechar"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="p-5 overflow-y-auto space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Categoria *</span>
                        <select
                          value={category}
                          onChange={(e) => {
                            const next = e.target.value as OnDemandTradeCategory;
                            setCategory(next);
                            setRatePerWorkerBRL(String(ON_DEMAND_CATEGORY_MAP[next].suggestedRateBRL));
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                        >
                          {ON_DEMAND_CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>{c.label}</option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Urgência</span>
                        <select
                          value={urgency}
                          onChange={(e) => setUrgency(e.target.value as ShiftUrgency)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                        >
                          <option value="urgente_hoje">Urgente hoje</option>
                          <option value="em_24h">Próximas 24h</option>
                          <option value="agendado">Agendado</option>
                        </select>
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Título do chamado *
                      </span>
                      <input
                        required
                        minLength={4}
                        value={roleTitle}
                        onChange={(e) => setRoleTitle(e.target.value)}
                        placeholder="Ex.: 2 Garçons para turno de hoje à noite"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                      />
                    </label>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Qtd. pessoas</span>
                        <input
                          type="number"
                          min={1}
                          max={data?.config.maxWorkersPerRequest ?? 20}
                          value={quantityNeeded}
                          onChange={(e) => setQuantityNeeded(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Valor/pessoa (R$)</span>
                        <input
                          type="number"
                          min={data?.config.minShiftRateBRL ?? 60}
                          value={ratePerWorkerBRL}
                          onChange={(e) => setRatePerWorkerBRL(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Data</span>
                        <input
                          type="date"
                          value={shiftDate}
                          onChange={(e) => setShiftDate(e.target.value)}
                          className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Horário</span>
                        <input
                          value={shiftHours}
                          onChange={(e) => setShiftHours(e.target.value)}
                          placeholder="18:00 às 00:00"
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Cidade / UF *</span>
                        <input
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="São Paulo, SP"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Bairro / Região</span>
                        <input
                          value={neighborhood}
                          onChange={(e) => setNeighborhood(e.target.value)}
                          placeholder="Ex.: Bela Vista"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Detalhes do turno / serviço *
                      </span>
                      <textarea
                        required
                        minLength={10}
                        rows={3}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Ex.: Tivemos falta de 2 colaboradores, precisa experiência em cozinha rápida..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                      />
                    </label>

                    {/* Live Escrow Preview */}
                    <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Resumo da Retenção Anti-Fraude ({holdDays} dias)</span>
                      </div>
                      <div className="flex justify-between text-slate-700 dark:text-slate-300">
                        <span>Total protegido (Escrow):</span>
                        <strong className="font-mono">{formatBRL(escrowPreview.grossTotalBRL)}</strong>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Taxa da plataforma ({feePercent}%):</span>
                        <span className="font-mono">{formatBRL(escrowPreview.platformFeeBRL)}</span>
                      </div>
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold border-t border-amber-200/80 dark:border-amber-900 pt-1">
                        <span>Repasse automático após {holdDays} dias:</span>
                        <span className="font-mono">{formatBRL(escrowPreview.netPayoutBRL)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 bg-slate-50/70 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {busy ? 'Publicando...' : 'Publicar Chamado'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* MODAL: GERENCIAR CHAMADO & CANDIDATOS */}
            {selectedShift && data && (() => {
              const apps = data.applications.filter((a) => a.shiftId === selectedShift.id);
              const isOwner = selectedShift.ownerTenantId === tenantId || isSuperAdmin;
              return (
                <div
                  className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
                  role="dialog"
                  aria-modal="true"
                  aria-label={selectedShift.roleTitle}
                >
                  <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
                    <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">{selectedShift.roleTitle}</h2>
                        <p className="text-xs text-slate-500">
                          {selectedShift.tenantName} · {selectedShift.acceptedCount}/{selectedShift.quantityNeeded} confirmados
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedShiftId(null)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                        aria-label="Fechar"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="p-5 overflow-y-auto space-y-4">
                      <p className="text-sm text-slate-700 dark:text-slate-300">{selectedShift.description}</p>
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          Retenção: {selectedShift.holdDaysApplied} dias ({ESCROW_BADGE[selectedShift.escrowStatus].label})
                        </span>
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          Bruto {formatBRL(selectedShift.grossTotalBRL)} · Repasse {formatBRL(selectedShift.netPayoutBRL)}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Candidatos recebidos ({apps.length})
                        </h3>
                        {apps.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            Nenhuma candidatura visível ainda. Compartilhe o link público <strong>/freelas</strong>!
                          </p>
                        ) : (
                          apps.map((app) => (
                            <div
                              key={app.id}
                              className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-xs font-bold text-slate-900 dark:text-white">{app.workerName}</p>
                                  <p className="text-[11px] text-slate-500">
                                    {app.workerRole} · {app.workerCity} · {app.workerPhone}
                                  </p>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                    app.status === 'aceito'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                  }`}
                                >
                                  {app.status}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300">{app.experienceNote}</p>
                              {isOwner && selectedShift.status === 'aberto' && app.status === 'pendente' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleAccept(selectedShift.id, app.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Confirmar {app.workerName}</span>
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                    <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
                      <div className="flex gap-2">
                        {isOwner &&
                          (selectedShift.status === 'aberto' || selectedShift.status === 'em_andamento') &&
                          selectedShift.acceptedCount > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCompleteToEscrow(selectedShift.id)}
                              className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                            >
                              Concluir & Reter ({selectedShift.holdDaysApplied}d)
                            </button>
                          )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedShiftId(null)}
                        className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Fechar
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* MODAL: CONTESTAÇÃO ANTI-FRAUDE */}
            {disputeShift && (
              <div
                className="fixed inset-0 z-[60] bg-slate-950/70 flex items-center justify-center p-4"
                role="dialog"
                aria-modal="true"
                aria-label="Abrir contestação anti-fraude"
              >
                <form
                  onSubmit={handleOpenDispute}
                  className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
                >
                  <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Abrir Contestação (Pausar Pagamento)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setDisputeShift(null)}
                      className="p-1.5 text-slate-400 cursor-pointer"
                      aria-label="Fechar"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="p-5 space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Ao contestar <strong>{disputeShift.roleTitle}</strong>, a liberação automática será pausada imediatamente até análise do Super Admin.
                    </p>
                    <textarea
                      required
                      minLength={10}
                      rows={4}
                      value={disputeReason}
                      onChange={(e) => setDisputeReason(e.target.value)}
                      placeholder="Descreva o ocorrido com clareza..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setDisputeShift(null)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      Abrir Disputa
                    </button>
                  </div>
                </form>
              </div>
            )}
          </>,
          document.body,
        )}
    </div>
  );
};
