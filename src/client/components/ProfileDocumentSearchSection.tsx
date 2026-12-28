import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  FileSearch,
  Loader2,
  MessageSquare,
  Phone,
  Search,
  X,
} from 'lucide-react';
import {
  detectDocumentKind,
  formatDocumentBr,
  isValidCnpj,
  isValidCpf,
  normalizeDocumentDigits,
  type LeadDocumentSearchResponse,
  type LeadDocumentSearchResultItem,
} from '../../shared/leadDocumentSearch';
import { searchLeadsByDocumentApi } from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';

interface ProfileDocumentSearchSectionProps {
  isSuperAdmin: boolean;
  activeTenantId?: string | null;
  onOpenLead?: (target: {
    tenantId: string;
    leadId: string;
    isCrossTenant: boolean;
    destination?: 'crm' | 'conversas' | 'followup';
  }) => void;
}

const STAGE_LABEL_PT: Record<string, string> = {
  novo: 'Novo',
  qualificado: 'Qualificado',
  simulacao: 'Simulação',
  proposta: 'Proposta',
  fechado: 'Fechado',
};

function formatCurrencyBrl(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export function ProfileDocumentSearchSection({
  isSuperAdmin,
  activeTenantId,
  onOpenLead,
}: ProfileDocumentSearchSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<LeadDocumentSearchResponse | null>(null);
  const [copiedDoc, setCopiedDoc] = useState<string | null>(null);
  const [foundPulseKey, setFoundPulseKey] = useState(0);
  const [showFoundFlash, setShowFoundFlash] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);
  const flashTimerRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const digits = normalizeDocumentDigits(inputValue);
  const kind = detectDocumentKind(digits);
  const checkDigitValid =
    kind === 'cpf' ? isValidCpf(digits) : kind === 'cnpj' ? isValidCnpj(digits) : null;

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(focusTimer);
  }, [expanded]);

  const runSearch = async (rawDigits: string) => {
    if (rawDigits.length < 3) {
      setResponse(null);
      setError(null);
      setLoading(false);
      return;
    }
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await searchLeadsByDocumentApi(rawDigits);
      if (seq !== requestSeqRef.current) return;
      setResponse(data);
      if (data.results.length > 0) {
        setFoundPulseKey((prev) => prev + 1);
        setShowFoundFlash(true);
        if (flashTimerRef.current !== null) {
          window.clearTimeout(flashTimerRef.current);
        }
        flashTimerRef.current = window.setTimeout(() => {
          setShowFoundFlash(false);
          flashTimerRef.current = null;
        }, 1800);
      } else {
        setShowFoundFlash(false);
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setResponse(null);
      setShowFoundFlash(false);
      setError(
        err instanceof Error ? err.message : 'Não foi possível buscar leads por CPF/CNPJ agora.',
      );
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!expanded) return;
    if (digits.length < 3) {
      setResponse(null);
      setError(null);
      setLoading(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void runSearch(digits);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [digits, expanded]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(digits);
  };

  const handleCopyDoc = (formatted: string) => {
    void safeCopyToClipboard(formatted).then((ok) => {
      if (!ok) return;
      setCopiedDoc(formatted);
      window.setTimeout(() => {
        setCopiedDoc((prev) => (prev === formatted ? null : prev));
      }, 1600);
    });
  };

  const handleOpenResult = (
    item: LeadDocumentSearchResultItem,
    destination: 'crm' | 'conversas' | 'followup' = 'crm',
  ) => {
    if (!onOpenLead) return;
    const isCrossTenant = Boolean(activeTenantId && item.tenantId !== activeTenantId);
    onOpenLead({
      tenantId: item.tenantId,
      leadId: item.leadId,
      isCrossTenant,
      destination,
    });
  };

  const hasResults = Boolean(response && !loading && !error && response.results.length > 0);
  const hasExactMatch = Boolean(response?.results.some((item) => item.matchType === 'exact'));
  const smoothEase = [0.16, 1, 0.3, 1] as const;

  return (
    <section
      data-testid="profile-doc-search-section"
      data-found-flash={showFoundFlash ? 'true' : 'false'}
      className={`rounded-xl border overflow-hidden transition-[border-color,box-shadow,background-color] duration-500 ease-out ${
        showFoundFlash
          ? 'border-emerald-400 dark:border-emerald-500/80 bg-emerald-50/50 dark:bg-emerald-950/30 shadow-[0_0_0_3px_rgba(16,185,129,0.16)]'
          : 'border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50'
      }`}
    >
      <button
        type="button"
        data-testid="profile-doc-search-toggle"
        aria-expanded={expanded}
        aria-controls="profile-doc-search-panel"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-slate-900/60 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <motion.span
            key={showFoundFlash ? `flash-${foundPulseKey}` : 'idle'}
            initial={showFoundFlash && !prefersReducedMotion ? { scale: 0.9 } : false}
            animate={
              showFoundFlash && !prefersReducedMotion
                ? { scale: [1, 1.14, 1] }
                : { scale: 1 }
            }
            transition={{ duration: 0.42, ease: smoothEase }}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors duration-300 ${
              showFoundFlash
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-500/25'
            }`}
          >
            {showFoundFlash ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <FileSearch className="w-3.5 h-3.5" />
            )}
          </motion.span>
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2 flex-wrap">
              Busca rápida por CPF / CNPJ
              <span className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold normal-case tracking-normal bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300/70 dark:border-slate-700">
                {isSuperAdmin ? 'Todos os tenants' : 'Workspace atual'}
              </span>
              <AnimatePresence>
                {hasResults && response && (
                  <motion.span
                    key={`hdr-count-${response.totalMatches}`}
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={{ duration: 0.22, ease: smoothEase }}
                    data-testid="profile-doc-header-match-badge"
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-bold normal-case tracking-normal bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-800"
                  >
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                    {response.totalMatches} {response.totalMatches === 1 ? 'lead' : 'leads'}
                  </motion.span>
                )}
              </AnimatePresence>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Localize leads instantaneamente em campos, notas e conversas
            </p>
          </div>
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500 transition-transform duration-250 ease-out ${
            expanded ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
          }`}
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="profile-doc-search-collapse"
            id="profile-doc-search-panel"
            data-testid="profile-doc-search-panel"
            initial={
              prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { height: 'auto', opacity: 1 }
            }
            exit={
              prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }
            }
            transition={{ duration: 0.26, ease: smoothEase }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-3 bg-white/80 dark:bg-slate-900/40">
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search
                    aria-hidden="true"
                    className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none transition-colors duration-300 ${
                      hasResults ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                  />
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    data-testid="profile-doc-search-input"
                    aria-label="Buscar lead por CPF ou CNPJ"
                    value={inputValue}
                    onChange={(e) => setInputValue(formatDocumentBr(e.target.value))}
                    placeholder="Digite ou cole CPF (000.000.000-00) ou CNPJ..."
                    className={`w-full h-9 rounded-lg border bg-white dark:bg-slate-950/80 pl-9 pr-8 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none transition-[border-color,box-shadow] duration-300 ${
                      showFoundFlash
                        ? 'border-emerald-500 ring-2 ring-emerald-500/25'
                        : 'border-slate-200 dark:border-slate-700 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                    }`}
                  />
                  {inputValue && (
                    <button
                      type="button"
                      aria-label="Limpar busca"
                      data-testid="profile-doc-search-clear"
                      onClick={() => {
                        setInputValue('');
                        setResponse(null);
                        setError(null);
                        setShowFoundFlash(false);
                        inputRef.current?.focus();
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 h-5 w-5 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <motion.button
                  type="submit"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  data-testid="profile-doc-search-submit"
                  disabled={digits.length < 3 || loading}
                  className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                >
                  {loading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  Buscar
                </motion.button>
              </form>

              {/* Status & check-digit hint */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] min-h-[18px]">
                <AnimatePresence mode="wait" initial={false}>
                  {checkDigitValid === true ? (
                    <motion.span
                      key="doc-valid"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
                      transition={{ duration: 0.18, ease: smoothEase }}
                      data-testid="profile-doc-validation"
                      className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {kind === 'cnpj' ? 'CNPJ válido' : 'CPF válido'}
                    </motion.span>
                  ) : checkDigitValid === false ? (
                    <motion.span
                      key="doc-invalid"
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
                      transition={{ duration: 0.18, ease: smoothEase }}
                      data-testid="profile-doc-validation"
                      className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium"
                    >
                      <AlertCircle className="w-3 h-3" />
                      Dígito verificador inválido — buscando correspondências mesmo assim
                    </motion.span>
                  ) : (
                    <motion.span
                      key="doc-hint"
                      initial={prefersReducedMotion ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="text-slate-500 dark:text-slate-400"
                    >
                      Informe ao menos 3 dígitos (busca parcial ou completa, com ou sem pontuação).
                    </motion.span>
                  )}
                </AnimatePresence>
                {response && !loading && (
                  <motion.span
                    key={`count-${foundPulseKey}-${response.totalMatches}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.2, ease: smoothEase }}
                    className={`font-mono tabular-nums ${
                      hasResults
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {response.totalMatches}{' '}
                    {response.totalMatches === 1 ? 'resultado' : 'resultados'}
                  </motion.span>
                )}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {loading && (
                  <motion.div
                    key="doc-state-loading"
                    data-testid="profile-doc-search-loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-2 py-0.5"
                    aria-label="Buscando leads por documento"
                  >
                    {[0, 1].map((idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 p-2.5 flex items-center justify-between gap-3 animate-pulse"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="h-3.5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
                          <div className="h-3 w-52 max-w-full rounded bg-slate-200/80 dark:bg-slate-800/70" />
                        </div>
                        <div className="h-7 w-20 rounded-md bg-slate-200 dark:bg-slate-800 shrink-0" />
                      </div>
                    ))}
                  </motion.div>
                )}

                {!loading && error && (
                  <motion.p
                    key="doc-state-error"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: smoothEase }}
                    role="alert"
                    data-testid="profile-doc-search-error"
                    className="text-xs rounded-lg px-3 py-2 border bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 font-medium"
                  >
                    {error}
                  </motion.p>
                )}

                {!loading && !error && response && response.results.length === 0 && (
                  <motion.p
                    key={`doc-state-empty-${response.queryDigits}`}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.22, ease: smoothEase }}
                    data-testid="profile-doc-search-empty"
                    className="text-[11px] text-slate-500 dark:text-slate-400 text-center py-3 px-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40"
                  >
                    Nenhum lead encontrado com o documento{' '}
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                      {response.queryFormatted || response.queryDigits}
                    </span>
                    .
                  </motion.p>
                )}

                {!loading && !error && response && response.results.length > 0 && (
                  <motion.div
                    key={`doc-state-results-${foundPulseKey}`}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.24, ease: smoothEase }}
                    className="space-y-2"
                  >
                    <motion.div
                      role="status"
                      aria-live="polite"
                      data-testid="profile-doc-search-found-banner"
                      initial={
                        prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -4 }
                      }
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.28, ease: smoothEase }}
                      className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200/90 dark:border-emerald-800/80 bg-emerald-50/90 dark:bg-emerald-950/50 px-3 py-1.5 text-[11px] text-emerald-900 dark:text-emerald-200"
                    >
                      <span className="inline-flex items-center gap-2 font-semibold min-w-0">
                        <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
                          {showFoundFlash && !prefersReducedMotion && (
                            <motion.span
                              aria-hidden="true"
                              initial={{ scale: 0.8, opacity: 0.7 }}
                              animate={{ scale: 1.9, opacity: 0 }}
                              transition={{ duration: 0.85, ease: 'easeOut' }}
                              className="absolute inset-0 rounded-full bg-emerald-500/45"
                            />
                          )}
                          <CheckCircle2 className="relative w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        </span>
                        <span className="truncate">
                          {response.totalMatches === 1
                            ? 'Lead encontrado com sucesso!'
                            : `${response.totalMatches} leads encontrados!`}
                        </span>
                      </span>
                      {hasExactMatch && (
                        <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold bg-emerald-600 text-white">
                          Correspondência exata
                        </span>
                      )}
                    </motion.div>

                    <ul
                      data-testid="profile-doc-search-results"
                      className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5"
                    >
                      {response.results.map((item, idx) => {
                        const isExact = item.matchType === 'exact';
                        return (
                          <motion.li
                            key={`${foundPulseKey}-${item.compositeKey}`}
                            data-testid="profile-doc-search-result-item"
                            initial={
                              prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, y: 8, scale: 0.985 }
                            }
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{
                              duration: 0.28,
                              delay: prefersReducedMotion ? 0 : Math.min(idx * 0.055, 0.28),
                              ease: smoothEase,
                            }}
                            className={`rounded-lg border p-2.5 flex flex-wrap items-center justify-between gap-2.5 transition-[border-color,box-shadow,background-color] duration-300 ${
                              isExact && showFoundFlash
                                ? 'border-emerald-400 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 shadow-[0_0_0_2px_rgba(16,185,129,0.16)]'
                                : 'border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950/70 hover:border-emerald-300 dark:hover:border-emerald-800 hover:shadow-xs'
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {item.name}
                                </span>
                                <span className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70">
                                  {STAGE_LABEL_PT[item.stage] ?? item.stage}
                                </span>
                                {isExact && (
                                  <span className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold bg-emerald-600 text-white">
                                    Exato
                                  </span>
                                )}
                                {isSuperAdmin && (
                                  <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                    <Building2 className="w-2.5 h-2.5" />
                                    {item.tenantName}
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                                <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                                  {item.matchedDocument.formatted}
                                </span>
                                <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                  {item.matchedDocument.sourceLabel}
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                  <Phone className="w-2.5 h-2.5" />
                                  {item.phone}
                                </span>
                                {item.creditAmount > 0 && (
                                  <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                                    {formatCurrencyBrl(item.creditAmount)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <motion.button
                                type="button"
                                whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                                aria-label={`Copiar documento ${item.matchedDocument.formatted}`}
                                title="Copiar CPF/CNPJ"
                                onClick={() => handleCopyDoc(item.matchedDocument.formatted)}
                                className="inline-flex h-7 items-center gap-1 px-2 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                              >
                                {copiedDoc === item.matchedDocument.formatted ? (
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                {copiedDoc === item.matchedDocument.formatted ? 'Copiado' : 'Doc'}
                              </motion.button>
                              {onOpenLead && (
                                <>
                                  <motion.button
                                    type="button"
                                    whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                                    data-testid="profile-doc-open-chat-btn"
                                    title="Abrir conversa no WhatsApp"
                                    onClick={() => handleOpenResult(item, 'conversas')}
                                    className="inline-flex h-7 items-center gap-1 px-2 rounded-md text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer whitespace-nowrap transition-colors"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    Conversa
                                  </motion.button>
                                  <motion.button
                                    type="button"
                                    whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                                    data-testid="profile-doc-open-followup-btn"
                                    title="Abrir Follow-up"
                                    onClick={() => handleOpenResult(item, 'followup')}
                                    className="inline-flex h-7 items-center gap-1 px-2 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap transition-colors"
                                  >
                                    <Clock className="w-3 h-3" />
                                    Follow-up
                                  </motion.button>
                                  <motion.button
                                    type="button"
                                    whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                                    data-testid="profile-doc-open-lead-btn"
                                    onClick={() => handleOpenResult(item, 'crm')}
                                    className="inline-flex h-7 items-center gap-1 px-2.5 rounded-md text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer whitespace-nowrap transition-colors"
                                  >
                                    Abrir CRM
                                    <ArrowUpRight className="w-3 h-3" />
                                  </motion.button>
                                </>
                              )}
                            </div>
                          </motion.li>
                        );
                      })}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
