import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  Rocket,
  Save,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Terminal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { LicenseValidationResult, TenantRecord } from '../../shared/tenants';
import {
  buildApkCliCommands,
  buildWhatsAppShareUrl,
  evaluateApkReadiness,
} from '../../shared/androidAndLicenseHelpers';
import {
  ALLOWED_APK_CHANNELS,
  ALLOWED_APK_SECTIONS,
  ALLOWED_APK_STATUSES,
  exportApkBuildsToCsv,
  extractMonogram,
  filterApkBuilds,
  suggestNextVersionCode,
  suggestNextVersionName,
  type ApkBuildChannel,
  type ApkBuildStatus,
  type ApkBuildsSummary,
  type TenantAndroidAppMetadata,
  type TenantApkBuildRecord,
  type TenantApkDefaultSection,
} from '../../shared/tenantApk';
import {
  createTenantApkBuildApi,
  deleteTenantApkBuildApi,
  downloadTenantApkKitZip,
  downloadTenantAssetLinksApi,
  fetchTenantApkBuildsApi,
  saveTenantApkConfigApi,
  trackTenantApkBuildDownloadApi,
  updateTenantApkBuildApi,
} from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';
import { PWAInstallButton } from './PWAInstallPrompt';

interface TenantApkManagerViewProps {
  activeTenant: TenantRecord;
  tenants?: TenantRecord[];
  isSuperAdmin?: boolean;
  licenseValidation?: LicenseValidationResult | null;
  onOpenProfile?: () => void;
}

type ManagerTab = 'builds' | 'identidade' | 'distribuicao';

const SECTION_LABELS: Record<TenantApkDefaultSection, string> = {
  conversas: 'Conversas (Atendimento)',
  dashboard_ia: 'Painel da IA',
  crm: 'Funil CRM',
  followup: 'Follow-up',
};

const CHANNEL_LABELS: Record<ApkBuildChannel, string> = {
  producao: 'Produção',
  beta: 'Beta',
  interno: 'Interno',
};

const STATUS_LABELS: Record<ApkBuildStatus, string> = {
  rascunho: 'Rascunho',
  pronto_compilar: 'Pronto p/ compilar',
  publicado: 'Publicado',
  arquivado: 'Arquivado',
};

const STATUS_TEXT_TONE: Record<ApkBuildStatus, string> = {
  rascunho: 'text-slate-600 dark:text-slate-400',
  pronto_compilar: 'text-amber-700 dark:text-amber-400',
  publicado: 'text-emerald-700 dark:text-emerald-400',
  arquivado: 'text-slate-500 dark:text-slate-500',
};

const EMPTY_SUMMARY: ApkBuildsSummary = {
  totalBuilds: 0,
  publishedCount: 0,
  readyToBuildCount: 0,
  draftCount: 0,
  archivedCount: 0,
  totalDownloads: 0,
  latestPublished: null,
};

function formatDateTimePt(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  });
}

function safeHex(val: string, fallback: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim() : fallback;
}

