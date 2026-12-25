import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Flag,
  Lock,
  MapPin,
  Search,
  Send,
  ShieldCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  ON_DEMAND_CATEGORIES,
  ON_DEMAND_CATEGORY_MAP,
  type OnDemandTradeCategory,
  type ShiftUrgency,
} from '../../shared/publicFreelanceEscrow';
import {
  applyToPublicShiftApi,
  fetchPublicFreelanceShiftsApi,
  type PublicFreelanceShiftsPayload,
} from '../api';
import { ReportContentModal, type ReportContentTarget } from './ReportContentModal';
import { ThemeToggleButton } from './ThemeProvider';

export interface PublicFreelancePageProps {
  onNavigateHome: () => void;
  onOpenMarketplace: () => void;
}

function formatBRL(v: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    Number.isFinite(v) ? v : 0,
  );
}

export const PublicFreelancePage: React.FC<PublicFreelancePageProps> = ({
  onNavigateHome,
  onOpenMarketplace,
}) => {
  const [data, setData] = useState<PublicFreelanceShiftsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<OnDemandTradeCategory | 'all'>('all');
  const [urgency, setUrgency] = useState<ShiftUrgency | 'all'>('all');
  const [search, setSearch] = useState('');

  const [applyShift, setApplyShift] = useState<PublicFreelanceShiftsPayload['shifts'][number] | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportContentTarget | null>(null);
  const [workerName, setWorkerName] = useState('');
  const [workerRole, setWorkerRole] = useState('');
  const [workerPhone, setWorkerPhone] = useState('');
  const [workerCity, setWorkerCity] = useState('');
  const [experienceNote, setExperienceNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const loadShifts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPublicFreelanceShiftsApi({ category, urgency, search });
      setData(res);
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Falha ao carregar chamados abertos.',
      });
    } finally {
      setLoading(false);
    }
  }, [category, urgency, search]);

  useEffect(() => {
    document.title = 'Mural Público de Freelas & Diárias — Garantia Anti-Fraude | ZapSaaSPro';
    const t = window.setTimeout(() => {
      void loadShifts();
    }, 150);
    return () => window.clearTimeout(t);
  }, [loadShifts]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyShift) return;
    setBusy(true);
    setFeedback(null);
    try {
      await applyToPublicShiftApi(applyShift.id, {
        workerName: workerName.trim(),
        workerRole: workerRole.trim() || applyShift.roleTitle,
        workerPhone: workerPhone.trim(),
        workerCity: workerCity.trim() || applyShift.city,
        experienceNote: experienceNote.trim(),
      });
      setApplyShift(null);
      setWorkerName('');
      setWorkerRole('');
      setWorkerPhone('');
      setExperienceNote('');
      setFeedback({
        tone: 'ok',
        text: 'Candidatura enviada! A empresa receberá seu contato e o pagamento fica protegido pela plataforma.',
      });
      await loadShifts();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Erro ao enviar candidatura.',
      });
    } finally {
      setBusy(false);
    }
  };

  const holdDays = data?.holdDays ?? 3;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-600 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Início</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              ZapSaaSPro · Freelas Públicos
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <ThemeToggleButton variant="icon" />
            <button
              type="button"
              onClick={onOpenMarketplace}
              className="px-3.5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
            >
              Sou Empresa (Solicitar)
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Hero */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Pagamento retido por {holdDays} dias · Anti-fraude</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              Diárias e freelas rápidos com pagamento protegido
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Vagas urgentes de restaurantes, barbearias, pintura, construção, limpeza e delivery. O valor fica retido na plataforma por{' '}
              <strong>{holdDays} dias</strong> após a conclusão — sem contestação, é pago automaticamente.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3.5 text-center">
              <p className="text-2xl font-bold text-emerald-600 font-mono">{data?.stats.openShifts ?? 0}</p>
              <p className="text-[11px] text-slate-500">Chamados</p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3.5 text-center">
              <p className="text-2xl font-bold text-slate-900 dark:text-white font-mono">{data?.stats.openSlots ?? 0}</p>
              <p className="text-[11px] text-slate-500">Vagas livres</p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3.5 text-center">
              <p className="text-2xl font-bold text-sky-600 font-mono">{holdDays}d</p>
              <p className="text-[11px] text-slate-500">Escrow</p>
            </div>
          </div>
        </section>

        {feedback && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.tone === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer" aria-label="Fechar">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filters */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por função, bairro ou cidade (ex.: barbeiro, garçom, pintor)..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as ShiftUrgency | 'all')}
              aria-label="Filtrar por urgência"
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="all">Qualquer prazo</option>
              <option value="urgente_hoje">Urgente hoje</option>
              <option value="em_24h">Próximas 24h</option>
              <option value="agendado">Agendado</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Categorias">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                category === 'all'
                  ? 'bg-slate-900 text-white dark:bg-emerald-600'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              Todas
            </button>
            {ON_DEMAND_CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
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
        </section>

        {/* Shifts List */}
        {loading && !data ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1].map((i) => (
              <div key={i} className="h-48 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
            ))}
          </div>
        ) : !data?.enabled || !data?.allowPublicListing ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
            O mural público de chamados está temporariamente pausado pela administração.
          </div>
        ) : data.shifts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
            <Users className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-sm font-semibold">Nenhum chamado aberto para este filtro.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.shifts.map((shift) => {
              const cat = ON_DEMAND_CATEGORY_MAP[shift.category];
              return (
                <article
                  key={shift.id}
                  data-testid={`public-shift-${shift.id}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col gap-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold"
                      style={{ backgroundColor: `${cat.accentHex}1A`, color: cat.accentHex }}
                    >
                      {cat.label}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 text-[11px] font-semibold">
                      <Zap className="w-3 h-3" />
                      {shift.urgency === 'urgente_hoje'
                        ? 'Urgente hoje'
                        : shift.urgency === 'em_24h'
                          ? 'Em 24h'
                          : 'Agendado'}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                      {shift.roleTitle}
                    </h2>
                    <p className="text-xs font-semibold text-slate-500">{shift.tenantName}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{shift.description}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3">
                    <div>
                      <p className="text-[10px] uppercase font-semibold text-slate-400">Valor por diária</p>
                      <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                        {formatBRL(shift.ratePerWorkerBRL)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-semibold text-slate-400">Vagas restantes</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {shift.slotsRemaining} de {shift.quantityNeeded}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {shift.neighborhood}, {shift.city}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {shift.shiftDate} · {shift.shiftHours}
                    </span>
                  </div>
                  <div className="pt-2 mt-auto border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <Lock className="w-3 h-3" />
                        Retido {shift.holdDaysApplied}d · pago auto
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setReportTarget({
                            targetType: 'shift',
                            targetId: shift.id,
                            targetLabel: `${shift.roleTitle} — ${shift.tenantName}`,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-amber-600 cursor-pointer"
                        title="Denunciar chamado suspeito"
                      >
                        <Flag className="w-3 h-3" />
                        <span>Denunciar</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setApplyShift(shift)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Quero essa vaga</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Public Apply Modal */}
      {applyShift && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Candidatar-se para ${applyShift.roleTitle}`}
        >
          <form
            onSubmit={handleApply}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Candidatura rápida</h2>
                <p className="text-xs text-slate-500">{applyShift.roleTitle}</p>
              </div>
              <button type="button" onClick={() => setApplyShift(null)} className="p-1 text-slate-400 cursor-pointer" aria-label="Fechar">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Seu nome completo *</span>
                <input
                  required
                  minLength={2}
                  value={workerName}
                  onChange={(e) => setWorkerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">WhatsApp *</span>
                  <input
                    required
                    minLength={8}
                    value={workerPhone}
                    onChange={(e) => setWorkerPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Sua cidade</span>
                  <input
                    value={workerCity}
                    onChange={(e) => setWorkerCity(e.target.value)}
                    placeholder={applyShift.city}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Sua especialidade</span>
                <input
                  value={workerRole}
                  onChange={(e) => setWorkerRole(e.target.value)}
                  placeholder="Ex.: Chapeiro / Barbeiro / Pintor"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Experiência e disponibilidade *</span>
                <textarea
                  required
                  minLength={8}
                  rows={3}
                  value={experienceNote}
                  onChange={(e) => setExperienceNote(e.target.value)}
                  placeholder="Conte sua experiência rápida e se pode comparecer no horário..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </label>
            </div>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button type="button" onClick={() => setApplyShift(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{busy ? 'Enviando...' : 'Confirmar Candidatura'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {reportTarget && (
        <ReportContentModal
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmitted={({ message, quarantined }) => {
            setFeedback({ tone: 'ok', text: message });
            if (quarantined) {
              void loadShifts();
            }
          }}
        />
      )}
    </div>
  );
};
