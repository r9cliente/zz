import type { KeyboardEvent, RefObject } from 'react';
import {
  MapPin,
  Package,
  Phone,
  Receipt,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type {
  SidebarSearchResultCategory,
  SidebarSearchResultItem,
} from '../../shared/sidebarSearch';

interface SidebarQuickSearchInputProps {
  query: string;
  onChange: (value: string) => void;
  onClear: () => void;
  onSubmitTopResult: () => void;
  collapsed?: boolean;
  onExpandAndFocus?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  testId?: string;
}

export function SidebarQuickSearchInput({
  query,
  onChange,
  onClear,
  onSubmitTopResult,
  collapsed = false,
  onExpandAndFocus,
  inputRef,
  testId = 'sidebar-quick-search',
}: SidebarQuickSearchInputProps) {
  if (collapsed) {
    return (
      <div className="px-2 pt-2.5 pb-1">
        <button
          type="button"
          data-testid="sidebar-collapsed-search-btn"
          onClick={onExpandAndFocus}
          aria-label="Abrir busca rápida"
          title="Buscar menu, lead, número, item, valor, CEP (Ctrl+K)"
          className="group w-11 h-10 mx-auto flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/80 text-slate-500 dark:text-slate-300 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-emerald-200 dark:hover:border-emerald-500/40 hover:bg-emerald-50/90 dark:hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300 hover:shadow-xs active:translate-y-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#009966]"
        >
          <Search className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClear();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onSubmitTopResult();
    }
  };

  return (
    <div className="px-3 pt-2.5 pb-1">
      <div className="group relative flex items-center">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400 dark:text-slate-500 transition-colors duration-200 group-focus-within:text-[#009966] dark:group-focus-within:text-emerald-400"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Menu, lead, nº, valor, CEP..."
          aria-label="Busca rápida no menu e registros"
          data-testid={testId}
          className="w-full rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/85 dark:bg-slate-800/80 py-1.5 pl-8 pr-11 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-all duration-200 ease-out hover:border-slate-300 dark:hover:border-slate-600 focus:border-[#00bc7d] focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button
            type="button"
            data-testid={`${testId}-clear`}
            onClick={onClear}
            aria-label="Limpar busca"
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
  matchedNavCount: number;
  records: SidebarSearchResultItem[];
  onSelectRecord: (record: SidebarSearchResultItem) => void;
  onClear: () => void;
}

export function SidebarIndexedResults({
  query,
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
          Nenhum resultado para <span className="font-semibold text-slate-800 dark:text-white">“{query.trim()}”</span>
        </p>
        <p className="text-[11px] text-slate-400 dark:text-slate-400 leading-relaxed">
          Tente buscar por menu, lead, telefone, item, venda, valor ou CEP.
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
          Indexação rápida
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
                      <span className="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 group-hover:bg-white dark:group-hover:bg-slate-900">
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
