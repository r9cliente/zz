import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  GitCommit,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Tag,
  Zap,
} from 'lucide-react';
import { AdminOperationProgress } from './AdminOperationProgress';
import { safeCopyToClipboard } from '../utils/clipboard';
import { isValidGitHubSlug } from '../../shared/githubRelease';
import {
  createDefaultInstallerChannelConfig,
  resolveInstallerChannelTarget,
  type InstallerChannelConfig,
  type InstallerChannelMode,
} from '../../shared/installerChannel';
import type { SuperAdminStudioState } from '../../shared/superAdminStudio';
import { updateStudioInstallerChannelApi } from '../api';

interface AdminGitHubInstallerPanelProps {
  studio: SuperAdminStudioState;
  onUpdateGitHubConfig: (payload: {
    repoOwner?: string;
    repoName?: string;
    defaultBranch?: string;
  }) => Promise<void>;
  onSyncGitHubCommits?: () => Promise<{ count: number }>;
  onChannelSaved?: (channel: InstallerChannelConfig) => void;
  compact?: boolean;
}

export function AdminGitHubInstallerPanel({
  studio,
  onUpdateGitHubConfig,
  onSyncGitHubCommits,
  onChannelSaved,
  compact = false,
}: AdminGitHubInstallerPanelProps) {
  const [repoOwner, setRepoOwner] = useState(studio.github.repoOwner);
  const [repoName, setRepoName] = useState(studio.github.repoName);
  const [defaultBranch, setDefaultBranch] = useState(studio.github.defaultBranch || 'main');

  const initialChannel = studio.installerChannel ?? createDefaultInstallerChannelConfig();
  const [channelConfig, setChannelConfig] = useState<InstallerChannelConfig>(initialChannel);
  const [mode, setMode] = useState<InstallerChannelMode>(initialChannel.mode);
  const [commitSha, setCommitSha] = useState(initialChannel.pinnedCommitSha);
  const [releaseTag, setReleaseTag] = useState(initialChannel.pinnedReleaseTag);
  const [label, setLabel] = useState(initialChannel.pinnedLabel);

  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [progressKind, setProgressKind] = useState<'sync' | 'save'>('sync');
  const [progressDoneMsg, setProgressDoneMsg] = useState<string | null>(null);
  const [progressErrorMsg, setProgressErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; message: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setRepoOwner(studio.github.repoOwner);
    setRepoName(studio.github.repoName);
    setDefaultBranch(studio.github.defaultBranch || 'main');
  }, [studio.github.repoOwner, studio.github.repoName, studio.github.defaultBranch]);

  useEffect(() => {
    const incoming = studio.installerChannel;
    if (!incoming) return;
    setChannelConfig(incoming);
    setMode(incoming.mode);
    setCommitSha(incoming.pinnedCommitSha);
    setReleaseTag(incoming.pinnedReleaseTag);
    setLabel(incoming.pinnedLabel);
  }, [studio.installerChannel]);

  const resolved = useMemo(
    () =>
      resolveInstallerChannelTarget(
        {
          ...channelConfig,
          mode,
          pinnedCommitSha: commitSha.trim(),
          pinnedBranch: defaultBranch.trim() || 'main',
          pinnedReleaseTag: releaseTag.trim(),
          pinnedLabel: label.trim(),
        },
        {
          repoOwner: repoOwner.trim(),
          repoName: repoName.trim(),
          defaultBranch: defaultBranch.trim() || 'main',
        },
      ),
    [channelConfig, mode, commitSha, defaultBranch, releaseTag, label, repoOwner, repoName],
  );

  const publicZipUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/api/public/installer-online/zip';
    return `${window.location.origin}/api/public/installer-online/zip`;
  }, []);

  const targetUrl =
    resolved.downloadKind === 'release_exe' ? resolved.exeUrl : resolved.sourceArchiveUrl;

  const validRepoInput =
    isValidGitHubSlug(repoOwner.trim()) &&
    isValidGitHubSlug(repoName.trim().replace(/\.git$/i, ''));

  const handleCopy = async (id: string, value: string) => {
    const ok = await safeCopyToClipboard(value);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 2000);
    }
  };

  const handleSyncCommits = async () => {
    if (!onSyncGitHubCommits) return;
    const ownerClean = repoOwner.trim();
    const repoClean = repoName.trim().replace(/\.git$/i, '');
    const branchClean = defaultBranch.trim() || 'main';
    setProgressKind('sync');
    setProgressDoneMsg(null);
    setProgressErrorMsg(null);
    setSyncing(true);
    setFeedback(null);
    try {
      const repoChanged =
        ownerClean !== studio.github.repoOwner ||
        repoClean !== studio.github.repoName ||
        branchClean !== (studio.github.defaultBranch || 'main');

      if (repoChanged) {
        await onUpdateGitHubConfig({
          repoOwner: ownerClean,
          repoName: repoClean,
          defaultBranch: branchClean,
        });
      }

      const res = await onSyncGitHubCommits();
      const okMsg = `${res.count} commit(s) sincronizado(s) de ${ownerClean}/${repoClean}.`;
      setProgressDoneMsg(okMsg);
      setFeedback({
        type: 'ok',
        message: okMsg,
      });
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Não foi possível sincronizar os commits do GitHub.';
      setProgressErrorMsg(errMsg);
      setFeedback({
        type: 'error',
        message: errMsg,
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const ownerClean = repoOwner.trim();
    const repoClean = repoName.trim().replace(/\.git$/i, '');
    const branchClean = defaultBranch.trim() || 'main';
    const shaClean = commitSha.trim();

    if (!isValidGitHubSlug(ownerClean) || !isValidGitHubSlug(repoClean)) {
      setFeedback({
        type: 'error',
        message: 'Informe uma Organização/Usuário e um nome de Repositório GitHub válidos.',
      });
      return;
    }

    if (mode === 'pinned_commit' && !/^[a-f0-9]{7,40}$/i.test(shaClean)) {
      setFeedback({
        type: 'error',
        message: 'Informe um Commit SHA válido (7 a 40 caracteres hexadecimais) para fixar no instalador.',
      });
      return;
    }

    setProgressKind('save');
    setProgressDoneMsg(null);
    setProgressErrorMsg(null);
    setSaving(true);
    try {
      const repoChanged =
        ownerClean !== studio.github.repoOwner ||
        repoClean !== studio.github.repoName ||
        branchClean !== (studio.github.defaultBranch || 'main');

      if (repoChanged) {
        await onUpdateGitHubConfig({
          repoOwner: ownerClean,
          repoName: repoClean,
          defaultBranch: branchClean,
        });
      }

      const res = await updateStudioInstallerChannelApi({
        mode,
        pinnedCommitSha: shaClean,
        pinnedBranch: branchClean,
        pinnedReleaseTag: releaseTag.trim(),
        pinnedLabel: label.trim(),
      });

      setChannelConfig(res.channel);
      setMode(res.channel.mode);
      setCommitSha(res.channel.pinnedCommitSha);
      setReleaseTag(res.channel.pinnedReleaseTag);
      setLabel(res.channel.pinnedLabel);
      onChannelSaved?.(res.channel);
      const okMsg =
        res.channel.mode === 'latest_release'
          ? `Salvo! O instalador automático agora aponta para a última release (latest) de ${ownerClean}/${repoClean}.`
          : `Salvo! O instalador automático agora usa o commit padrão ${res.channel.pinnedCommitSha.slice(0, 7)} de ${ownerClean}/${repoClean}.`;
      setProgressDoneMsg(okMsg);
      setFeedback({
        type: 'ok',
        message: okMsg,
      });
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Erro ao salvar repositório GitHub e commit padrão.';
      setProgressErrorMsg(errMsg);
      setFeedback({
        type: 'error',
        message: errMsg,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSelectCommitPreset = (sha: string) => {
    setCommitSha(sha);
    const found = studio.recentCommits.find((c) => c.sha === sha);
    if (found) {
      setDefaultBranch(found.branch || defaultBranch || 'main');
      if (!label.trim()) {
        setLabel(found.message.slice(0, 80));
      }
    }
    setMode('pinned_commit');
  };

  const latestCommit = studio.recentCommits[0] ?? null;

  const isDirty =
    repoOwner.trim() !== studio.github.repoOwner ||
    repoName.trim().replace(/\.git$/i, '') !== studio.github.repoName ||
    (defaultBranch.trim() || 'main') !== (studio.github.defaultBranch || 'main') ||
    mode !== channelConfig.mode ||
    commitSha.trim() !== channelConfig.pinnedCommitSha ||
    releaseTag.trim() !== channelConfig.pinnedReleaseTag ||
    label.trim() !== channelConfig.pinnedLabel;

  const handleReset = () => {
    setRepoOwner(studio.github.repoOwner);
    setRepoName(studio.github.repoName);
    setDefaultBranch(studio.github.defaultBranch || 'main');
    setMode(channelConfig.mode);
    setCommitSha(channelConfig.pinnedCommitSha);
    setReleaseTag(channelConfig.pinnedReleaseTag);
    setLabel(channelConfig.pinnedLabel);
    setFeedback({
      type: 'ok',
      message: 'Campos restaurados para a última configuração salva.',
    });
  };

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      data-testid="installer-channel-config-card"
      className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 dark:bg-slate-900 dark:border-slate-700/80"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700/80">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 dark:text-slate-100">
            <Zap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Repositório GitHub & Commit Padrão do Instalador Automático
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Defina aqui qual repositório e versão (última release ou commit fixado) o instalador online baixa automaticamente — 100% visual, sem tela preta.
          </p>
        </div>
        <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 shrink-0">
          Ativo: {resolved.targetLabel}
        </span>
      </div>

      {/* Quick Action Toolbar */}
      <div
        role="toolbar"
        aria-label="Atalhos rápidos do repositório e instalador"
        data-testid="installer-quick-actions-toolbar"
        className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-2 dark:border-slate-700/80 dark:bg-slate-950/60"
      >
        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1.5 mr-0.5">
          Ações rápidas
        </span>

        {onSyncGitHubCommits && (
          <button
            type="button"
            disabled={syncing || saving || !validRepoInput}
            onClick={() => void handleSyncCommits()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer disabled:opacity-50 transition-colors dark:text-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
          >
            {syncing ? (
              <Loader2 className="w-3 h-3 animate-spin text-emerald-600 dark:text-emerald-400" />
            ) : (
              <RefreshCw className="w-3 h-3" />
            )}
            Sincronizar
          </button>
        )}

        <button
          type="button"
          onClick={() => setMode('latest_release')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border rounded-md cursor-pointer transition-colors ${
            mode === 'latest_release'
              ? 'text-emerald-800 bg-emerald-50 border-emerald-300 dark:text-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-700'
              : 'text-slate-700 bg-white hover:bg-slate-100 border-slate-200 dark:text-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700'
          }`}
        >
          <Tag className="w-3 h-3" />
          Usar Latest
        </button>

        {latestCommit && (
          <button
            type="button"
            onClick={() => handleSelectCommitPreset(latestCommit.sha)}
            title={`Fixar commit mais recente: ${latestCommit.shortSha} — ${latestCommit.message}`}
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border rounded-md cursor-pointer transition-colors ${
              mode === 'pinned_commit' &&
              (commitSha === latestCommit.sha || commitSha === latestCommit.shortSha)
                ? 'text-emerald-800 bg-emerald-50 border-emerald-300 dark:text-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-700'
                : 'text-slate-700 bg-white hover:bg-slate-100 border-slate-200 dark:text-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700'
            }`}
          >
            <GitCommit className="w-3 h-3" />
            Último ({latestCommit.shortSha})
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleCopy('toolbar-public-url', publicZipUrl)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer transition-colors dark:text-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
        >
          {copiedId === 'toolbar-public-url' ? (
            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
          {copiedId === 'toolbar-public-url' ? 'Link copiado' : 'Copiar link'}
        </button>

        <a
          href={resolved.releasesLatestUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition-colors dark:text-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
        >
          <ExternalLink className="w-3 h-3" />
          Releases
        </a>

        <a
          href={resolved.actionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition-colors dark:text-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
        >
          <Play className="w-3 h-3" />
          Actions
        </a>

        {isDirty && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer transition-colors ml-auto dark:text-amber-200 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 dark:border-amber-800"
          >
            <RotateCcw className="w-3 h-3" />
            Desfazer
          </button>
        )}
      </div>

      {/* GitHub Repository Fields */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4 space-y-1">
          <label
            htmlFor={compact ? 'gh-inst-owner-compact' : 'gh-inst-owner'}
            className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            Organização / Usuário GitHub
          </label>
          <input
            id={compact ? 'gh-inst-owner-compact' : 'gh-inst-owner'}
            data-testid="installer-github-owner-input"
            type="text"
            value={repoOwner}
            onChange={(e) => setRepoOwner(e.target.value)}
            placeholder="ex: minha-empresa"
            className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-600 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
          />
        </div>
        <div className="md:col-span-4 space-y-1">
          <label
            htmlFor={compact ? 'gh-inst-repo-compact' : 'gh-inst-repo'}
            className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            Repositório
          </label>
          <input
            id={compact ? 'gh-inst-repo-compact' : 'gh-inst-repo'}
            data-testid="installer-github-repo-input"
            type="text"
            value={repoName}
            onChange={(e) => setRepoName(e.target.value)}
            placeholder="ex: zapsaaspro-platform"
            className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-600 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
          />
        </div>
        <div className="md:col-span-2 space-y-1">
          <label
            htmlFor={compact ? 'gh-inst-branch-compact' : 'gh-inst-branch'}
            className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            Branch padrão
          </label>
          <div className="relative">
            <GitBranch className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id={compact ? 'gh-inst-branch-compact' : 'gh-inst-branch'}
              data-testid="installer-github-branch-input"
              type="text"
              value={defaultBranch}
              onChange={(e) => setDefaultBranch(e.target.value)}
              placeholder="main"
              className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-600 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
            />
          </div>
        </div>
        <div className="md:col-span-2">
          {onSyncGitHubCommits && (
            <button
              type="button"
              disabled={syncing || saving || !validRepoInput}
              onClick={() => void handleSyncCommits()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer disabled:opacity-50 dark:text-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700"
            >
              {syncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {syncing ? 'Sincronizando...' : 'Sincronizar'}
            </button>
          )}
        </div>
      </div>

      {/* Mode Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          data-testid="installer-mode-latest-btn"
          onClick={() => setMode('latest_release')}
          className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
            mode === 'latest_release'
              ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40'
              : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/80 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:bg-slate-800/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Sempre última release (latest)
            </span>
            {mode === 'latest_release' && (
              <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            )}
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
            Baixa automaticamente a release mais recente publicada no GitHub Releases com conferência SHA-256.
          </p>
        </button>

        <button
          type="button"
          data-testid="installer-mode-pinned-btn"
          onClick={() => setMode('pinned_commit')}
          className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
            mode === 'pinned_commit'
              ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40'
              : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/80 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:bg-slate-800/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Fixar commit padrão do GitHub
            </span>
            {mode === 'pinned_commit' && (
              <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            )}
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
            Escolha um commit sincronizado ou informe o SHA exato (e opcionalmente a tag da release).
          </p>
        </button>
      </div>

      {/* Pinned Commit Inputs */}
      {mode === 'pinned_commit' && (
        <div className="space-y-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200 dark:bg-slate-950/60 dark:border-slate-700/80">
          {studio.recentCommits.length > 0 && (
            <div className="space-y-1">
              <label
                htmlFor={compact ? 'installer-commit-pick-compact' : 'installer-commit-pick'}
                className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                Escolher rapidamente um commit sincronizado
              </label>
              <select
                id={compact ? 'installer-commit-pick-compact' : 'installer-commit-pick'}
                value={
                  studio.recentCommits.some((c) => c.sha === commitSha || c.shortSha === commitSha)
                    ? studio.recentCommits.find(
                        (c) => c.sha === commitSha || c.shortSha === commitSha,
                      )?.sha ?? ''
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) handleSelectCommitPreset(e.target.value);
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"
              >
                <option value="">Selecionar commit recente...</option>
                {studio.recentCommits.map((c) => (
                  <option key={c.sha} value={c.sha}>
                    {c.shortSha} · {c.branch} · {c.message.slice(0, 70)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 space-y-1">
              <label
                htmlFor={compact ? 'installer-pin-sha-compact' : 'installer-pin-sha'}
                className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                Commit SHA padrão (7 a 40 hex)
              </label>
              <div className="relative">
                <GitCommit className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id={compact ? 'installer-pin-sha-compact' : 'installer-pin-sha'}
                  data-testid="installer-pin-sha-input"
                  type="text"
                  value={commitSha}
                  onChange={(e) => setCommitSha(e.target.value)}
                  placeholder="ex: 9c4f2a1d8e7b"
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="md:col-span-3 space-y-1">
              <label
                htmlFor={compact ? 'installer-pin-tag-compact' : 'installer-pin-tag'}
                className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                Tag da Release (opcional)
              </label>
              <input
                id={compact ? 'installer-pin-tag-compact' : 'installer-pin-tag'}
                type="text"
                value={releaseTag}
                onChange={(e) => setReleaseTag(e.target.value)}
                placeholder="ex: v2.4.1"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-5 space-y-1">
              <label
                htmlFor={compact ? 'installer-pin-label-compact' : 'installer-pin-label'}
                className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                Descrição rápida (opcional)
              </label>
              <input
                id={compact ? 'installer-pin-label-compact' : 'installer-pin-label'}
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ex: Versão estável aprovada para clientes"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md dark:bg-slate-900 dark:border-slate-600 dark:text-slate-100"
              />
            </div>
          </div>
        </div>
      )}

      <AdminOperationProgress
        active={syncing || saving}
        testId="installer-github-progress"
        title={
          progressKind === 'sync'
            ? `Sincronizando commits de ${repoOwner.trim() || 'GitHub'}/${repoName.trim() || 'repositório'}`
            : 'Salvando repositório e versão padrão do instalador'
        }
        stages={
          progressKind === 'sync'
            ? [
                'Conectando à API oficial do GitHub...',
                'Lendo commits mais recentes da branch selecionada...',
                'Atualizando lista de versões e hashes SHA...',
              ]
            : [
                'Validando repositório, branch e destino da release...',
                'Gravando configuração ativa do instalador automático...',
                'Atualizando links de download e verificação SHA-256...',
              ]
        }
        estimatedMs={progressKind === 'sync' ? 2200 : 1800}
        completeMessage={progressDoneMsg}
        errorMessage={progressErrorMsg}
      />

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-3 py-2 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Save + Resolved Target + Downloads */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
            Destino ativo ({resolved.downloadKind === 'release_exe' ? 'executável .exe + SHA-256' : 'pacote do commit .zip'}):
          </span>
          <button
            type="submit"
            data-testid="save-installer-channel-btn"
            disabled={saving || syncing || !validRepoInput || (mode === 'pinned_commit' && !commitSha.trim())}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50 shrink-0"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            {saving ? 'Salvando...' : 'Salvar repositório e commit padrão'}
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <code className="flex-1 min-w-0 truncate rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-slate-300">
            {targetUrl}
          </code>
          <button
            type="button"
            onClick={() => void handleCopy('online-target-url', targetUrl)}
            className="inline-flex items-center gap-1 shrink-0 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer dark:text-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
          >
            {copiedId === 'online-target-url' ? (
              <Check className="w-3 h-3 text-emerald-600" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            {copiedId === 'online-target-url' ? 'Copiado' : 'Copiar'}
          </button>
          <a
            href={resolved.releasesLatestUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Abrir releases no GitHub"
            className="inline-flex items-center justify-center shrink-0 p-1.5 text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md dark:text-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 dark:border-slate-700"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <a
            href="/api/public/installer-online/zip"
            data-testid="download-online-installer-zip"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-600 rounded-lg transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Baixar Instalador Online (.zip)
          </a>
          <a
            href="/api/public/installer-online/ps1"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors dark:text-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700"
          >
            Script (.ps1)
          </a>
          <a
            href="/api/public/installer-online/vbs"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors dark:text-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700"
          >
            Inicializador (.vbs)
          </a>
          <button
            type="button"
            onClick={() => void handleCopy('online-installer-public-url', publicZipUrl)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer dark:text-emerald-200 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 dark:border-emerald-800"
          >
            {copiedId === 'online-installer-public-url' ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedId === 'online-installer-public-url' ? 'Link copiado' : 'Copiar link público'}
          </button>
        </div>
      </div>
    </form>
  );
}
