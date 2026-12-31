import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  Calendar,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Film,
  Globe,
  HardDrive,
  History,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Video,
  Wrench,
} from 'lucide-react';
import {
  createAdminProductionBackupApi,
  downloadAdminProductionBackupApi,
  fetchAdminProductionStateApi,
  resetAdminProductionDefaultsApi,
  saveAdminProductionConfigApi,
  toggleAdminMaintenanceModeApi,
  updateAdminKillSwitchesApi,
  type ProductionControlSnapshotResponse,
} from '../api';
import {
  ALLOWED_TIMEZONES,
  normalizeLandingMediaConfig,
  validateMediaUrl,
  validateOriginUrl,
  type AnnouncementSeverity,
  type LandingMainDemoMode,
  type ProductionLogLevel,
  type ProductionStage,
  type ProductionSubsystemKey,
} from '../../shared/productionControl';

interface AdminProductionControlPanelProps {
  onOpenAdminTab?: (tab: 'env_config' | 'license_tunnel' | 'gateways' | 'studio') => void;
}

const SUBSYSTEM_ITEMS: Array<{
  key: ProductionSubsystemKey;
  label: string;
  description: string;
  critical?: boolean;
}> = [
  {
    key: 'allowNewTenantSignups',
    label: 'Novos cadastros de Tenants',
    description: 'Permite autoatendimento de novas empresas em /api/tenants/provision.',
  },
  {
    key: 'allowAiReplies',
    label: 'Respostas automáticas de IA',
    description: 'Mantém atendimento, simulador e geração de templates com IA ativos.',
  },
  {
    key: 'allowWhatsappDispatch',
    label: 'Envios ativos via WhatsApp',
    description: 'Autoriza envio de mensagens de saída e follow-ups automáticos.',
    critical: true,
  },
  {
    key: 'allowBroadcastCampaigns',
    label: 'Campanhas em massa (Broadcast)',
    description: 'Controla disparos em lote para listas segmentadas de clientes.',
    critical: true,
  },
  {
    key: 'allowWebhooksOutbound',
    label: 'Webhooks de saída',
    description: 'Permite disparo de eventos HTTP para sistemas externos dos tenants.',
  },
  {
    key: 'allowPublicVisualSearch',
    label: 'Busca visual por foto (Vitrine)',
    description: 'Habilita análise de fotos de produtos na página pública de e-commerce.',
  },
  {
    key: 'strictLicenseEnforcement',
    label: 'Validação estrita de licenças',
    description: 'Exige licença ativa, trial ou em carência para operações em produção.',
  },
];