export function TenantApkManagerView({
  activeTenant,
  tenants = [],
  isSuperAdmin = false,
  licenseValidation = null,
  onOpenProfile,
}: TenantApkManagerViewProps) {
  const availableTenants = useMemo(
    () => (isSuperAdmin && tenants.length > 0 ? tenants : [activeTenant]),
    [isSuperAdmin, tenants, activeTenant],
  );

  const [selectedTenantId, setSelectedTenantId] = useState<string>(activeTenant.id);
  const selectedTenant = useMemo(
    () => availableTenants.find((t) => t.id === selectedTenantId) ?? activeTenant,
    [availableTenants, selectedTenantId, activeTenant],
  );

  const [tab, setTab] = useState<ManagerTab>('builds');
  const [builds, setBuilds] = useState<TenantApkBuildRecord[]>([]);
  const [summary, setSummary] = useState<ApkBuildsSummary>(EMPTY_SUMMARY);
  const [meta, setMeta] = useState<TenantAndroidAppMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busyBuildId, setBusyBuildId] = useState<string | null>(null);
  const [downloadingLinks, setDownloadingLinks] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const [creatingStarter, setCreatingStarter] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ApkBuildStatus | 'todos'>('todos');
  const [channelFilter, setChannelFilter] = useState<ApkBuildChannel | 'todos'>('todos');

  // Inline confirmation states
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmPublishId, setConfirmPublishId] = useState<string | null>(null);

  // Create/Edit build modal state
  const [buildModalOpen, setBuildModalOpen] = useState(false);
  const [editingBuild, setEditingBuild] = useState<TenantApkBuildRecord | null>(null);
  const [formVersionName, setFormVersionName] = useState('1.0.0');
  const [formVersionCode, setFormVersionCode] = useState('1');
  const [formChannel, setFormChannel] = useState<ApkBuildChannel>('producao');
  const [formStatus, setFormStatus] = useState<ApkBuildStatus>('pronto_compilar');
  const [formSection, setFormSection] = useState<TenantApkDefaultSection>('conversas');
  const [formExternalUrl, setFormExternalUrl] = useState('');
  const [formChecksum, setFormChecksum] = useState('');
  const [formSizeMb, setFormSizeMb] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [savingBuild, setSavingBuild] = useState(false);

  // Identity form state
  const [appName, setAppName] = useState('');
  const [shortName, setShortName] = useState('');
  const [packageId, setPackageId] = useState('');
  const [themeColor, setThemeColor] = useState('#047857');
  const [backgroundColor, setBackgroundColor] = useState('#0f172a');
  const [cfgVersionName, setCfgVersionName] = useState('1.0.0');
  const [cfgVersionCode, setCfgVersionCode] = useState('1');
  const [serverUrl, setServerUrl] = useState('');
  const [defaultSection, setDefaultSection] = useState<TenantApkDefaultSection>('conversas');
  const [fingerprintsText, setFingerprintsText] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const requestIdRef = useRef(0);

  const hydrateIdentity = useCallback((nextMeta: TenantAndroidAppMetadata) => {
    setMeta(nextMeta);
    setAppName(nextMeta.config.appName);
    setShortName(nextMeta.config.shortName);
    setPackageId(nextMeta.config.packageId);
    setThemeColor(nextMeta.config.themeColor);
    setBackgroundColor(nextMeta.config.backgroundColor);
    setCfgVersionName(nextMeta.config.versionName);
    setCfgVersionCode(String(nextMeta.config.versionCode));
    setServerUrl(nextMeta.config.serverUrl);
    setDefaultSection(nextMeta.config.defaultSection);
    setFingerprintsText(nextMeta.config.sha256Fingerprints.join('\n'));
  }, []);

  const loadData = useCallback(
    async (tenantId: string) => {
      const reqId = ++requestIdRef.current;
      setLoading(true);
      setFeedback(null);
      setQrFailed(false);
      setConfirmDeleteId(null);
      setConfirmPublishId(null);
      try {
        const res = await fetchTenantApkBuildsApi(tenantId);
        if (requestIdRef.current !== reqId) return;
        setBuilds(res.builds);
        setSummary(res.summary);
        hydrateIdentity(res.metadata);
      } catch (err) {
        if (requestIdRef.current !== reqId) return;
        setFeedback({
          kind: 'err',
          text:
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar as builds Android deste tenant.',
        });
      } finally {
        if (requestIdRef.current === reqId) setLoading(false);
      }
    },
    [hydrateIdentity],
  );

  useEffect(() => {
    void loadData(selectedTenant.id);
  }, [selectedTenant.id, loadData]);

  const filteredBuilds = useMemo(
    () =>
      filterApkBuilds(builds, {
        query: searchQuery,
        status: statusFilter,
        channel: channelFilter,
      }),
    [builds, searchQuery, statusFilter, channelFilter],
  );

  const handleCopy = async (key: string, value: string) => {
    const ok = await safeCopyToClipboard(value);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } else {
      setFeedback({
        kind: 'err',
        text: 'Não foi possível copiar automaticamente. Selecione e copie manualmente.',
      });
    }
  };

  const openCreateBuildModal = () => {
    setEditingBuild(null);
    setFormVersionName(suggestNextVersionName(builds, meta?.config.versionName ?? '1.0.0'));
    setFormVersionCode(String(suggestNextVersionCode(builds, meta?.config.versionCode ?? 1)));
    setFormChannel('producao');
    setFormStatus('pronto_compilar');
    setFormSection(meta?.config.defaultSection ?? 'conversas');
    setFormExternalUrl('');
    setFormChecksum('');
    setFormSizeMb('');
    setFormNotes('');
    setBuildModalOpen(true);
  };

  const openEditBuildModal = (build: TenantApkBuildRecord) => {
    setEditingBuild(build);
    setFormVersionName(build.versionName);
    setFormVersionCode(String(build.versionCode));
    setFormChannel(build.channel);
    setFormStatus(build.status);
    setFormSection(build.defaultSection);
    setFormExternalUrl(build.externalApkUrl ?? '');
    setFormChecksum(build.sha256Checksum ?? '');
    setFormSizeMb(build.fileSizeMb !== undefined ? String(build.fileSizeMb) : '');
    setFormNotes(build.releaseNotes);
    setBuildModalOpen(true);
  };

  const handleSaveBuild = async (e: FormEvent) => {
    e.preventDefault();
    setSavingBuild(true);
    setFeedback(null);
    try {
      if (editingBuild) {
        const res = await updateTenantApkBuildApi(selectedTenant.id, editingBuild.id, {
          channel: formChannel,
          status: formStatus,
          defaultSection: formSection,
          releaseNotes: formNotes,
          externalApkUrl: formExternalUrl.trim(),
          sha256Checksum: formChecksum.trim(),
          fileSizeMb: formSizeMb.trim(),
          archivePreviousInChannel: formStatus === 'publicado',
        });
        setBuilds(res.builds);
        setSummary(res.summary);
        setFeedback({
          kind: 'ok',
          text: `Build v${editingBuild.versionName} (#${editingBuild.versionCode}) atualizada.`,
        });
      } else {
        const res = await createTenantApkBuildApi(selectedTenant.id, {
          versionName: formVersionName.trim(),
          versionCode: Number(formVersionCode),
          channel: formChannel,
          status: formStatus,
          defaultSection: formSection,
          packageId: meta?.config.packageId,
          releaseNotes: formNotes,
          externalApkUrl: formExternalUrl.trim() || undefined,
          sha256Checksum: formChecksum.trim() || undefined,
          fileSizeMb: formSizeMb.trim() || undefined,
        });
        setBuilds(res.builds);
        setSummary(res.summary);
        setFeedback({
          kind: 'ok',
          text: `Build v${res.build.versionName} (#${res.build.versionCode}) criada. Baixe o Kit .zip para compilar o .apk.`,
        });
      }
      setBuildModalOpen(false);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar a build Android.',
      });
    } finally {
      setSavingBuild(false);
    }
  };

  const handlePublishBuild = async (build: TenantApkBuildRecord) => {
    setBusyBuildId(build.id);
    setFeedback(null);
    try {
      const res = await updateTenantApkBuildApi(selectedTenant.id, build.id, {
        status: 'publicado',
        archivePreviousInChannel: true,
      });
      setBuilds(res.builds);
      setSummary(res.summary);
      setConfirmPublishId(null);
      setFeedback({
        kind: 'ok',
        text: `Build v${build.versionName} (#${build.versionCode}) publicada no canal ${CHANNEL_LABELS[build.channel]}.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao publicar a build.',
      });
    } finally {
      setBusyBuildId(null);
    }
  };

  const handleDeleteBuild = async (build: TenantApkBuildRecord) => {
    setBusyBuildId(build.id);
    setFeedback(null);
    try {
      const res = await deleteTenantApkBuildApi(selectedTenant.id, build.id);
      setBuilds(res.builds);
      setSummary(res.summary);
      setConfirmDeleteId(null);
      setFeedback({
        kind: 'ok',
        text: `Build v${build.versionName} (#${build.versionCode}) removida.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao excluir a build.',
      });
    } finally {
      setBusyBuildId(null);
    }
  };

  const handleDownloadKit = async (build?: TenantApkBuildRecord) => {
    const busyKey = build?.id ?? 'default';
    setBusyBuildId(busyKey);
    setFeedback(null);
    try {
      const filename = build
        ? `${selectedTenant.slug}-android-apk-kit-v${build.versionName}.zip`
        : meta?.zipFilename ?? `${selectedTenant.slug}-android-apk-kit.zip`;
      await downloadTenantApkKitZip(selectedTenant.id, filename, build?.id);
      if (build) {
        setBuilds((prev) =>
          prev.map((item) =>
            item.id === build.id
              ? { ...item, downloadsCount: item.downloadsCount + 1 }
              : item,
          ),
        );
        setSummary((prev) => ({ ...prev, totalDownloads: prev.totalDownloads + 1 }));
      }
      setFeedback({
        kind: 'ok',
        text: build
          ? `Kit APK (.zip) da build v${build.versionName} (#${build.versionCode}) baixado.`
          : 'Kit APK Android (.zip) baixado com projeto Gradle, ícones PNG e workflow na nuvem.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível gerar o kit APK (.zip).',
      });
    } finally {
      setBusyBuildId(null);
    }
  };

  const handleOpenExternalApk = async (build: TenantApkBuildRecord) => {
    if (!build.externalApkUrl) return;
    try {
      const res = await trackTenantApkBuildDownloadApi(selectedTenant.id, build.id);
      setBuilds((prev) => prev.map((item) => (item.id === build.id ? res.build : item)));
      setSummary(res.summary);
    } catch {
      // Non-blocking counter update
    }
  };

  const handleExportCsv = () => {
    const csv = exportApkBuildsToCsv(filteredBuilds, selectedTenant.companyName);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `builds-android-${selectedTenant.slug}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveIdentity = async (e: FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setFeedback(null);
    try {
      const fingerprints = fingerprintsText
        .split(/[\n,;]+/)
        .map((line) => line.trim())
        .filter(Boolean);
      const updated = await saveTenantApkConfigApi(selectedTenant.id, {
        appName: appName.trim(),
        shortName: shortName.trim(),
        packageId: packageId.trim(),
        themeColor: themeColor.trim(),
        backgroundColor: backgroundColor.trim(),
        versionName: cfgVersionName.trim(),
        versionCode: Number(cfgVersionCode),
        serverUrl: serverUrl.trim(),
        defaultSection,
        sha256Fingerprints: fingerprints,
      });
      hydrateIdentity(updated);
      setQrFailed(false);
      setFeedback({
        kind: 'ok',
        text: 'Identidade visual e configuração Android salvas para este tenant.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar configuração Android.',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleDownloadAssetLinks = async () => {
    setDownloadingLinks(true);
    setFeedback(null);
    try {
      await downloadTenantAssetLinksApi(selectedTenant.id, selectedTenant.slug);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível baixar o assetlinks.json.',
      });
    } finally {
      setDownloadingLinks(false);
    }
  };

  const handleCreateStarterBuild = async () => {
    setCreatingStarter(true);
    setFeedback(null);
    try {
      const nextName = suggestNextVersionName(builds, meta?.config.versionName ?? '1.0.0');
      const nextCode = suggestNextVersionCode(builds, meta?.config.versionCode ?? 1);
      const res = await createTenantApkBuildApi(selectedTenant.id, {
        versionName: nextName,
        versionCode: nextCode,
        channel: 'producao',
        status: 'pronto_compilar',
        defaultSection: meta?.config.defaultSection ?? 'conversas',
        packageId: meta?.config.packageId,
        releaseNotes: `Build inicial de ${selectedTenant.companyName} pronta para compilar via GitHub Actions ou Gradle.`,
      });
      setBuilds(res.builds);
      setSummary(res.summary);
      setFeedback({
        kind: 'ok',
        text: `Build inicial v${res.build.versionName} (#${res.build.versionCode}) criada. Agora baixe o Kit .zip ou ajuste a URL HTTPS em Identidade.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível criar a build inicial.',
      });
    } finally {
      setCreatingStarter(false);
    }
  };

  const previewTheme = safeHex(themeColor, '#047857');
  const previewBg = safeHex(backgroundColor, '#0f172a');
  const monogram = extractMonogram(selectedTenant.companyName);
  const qrEndpoint = `/api/tenants/${encodeURIComponent(selectedTenant.id)}/apk/qr.svg`;

  const whatsappInviteMessage = meta
    ? `Olá! Para instalar o aplicativo da equipe ${selectedTenant.companyName} no Android:\n\n1. Abra este link no Chrome:\n${meta.installUrl}\n\n2. Toque em "Instalar aplicativo" (ou menu ⋮ → Adicionar à tela inicial).\n${
        summary.latestPublished?.externalApkUrl
          ? `\nArquivo .apk direto (v${summary.latestPublished.versionName}):\n${summary.latestPublished.externalApkUrl}`
          : ''
      }`
    : '';
  const whatsappShareUrl = whatsappInviteMessage ? buildWhatsAppShareUrl(whatsappInviteMessage) : '';

  const readiness = useMemo(
    () =>
      evaluateApkReadiness({
        serverUrl: meta?.config.serverUrl ?? serverUrl,
        packageId: meta?.config.packageId ?? packageId,
        sha256Fingerprints: meta?.config.sha256Fingerprints ?? [],
        hasPublishedBuild: Boolean(summary.latestPublished),
        hasExternalApkUrl: Boolean(summary.latestPublished?.externalApkUrl),
        licenseValidation,
      }),
    [
      meta?.config.serverUrl,
      meta?.config.packageId,
      meta?.config.sha256Fingerprints,
      serverUrl,
      packageId,
      summary.latestPublished,
      licenseValidation,
    ],
  );

  const cliCommands = useMemo(
    () =>
      buildApkCliCommands({
        manifestUrl: meta?.manifestUrl,
        tenantSlug: selectedTenant.slug,
        versionName: summary.latestPublished?.versionName ?? meta?.config.versionName ?? cfgVersionName,
      }),
    [meta?.manifestUrl, meta?.config.versionName, selectedTenant.slug, summary.latestPublished, cfgVersionName],
  );

  const browserHttpsOrigin =
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
      ? window.location.origin
      : null;

  const handleReadinessAction = (actionTab?: 'identidade' | 'builds' | 'perfil' | 'distribuicao') => {
    if (!actionTab) return;
    if (actionTab === 'perfil') {
      onOpenProfile?.();
      return;
    }
    if (actionTab === 'builds' && builds.length === 0) {
      void handleCreateStarterBuild();
      return;
    }
    setTab(actionTab);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gestão · {selectedTenant.companyName}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Apps e Builds Android (.apk)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Gerencie versões, canais de liberação, links de APK, ícones e instalação direta para os colaboradores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {availableTenants.length > 1 && (
            <select
              aria-label="Selecionar tenant"
              value={selectedTenant.id}
              onChange={(e) => setSelectedTenantId(e.target.value)}
              className="h-9 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
            >
              {availableTenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.companyName}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            data-testid="apk-manager-new-build-btn"
            onClick={openCreateBuildModal}
            className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nova build
          </button>
        </div>
      </header>

      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setFeedback(null)}
            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary KPI Strip (compact) */}
      <section
        aria-label="Resumo de builds Android"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex items-baseline justify-between gap-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total de builds</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.totalBuilds}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 space-y-0.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">Publicadas</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {summary.publishedCount}
            </p>
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            {summary.latestPublished
              ? `v${summary.latestPublished.versionName} (#${summary.latestPublished.versionCode})`
              : 'Nenhuma ainda'}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex items-baseline justify-between gap-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">Prontas p/ compilar</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {summary.readyToBuildCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex items-baseline justify-between gap-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">Downloads</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {summary.totalDownloads}
          </p>
        </div>
      </section>

      {/* Segmented Navigation Tabs */}
      <div className="flex sm:inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
        {(
          [
            { key: 'builds', label: 'Visão Geral & Builds' },
            { key: 'identidade', label: 'Identidade & Ícone' },
            { key: 'distribuicao', label: 'Distribuição & Compilar' },
          ] as Array<{ key: ManagerTab; label: string }>
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.key
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: VISÃO GERAL & BUILDS */}
      {tab === 'builds' && (
        <div className="space-y-5">
          {/* Quick-Install Hub: QR + Live Preview + Real Readiness Diagnostics */}
          <section
            aria-label="Central de instalação rápida e diagnóstico Android"
            data-testid="apk-quick-hub"
            className="grid grid-cols-1 lg:grid-cols-12 gap-4"
          >
            {/* Card 1: QR & Instant Install */}
            <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex items-start gap-3.5">
                  <div className="shrink-0 p-1.5 bg-white rounded-lg border border-slate-200">
                    {qrFailed ? (
                      <div className="w-24 h-24 flex items-center justify-center text-[10px] text-slate-500 text-center px-1">
                        QR indisponível
                      </div>
                    ) : (
                      <img
                        src={qrEndpoint}
                        alt={`QR Code de instalação para ${selectedTenant.companyName}`}
                        width={96}
                        height={96}
                        onError={() => setQrFailed(true)}
                        className="w-24 h-24 block"
                      />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">Instalar agora</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Aponte a câmera do Android ou envie no WhatsApp para instalar o app da equipe direto pelo navegador.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Link de instalação
                    </span>
                    <a
                      href={qrEndpoint}
                      download={`qr-app-${selectedTenant.slug}.svg`}
                      className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                    >
                      Baixar QR (.svg)
                    </a>
                  </div>
                  <p
                    className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate"
                    title={meta?.installUrl ?? ''}
                  >
                    {meta?.installUrl || 'Carregando link...'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <PWAInstallButton label="Instalar aqui" />
                {whatsappShareUrl && (
                  <a
                    href={whatsappShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="apk-hub-whatsapp-link"
                    className="inline-flex h-8 items-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopy('hub-url', meta?.installUrl ?? '')}
                  className="inline-flex h-8 items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === 'hub-url' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'hub-url' ? 'Copiado' : 'Copiar link'}
                </button>
              </div>
            </div>

            {/* Card 2: Live App Identity & Kit */}
            <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-12 h-12 rounded-2xl shrink-0 shadow-sm flex items-center justify-center text-white font-bold text-lg tracking-tight border border-white/20"
                    style={{
                      background: `linear-gradient(135deg, ${previewTheme}, ${previewBg})`,
                    }}
                  >
                    {monogram}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {shortName || appName || selectedTenant.companyName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      v{cfgVersionName} (#{cfgVersionCode})
                    </p>
                  </div>
                </div>

                <dl className="space-y-1.5 text-[11px] rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Tela inicial</dt>
                    <dd className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {SECTION_LABELS[defaultSection].split(' ')[0]}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Pacote</dt>
                    <dd
                      className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[140px]"
                      title={packageId}
                    >
                      {packageId}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800">
                    {meta?.manifestUrl ? (
                      <a
                        href={meta.manifestUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Manifesto
                      </a>
                    ) : (
                      <span className="text-slate-400">Manifesto</span>
                    )}
                    <button
                      type="button"
                      disabled={downloadingLinks}
                      onClick={() => void handleDownloadAssetLinks()}
                      className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer disabled:opacity-50"
                    >
                      <FileJson className="w-3 h-3" />
                      assetlinks.json
                    </button>
                  </div>
                </dl>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={busyBuildId === 'default'}
                  onClick={() => void handleDownloadKit()}
                  className="flex-1 min-w-0 inline-flex h-8 items-center justify-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <FileArchive className="w-3.5 h-3.5 shrink-0" />
                  {busyBuildId === 'default' ? 'Gerando...' : 'Kit .zip'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('identidade')}
                  className="inline-flex h-8 items-center gap-1 px-2.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  Editar
                </button>
              </div>
            </div>

            {/* Card 3: Real Readiness Diagnostics */}
            <div
              data-testid="apk-readiness-card"
              className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Diagnóstico de prontidão
                </h2>
                <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300">
                  {readiness.okCount}/{readiness.totalCount} ({readiness.readyPercent}%)
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    readiness.failCount > 0
                      ? 'bg-red-500'
                      : readiness.readyPercent === 100
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                  }`}
                  style={{ width: `${Math.max(8, readiness.readyPercent)}%` }}
                />
              </div>

              <ul className="space-y-1.5">
                {readiness.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-2 text-xs leading-snug"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      {item.status === 'ok' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : item.status === 'warn' ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-slate-100 truncate">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                    {item.actionLabel && item.actionTab && (
                      <button
                        type="button"
                        onClick={() => handleReadinessAction(item.actionTab)}
                        disabled={item.actionTab === 'builds' && builds.length === 0 && creatingStarter}
                        className="shrink-0 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {item.actionLabel}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar versão, notas ou SHA-256..."
                  aria-label="Buscar builds Android"
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ApkBuildStatus | 'todos')}
                aria-label="Filtrar por status"
                className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value="todos">Todos status</option>
                {ALLOWED_APK_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>

              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as ApkBuildChannel | 'todos')}
                aria-label="Filtrar por canal"
                className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
              >
                <option value="todos">Todos canais</option>
                {ALLOWED_APK_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {CHANNEL_LABELS[ch]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={filteredBuilds.length === 0}
                onClick={handleExportCsv}
                className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-11 rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : filteredBuilds.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-3">
              <Smartphone className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {builds.length === 0
                    ? 'Nenhuma build registrada para este tenant'
                    : 'Nenhuma build encontrada com os filtros atuais'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {builds.length === 0
                    ? 'Registre a primeira versão para gerar o Kit APK (.zip) específico, acompanhar downloads e publicar links para a equipe.'
                    : 'Limpe os filtros ou ajuste a busca para visualizar outras versões.'}
                </p>
              </div>
              {builds.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="apk-create-starter-build-btn"
                    disabled={creatingStarter}
                    onClick={() => void handleCreateStarterBuild()}
                    className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                  >
                    {creatingStarter ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Rocket className="w-4 h-4" />
                    )}
                    {creatingStarter ? 'Criando build v1.0.0...' : 'Criar build inicial v1.0.0'}
                  </button>
                  <button
                    type="button"
                    onClick={openCreateBuildModal}
                    className="inline-flex h-9 items-center gap-1.5 px-3.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Personalizada
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Versão</th>
                    <th className="py-2.5 px-3">Canal</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Pacote / Checksum</th>
                    <th className="py-2.5 px-3 text-right">Downloads</th>
                    <th className="py-2.5 px-3 text-right">Data</th>
                    <th className="py-2.5 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredBuilds.map((build) => {
                    const isBusy = busyBuildId === build.id;
                    return (
                      <tr
                        key={build.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors align-top"
                      >
                        <td className="py-3 px-4">
                          <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            v{build.versionName} · #{build.versionCode}
                          </div>
                          {build.releaseNotes && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs line-clamp-2">
                              {build.releaseNotes}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {SECTION_LABELS[build.defaultSection]} · por {build.createdBy}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {CHANNEL_LABELS[build.channel]}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`font-medium ${STATUS_TEXT_TONE[build.status]}`}>
                            {STATUS_LABELS[build.status]}
                          </span>
                          {build.fileSizeMb !== undefined && (
                            <div className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 mt-0.5">
                              {build.fileSizeMb.toFixed(1)} MB
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 max-w-[210px]">
                          <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate">
                            {build.packageId}
                          </p>
                          {build.sha256Checksum ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(`sha-${build.id}`, build.sha256Checksum!)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 mt-0.5 cursor-pointer"
                              title="Copiar SHA-256 completo"
                            >
                              <span className="truncate max-w-[140px]">
                                sha256:{build.sha256Checksum.slice(0, 12)}…
                              </span>
                              {copiedKey === `sha-${build.id}` ? (
                                <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                              ) : (
                                <Copy className="w-3 h-3 shrink-0" />
                              )}
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                              Sem checksum
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {build.downloadsCount}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatDateTimePt(build.publishedAt || build.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDownloadKit(build)}
                              title="Baixar Kit APK (.zip) desta versão"
                              className="inline-flex h-8 items-center gap-1 px-2.5 rounded-md text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              Kit .zip
                            </button>

                            {build.externalApkUrl && (
                              <a
                                href={build.externalApkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => void handleOpenExternalApk(build)}
                                className="inline-flex h-8 items-center gap-1 px-2.5 rounded-md text-[11px] font-medium text-white bg-emerald-700 hover:bg-emerald-800 whitespace-nowrap"
                              >
                                <ExternalLink className="w-3 h-3" />
                                .apk
                              </a>
                            )}

                            {build.status !== 'publicado' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setConfirmPublishId(build.id);
                                }}
                                title="Publicar esta build no canal"
                                className="inline-flex h-8 items-center gap-1 px-2 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                              >
                                <Rocket className="w-3 h-3" />
                                Publicar
                              </button>
                            )}

                            <button
                              type="button"
                              aria-label={`Editar build v${build.versionName}`}
                              onClick={() => openEditBuildModal(build)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              aria-label={`Excluir build v${build.versionName}`}
                              onClick={() => {
                                setConfirmPublishId(null);
                                setConfirmDeleteId(build.id);
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-red-700 dark:text-red-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/60 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Inline Publish Confirmation */}
                          {confirmPublishId === build.id && (
                            <div
                              role="alertdialog"
                              aria-label="Confirmar publicação da build"
                              className="mt-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-950 dark:text-emerald-100 flex flex-wrap items-center justify-end gap-2"
                            >
                              <span>
                                Publicar v{build.versionName} em {CHANNEL_LABELS[build.channel]}?
                                Builds anteriores do canal serão arquivadas.
                              </span>
                              <button
                                type="button"
                                onClick={() => setConfirmPublishId(null)}
                                className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handlePublishBuild(build)}
                                className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                              >
                                Confirmar
                              </button>
                            </div>
                          )}

                          {/* Inline Delete Confirmation */}
                          {confirmDeleteId === build.id && (
                            <div
                              role="alertdialog"
                              aria-label="Confirmar exclusão da build"
                              className="mt-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-[11px] text-red-900 dark:text-red-100 flex flex-wrap items-center justify-end gap-2"
                            >
                              <span>Excluir v{build.versionName} (#{build.versionCode})?</span>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteBuild(build)}
                                className="px-2.5 py-1 rounded bg-red-700 hover:bg-red-800 text-white font-semibold cursor-pointer"
                              >
                                Excluir
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </div>
      )}

      {/* TAB 2: IDENTIDADE & ÍCONE */}
      {tab === 'identidade' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div
            className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col items-center justify-center gap-4 text-center"
            style={{ backgroundColor: previewBg }}
          >
            <div
              className="w-20 h-20 rounded-[22px] shadow-lg flex items-center justify-center text-white font-bold text-3xl tracking-tight relative border border-white/25"
              style={{
                background: `linear-gradient(135deg, ${previewTheme}, #0f172a)`,
              }}
            >
              <span>{monogram}</span>
              <span className="w-4 h-4 rounded-full bg-orange-400 border-2 border-white absolute -top-1 -right-1" />
            </div>
            <div className="space-y-1 max-w-full">
              <p className="text-sm font-semibold text-white truncate">
                {shortName || 'App'}
              </p>
              <p className="text-xs text-slate-300 truncate">{appName || selectedTenant.companyName}</p>
              <p className="text-[11px] font-mono tabular-nums text-slate-400 truncate">
                {packageId} · v{cfgVersionName} (#{cfgVersionCode})
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {meta?.manifestUrl && (
                <a
                  href={meta.manifestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 px-3 rounded-md text-[11px] font-medium text-white bg-white/10 hover:bg-white/20 border border-white/20 whitespace-nowrap"
                >
                  <ExternalLink className="w-3 h-3" />
                  Manifesto
                </a>
              )}
              <button
                type="button"
                disabled={downloadingLinks}
                onClick={() => void handleDownloadAssetLinks()}
                className="inline-flex h-8 items-center gap-1.5 px-3 rounded-md text-[11px] font-medium text-white bg-white/10 hover:bg-white/20 border border-white/20 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <FileJson className="w-3 h-3" />
                {downloadingLinks ? 'Baixando...' : 'assetlinks.json'}
              </button>
            </div>
          </div>

          <form
            onSubmit={handleSaveIdentity}
            className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label
                  htmlFor="mgr-apk-name"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Nome completo do aplicativo
                </label>
                <input
                  id="mgr-apk-name"
                  type="text"
                  required
                  maxLength={48}
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="mgr-apk-short"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Nome curto no ícone (máx. 12)
                </label>
                <input
                  id="mgr-apk-short"
                  type="text"
                  required
                  maxLength={12}
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="mgr-apk-pkg"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  applicationId Android
                </label>
                <input
                  id="mgr-apk-pkg"
                  type="text"
                  required
                  value={packageId}
                  onChange={(e) => setPackageId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="mgr-apk-section"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Tela inicial ao abrir
                </label>
                <select
                  id="mgr-apk-section"
                  value={defaultSection}
                  onChange={(e) => setDefaultSection(e.target.value as TenantApkDefaultSection)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  {ALLOWED_APK_SECTIONS.map((sec) => (
                    <option key={sec} value={sec}>
                      {SECTION_LABELS[sec]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="mgr-apk-theme"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Cor principal
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="mgr-apk-theme"
                    type="color"
                    value={previewTheme}
                    onChange={(e) => setThemeColor(e.target.value)}
                    className="h-9 w-11 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    value={themeColor}
                    onChange={(e) => setThemeColor(e.target.value)}
                    aria-label="Hexadecimal da cor principal"
                    className="flex-1 h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="mgr-apk-bg"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Cor de fundo
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="mgr-apk-bg"
                    type="color"
                    value={previewBg}
                    onChange={(e) => setBackgroundColor(e.target.value)}
                    className="h-9 w-11 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    value={backgroundColor}
                    onChange={(e) => setBackgroundColor(e.target.value)}
                    aria-label="Hexadecimal da cor de fundo"
                    className="flex-1 h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="mgr-apk-url"
                    className="block font-medium text-slate-700 dark:text-slate-300"
                  >
                    URL pública do painel (HTTPS)
                  </label>
                  {browserHttpsOrigin && serverUrl !== browserHttpsOrigin && (
                    <button
                      type="button"
                      onClick={() => setServerUrl(browserHttpsOrigin)}
                      className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Usar endereço atual
                    </button>
                  )}
                </div>
                <input
                  id="mgr-apk-url"
                  type="url"
                  required
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  className={`w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border font-mono text-slate-900 dark:text-slate-100 ${
                    readiness.isLocalServerUrl
                      ? 'border-amber-400 dark:border-amber-600'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {readiness.isLocalServerUrl && (
                  <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    Endereço local detectado. Informe seu domínio público HTTPS antes de compilar o .apk final.
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="mgr-apk-vname"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Versão base
                  </label>
                  <input
                    id="mgr-apk-vname"
                    type="text"
                    required
                    value={cfgVersionName}
                    onChange={(e) => setCfgVersionName(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mgr-apk-vcode"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Build base
                  </label>
                  <input
                    id="mgr-apk-vcode"
                    type="number"
                    min={1}
                    max={999999}
                    required
                    value={cfgVersionCode}
                    onChange={(e) => setCfgVersionCode(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="mgr-apk-fp"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Impressões digitais SHA-256 (opcional, para TWA tela cheia sem barra do navegador)
                </label>
                <textarea
                  id="mgr-apk-fp"
                  rows={2}
                  value={fingerprintsText}
                  onChange={(e) => setFingerprintsText(e.target.value)}
                  placeholder="AB:CD:EF:... (uma por linha)"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                Nenhuma credencial ou chave de licença é gravada nos arquivos do app.
              </p>
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savingConfig ? 'Salvando...' : 'Salvar identidade'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 3: DISTRIBUIÇÃO & QR CODE */}
      {tab === 'distribuicao' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col items-center text-center gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-center gap-1.5">
                <QrCode className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                QR Code para instalar no Android
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aponte a câmera do celular do colaborador para abrir direto na tela inicial configurada.
              </p>
            </div>
            <div className="p-3 bg-white rounded-xl border border-slate-200">
              {qrFailed ? (
                <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-500">
                  QR Code indisponível
                </div>
              ) : (
                <img
                  src={qrEndpoint}
                  alt={`QR Code de instalação para ${selectedTenant.companyName}`}
                  width={176}
                  height={176}
                  onError={() => setQrFailed(true)}
                  className="w-44 h-44"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <PWAInstallButton label="Instalar neste aparelho" />
              <a
                href={qrEndpoint}
                download={`qr-app-${selectedTenant.slug}.svg`}
                className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar QR (.svg)
              </a>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Link direto de instalação
              </h2>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={meta?.installUrl ?? ''}
                  aria-label="Link direto de instalação"
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200 truncate"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy('dist-url', meta?.installUrl ?? '')}
                  className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
                >
                  {copiedKey === 'dist-url' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'dist-url' ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Mensagem pronta para WhatsApp da equipe
                </h2>
                <div className="flex items-center gap-2">
                  {whatsappShareUrl && (
                    <a
                      href={whatsappShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 px-2.5 rounded-md text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <Send className="w-3 h-3" />
                      Enviar no WhatsApp
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopy('wa-msg', whatsappInviteMessage)}
                    className="inline-flex h-8 items-center gap-1.5 px-2.5 rounded-md text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap cursor-pointer"
                  >
                    {copiedKey === 'wa-msg' ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedKey === 'wa-msg' ? 'Copiado' : 'Copiar convite'}
                  </button>
                </div>
              </div>
              <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
                {whatsappInviteMessage}
              </pre>
            </div>

            {/* Pre-filled CLI Build Commands */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Comandos prontos para compilar o .apk (Bubblewrap / Gradle)
              </h3>
              {(
                [
                  { id: 'cli-init', label: '1. Inicializar projeto TWA', cmd: cliCommands.bubblewrapInit },
                  { id: 'cli-build', label: '2. Gerar APK assinado', cmd: cliCommands.bubblewrapBuild },
                  { id: 'cli-gradle', label: 'Ou via Kit .zip (Gradle)', cmd: cliCommands.gradleDebug },
                ] as const
              ).map((entry) => (
                <div key={entry.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">{entry.label}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(entry.id, entry.cmd)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {copiedKey === entry.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedKey === entry.id ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <pre className="p-2.5 rounded-lg bg-slate-950 text-emerald-300 border border-slate-800 font-mono text-[11px] overflow-x-auto">
                    {entry.cmd}
                  </pre>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                Passo a passo rápido
              </h3>
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  Na aba <strong>Visão Geral &amp; Builds</strong>, crie a build e baixe o <strong>Kit .zip</strong> da versão.
                </li>
                <li>
                  Para compilar sem instalar Android Studio, suba a pasta em um repositório privado no GitHub e execute a Action <strong>Compilar APK</strong> inclusa no pacote.
                </li>
                <li>
                  Quando baixar o arquivo <code className="font-mono">.apk</code> gerado, clique em <strong>Editar</strong> na build para colar o link HTTPS, checksum SHA-256 e publicar para os colaboradores.
                </li>
              </ol>
            </div>
          </div>
        </section>
      )}

      {/* CREATE / EDIT BUILD MODAL */}
      {buildModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apk-build-form-title"
        >
          <form
            onSubmit={handleSaveBuild}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-lg w-full p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2
                  id="apk-build-form-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  {editingBuild
                    ? `Editar build v${editingBuild.versionName} (#${editingBuild.versionCode})`
                    : 'Registrar nova build Android'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedTenant.companyName} · {meta?.config.packageId}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar formulário de build"
                onClick={() => setBuildModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label
                  htmlFor="build-version-name"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Versão (semver)
                </label>
                <input
                  id="build-version-name"
                  type="text"
                  required
                  disabled={Boolean(editingBuild)}
                  value={formVersionName}
                  onChange={(e) => setFormVersionName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>
              <div>
                <label
                  htmlFor="build-version-code"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Código da build
                </label>
                <input
                  id="build-version-code"
                  type="number"
                  min={1}
                  max={999999}
                  required
                  disabled={Boolean(editingBuild)}
                  value={formVersionCode}
                  onChange={(e) => setFormVersionCode(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>
              <div>
                <label
                  htmlFor="build-channel"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Canal
                </label>
                <select
                  id="build-channel"
                  value={formChannel}
                  onChange={(e) => setFormChannel(e.target.value as ApkBuildChannel)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  {ALLOWED_APK_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {CHANNEL_LABELS[ch]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="build-status"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Status
                </label>
                <select
                  id="build-status"
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as ApkBuildStatus)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  {ALLOWED_APK_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="build-section"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Tela inicial
                </label>
                <select
                  id="build-section"
                  value={formSection}
                  onChange={(e) => setFormSection(e.target.value as TenantApkDefaultSection)}
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  {ALLOWED_APK_SECTIONS.map((sec) => (
                    <option key={sec} value={sec}>
                      {SECTION_LABELS[sec]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="build-size"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Tamanho do .apk (MB, opcional)
                </label>
                <input
                  id="build-size"
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="500"
                  value={formSizeMb}
                  onChange={(e) => setFormSizeMb(e.target.value)}
                  placeholder="Ex.: 14.2"
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="build-apk-url"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Link HTTPS do arquivo .apk compilado (opcional)
                </label>
                <input
                  id="build-apk-url"
                  type="url"
                  value={formExternalUrl}
                  onChange={(e) => setFormExternalUrl(e.target.value)}
                  placeholder="https://github.com/.../releases/download/.../app.apk"
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="build-sha256"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Checksum SHA-256 do .apk (opcional, 64 hex)
                </label>
                <input
                  id="build-sha256"
                  type="text"
                  value={formChecksum}
                  onChange={(e) => setFormChecksum(e.target.value)}
                  placeholder="Hash para verificação de integridade"
                  className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="build-notes"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Notas da versão (changelog)
                </label>
                <textarea
                  id="build-notes"
                  rows={3}
                  maxLength={600}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ex.: Correção no envio de áudios e melhoria de performance na fila."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 resize-y"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setBuildModalOpen(false)}
                className="h-9 px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingBuild}
                className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                {savingBuild ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {savingBuild
                  ? 'Salvando...'
                  : editingBuild
                    ? 'Salvar alterações'
                    : 'Registrar build'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
