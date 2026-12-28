import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  CornerDownLeft,
  CreditCard,
  KanbanSquare,
  Loader2,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Receipt,
  Search,
  Sparkles,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  SidebarAutocompleteMatchKind,
  SidebarAutocompleteSuggestion,
  SidebarLeadFilterMode,
  SidebarSearchResultCategory,
  SidebarSearchResultItem,
} from '../../shared/sidebarSearch';

const FILTER_CHIPS: Array<{
  mode: SidebarLeadFilterMode;
  label: string;
  title: string;
}> = [
  { mode: 'all', label: 'Tudo', title: 'Buscar em menus, leads, vendas e catálogo' },
  { mode: 'name', label: 'Nome', title: 'Filtrar leads por nome' },
  { mode: 'document', label: 'CPF/CNPJ', title: 'Filtrar leads por CPF ou CNPJ' },
  { mode: 'cep', label: 'CEP', title: 'Filtrar leads por CEP' },
  { mode: 'phone', label: 'Número', title: 'Filtrar leads por telefone ou WhatsApp' },
];

const PLACEHOLDER_BY_FILTER: Record<SidebarLeadFilterMode, string> = {
  all: 'Buscar lead, CPF, CEP...',
  name: 'Buscar lead por nome...',
  document: 'Digite CPF ou CNPJ...',
  cep: 'CEP (00000-000)...',
  phone: 'Telefone ou WhatsApp...',
};