function formatUptime(totalSec: number): string {
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${totalSec % 60}s`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminProductionControlPanel({
  onOpenAdminTab,
}: AdminProductionControlPanelProps) {
  const [snapshot, setSnapshot] = useState<ProductionControlSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmResetDefaults, setConfirmResetDefaults] = useState(false);
  const [confirmEmergencyPause, setConfirmEmergencyPause] = useState(false);

  // Form state synced with server snapshot
  const [stage, setStage] = useState<ProductionStage>('producao');
  const [appName, setAppName] = useState('ZapSaaSPro');
  const [primaryDomain, setPrimaryDomain] = useState('');
  const [apiDomain, setApiDomain] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [releaseTag, setReleaseTag] = useState('v3.2.0-prod');

  const [maintenanceTitle, setMaintenanceTitle] = useState('');
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [maintenanceEta, setMaintenanceEta] = useState('');

  const [announcementEnabled, setAnnouncementEnabled] = useState(false);
  const [announcementSeverity, setAnnouncementSeverity] = useState<AnnouncementSeverity>('info');
  const [announcementText, setAnnouncementText] = useState('');

  const [allowedCorsOrigins, setAllowedCorsOrigins] = useState<string[]>([]);
  const [newOriginInput, setNewOriginInput] = useState('');
  const [originError, setOriginError] = useState<string | null>(null);
  const [enforceHttpsHsts, setEnforceHttpsHsts] = useState(true);
  const [apiRateLimitPerMinute, setApiRateLimitPerMinute] = useState(180);
  const [maxRequestBodyMb, setMaxRequestBodyMb] = useState(25);
  const [logLevel, setLogLevel] = useState<ProductionLogLevel>('info');
  const [autoBackupIntervalHours, setAutoBackupIntervalHours] = useState(24);
  const [backupRetentionDays, setBackupRetentionDays] = useState(30);

  // Landing page video & media visibility state
  const [mainDemoMode, setMainDemoMode] = useState<LandingMainDemoMode>('video');
  const [mainDemoCustomMp4Url, setMainDemoCustomMp4Url] = useState('');
  const [mainDemoCustomPosterUrl, setMainDemoCustomPosterUrl] = useState('');
  const [showTwinPhoneVideo, setShowTwinPhoneVideo] = useState(true);
  const [showMcpVideoSection, setShowMcpVideoSection] = useState(true);
  const [showCalendarVideoSection, setShowCalendarVideoSection] = useState(true);
  const [mediaUrlError, setMediaUrlError] = useState<string | null>(null);

  function notifyGlobalProductionStatus(nextSnap: ProductionControlSnapshotResponse) {
    window.dispatchEvent(
      new CustomEvent('zapsaas:production-status-changed', {
        detail: nextSnap.publicStatus,
      }),
    );
  }

  function hydrate(data: ProductionControlSnapshotResponse) {
    setSnapshot(data);
    setStage(data.config.stage);
    setAppName(data.config.appName);
    setPrimaryDomain(data.config.primaryDomain);
    setApiDomain(data.config.apiDomain);
    setSupportEmail(data.config.supportEmail);
    setTimezone(data.config.timezone);
    setReleaseTag(data.config.releaseTag);
    setMaintenanceTitle(data.config.maintenanceTitle);
    setMaintenanceMessage(data.config.maintenanceMessage);
    setMaintenanceEta(data.config.maintenanceEta);
    setAnnouncementEnabled(data.config.announcementEnabled);
    setAnnouncementSeverity(data.config.announcementSeverity);
    setAnnouncementText(data.config.announcementText);
    setAllowedCorsOrigins(data.config.allowedCorsOrigins);
    setEnforceHttpsHsts(data.config.enforceHttpsHsts);
    setApiRateLimitPerMinute(data.config.apiRateLimitPerMinute);
    setMaxRequestBodyMb(data.config.maxRequestBodyMb);
    setLogLevel(data.config.logLevel);
    setAutoBackupIntervalHours(data.config.autoBackupIntervalHours);
    setBackupRetentionDays(data.config.backupRetentionDays);
    const media = normalizeLandingMediaConfig(data.config.landingMedia);
    setMainDemoMode(media.mainDemoMode);
    setMainDemoCustomMp4Url(media.mainDemoCustomMp4Url);
    setMainDemoCustomPosterUrl(media.mainDemoCustomPosterUrl);
    setShowTwinPhoneVideo(media.showTwinPhoneVideo);
    setShowMcpVideoSection(media.showMcpVideoSection);
    setShowCalendarVideoSection(media.showCalendarVideoSection);
    setMediaUrlError(null);
    notifyGlobalProductionStatus(data);
  }

  async function loadState(silent = false) {
    if (!silent) setLoading(true);
    try {
      const data = await fetchAdminProductionStateApi();
      hydrate(data);
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao carregar controle de produção.',
      });
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    void loadState();
  }, []);

  function buildValidatedLandingMedia() {
    const mp4Check = validateMediaUrl(mainDemoCustomMp4Url);
    if (!mp4Check.valid) {
      setMediaUrlError(`Vídeo MP4: ${mp4Check.error}`);
      return null;
    }
    const posterCheck = validateMediaUrl(mainDemoCustomPosterUrl);
    if (!posterCheck.valid) {
      setMediaUrlError(`Capa (poster): ${posterCheck.error}`);
      return null;
    }
    setMediaUrlError(null);
    return {
      mainDemoMode,
      mainDemoCustomMp4Url: mp4Check.url,
      mainDemoCustomPosterUrl: posterCheck.url,
      showTwinPhoneVideo,
      showMcpVideoSection,
      showCalendarVideoSection,
    };
  }

  async function handleSaveLandingMediaOnly() {
    const landingMedia = buildValidatedLandingMedia();
    if (!landingMedia) return;
    setBusyAction('landing_media');
    setBanner(null);
    try {
      const updated = await saveAdminProductionConfigApi({ landingMedia });
      hydrate(updated);
      setBanner({
        type: 'success',
        message: 'Visibilidade de vídeos e mídia da landing page atualizada em tempo real.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro ao atualizar mídia da landing.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveAll(e: FormEvent) {
    e.preventDefault();
    const landingMedia = buildValidatedLandingMedia();
    if (!landingMedia) {
      setBanner({
        type: 'error',
        message: 'Revise as URLs de vídeo/capa personalizadas antes de salvar.',
      });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      const updated = await saveAdminProductionConfigApi({
        stage,
        appName: appName.trim(),
        primaryDomain: primaryDomain.trim(),
        apiDomain: apiDomain.trim(),
        supportEmail: supportEmail.trim(),
        timezone,
        releaseTag: releaseTag.trim(),
        maintenanceTitle: maintenanceTitle.trim(),
        maintenanceMessage: maintenanceMessage.trim(),
        maintenanceEta: maintenanceEta.trim(),
        announcementEnabled,
        announcementSeverity,
        announcementText: announcementText.trim(),
        allowedCorsOrigins,
        enforceHttpsHsts,
        apiRateLimitPerMinute: Number(apiRateLimitPerMinute) || 180,
        maxRequestBodyMb: Number(maxRequestBodyMb) || 25,
        logLevel,
        autoBackupIntervalHours: Number(autoBackupIntervalHours) || 24,
        backupRetentionDays: Number(backupRetentionDays) || 30,
        landingMedia,
      });
      hydrate(updated);
      setBanner({
        type: 'success',
        message: 'Configurações do ambiente de produção salvas e aplicadas em tempo real no servidor.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro ao salvar ambiente de produção.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleMaintenance(nextState: boolean) {
    setBusyAction('maintenance');
    setBanner(null);
    try {
      const updated = await toggleAdminMaintenanceModeApi({
        maintenanceMode: nextState,
        maintenanceTitle: maintenanceTitle.trim() || undefined,
        maintenanceMessage: maintenanceMessage.trim() || undefined,
        maintenanceEta: maintenanceEta.trim(),
      });
      hydrate(updated);
      setBanner({
        type: 'success',
        message: nextState
          ? 'Modo Manutenção ATIVADO. APIs de tenants pausadas com HTTP 503; seu painel Super Admin segue liberado.'
          : 'Modo Manutenção DESATIVADO. Ambiente de produção reaberto para operação normal.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao alternar modo manutenção.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleToggleSubsystem(key: ProductionSubsystemKey, nextVal: boolean) {
    setBusyAction(`ks:${key}`);
    setBanner(null);
    try {
      const updated = await updateAdminKillSwitchesApi({ [key]: nextVal });
      hydrate(updated);
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao alternar subsistema.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleKillSwitchPreset(preset: 'restore_all' | 'emergency_pause_outbound') {
    setConfirmEmergencyPause(false);
    setBusyAction(`preset:${preset}`);
    setBanner(null);
    try {
      const updated = await updateAdminKillSwitchesApi({ preset });
      hydrate(updated);
      setBanner({
        type: 'success',
        message:
          preset === 'restore_all'
            ? 'Todos os subsistemas de produção foram restaurados para operação ativa.'
            : 'Modo de contenção aplicado: envios WhatsApp, campanhas em massa e webhooks de saída pausados.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao aplicar ação de emergência.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateBackup() {
    setBusyAction('backup');
    setBanner(null);
    try {
      const res = await createAdminProductionBackupApi();
      hydrate(res.snapshot);
      setBanner({
        type: 'success',
        message: `Backup operacional sanitizado gerado: ${res.record.filename} (${formatBytes(res.record.sizeBytes)}).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao gerar backup operacional.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDownloadBackup(filename: string) {
    setBusyAction(`dl:${filename}`);
    setBanner(null);
    try {
      await downloadAdminProductionBackupApi(filename);
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao baixar backup.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleResetDefaults() {
    setConfirmResetDefaults(false);
    setBusyAction('reset');
    setBanner(null);
    try {
      const updated = await resetAdminProductionDefaultsApi();
      hydrate(updated);
      setBanner({
        type: 'success',
        message: 'Padrões seguros de produção restaurados (domínios preservados).',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao restaurar padrões.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  function handleAddCorsOrigin() {
    setOriginError(null);
    const trimmed = newOriginInput.trim();
    if (!trimmed) return;
    const check = validateOriginUrl(trimmed, { allowLocalhost: true });
    if (!check.valid) {
      setOriginError(check.error);
      return;
    }
    if (check.origin && !allowedCorsOrigins.includes(check.origin)) {
      setAllowedCorsOrigins((prev) => [...prev, check.origin]);
    }
    setNewOriginInput('');
  }

  if (loading && !snapshot) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500 dark:bg-slate-900 dark:border-slate-700/80 dark:text-slate-400">
        Carregando central de controle do ambiente de produção...
      </div>
    );
  }

  const config = snapshot?.config;
  const metrics = snapshot?.metrics;
  const readiness = snapshot?.readiness;
  const maintenanceOn = Boolean(config?.maintenanceMode);

  const stageBadgeClass =
    stage === 'producao'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : stage === 'staging'
        ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
        : 'bg-sky-500/20 text-sky-200 border-sky-500/40';

  return (
    <div className="space-y-6">
      {/* Top Hero Command Strip */}
      <section className="rounded-2xl bg-slate-900 text-white p-6 border border-slate-800 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${stageBadgeClass}`}
              >
                <Server className="w-3.5 h-3.5" />
                {stage === 'producao'
                  ? 'Ambiente de Produção'
                  : stage === 'staging'
                    ? 'Ambiente de Staging'
                    : 'Homologação'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                {config?.releaseTag || releaseTag}
              </span>
              {maintenanceOn && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-500/20 text-red-200 border border-red-500/40">
                  <Wrench className="w-3 h-3" />
                  MANUTENÇÃO ATIVA (HTTP 503)
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold tracking-tight">
              Central de Controle & Configuração de Produção
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Controle em tempo real o estado operacional do servidor: modo manutenção, interruptores de
              emergência (kill-switches), avisos globais, domínios HTTPS, política CORS, rate limit e
              backups operacionais sanitizados — sem precisar reiniciar o sistema.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleMaintenance(!maintenanceOn)}
              disabled={busyAction === 'maintenance'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                maintenanceOn
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-red-600 hover:bg-red-500 text-white'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {busyAction === 'maintenance'
                ? 'Aplicando...'
                : maintenanceOn
                  ? 'Desativar Manutenção (Reabrir)'
                  : 'Ativar Modo Manutenção'}
            </button>

            <button
              type="button"
              onClick={() => void handleCreateBackup()}
              disabled={busyAction === 'backup'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              {busyAction === 'backup' ? 'Gerando...' : 'Gerar Backup Agora'}
            </button>

            <button
              type="button"
              onClick={() => void loadState(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar
            </button>
          </div>
        </div>

        {/* Live Runtime Metrics Strip */}
        {metrics && readiness && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Prontidão de Produção</span>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                {readiness.score}/100
              </p>
              <p className="text-[11px] text-slate-400">
                {readiness.passedCount} OK · {readiness.warningCount} alertas · {readiness.criticalCount} críticos
              </p>
            </div>

            <div className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Processo & Uptime</span>
                <Clock className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                {formatUptime(metrics.uptimeSeconds)}
              </p>
              <p className="text-[11px] text-slate-400 font-mono">
                Node {metrics.nodeVersion} · PID {metrics.pid}
              </p>
            </div>

            <div className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Memória & CPU</span>
                <Cpu className="w-3.5 h-3.5 text-violet-400" />
              </div>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                {metrics.memoryRssMb} MB RSS
              </p>
              <p className="text-[11px] text-slate-400 font-mono">
                Heap {metrics.heapUsedMb}/{metrics.heapTotalMb} MB · {metrics.cpuCount} vCPU
              </p>
            </div>

            <div className="rounded-xl bg-slate-800/80 border border-slate-700/80 p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Armazenamento /data</span>
                <HardDrive className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <p className="mt-1 text-lg font-bold font-mono tabular-nums text-white">
                {formatBytes(metrics.dataDirBytes)}
              </p>
              <p className="text-[11px] text-slate-400">
                {metrics.dataFilesCount} arquivo(s) · {metrics.tenantsActiveOrTrial}/{metrics.tenantsTotal} tenants ativos
              </p>
            </div>
          </div>
        )}
      </section>

      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800/80 dark:text-emerald-200'
              : 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/45 dark:border-red-800/80 dark:text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 dark:text-emerald-400" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 dark:text-red-400" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="underline text-[11px] shrink-0 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Real-Time Subsystem Kill-Switches */}
      {config && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 dark:bg-slate-900 dark:border-slate-700/80">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-700/80">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 dark:text-slate-100">
                <SlidersHorizontal className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                1. Controle de Subsistemas em Tempo Real (Kill-Switches)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pause ou reative módulos críticos instantaneamente sem reiniciar o servidor. Aplicado direto no middleware da API.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmEmergencyPause(true)}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 disabled:opacity-50 cursor-pointer"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                Pausar Envios (Contenção)
              </button>
              <button
                type="button"
                onClick={() => void handleKillSwitchPreset('restore_all')}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-50 cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                Ativar Todos
              </button>
            </div>
          </div>

          {confirmEmergencyPause && (
            <div
              role="alertdialog"
              aria-label="Confirmar contenção de envios"
              className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <span className="text-amber-950 dark:text-amber-100 font-medium">
                Pausar imediatamente envios WhatsApp, campanhas em massa e webhooks de saída para todos os tenants?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmEmergencyPause(false)}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleKillSwitchPreset('emergency_pause_outbound')}
                  className="px-3.5 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
                >
                  Confirmar contenção
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {SUBSYSTEM_ITEMS.map((item) => {
              const active = Boolean(config[item.key]);
              const isBusy = busyAction === `ks:${item.key}`;
              return (
                <div
                  key={item.key}
                  className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-colors ${
                    active
                      ? 'bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-700/80'
                      : 'bg-red-50/60 border-red-200 dark:bg-red-950/45 dark:border-red-800/80'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          active ? 'bg-emerald-500' : 'bg-red-500'
                        }`}
                      />
                      <p className="text-xs font-bold text-slate-900 truncate dark:text-slate-100">{item.label}</p>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed dark:text-slate-300">{item.description}</p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={active}
                    aria-label={`Alternar ${item.label}`}
                    disabled={isBusy}
                    onClick={() => void handleToggleSubsystem(item.key, !active)}
                    className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700 dark:hover:bg-emerald-900/60'
                        : 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                    }`}
                  >
                    {isBusy ? '...' : active ? 'Ativo' : 'Pausado'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Production Configuration Form */}
      <form
        onSubmit={(e) => void handleSaveAll(e)}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-6 dark:bg-slate-900 dark:border-slate-700/80"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-700/80">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 dark:text-slate-100">
              <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              2. Domínios, Segurança, Tráfego & Avisos Globais
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Todas as regras salvas abaixo passam a valer imediatamente nos cabeçalhos HTTP, rate limit e banner global.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmResetDefaults(true)}
            disabled={busyAction === 'reset'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar padrões seguros
          </button>
        </div>

        {confirmResetDefaults && (
          <div
            role="alertdialog"
            aria-label="Confirmar restauração dos padrões de produção"
            className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <span className="text-amber-950 dark:text-amber-100 font-medium">
              Restaurar rate limit, HSTS, avisos e políticas de produção para os padrões seguros? Os domínios serão preservados.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmResetDefaults(false)}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleResetDefaults()}
                className="px-3.5 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
              >
                Confirmar restauração
              </button>
            </div>
          </div>
        )}

        {/* Identity & Domains */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label htmlFor="prod-stage" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Estágio do Ambiente
            </label>
            <select
              id="prod-stage"
              value={stage}
              onChange={(e) => setStage(e.target.value as ProductionStage)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="producao">Produção (Live)</option>
              <option value="staging">Staging (Pré-produção)</option>
              <option value="homologacao">Homologação / QA</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="prod-app-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nome do Sistema
            </label>
            <input
              id="prod-app-name"
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="prod-release-tag" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tag da Release em Execução
            </label>
            <input
              id="prod-release-tag"
              type="text"
              value={releaseTag}
              onChange={(e) => setReleaseTag(e.target.value)}
              placeholder="v3.2.0-prod"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="prod-primary-domain" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Domínio Principal HTTPS
            </label>
            <input
              id="prod-primary-domain"
              type="text"
              value={primaryDomain}
              onChange={(e) => setPrimaryDomain(e.target.value)}
              placeholder="https://app.suaempresa.com.br"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="prod-api-domain" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Domínio da API (opcional)
            </label>
            <input
              id="prod-api-domain"
              type="text"
              value={apiDomain}
              onChange={(e) => setApiDomain(e.target.value)}
              placeholder="https://api.suaempresa.com.br"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="prod-support-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              E-mail de Suporte / Incidentes
            </label>
            <input
              id="prod-support-email"
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              placeholder="suporte@suaempresa.com.br"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Security, Traffic, Logging & Backup Policy */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="space-y-1">
            <label htmlFor="prod-rate-limit" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Rate Limit API (req/min)
            </label>
            <input
              id="prod-rate-limit"
              type="number"
              min={30}
              max={2000}
              value={apiRateLimitPerMinute}
              onChange={(e) => setApiRateLimitPerMinute(Number(e.target.value) || 180)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="prod-body-limit" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Payload Máx. (MB)
            </label>
            <input
              id="prod-body-limit"
              type="number"
              min={1}
              max={50}
              value={maxRequestBodyMb}
              onChange={(e) => setMaxRequestBodyMb(Number(e.target.value) || 25)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="prod-log-level" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nível de Log
            </label>
            <select
              id="prod-log-level"
              value={logLevel}
              onChange={(e) => setLogLevel(e.target.value as ProductionLogLevel)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="error">error (mínimo)</option>
              <option value="warn">warn (alertas)</option>
              <option value="info">info (recomendado)</option>
              <option value="debug">debug (detalhado)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="prod-timezone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Fuso Horário
            </label>
            <select
              id="prod-timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            >
              {ALLOWED_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="prod-backup-retention" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Retenção Backup (dias)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                id="prod-backup-retention"
                type="number"
                min={7}
                max={365}
                value={backupRetentionDays}
                onChange={(e) => setBackupRetentionDays(Number(e.target.value) || 30)}
                title="Dias de retenção"
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
              />
              <input
                id="prod-backup-interval"
                type="number"
                min={1}
                max={168}
                value={autoBackupIntervalHours}
                onChange={(e) => setAutoBackupIntervalHours(Number(e.target.value) || 24)}
                title="Intervalo em horas"
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Strict CORS Origins + HSTS */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="lg:col-span-2 space-y-2">
            <label htmlFor="prod-cors-input" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Origens CORS Permitidas (Lista Estrita — nunca usa wildcard *)
            </label>
            <div className="flex gap-2">
              <input
                id="prod-cors-input"
                type="text"
                value={newOriginInput}
                onChange={(e) => {
                  setNewOriginInput(e.target.value);
                  if (originError) setOriginError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCorsOrigin();
                  }
                }}
                placeholder="https://painel.parceiro.com.br"
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAddCorsOrigin}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar
              </button>
            </div>
            {originError && <p className="text-[11px] font-medium text-red-700 dark:text-red-400">{originError}</p>}
            {allowedCorsOrigins.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {allowedCorsOrigins.map((origin) => (
                  <span
                    key={origin}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono bg-slate-100 text-slate-800 border border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700/80"
                  >
                    {origin}
                    <button
                      type="button"
                      aria-label={`Remover origem ${origin}`}
                      onClick={() =>
                        setAllowedCorsOrigins((prev) => prev.filter((item) => item !== origin))
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Nenhuma origem externa extra cadastrada (apenas o mesmo domínio + domínios principais acima).
              </p>
            )}
          </div>

          <div className="flex flex-col justify-center">
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer dark:bg-slate-950/60 dark:border-slate-700/80">
              <input
                type="checkbox"
                checked={enforceHttpsHsts}
                onChange={(e) => setEnforceHttpsHsts(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300">
                <strong className="block text-slate-900 dark:text-slate-100">Forçar HTTPS estrito (HSTS)</strong>
                Envia <code className="font-mono text-[11px]">Strict-Transport-Security</code> em todas as respostas HTTPS de produção.
              </span>
            </label>
          </div>
        </div>

        {/* Maintenance copy & Global Announcement Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 dark:bg-slate-950/60 dark:border-slate-700/80">
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 dark:text-slate-100">
              <Wrench className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              Mensagem da Tela de Manutenção
            </h4>
            <div className="space-y-2">
              <input
                type="text"
                value={maintenanceTitle}
                onChange={(e) => setMaintenanceTitle(e.target.value)}
                placeholder="Título da manutenção"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              />
              <textarea
                rows={2}
                value={maintenanceMessage}
                onChange={(e) => setMaintenanceMessage(e.target.value)}
                placeholder="Explicação exibida aos usuários enquanto a manutenção estiver ativa..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={maintenanceEta}
                onChange={(e) => setMaintenanceEta(e.target.value)}
                placeholder="Previsão de retorno (opcional, ex: Hoje às 23h30)"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 dark:bg-slate-950/60 dark:border-slate-700/80">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 dark:text-slate-100">
                <Megaphone className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Faixa de Aviso Global no Sistema
              </h4>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={announcementEnabled}
                  onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600"
                />
                Exibir faixa
              </label>
            </div>
            <div className="space-y-2">
              <select
                value={announcementSeverity}
                onChange={(e) => setAnnouncementSeverity(e.target.value as AnnouncementSeverity)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="info">Informativo (Azul / Neutro)</option>
                <option value="warning">Alerta (Âmbar)</option>
                <option value="critical">Crítico / Urgente (Vermelho)</option>
              </select>
              <textarea
                rows={3}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="Ex: Janela de atualização programada para domingo às 02h (sem indisponibilidade)."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Landing Page Media & Video Visibility Controls */}
        <div
          id="landing-media-controls"
          className="rounded-xl bg-slate-50 border border-slate-200 p-4 sm:p-5 space-y-4 dark:bg-slate-950/60 dark:border-slate-700/80"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="space-y-0.5">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2 dark:text-slate-100">
                <Film className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                3. Mídia & Vídeos da Landing (Produção)
              </h4>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Escolha o que fica visível para os visitantes na página inicial: manter o vídeo MP4 original, exibir a demo animada própria da ZapSaaSPro ou ocultar seções específicas.
              </p>
            </div>
            <button
              type="button"
              data-testid="landing-media-save-btn"
              onClick={() => void handleSaveLandingMediaOnly()}
              disabled={busyAction === 'landing_media' || saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50 transition-colors cursor-pointer shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              {busyAction === 'landing_media' ? 'Aplicando...' : 'Aplicar na Landing'}
            </button>
          </div>

          {/* Main Desktop Demo Mode Selector */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Vídeo principal (Painel — seção &quot;Veja em Ação&quot;)
              </p>
              <span className="text-[11px] font-medium text-emerald-800 bg-emerald-100/80 border border-emerald-200 px-2 py-0.5 rounded-md dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/80">
                Ativo:{' '}
                {mainDemoMode === 'video'
                  ? 'Vídeo MP4'
                  : mainDemoMode === 'reel'
                    ? 'Demo animada ZapSaaSPro'
                    : 'Oculto'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    value: 'video' as const,
                    title: 'Vídeo original (MP4)',
                    desc: 'Mantém o vídeo online-demo.mp4 (ou a URL própria abaixo).',
                    icon: Video,
                    testId: 'landing-media-main-mode-video',
                  },
                  {
                    value: 'reel' as const,
                    title: 'Demo animada ZapSaaSPro',
                    desc: 'Loop nativo 100% com a marca ZapSaaSPro, sem terceiros.',
                    icon: Sparkles,
                    testId: 'landing-media-main-mode-reel',
                  },
                  {
                    value: 'hidden' as const,
                    title: 'Ocultar vídeo principal',
                    desc: 'Remove o frame do painel da seção pública em produção.',
                    icon: EyeOff,
                    testId: 'landing-media-main-mode-hidden',
                  },
                ]
              ).map((opt) => {
                const Icon = opt.icon;
                const selected = mainDemoMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={opt.testId}
                    aria-pressed={selected}
                    onClick={() => setMainDemoMode(opt.value)}
                    className={`text-left rounded-xl border p-3 transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/30 dark:bg-emerald-950/50 dark:border-emerald-500'
                        : 'bg-white border-slate-200 hover:border-slate-300 dark:bg-slate-900 dark:border-slate-700/80 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          selected
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {opt.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug dark:text-slate-400">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Custom MP4 / Poster URL Overrides */}
          {mainDemoMode === 'video' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label
                  htmlFor="prod-main-mp4-url"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  URL do vídeo MP4 personalizado (opcional)
                </label>
                <input
                  id="prod-main-mp4-url"
                  type="text"
                  value={mainDemoCustomMp4Url}
                  onChange={(e) => {
                    setMainDemoCustomMp4Url(e.target.value);
                    if (mediaUrlError) setMediaUrlError(null);
                  }}
                  placeholder="Em branco usa o vídeo original (online-demo.mp4)"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="prod-main-poster-url"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  URL da capa / poster personalizada (opcional)
                </label>
                <input
                  id="prod-main-poster-url"
                  type="text"
                  value={mainDemoCustomPosterUrl}
                  onChange={(e) => {
                    setMainDemoCustomPosterUrl(e.target.value);
                    if (mediaUrlError) setMediaUrlError(null);
                  }}
                  placeholder="https://cdn.suaempresa.com.br/poster.jpg"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              {mediaUrlError && (
                <p className="md:col-span-2 text-[11px] font-medium text-red-700 dark:text-red-400">
                  {mediaUrlError}
                </p>
              )}
            </div>
          )}

          {/* Individual Visibility Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200/80 dark:border-slate-800">
            {(
              [
                {
                  checked: showTwinPhoneVideo,
                  onChange: setShowTwinPhoneVideo,
                  label: 'Vídeo no celular (WhatsApp)',
                  desc: 'Atendimento em tempo real ao lado do painel.',
                  icon: Smartphone,
                  testId: 'landing-media-toggle-twin-phone',
                },
                {
                  checked: showMcpVideoSection,
                  onChange: setShowMcpVideoSection,
                  label: 'Seção Claude & MCP',
                  desc: 'Bloco escuro com vídeo da integração MCP.',
                  icon: Terminal,
                  testId: 'landing-media-toggle-mcp',
                },
                {
                  checked: showCalendarVideoSection,
                  onChange: setShowCalendarVideoSection,
                  label: 'Seção Google Calendar',
                  desc: 'Demonstração vertical de agendamento automático.',
                  icon: Calendar,
                  testId: 'landing-media-toggle-calendar',
                },
              ]
            ).map((item) => {
              const Icon = item.icon;
              return (
                <label
                  key={item.testId}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                    item.checked
                      ? 'bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-700/80'
                      : 'bg-slate-100/80 border-slate-200/80 opacity-80 dark:bg-slate-900/50 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 min-w-0">
                      <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {item.desc}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                    {item.checked ? (
                      <Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    <input
                      type="checkbox"
                      data-testid={item.testId}
                      checked={item.checked}
                      onChange={(e) => item.onChange(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600"
                    />
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700/80">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Última atualização:{' '}
            <strong className="text-slate-700 dark:text-slate-300">
              {config?.updatedAt ? new Date(config.updatedAt).toLocaleString('pt-BR') : '—'}
            </strong>{' '}
            por <span className="font-mono">{config?.updatedBy || 'sistema'}</span>
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : 'Salvar configurações de produção'}
          </button>
        </div>
      </form>

      {/* Bottom 2-Column Operational Readiness + Backups & Audit Trail */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Production Readiness Checklist */}
        {readiness && (
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 dark:bg-slate-900 dark:border-slate-700/80">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-700/80">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 dark:text-slate-100">
                  <Activity className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Checklist de Prontidão para Produção
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Verificação automática de domínio, segurança, integrações e backups.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  readiness.grade === 'pronto'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : readiness.grade === 'atencao'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/65 dark:text-amber-300'
                      : 'bg-red-100 text-red-800 dark:bg-red-950/65 dark:text-red-300'
                }`}
              >
                {readiness.score}/100
              </span>
            </div>

            <div className="space-y-2">
              {readiness.checks.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 p-3 flex items-start justify-between gap-3 dark:border-slate-700/80"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.status === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : item.status === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{item.title}</p>
                      <p className="text-[11px] text-slate-600 leading-relaxed dark:text-slate-300">{item.detail}</p>
                    </div>
                  </div>
                  {item.actionTab && onOpenAdminTab && (
                    <button
                      type="button"
                      onClick={() => onOpenAdminTab(item.actionTab!)}
                      className="shrink-0 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200"
                    >
                      Configurar
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Sanitized Backups + Change Audit Log */}
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 dark:bg-slate-900 dark:border-slate-700/80">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-700/80">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 dark:text-slate-100">
                  <Archive className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Backups Operacionais Sanitizados
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Snapshots JSON sem segredos/tokens privados, prontos para auditoria e contingência.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCreateBackup()}
                disabled={busyAction === 'backup'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                Novo backup
              </button>
            </div>

            {snapshot && snapshot.backups.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {snapshot.backups.map((b) => (
                  <div
                    key={b.filename}
                    className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-xs dark:border-slate-700/80"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-slate-900 truncate dark:text-slate-100">{b.filename}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(b.createdAt).toLocaleString('pt-BR')} · {formatBytes(b.sizeBytes)} ·{' '}
                        {b.createdBy}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === `dl:${b.filename}`}
                      onClick={() => void handleDownloadBackup(b.filename)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 shrink-0 cursor-pointer dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Baixar
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-3 dark:text-slate-400">
                Nenhum snapshot gerado ainda. Clique em <strong>Novo backup</strong> para criar o primeiro.
              </p>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 dark:bg-slate-900 dark:border-slate-700/80">
            <div className="border-b border-slate-200 pb-3 dark:border-slate-700/80">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 dark:text-slate-100">
                <History className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Histórico de Alterações em Produção
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Trilha imutável das últimas ações operacionais realizadas pelo Super Admin.
              </p>
            </div>

            {snapshot && snapshot.auditLog.length > 0 ? (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {snapshot.auditLog.slice(0, 12).map((evt) => (
                  <div
                    key={evt.id}
                    className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs space-y-0.5 dark:bg-slate-950/60 dark:border-slate-700/80"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">
                        {evt.action}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono dark:text-slate-400">
                        {new Date(evt.timestamp).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300">{evt.summary}</p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">Operador: {evt.actor}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-3 dark:text-slate-400">
                Nenhuma alteração registrada ainda nesta sessão de produção.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
