import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, X } from 'lucide-react';
import {
  CHANGELOG_KIND_LABELS,
  CHANGELOG_SOURCE_LABELS,
  formatRelativeTimeBr,
  type ChangelogEntryKind,
  type ChangelogFeedResponse,
} from '../../shared/changelog';
import { fetchChangelogFeedApi, refreshChangelogFeedApi } from '../api';

interface ChangelogPopoverProps {
  open: boolean;
  isSuperAdmin: boolean;
  onClose: () => void;
  onOpenStudio?: () => void;
  onLatestSeenChange?: (hasUnread: boolean, unreadCount: number) => void;
}

const LAST_SEEN_STORAGE_KEY = 'zapsaas_changelog_last_seen_id';

const KIND_TEXT_CLASS: Record<ChangelogEntryKind, string> = {
  feature: 'text-emerald-700 dark:text-emerald-400',
  release: 'text-emerald-700 dark:text-emerald-400',
  fix: 'text-amber-700 dark:text-amber-400',
  security: 'text-rose-700 dark:text-rose-400',
  infra: 'text-sky-700 dark:text-sky-400',
  docs: 'text-slate-600 dark:text-slate-400',
  chore: 'text-slate-600 dark:text-slate-400',
};

const FILTER_OPTIONS: Array<{ key: 'all' | 'feature' | 'fix'; label: string }> = [
  { key: 'all', label: 'Todas' },
  { key: 'feature', label: 'Novidades' },
  { key: 'fix', label: 'Correções' },
];

export function ChangelogPopover({
  open,
  isSuperAdmin,
  onClose,
  onOpenStudio,
  onLatestSeenChange,
}: ChangelogPopoverProps) {
  const [filter, setFilter] = useState<'all' | 'feature' | 'fix'>('all');
  const [feed, setFeed] = useState<ChangelogFeedResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const computeUnread = useCallback(
    (data: ChangelogFeedResponse) => {
      try {
        const lastSeen = window.localStorage.getItem(LAST_SEEN_STORAGE_KEY);
        if (!data.latestId) {
          onLatestSeenChange?.(false, 0);
          return;
        }
        if (!lastSeen) {
          onLatestSeenChange?.(true, Math.min(data.entries.length, 9));
          return;
        }
        const idx = data.entries.findIndex((e) => e.id === lastSeen);
        if (idx === 0) {
          onLatestSeenChange?.(false, 0);
        } else if (idx > 0) {
          onLatestSeenChange?.(true, Math.min(idx, 9));
        } else {
          onLatestSeenChange?.(true, Math.min(data.entries.length, 9));
        }
      } catch {
        onLatestSeenChange?.(false, 0);
      }
    },
    [onLatestSeenChange],
  );

  const loadFeed = useCallback(
    async (activeFilter: 'all' | 'feature' | 'fix', force = false) => {
      if (force) setRefreshing(true);
      else setLoading((prev) => (feed ? prev : true));
      setError(null);
      try {
        const data = force
          ? await refreshChangelogFeedApi(activeFilter)
          : await fetchChangelogFeedApi(activeFilter);
        setFeed(data);
        setNowMs(Date.now());
        if (activeFilter === 'all') {
          if (open && data.latestId) {
            try {
              window.localStorage.setItem(LAST_SEEN_STORAGE_KEY, data.latestId);
            } catch {
              // ignore storage failures
            }
            onLatestSeenChange?.(false, 0);
          } else {
            computeUnread(data);
          }
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Não foi possível consultar as novidades agora.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [computeUnread, feed, onLatestSeenChange, open],
  );

  // Check unread count once on mount in background
  useEffect(() => {
    let active = true;
    fetchChangelogFeedApi('all')
      .then((data) => {
        if (!active) return;
        setFeed(data);
        setNowMs(Date.now());
        computeUnread(data);
      })
      .catch(() => {
        // silent on background probe
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load fresh + poll every 30s while open
  useEffect(() => {
    if (!open) return;
    void loadFeed(filter, false);
    const poll = window.setInterval(() => {
      void loadFeed(filter, false);
    }, 30_000);
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, filter]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Novidades e commits em tempo real"
      className="absolute right-0 mt-2 w-[22rem] sm:w-96 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-50 overflow-hidden text-xs"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <p className="font-semibold text-sm text-slate-900 dark:text-white leading-tight">
            Novidades ZapSaaSPro
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
            {feed
              ? `${feed.liveLabel} · ${formatRelativeTimeBr(feed.syncedAt, nowMs)}`
              : 'Sincronizando atualizações...'}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadFeed(filter, true)}
            aria-label="Atualizar novidades agora"
            title="Atualizar agora"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            aria-label="Fechar novidades"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilter(opt.key)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
        {feed && (
          <span className="ml-auto text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {feed.totalCount}
          </span>
        )}
      </div>

      {/* Entries list */}
      <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
        {loading && !feed && (
          <div className="p-4 space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="h-3 w-24 rounded bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
                <div className="h-3.5 w-3/4 rounded bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
                <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
              </div>
            ))}
          </div>
        )}

        {error && !feed && (
          <div className="p-5 text-center space-y-2">
            <p className="text-xs text-rose-700 dark:text-rose-400">{error}</p>
            <button
              type="button"
              onClick={() => void loadFeed(filter, true)}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {feed && feed.entries.length === 0 && (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhuma atualização encontrada para este filtro.
          </div>
        )}

        {feed?.entries.map((entry) => {
          const kindLabel = CHANGELOG_KIND_LABELS[entry.kind] ?? 'Atualização';
          const sourceLabel = CHANGELOG_SOURCE_LABELS[entry.source] ?? 'Plataforma';
          return (
            <article
              key={entry.id}
              className="px-4 py-3 space-y-1 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate">
                  <span className={`font-semibold ${KIND_TEXT_CLASS[entry.kind]}`}>
                    {kindLabel}
                  </span>
                  {entry.scope && (
                    <span className="text-slate-500 dark:text-slate-400"> · {entry.scope}</span>
                  )}
                </span>
                <span className="text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                  {formatRelativeTimeBr(entry.timestamp, nowMs)}
                </span>
              </div>

              <div className="flex items-start justify-between gap-2">
                <h4 className="font-semibold text-[12px] text-slate-900 dark:text-slate-100 leading-snug">
                  {entry.title}
                </h4>
                {entry.htmlUrl && (
                  <a
                    href={entry.htmlUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    aria-label={`Abrir ${entry.title} no GitHub`}
                    className="text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 shrink-0 mt-0.5"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {entry.summary}
              </p>

              <p className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                {sourceLabel}
                {entry.shortSha ? ` · ${entry.shortSha}` : ''}
                {entry.authorName ? ` · ${entry.authorName}` : ''}
              </p>
            </article>
          );
        })}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[10px] text-slate-500 dark:text-slate-400">
        <span>Atualiza a cada 30s</span>
        {isSuperAdmin && onOpenStudio && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStudio();
            }}
            className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            {feed?.liveSource === 'github' ? 'Gerenciar no Studio' : 'Conectar GitHub'}
          </button>
        )}
      </div>
    </div>
  );
}