const MATCH_BADGE_STYLE: Record<SidebarAutocompleteMatchKind, string> = {
  cpf: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  cnpj: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  cep: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
  phone: 'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  name: 'bg-slate-100 text-slate-600 border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const MATCH_ICON: Record<SidebarAutocompleteMatchKind, typeof User> = {
  cpf: CreditCard,
  cnpj: CreditCard,
  cep: MapPin,
  phone: Phone,
  name: User,
};

const DETECTED_LABEL: Record<SidebarLeadFilterMode, string> = {
  all: 'Tudo',
  name: 'Nome',
  document: 'CPF/CNPJ',
  cep: 'CEP',
  phone: 'Número',
};

const EMPTY_MODE_HINT: Record<SidebarLeadFilterMode, string> = {
  all: 'Digite nome, CPF/CNPJ, CEP ou número.',
  name: 'Nenhum lead encontrado com este nome.',
  document: 'Nenhum lead encontrado com este CPF/CNPJ.',
  cep: 'Nenhum lead encontrado com este CEP.',
  phone: 'Nenhum lead encontrado com este número.',
};

interface SidebarQuickSearchInputProps {
  query: string;
  filterMode: SidebarLeadFilterMode;
  detectedKind?: SidebarLeadFilterMode | null;
  suggestions: SidebarAutocompleteSuggestion[];
  remoteLoading?: boolean;
  onChange: (value: string) => void;
  onFilterModeChange: (mode: SidebarLeadFilterMode) => void;
  onClear: () => void;
  onSubmitTopResult: () => void;
  onSelectSuggestion: (
    suggestion: SidebarAutocompleteSuggestion,
    destination?: 'conversas' | 'crm',
  ) => void;
  onCreateNewLead?: () => void;
  collapsed?: boolean;
  onExpandAndFocus?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  testId?: string;
}

export function SidebarQuickSearchInput({
  query,
  filterMode,
  detectedKind = null,
  suggestions,
  remoteLoading = false,
  onChange,
  onFilterModeChange,
  onClear,
  onSubmitTopResult,
  onSelectSuggestion,
  onCreateNewLead,
  collapsed = false,
  onExpandAndFocus,
  inputRef,
  testId = 'sidebar-quick-search',
}: SidebarQuickSearchInputProps) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const hasQuery = query.trim().length > 0;
  const shouldShowDropdown =
    !collapsed &&
    dropdownOpen &&
    (suggestions.length > 0 ||
      remoteLoading ||
      (hasQuery && filterMode !== 'all') ||
      (filterMode !== 'all' && !hasQuery));

  useEffect(() => {
    setActiveIndex((prev) => {
      if (suggestions.length === 0) return -1;
      if (prev >= suggestions.length) return 0;
      return prev;
    });
  }, [suggestions.length]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  if (collapsed) {
    return (
      <div className="px-2 pt-2.5 pb-1">
        <button
          type="button"
          data-testid="sidebar-collapsed-search-btn"
          onClick={onExpandAndFocus}
          aria-label="Abrir busca rápida"
          title="Buscar nome, CPF/CNPJ, CEP, número ou menu (Ctrl+K)"
          className="group w-11 h-10 mx-auto flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-300 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-emerald-200 dark:hover:border-emerald-500/40 hover:bg-emerald-50/90 dark:hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300 hover:shadow-xs active:translate-y-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#009966]"
        >
          <Search
            className="w-4 h-4 transition-transform duration-200 group-hover:scale-110"
            aria-hidden="true"
          />
        </button>
      </div>
    );
  }

  const applySuggestionSelect = (
    suggestion: SidebarAutocompleteSuggestion,
    destination: 'conversas' | 'crm' = 'crm',
  ) => {
    setDropdownOpen(false);
    setActiveIndex(-1);
    onSelectSuggestion(suggestion, destination);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (suggestions.length > 0) {
        e.preventDefault();
        setDropdownOpen(true);
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      if (suggestions.length > 0) {
        e.preventDefault();
        setDropdownOpen(true);
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
      return;
    }

    if (e.key === 'Tab' && shouldShowDropdown && suggestions.length > 0) {
      const target = suggestions[activeIndex >= 0 ? activeIndex : 0];
      if (target) {
        e.preventDefault();
        onChange(target.value);
        setActiveIndex(0);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      if (dropdownOpen && hasQuery) {
        setDropdownOpen(false);
        setActiveIndex(-1);
      } else {
        onClear();
        setDropdownOpen(false);
        setActiveIndex(-1);
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (dropdownOpen && activeIndex >= 0 && suggestions[activeIndex]) {
        applySuggestionSelect(suggestions[activeIndex]);
        return;
      }
      setDropdownOpen(false);
      onSubmitTopResult();
    }
  };

  const handleFilterClick = (mode: SidebarLeadFilterMode) => {
    const nextMode = mode !== 'all' && filterMode === mode ? 'all' : mode;
    onFilterModeChange(nextMode);
    setActiveIndex(-1);
    setDropdownOpen(true);
    window.setTimeout(() => {
      inputRef?.current?.focus();
    }, 20);
  };

  const listboxId = `${testId}-autocomplete-listbox`;

  return (
    <div ref={containerRef} className="relative px-3 pt-2.5 pb-1.5 space-y-1.5">
      <div className="group relative flex items-center">
        {remoteLoading ? (
          <Loader2
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 animate-spin text-[#009966] dark:text-emerald-400"
          />
        ) : (
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500 transition-colors duration-200 group-focus-within:text-[#009966] dark:group-focus-within:text-emerald-400"
          />
        )}
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={shouldShowDropdown}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeIndex >= 0 && suggestions[activeIndex]
              ? `${testId}-option-${activeIndex}`
              : undefined
          }
          value={query}
          onFocus={() => {
            if (hasQuery || filterMode !== 'all' || suggestions.length > 0) {
              setDropdownOpen(true);
            }
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setDropdownOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={PLACEHOLDER_BY_FILTER[filterMode]}
          aria-label="Busca rápida de leads por CPF, CNPJ, nome, CEP ou número"
          data-testid={testId}
          className="w-full rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/85 dark:bg-slate-800/80 py-1.5 pl-8 pr-11 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-all duration-200 ease-out hover:border-slate-300 dark:hover:border-slate-600 focus:border-[#00bc7d] focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 [&::-webkit-search-cancel-button]:hidden"
        />
        {query || filterMode !== 'all' ? (
          <button
            type="button"
            data-testid={`${testId}-clear`}
            onClick={() => {
              onClear();
              setDropdownOpen(false);
              setActiveIndex(-1);
            }}
            aria-label="Limpar busca e filtro"
            title="Limpar busca (Esc)"
            className="absolute right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md text-slate-400 dark:text-slate-400 transition-colors hover:bg-slate-200/70 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute right-2 hidden sm:inline-flex items-center rounded border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-400 dark:text-slate-400"
          >
            ⌘K
          </kbd>
        )}
      </div>

      {/* Filtros rápidos de leads diretamente no painel lateral */}
      <div
        role="group"
        aria-label="Filtros rápidos de busca de leads"
        data-testid={`${testId}-filters`}
        className="flex flex-wrap items-center gap-[3px]"
      >
        {FILTER_CHIPS.map((chip) => {
          const active = filterMode === chip.mode;
          return (
            <button
              key={chip.mode}
              type="button"
              data-testid={`sidebar-filter-${chip.mode}`}
              aria-pressed={active}
              title={chip.title}
              onClick={() => handleFilterClick(chip.mode)}
              className={`inline-flex shrink-0 whitespace-nowrap items-center rounded-md border px-[5px] py-[3px] text-[9.5px] font-semibold leading-none tracking-tight transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#009966] ${
                active
                  ? 'border-[#009966] bg-[#009966] text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                  : 'border-slate-200/90 bg-white/80 text-slate-500 hover:border-emerald-300 hover:bg-emerald-50/70 hover:text-emerald-800 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Indicador sutil do tipo detectado automaticamente no modo Tudo */}
      {hasQuery && filterMode === 'all' && detectedKind && (
        <div
          data-testid={`${testId}-detected-hint`}
          className="flex items-center justify-between px-0.5 text-[10px] text-slate-500 dark:text-slate-400"
        >
          <span>
            Buscando por{' '}
            <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
              {DETECTED_LABEL[detectedKind]}
            </strong>
          </span>
          {suggestions.length > 0 && (
            <span className="font-mono tabular-nums text-[9px] font-semibold text-slate-400 dark:text-slate-500">
              {suggestions.length} {suggestions.length === 1 ? 'lead' : 'leads'}
            </span>
          )}
        </div>
      )}

      {/* Painel de autocomplete ao vivo (em fluxo para nunca sobrepor resultados abaixo) */}
      <AnimatePresence>
        {shouldShowDropdown && (
          <motion.div
            id={listboxId}
            role="listbox"
            aria-label="Sugestões de autocomplete de leads"
            data-testid="sidebar-autocomplete-list"
            initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.16, ease: 'easeOut' }}
            className="w-full max-h-60 overflow-y-auto rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 bg-white dark:bg-slate-900 shadow-[0_8px_22px_-12px_rgba(15,23,42,0.22),0_2px_8px_-3px_rgba(0,153,102,0.14)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 px-2.5 py-1.5">
              <span className="truncate whitespace-nowrap text-[9.5px] font-bold uppercase tracking-[0.1em] text-emerald-700 dark:text-emerald-400">
                {filterMode !== 'all' ? DETECTED_LABEL[filterMode] : 'Sugestões'}
              </span>
              {remoteLoading ? (
                <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 text-[9px] font-medium text-slate-400">
                  <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
                  Buscando...
                </span>
              ) : (
                <span className="shrink-0 whitespace-nowrap font-mono text-[9px] text-slate-400 dark:text-slate-500">
                  ↑↓ · Enter · Tab
                </span>
              )}
            </div>

            {suggestions.length === 0 ? (
              <div
                data-testid="sidebar-autocomplete-empty"
                className="px-3 py-3 text-center space-y-2 text-[11px] text-slate-500 dark:text-slate-400"
              >
                <p>
                  {remoteLoading
                    ? 'Buscando correspondências de CPF/CNPJ...'
                    : EMPTY_MODE_HINT[filterMode]}
                </p>
                {!remoteLoading && onCreateNewLead && hasQuery && (
                  <button
                    type="button"
                    data-testid="sidebar-ac-create-lead"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setDropdownOpen(false);
                      onCreateNewLead();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#009966] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <UserPlus className="h-3 w-3" aria-hidden="true" />
                    Criar novo lead
                  </button>
                )}
              </div>
            ) : (
              <>
                <ul className="p-1 space-y-0.5">
                  {suggestions.map((suggestion, idx) => {
                    const isActive = idx === activeIndex;
                    const MatchIcon = MATCH_ICON[suggestion.matchKind];
                    return (
                      <li
                        key={suggestion.id}
                        role="option"
                        id={`${testId}-option-${idx}`}
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`rounded-lg px-2 py-1.5 transition-colors ${
                          isActive
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 ring-1 ring-emerald-200/80 dark:ring-emerald-500/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <button
                          type="button"
                          data-testid="sidebar-autocomplete-item"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            applySuggestionSelect(suggestion, 'crm');
                          }}
                          className="w-full flex items-start gap-2 text-left cursor-pointer"
                        >
                          <span
                            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                              suggestion.isExact
                                ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : 'border-slate-200/80 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            <MatchIcon className="h-3 w-3" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1 space-y-0.5">
                            <span className="flex items-center justify-between gap-1.5">
                              <span className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                                {suggestion.leadName}
                              </span>
                              <span
                                className={`shrink-0 inline-flex items-center gap-0.5 rounded border px-1 py-0 text-[9px] font-bold uppercase tracking-wide ${MATCH_BADGE_STYLE[suggestion.matchKind]}`}
                              >
                                {suggestion.isExact && suggestion.matchKind !== 'name' && (
                                  <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                                )}
                                {suggestion.matchLabel}
                              </span>
                            </span>
                            <span className="flex items-center justify-between gap-1.5">
                              <span className="truncate font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400">
                                {suggestion.displayMatch}
                              </span>
                              {isActive && (
                                <CornerDownLeft
                                  className="h-2.5 w-2.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                            {suggestion.isCrossTenant && suggestion.tenantName && (
                              <span className="block truncate text-[9px] font-medium text-amber-700 dark:text-amber-300">
                                Outro tenant · {suggestion.tenantName}
                              </span>
                            )}
                          </span>
                        </button>
                        {!suggestion.isCrossTenant && (
                          <div className="mt-1 pl-8 flex items-center gap-1">
                            <button
                              type="button"
                              data-testid="sidebar-ac-open-chat"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                applySuggestionSelect(suggestion, 'conversas');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-emerald-200/90 dark:border-emerald-500/30 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20 cursor-pointer"
                            >
                              <MessageSquare className="h-2.5 w-2.5" aria-hidden="true" />
                              Chat
                            </button>
                            <button
                              type="button"
                              data-testid="sidebar-ac-open-crm"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                applySuggestionSelect(suggestion, 'crm');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <KanbanSquare className="h-2.5 w-2.5" aria-hidden="true" />
                              CRM
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {onCreateNewLead && (
                  <div className="border-t border-slate-100 dark:border-slate-800 p-1">
                    <button
                      type="button"
                      data-testid="sidebar-ac-create-lead"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setDropdownOpen(false);
                        onCreateNewLead();
                      }}
                      className="w-full flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors cursor-pointer"
                    >
                      <UserPlus className="h-3 w-3" aria-hidden="true" />
                      {hasQuery ? 'Criar novo lead com esta busca' : 'Criar novo lead'}
                    </button>
                  </div>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const CATEGORY_ICON: Record<SidebarSearchResultCategory, typeof User> = {
  menu: Sparkles,
  lead: User,
  venda: Receipt,
  item: Package,
  numero: Phone,
  local: MapPin,
  operacao: Sparkles,
};

interface SidebarIndexedResultsProps {
  query: string;
  filterMode?: SidebarLeadFilterMode;
  matchedNavCount: number;
  records: SidebarSearchResultItem[];
  onSelectRecord: (record: SidebarSearchResultItem) => void;
  onClear: () => void;
}

export function SidebarIndexedResults({
  query,
  filterMode = 'all',
  matchedNavCount,
  records,
  onSelectRecord,
  onClear,
}: SidebarIndexedResultsProps) {
  if (!query.trim()) return null;

  if (matchedNavCount === 0 && records.length === 0) {
    return (
      <div
        data-testid="sidebar-search-empty"
        className="mx-1 mt-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 px-3 py-4 text-center space-y-2 app-panel-enter"
      >
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Nenhum resultado para{' '}
          <span className="font-semibold text-slate-800 dark:text-white">“{query.trim()}”</span>
        </p>
        <p className="text-[11px] text-slate-400 dark:text-slate-400 leading-relaxed">
          {filterMode !== 'all'
            ? EMPTY_MODE_HINT[filterMode]
            : 'Tente buscar por nome, CPF/CNPJ, CEP, telefone, menu, item ou venda.'}
        </p>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:border-emerald-200 dark:hover:border-emerald-500/30 transition-colors cursor-pointer"
        >
          Limpar busca
        </button>
      </div>
    );
  }

  if (records.length === 0) return null;

  const grouped = new Map<string, SidebarSearchResultItem[]>();
  for (const record of records) {
    const bucket = grouped.get(record.categoryLabel);
    if (bucket) bucket.push(record);
    else grouped.set(record.categoryLabel, [record]);
  }

  return (
    <div
      data-testid="sidebar-indexed-results"
      className={`${matchedNavCount > 0 ? 'pt-2 mt-2 border-t border-slate-200/80 dark:border-slate-800' : 'pt-0.5'} space-y-3 app-panel-enter`}
    >
      <div className="flex items-center justify-between px-2.5">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-400">
          {filterMode !== 'all' ? `Leads · ${DETECTED_LABEL[filterMode]}` : 'Indexação rápida'}
        </p>
        <span className="font-mono tabular-nums text-[10px] font-semibold text-slate-400 dark:text-slate-500">
          {records.length} {records.length === 1 ? 'item' : 'itens'}
        </span>
      </div>

      {Array.from(grouped.entries()).map(([groupLabel, items]) => (
        <div key={groupLabel} className="space-y-1">
          <p className="px-2.5 text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
            {groupLabel}
          </p>
          {items.map((record) => {
            const Icon = CATEGORY_ICON[record.category] ?? Sparkles;
            const isDocOrExactHint =
              Boolean(record.matchedHint) &&
              /CPF|CNPJ|✓/.test(record.matchedHint ?? '');
            return (
              <button
                key={record.id}
                type="button"
                data-testid={`sidebar-search-result-${record.category}`}
                onClick={() => onSelectRecord(record)}
                className="group w-full text-left flex items-start gap-2 rounded-xl border border-transparent px-2.5 py-2 hover:border-emerald-200/80 dark:hover:border-emerald-500/30 hover:bg-gradient-to-r hover:from-emerald-50/95 hover:to-teal-50/55 dark:hover:from-emerald-500/15 dark:hover:to-teal-500/10 hover:shadow-[0_8px_18px_-8px_rgba(15,23,42,0.18),0_2px_6px_-2px_rgba(0,188,125,0.18)] cursor-pointer"
              >
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors duration-200 group-hover:bg-emerald-100/90 dark:group-hover:bg-emerald-500/20 group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover:text-emerald-950 dark:group-hover:text-emerald-200">
                      {record.title}
                    </span>
                    {record.meta && (
                      <span className="shrink-0 font-mono tabular-nums text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {record.meta}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {record.subtitle}
                    </span>
                    {record.matchedHint && (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                          isDocOrExactHint
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-white dark:group-hover:bg-slate-900'
                        }`}
                      >
                        {record.matchedHint}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
