import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { safeCopyToClipboard } from '../utils/clipboard';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Info,
  KeyRound,
  Laptop,
  Package,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  addCompanyLicenseMachineApi,
  deleteCompanyLicenseMachineApi,
  downloadLicenseProviderKitZipApi,
  fetchInstaboxStatusApi,
  fetchLicenseFleetAuditApi,
  fetchLicenseTunnelConfigApi,
  probeLicenseTunnelSubdomainApi,
  rotateLicenseNodeTokenApi,
  runLicenseFleetAuditApi,
  saveLicenseTunnelConfigApi,
  startInstaboxMachineApi,
  stopInstaboxMachineApi,
  validateLicenseViaInstaboxApi,
  type LicenseTunnelSnapshotResponse,
} from '../api';
import { AdminLicenseFleetAuditCard } from './AdminLicenseFleetAuditCard';
import type { LicenseFleetAuditReport } from '../../shared/licenseFleetAudit';
import {
  buildPublicLicenseUrls,
  createDefaultLicenseTunnelConfig,
  evaluateLicenseTunnelSubdomainField,
  type CloudflareTunnelAuthMode,
  type CompanyMachineOs,
  type LicenseNodeHostMode,
  type LicenseTunnelConfig,
} from '../../shared/licenseTunnel';
import {
  buildProviderDeployFile,
  buildProviderOneClickConnectInfo,
  getLicenseDeployProviderSpec,
  getProviderEaseMeta,
  isValidDeployProviderId,
  LICENSE_DEPLOY_PROVIDERS,
  type ExtendedLicenseScriptTarget,
  type LicenseDeployProviderId,
} from '../../shared/licenseDeployProviders';
import type {
  InstaboxLifecycleReceipt,
  InstaboxStatusResponse,
} from '../../shared/instabox';
import { PLAN_SPECS, type LicenseValidationResult, type TenantRecord } from '../../shared/tenants';

interface AdminLicenseTunnelPanelProps {
  sampleLicenseKey?: string;
  onOpenEnvTab?: () => void;
}

const HOST_MODE_OPTIONS: Array<{
  id: LicenseNodeHostMode;
  title: string;
  subtitle: string;
  icon: typeof Laptop;
}> = [
  {
    id: 'company_machine',
    title: 'Qualquer Máquina da Empresa',
    subtitle: 'Rode em um PC Windows, Linux ou Mac disponível na rede local com Cloudflare Tunnel.',
    icon: Laptop,
  },
  {
    id: 'dedicated_server',
    title: 'Servidor Dedicado / VPS',
    subtitle: 'Docker Compose ou serviço contínuo apenas para validar licenças no subdomínio.',
    icon: Server,
  },
  {
    id: 'instabox_ondemand',
    title: 'Instabox Sob Demanda',
    subtitle: 'Liga a máquina só ao validar uma licença e desliga automaticamente ao terminar.',
    icon: Zap,
  },
];

export function AdminLicenseTunnelPanel({
  sampleLicenseKey,
  onOpenEnvTab,
}: AdminLicenseTunnelPanelProps) {
  const [snapshot, setSnapshot] = useState<LicenseTunnelSnapshotResponse | null>(null);
  const [instaboxStatus, setInstaboxStatus] = useState<InstaboxStatusResponse | null>(null);
  const [auditReport, setAuditReport] = useState<LicenseFleetAuditReport | null>(null);
  const [runningAudit, setRunningAudit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [probing, setProbing] = useState(false);
  const [rotatingToken, setRotatingToken] = useState(false);
  const [instaboxBusy, setInstaboxBusy] = useState<'status' | 'start' | 'stop' | 'validate' | null>(null);

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [newNodeTokenOnce, setNewNodeTokenOnce] = useState<string | null>(null);

  // Editable config form state
  const [enabled, setEnabled] = useState(false);
  const [hostMode, setHostMode] = useState<LicenseNodeHostMode>('company_machine');
  const [deployProvider, setDeployProvider] = useState<LicenseDeployProviderId>('company_machine');
  const [subdomain, setSubdomain] = useState('');
  const [subdomainTouched, setSubdomainTouched] = useState(false);
  const subdomainInputRef = useRef<HTMLInputElement | null>(null);
  const [tunnelAuthMode, setTunnelAuthMode] = useState<CloudflareTunnelAuthMode>('token');
  const [tunnelName, setTunnelName] = useState('zap-licencas');
  const [localPort, setLocalPort] = useState(3090);
  const [licenseOnlyMode, setLicenseOnlyMode] = useState(true);
  const [requireNodeToken, setRequireNodeToken] = useState(false);
  const [autoStopAfterValidation, setAutoStopAfterValidation] = useState(true);
  const [repoUrl, setRepoUrl] = useState('');
  const [syncSuperAdminUrl, setSyncSuperAdminUrl] = useState('');
  const [cloudflareTokenInput, setCloudflareTokenInput] = useState('');

  // Company machine registration form
  const [machineLabel, setMachineLabel] = useState('');
  const [machineOs, setMachineOs] = useState<CompanyMachineOs>('windows');
  const [machineRole, setMachineRole] = useState<'primary' | 'backup' | 'ondemand'>('primary');
  const [machinePort, setMachinePort] = useState(3090);
  const [machineNotes, setMachineNotes] = useState('');
  const [addingMachine, setAddingMachine] = useState(false);
  const [confirmDeleteMachineId, setConfirmDeleteMachineId] = useState<string | null>(null);

  // Script viewer state
  const [scriptTab, setScriptTab] = useState<ExtendedLicenseScriptTarget>('windows_ps1');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAdvancedFiles, setShowAdvancedFiles] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [savingAndProbing, setSavingAndProbing] = useState(false);

  // Instabox on-demand validation form
  const [instaboxLicenseKey, setInstaboxLicenseKey] = useState(sampleLicenseKey ?? '');
  const [instaboxValidationResult, setInstaboxValidationResult] = useState<{
    found: boolean;
    tenant: TenantRecord | null;
    validation: LicenseValidationResult;
    instabox: InstaboxLifecycleReceipt;
  } | null>(null);

  function selectDeployProvider(nextProvider: LicenseDeployProviderId) {
    setDeployProvider(nextProvider);
    const spec = getLicenseDeployProviderSpec(nextProvider);
    if (spec.files.length > 0) {
      setScriptTab(spec.files[0].target);
    }
  }

  function hydrateFormFromSnapshot(data: LicenseTunnelSnapshotResponse) {
    setSnapshot(data);
    setEnabled(data.config.enabled);
    setHostMode(data.config.hostMode);
    if (isValidDeployProviderId(data.config.deployProvider)) {
      setDeployProvider(data.config.deployProvider);
      const spec = getLicenseDeployProviderSpec(data.config.deployProvider);
      if (spec.files.length > 0) {
        setScriptTab((curr) =>
          spec.files.some((f) => f.target === curr) ? curr : spec.files[0].target,
        );
      }
    }
    setSubdomain(data.config.subdomain);
    setTunnelAuthMode(data.config.tunnelAuthMode);
    setTunnelName(data.config.tunnelName);
    setLocalPort(data.config.localPort);
    setLicenseOnlyMode(data.config.licenseOnlyMode);
    setRequireNodeToken(data.config.requireNodeToken);
    setAutoStopAfterValidation(data.config.autoStopAfterValidation);
    setRepoUrl(data.config.repoUrl);
    setSyncSuperAdminUrl(data.config.syncSuperAdminUrl);
    setMachinePort(data.config.localPort);
  }

  useEffect(() => {
    let active = true;
    async function loadAll() {
      setLoading(true);
      try {
        const [tunnelRes, ibxRes, auditRes] = await Promise.all([
          fetchLicenseTunnelConfigApi(),
          fetchInstaboxStatusApi(false),
          fetchLicenseFleetAuditApi(),
        ]);
        if (!active) return;
        hydrateFormFromSnapshot(tunnelRes);
        setInstaboxStatus(ibxRes);
        setAuditReport(auditRes.report);
      } catch (err) {
        if (!active) return;
        setBanner({
          type: 'error',
          message:
            err instanceof Error ? err.message : 'Falha ao carregar configurações de túnel e licenças.',
        });
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadAll();
    return () => {
      active = false;
    };
  }, []);

  const draftConfig: LicenseTunnelConfig = useMemo(() => {
    const base = createDefaultLicenseTunnelConfig();
    return {
      ...base,
      enabled,
      hostMode,
      deployProvider,
      subdomain: subdomain.trim(),
      tunnelAuthMode,
      tunnelName: tunnelName.trim() || 'zap-licencas',
      localPort: Number(localPort) || 3090,
      licenseOnlyMode,
      requireNodeToken,
      autoStopAfterValidation,
      repoUrl: repoUrl.trim(),
      syncSuperAdminUrl: syncSuperAdminUrl.trim(),
      activeMachineId: snapshot?.config.activeMachineId ?? null,
    };
  }, [
    enabled,
    hostMode,
    deployProvider,
    subdomain,
    tunnelAuthMode,
    tunnelName,
    localPort,
    licenseOnlyMode,
    requireNodeToken,
    autoStopAfterValidation,
    repoUrl,
    syncSuperAdminUrl,
    snapshot?.config.activeMachineId,
  ]);

  const activeProviderSpec = useMemo(
    () => getLicenseDeployProviderSpec(deployProvider),
    [deployProvider],
  );
  const subdomainEvaluation = useMemo(
    () =>
      evaluateLicenseTunnelSubdomainField(subdomain, {
        enabled,
        tunnelAuthMode,
      }),
    [subdomain, enabled, tunnelAuthMode],
  );
  const showSubdomainError =
    subdomainEvaluation.state === 'invalid' && (subdomainTouched || subdomain.trim().length > 0 || enabled);
  const previewUrls = useMemo(
    () => buildPublicLicenseUrls(subdomainEvaluation.normalizedHostname),
    [subdomainEvaluation.normalizedHostname],
  );
  const generatedScript = useMemo(
    () => buildProviderDeployFile(draftConfig, scriptTab),
    [draftConfig, scriptTab],
  );
  const oneClickInfo = useMemo(
    () => buildProviderOneClickConnectInfo(draftConfig, deployProvider),
    [draftConfig, deployProvider],
  );
  const envBlockText = useMemo(
    () => oneClickInfo.envPairs.map((item) => `${item.key}=${item.value}`).join('\n'),
    [oneClickInfo.envPairs],
  );

  async function copyText(id: string, text: string) {
    const ok = await safeCopyToClipboard(text);
    if (!ok) {
      setBanner({ type: 'error', message: 'Não foi possível copiar para a área de transferência.' });
      return;
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
  }

  function downloadScriptLocally() {
    const blob = new Blob([generatedScript.content], { type: generatedScript.contentType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = generatedScript.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleSaveConfig(e: FormEvent) {
    e.preventDefault();
    setSubdomainTouched(true);
    if (subdomainEvaluation.state === 'invalid') {
      setBanner({
        type: 'error',
        message: subdomainEvaluation.message ?? 'Subdomínio Cloudflare inválido.',
      });
      subdomainInputRef.current?.focus();
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      const normalizedSub = subdomainEvaluation.normalizedHostname || subdomain.trim();
      const updated = await saveLicenseTunnelConfigApi({
        enabled,
        hostMode,
        deployProvider,
        subdomain: normalizedSub,
        tunnelAuthMode,
        tunnelName: tunnelName.trim() || 'zap-licencas',
        localPort: Number(localPort) || 3090,
        licenseOnlyMode,
        requireNodeToken,
        autoStopAfterValidation,
        repoUrl: repoUrl.trim(),
        syncSuperAdminUrl: syncSuperAdminUrl.trim(),
        ...(cloudflareTokenInput.trim() ? { cloudflareTunnelToken: cloudflareTokenInput.trim() } : {}),
      });
      hydrateFormFromSnapshot(updated);
      setCloudflareTokenInput('');
      setBanner({
        type: 'success',
        message: 'Configuração do servidor e Cloudflare Tunnel salva com sucesso.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erro ao salvar configuração do túnel.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleProbeSubdomain() {
    setSubdomainTouched(true);
    if (subdomainEvaluation.state === 'invalid' || !subdomainEvaluation.normalizedHostname) {
      setBanner({
        type: 'error',
        message:
          subdomainEvaluation.message ??
          'Informe um subdomínio válido antes de testar a conexão HTTPS do túnel.',
      });
      subdomainInputRef.current?.focus();
      return;
    }
    setProbing(true);
    setBanner(null);
    try {
      const res = await probeLicenseTunnelSubdomainApi(
        subdomainEvaluation.normalizedHostname || undefined,
      );
      hydrateFormFromSnapshot(res.snapshot);
      setBanner({
        type: res.probe.ok ? 'success' : 'error',
        message: res.probe.message,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao testar subdomínio.',
      });
    } finally {
      setProbing(false);
    }
  }

  async function handleDownloadKitZip() {
    setDownloadingZip(true);
    setBanner(null);
    try {
      await downloadLicenseProviderKitZipApi(deployProvider);
      setBanner({
        type: 'success',
        message: `Kit completo (.zip) para ${activeProviderSpec.name} baixado sem segredos embutidos.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao baixar o kit completo (.zip).',
      });
    } finally {
      setDownloadingZip(false);
    }
  }

  async function handleSaveAndProbe() {
    setSubdomainTouched(true);
    if (subdomainEvaluation.state === 'invalid') {
      setBanner({
        type: 'error',
        message: subdomainEvaluation.message ?? 'Subdomínio Cloudflare inválido.',
      });
      subdomainInputRef.current?.focus();
      return;
    }
    setSavingAndProbing(true);
    setBanner(null);
    try {
      const normalizedSub = subdomainEvaluation.normalizedHostname || subdomain.trim();
      const updated = await saveLicenseTunnelConfigApi({
        enabled,
        hostMode,
        deployProvider,
        subdomain: normalizedSub,
        tunnelAuthMode,
        tunnelName: tunnelName.trim() || 'zap-licencas',
        localPort: Number(localPort) || 3090,
        licenseOnlyMode,
        requireNodeToken,
        autoStopAfterValidation,
        repoUrl: repoUrl.trim(),
        syncSuperAdminUrl: syncSuperAdminUrl.trim(),
        ...(cloudflareTokenInput.trim() ? { cloudflareTunnelToken: cloudflareTokenInput.trim() } : {}),
      });
      hydrateFormFromSnapshot(updated);
      setCloudflareTokenInput('');

      if (!normalizedSub) {
        setBanner({
          type: 'success',
          message:
            'Provedor salvo! Agora informe o subdomínio acima quando quiser testar a conexão HTTPS.',
        });
        return;
      }

      const res = await probeLicenseTunnelSubdomainApi(normalizedSub);
      hydrateFormFromSnapshot(res.snapshot);
      setBanner({
        type: res.probe.ok ? 'success' : 'error',
        message: res.probe.message,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao salvar e testar a conexão.',
      });
    } finally {
      setSavingAndProbing(false);
    }
  }

  async function handleRotateNodeToken() {
    setRotatingToken(true);
    setBanner(null);
    try {
      const res = await rotateLicenseNodeTokenApi();
      hydrateFormFromSnapshot(res.snapshot);
      setNewNodeTokenOnce(res.newTokenOnce);
      setBanner({
        type: 'success',
        message: 'Novo token do nó de licenças gerado. Copie agora e configure na máquina da empresa.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao rotacionar token do nó.',
      });
    } finally {
      setRotatingToken(false);
    }
  }

  async function handleAddMachine(e: FormEvent) {
    e.preventDefault();
    if (!machineLabel.trim()) return;
    setAddingMachine(true);
    setBanner(null);
    try {
      const res = await addCompanyLicenseMachineApi({
        label: machineLabel.trim(),
        os: machineOs,
        role: machineRole,
        localPort: Number(machinePort) || 3090,
        notes: machineNotes.trim(),
      });
      hydrateFormFromSnapshot(res.snapshot);
      setMachineLabel('');
      setMachineNotes('');
      setBanner({
        type: 'success',
        message: `Máquina "${res.machine.label}" cadastrada na frota de apuração de licenças.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao cadastrar máquina.',
      });
    } finally {
      setAddingMachine(false);
    }
  }

  async function handleDeleteMachine(id: string) {
    setBanner(null);
    try {
      const res = await deleteCompanyLicenseMachineApi(id);
      hydrateFormFromSnapshot(res.snapshot);
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao remover máquina.',
      });
    }
  }

  async function handleRefreshInstabox(live = true) {
    setInstaboxBusy('status');
    setBanner(null);
    try {
      const status = await fetchInstaboxStatusApi(live);
      setInstaboxStatus(status);
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao consultar Instabox.',
      });
    } finally {
      setInstaboxBusy(null);
    }
  }

  async function handleInstaboxPower(action: 'start' | 'stop') {
    setInstaboxBusy(action);
    setBanner(null);
    try {
      if (action === 'start') {
        const res = await startInstaboxMachineApi();
        setInstaboxStatus(res.status);
        setBanner({
          type: 'success',
          message: `Máquina Instabox "${res.machine.name}" ligada (${res.action}) em ${res.durationMs}ms.`,
        });
      } else {
        const res = await stopInstaboxMachineApi();
        setInstaboxStatus(res.status);
        setBanner({
          type: 'success',
          message: `Máquina Instabox "${res.machine.name}" desligada (${res.action}) para poupar uso.`,
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : `Falha ao ${action === 'start' ? 'ligar' : 'desligar'} máquina Instabox.`,
      });
    } finally {
      setInstaboxBusy(null);
    }
  }

  async function handleInstaboxValidate(e: FormEvent) {
    e.preventDefault();
    if (!instaboxLicenseKey.trim()) return;
    setInstaboxBusy('validate');
    setBanner(null);
    try {
      const res = await validateLicenseViaInstaboxApi({
        licenseKey: instaboxLicenseKey.trim(),
      });
      setInstaboxStatus(res.status);
      setInstaboxValidationResult({
        found: res.found,
        tenant: res.tenant,
        validation: res.validation,
        instabox: res.instabox,
      });
      setBanner({
        type: 'success',
        message: res.instabox.stopped
          ? `Licença apurada via Instabox e máquina desligada automaticamente (${res.instabox.durationMs}ms).`
          : `Validação executada (${res.instabox.durationMs}ms).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao validar licença via Instabox.',
      });
    } finally {
      setInstaboxBusy(null);
    }
  }

  async function handleRunFullAudit() {
    setRunningAudit(true);
    setBanner(null);
    try {
      const res = await runLicenseFleetAuditApi({ liveProbe: true, liveInstabox: true });
      setAuditReport(res.report);
      hydrateFormFromSnapshot(res.snapshot);
      setBanner({
        type: res.report.summary.criticalCount === 0 ? 'success' : 'error',
        message: `Auditoria completa concluída: pontuação ${res.report.overallScore}/100 (${res.report.summary.totalMachinesAndNodes} máquinas/nós, ${res.report.summary.criticalCount} crítico(s), ${res.report.summary.warningCount} alerta(s)).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao executar auditoria completa da frota.',
      });
    } finally {
      setRunningAudit(false);
    }
  }

  const instaboxState = instaboxStatus?.machine?.state ?? 'unknown';
  const instaboxConfigured = Boolean(instaboxStatus?.config.configured);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 dark:bg-slate-900 dark:border-slate-700/80">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-800/80 dark:text-emerald-300">
              <Cloud className="w-3.5 h-3.5" />
              Cloudflare Tunnel · Apuração Exclusiva de Licenças
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-mono text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {licenseOnlyMode ? 'LICENSE_ONLY_MODE=true' : 'Modo Completo'}
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Servidor, Máquinas da Empresa & Túnel Cloudflare de Licenças
          </h2>
          <p className="text-xs text-slate-600 max-w-3xl dark:text-slate-300">
            Inicie este projeto em qualquer computador disponível na empresa, em um servidor dedicado
            ou sob demanda no Instabox, publicando somente o endpoint de apuração de licenças no
            subdomínio Cloudflare configurado — sem expor o CRM, WhatsApp ou painel administrativo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleRunFullAudit()}
            disabled={runningAudit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${runningAudit ? 'animate-spin' : ''}`} />
            {runningAudit ? 'Auditando frota...' : 'Executar auditoria completa'}
          </button>
          <button
            type="button"
            onClick={() => void handleProbeSubdomain()}
            disabled={probing || !subdomain.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5" />
            {probing ? 'Testando subdomínio...' : 'Testar subdomínio agora'}
          </button>
          {onOpenEnvTab && (
            <button
              type="button"
              onClick={onOpenEnvTab}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Segredos (.env)
            </button>
          )}
        </div>
      </section>

      <AdminLicenseFleetAuditCard
        report={auditReport}
        running={runningAudit}
        onRunAudit={() => void handleRunFullAudit()}
      />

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

      {loading && !snapshot ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500 dark:bg-slate-900 dark:border-slate-700/80 dark:text-slate-400">
          Carregando configurações do servidor de licenças e Cloudflare Tunnel...
        </div>
      ) : (
        <>
          {/* Main Configuration Form */}
          <form
            onSubmit={(e) => void handleSaveConfig(e)}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-5 dark:bg-slate-900 dark:border-slate-700/80"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-700/80">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1. Onde rodar & Subdomínio Cloudflare Tunnel
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Defina o subdomínio dedicado (ex: licencas.suaempresa.com.br) e o modo de operação.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600"
                />
                Túnel de licenças habilitado
              </label>
            </div>

            {/* Host Mode Selector */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {HOST_MODE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = hostMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setHostMode(option.id)}
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600/30 dark:bg-emerald-950/50'
                        : 'border-slate-200 hover:border-slate-300 bg-white dark:border-slate-700/80 dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Icon
                        className={`w-4 h-4 ${selected ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{option.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed dark:text-slate-300">{option.subtitle}</p>
                  </button>
                );
              })}
            </div>

            {/* Subdomain + Tunnel Auth + Port */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5 lg:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="license-tunnel-subdomain"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Subdomínio Cloudflare (apenas licenças)
                    {enabled && tunnelAuthMode !== 'quick_trycloudflare' && (
                      <span className="ml-1 text-red-600 dark:text-red-400" aria-hidden="true">
                        *
                      </span>
                    )}
                  </label>
                  {subdomainEvaluation.state === 'valid' && (
                    <span
                      data-testid="subdomain-status-valid"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Subdomínio válido
                    </span>
                  )}
                  {subdomainEvaluation.state === 'warning' && (
                    <span
                      data-testid="subdomain-status-warning"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Atenção ao formato
                    </span>
                  )}
                  {showSubdomainError && (
                    <span
                      data-testid="subdomain-status-invalid"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-400 whitespace-nowrap"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Formato inválido
                    </span>
                  )}
                </div>

                <div className="flex items-center">
                  <span
                    className={`px-2.5 py-2 text-xs font-mono border border-r-0 rounded-l-lg transition-colors ${
                      showSubdomainError
                        ? 'bg-red-50 dark:bg-red-950/50 border-red-400 dark:border-red-700 text-red-700 dark:text-red-300'
                        : subdomainEvaluation.state === 'warning'
                          ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                          : subdomainEvaluation.state === 'valid'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    https://
                  </span>
                  <input
                    ref={subdomainInputRef}
                    id="license-tunnel-subdomain"
                    name="licenseTunnelSubdomain"
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={subdomain}
                    onChange={(e) => {
                      setSubdomain(e.target.value);
                      if (!subdomainTouched) setSubdomainTouched(true);
                    }}
                    onBlur={() => {
                      setSubdomainTouched(true);
                      if (
                        (subdomainEvaluation.state === 'valid' || subdomainEvaluation.state === 'warning') &&
                        subdomainEvaluation.normalizedHostname &&
                        subdomain !== subdomainEvaluation.normalizedHostname
                      ) {
                        setSubdomain(subdomainEvaluation.normalizedHostname);
                      }
                    }}
                    placeholder="licencas.suaempresa.com.br"
                    aria-invalid={showSubdomainError}
                    aria-describedby="license-tunnel-subdomain-feedback license-tunnel-subdomain-hint"
                    className={`w-full px-3 py-2 text-xs font-mono border rounded-r-lg text-slate-900 dark:text-slate-100 dark:bg-slate-950 focus:outline-none focus:ring-2 transition-colors ${
                      showSubdomainError
                        ? 'border-red-400 dark:border-red-700 bg-red-50/40 dark:bg-red-950/30 focus:ring-red-500'
                        : subdomainEvaluation.state === 'warning'
                          ? 'border-amber-400 dark:border-amber-700 bg-amber-50/30 dark:bg-amber-950/30 focus:ring-amber-500'
                          : subdomainEvaluation.state === 'valid'
                            ? 'border-emerald-400 dark:border-emerald-700 focus:ring-emerald-600'
                            : 'border-slate-300 dark:border-slate-700 focus:ring-emerald-600'
                    }`}
                  />
                </div>

                {/* Real-time validation feedback & 1-click smart fix */}
                <div id="license-tunnel-subdomain-feedback" aria-live="polite" className="space-y-2">
                  {showSubdomainError && subdomainEvaluation.message && (
                    <div
                      role="alert"
                      data-testid="subdomain-error-message"
                      className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 space-y-1.5"
                    >
                      <p className="flex items-start gap-1.5 text-[11px] font-medium text-red-800 dark:text-red-300 leading-relaxed">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{subdomainEvaluation.message}</span>
                      </p>
                      {subdomainEvaluation.suggestedFix && (
                        <div className="flex flex-wrap items-center gap-2 pl-5">
                          <button
                            type="button"
                            data-testid="subdomain-suggestion-btn"
                            onClick={() => {
                              if (!subdomainEvaluation.suggestedFix) return;
                              setSubdomain(subdomainEvaluation.suggestedFix);
                              setSubdomainTouched(true);
                              subdomainInputRef.current?.focus();
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-slate-900 text-red-800 dark:text-red-200 border border-red-300 dark:border-red-800 hover:bg-red-100/70 dark:hover:bg-red-900/40 transition-colors cursor-pointer"
                          >
                            Corrigir para{' '}
                            <code className="font-mono">{subdomainEvaluation.suggestedFix}</code>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {subdomainEvaluation.state === 'warning' && subdomainEvaluation.message && (
                    <div
                      role="status"
                      data-testid="subdomain-warning-message"
                      className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 px-3 py-2 space-y-1.5"
                    >
                      <p className="flex items-start gap-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-300 leading-relaxed">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{subdomainEvaluation.message}</span>
                      </p>
                      {subdomainEvaluation.suggestedFix && (
                        <div className="flex flex-wrap items-center gap-2 pl-5">
                          <button
                            type="button"
                            data-testid="subdomain-suggestion-btn"
                            onClick={() => {
                              if (!subdomainEvaluation.suggestedFix) return;
                              setSubdomain(subdomainEvaluation.suggestedFix);
                              setSubdomainTouched(true);
                              subdomainInputRef.current?.focus();
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 transition-colors cursor-pointer"
                          >
                            Usar subdomínio dedicado:{' '}
                            <code className="font-mono">{subdomainEvaluation.suggestedFix}</code>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {subdomainEvaluation.state === 'valid' && previewUrls.validateUrl && (
                    <div
                      role="status"
                      data-testid="subdomain-valid-preview"
                      className="space-y-0.5 text-[11px] text-emerald-700 dark:text-emerald-400"
                    >
                      {subdomainEvaluation.wasNormalized && subdomainEvaluation.message && (
                        <p className="font-medium">{subdomainEvaluation.message}</p>
                      )}
                      <p className="font-mono truncate">
                        Endpoint público: {previewUrls.validateUrl}
                      </p>
                    </div>
                  )}

                  {(subdomain.trim().length > 0 || showSubdomainError) && (
                    <ul
                      data-testid="subdomain-live-checks"
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 pt-0.5"
                    >
                      {subdomainEvaluation.checks.map((item) => (
                        <li
                          key={item.id}
                          className={`inline-flex items-center gap-1 ${
                            item.passed
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : showSubdomainError
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {item.passed ? (
                            <Check className="w-3 h-3 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                          )}
                          <span>{item.label}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Explanatory setup hint for Cloudflare Tunnel subdomain */}
                <div
                  id="license-tunnel-subdomain-hint"
                  className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2 leading-relaxed"
                >
                  <Info className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    {tunnelAuthMode === 'quick_trycloudflare' ? (
                      <p>
                        <strong className="text-slate-800 dark:text-slate-100">Modo Quick Tunnel:</strong> o subdomínio é
                        opcional — o Cloudflare gera uma URL temporária{' '}
                        <code className="font-mono text-slate-800 dark:text-slate-200">*.trycloudflare.com</code> para testes
                        rápidos. Para produção, prefira <strong>Token Zero Trust</strong> com subdomínio próprio.
                      </p>
                    ) : (
                      <>
                        <p>
                          <strong className="text-slate-800 dark:text-slate-100">Como configurar no Cloudflare Zero Trust:</strong>{' '}
                          digite apenas o subdomínio dedicado (ex.:{' '}
                          <code className="font-mono text-slate-800 dark:text-slate-200">licencas.suaempresa.com.br</code>), sem{' '}
                          <code className="font-mono text-slate-800 dark:text-slate-200">https://</code>, barra ou porta (não aceita{' '}
                          <code className="font-mono text-slate-800 dark:text-slate-200">localhost</code>,{' '}
                          <code className="font-mono text-slate-800 dark:text-slate-200">.local</code> ou IP).
                        </p>
                        <p>
                          No painel <em>Zero Trust → Networks → Tunnels → Public Hostname</em>, aponte esse
                          subdomínio para{' '}
                          <code className="font-mono text-slate-800 dark:text-slate-200">
                            http://localhost:{Number(localPort) || 3090}
                          </code>
                          ; o Cloudflare cria o DNS CNAME e o certificado HTTPS automaticamente.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="license-tunnel-auth-mode"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Tipo de Túnel Cloudflare
                </label>
                <select
                  id="license-tunnel-auth-mode"
                  value={tunnelAuthMode}
                  onChange={(e) => setTunnelAuthMode(e.target.value as CloudflareTunnelAuthMode)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100 dark:bg-slate-900"
                >
                  <option value="token">Token Zero Trust (Recomendado)</option>
                  <option value="named_credentials">Named Tunnel (config.yml + DNS)</option>
                  <option value="quick_trycloudflare">Quick Tunnel (trycloudflare.com)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="license-tunnel-port"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Porta Local do Servidor
                </label>
                <input
                  id="license-tunnel-port"
                  type="number"
                  min={1024}
                  max={65535}
                  value={localPort}
                  onChange={(e) => setLocalPort(Number(e.target.value) || 3090)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1">
                <label
                  htmlFor="license-tunnel-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Nome do Túnel / Serviço
                </label>
                <input
                  id="license-tunnel-name"
                  type="text"
                  value={tunnelName}
                  onChange={(e) => setTunnelName(e.target.value)}
                  placeholder="zap-licencas"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="license-tunnel-cf-token"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cloudflare Tunnel Token{' '}
                  {snapshot?.config.cloudflareTokenConfigured && (
                    <span className="font-mono font-normal text-emerald-700 dark:text-emerald-400">
                      (Salvo: {snapshot.config.cloudflareTokenMasked})
                    </span>
                  )}
                </label>
                <input
                  id="license-tunnel-cf-token"
                  type="password"
                  value={cloudflareTokenInput}
                  onChange={(e) => setCloudflareTokenInput(e.target.value)}
                  placeholder={
                    snapshot?.config.cloudflareTokenConfigured
                      ? 'Deixe vazio para manter o token atual'
                      : 'Cole o token do Cloudflare Zero Trust'
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="license-tunnel-upstream"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  URL do Super Admin (para Serverless)
                </label>
                <input
                  id="license-tunnel-upstream"
                  type="url"
                  value={syncSuperAdminUrl}
                  onChange={(e) => setSyncSuperAdminUrl(e.target.value)}
                  placeholder="https://painel.suaempresa.com.br"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="license-tunnel-repo"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  URL do Repositório (opcional)
                </label>
                <input
                  id="license-tunnel-repo"
                  type="url"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/suaempresa/projeto"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Security toggles */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer dark:bg-slate-950/60 dark:border-slate-700/80">
                <input
                  type="checkbox"
                  checked={licenseOnlyMode}
                  onChange={(e) => setLicenseOnlyMode(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  <strong className="block text-slate-900 dark:text-slate-100">
                    Modo Exclusivo de Licenças (LICENSE_ONLY_MODE)
                  </strong>
                  Bloqueia CRM, WhatsApp, IA e painel na máquina iniciada; o subdomínio responde
                  somente validação e saúde de licenças.
                </span>
              </label>

              <div className="flex flex-col justify-between gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 dark:bg-slate-950/60 dark:border-slate-700/80">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireNodeToken}
                    onChange={(e) => setRequireNodeToken(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-300">
                    <strong className="block text-slate-900 dark:text-slate-100">
                      Exigir cabeçalho X-License-Node-Token
                    </strong>
                    {snapshot?.config.nodeTokenConfigured
                      ? `Token ativo no servidor (${snapshot.config.nodeTokenMasked}).`
                      : 'Gere um segredo compartilhado para autenticar o nó de licenças.'}
                  </span>
                </label>
                <div>
                  <button
                    type="button"
                    onClick={() => void handleRotateNodeToken()}
                    disabled={rotatingToken}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 cursor-pointer dark:text-slate-200 dark:bg-slate-900 dark:border-slate-600 dark:hover:bg-slate-800"
                  >
                    <RotateCw className="w-3 h-3" />
                    {rotatingToken ? 'Gerando...' : 'Gerar / rotacionar token do nó'}
                  </button>
                </div>
              </div>
            </div>

            {newNodeTokenOnce && (
              <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950 dark:bg-amber-950/45 dark:border-amber-700 dark:text-amber-100">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-bold">
                    Copie agora seu LICENSE_NODE_TOKEN (exibido apenas uma vez):
                  </p>
                  <p className="font-mono text-[11px] break-all">{newNodeTokenOnce}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText('node-token', newNodeTokenOnce)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-amber-200/80 hover:bg-amber-200 text-amber-950 shrink-0 cursor-pointer dark:text-amber-100"
                >
                  {copiedId === 'node-token' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === 'node-token' ? 'Copiado' : 'Copiar token'}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700/80">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {snapshot?.lastProbe ? (
                  <span>
                    Último teste em{' '}
                    <strong className="font-mono text-slate-700 dark:text-slate-300">{snapshot.lastProbe.url || '—'}</strong>:{' '}
                    <span className={snapshot.lastProbe.ok ? 'text-emerald-700 font-semibold dark:text-emerald-400' : 'text-red-700 font-semibold dark:text-red-400'}>
                      {snapshot.lastProbe.ok ? 'Online' : 'Offline/Erro'}
                    </span>{' '}
                    ({snapshot.lastProbe.latencyMs}ms)
                  </span>
                ) : (
                  <span>Configure o subdomínio e clique em salvar para atualizar os scripts abaixo.</span>
                )}
              </div>

              <button
                type="submit"
                data-testid="save-tunnel-config-btn"
                disabled={saving || subdomainEvaluation.state === 'invalid'}
                title={
                  subdomainEvaluation.state === 'invalid'
                    ? 'Corrija o formato do subdomínio Cloudflare antes de salvar.'
                    : undefined
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {saving ? 'Salvando...' : 'Salvar configuração do túnel'}
              </button>
            </div>
          </form>

          {/* Grid: Instabox On-Demand Control + Company Machines */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* Instabox On-Demand Card */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 dark:bg-slate-900 dark:border-slate-700/80">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      2. Instabox Sob Demanda (Liga → Valida → Desliga)
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                    Máquina <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{instaboxStatus?.config.machineName ?? 'cheff'}</span>{' '}
                    — desligamento automático ({instaboxStatus?.config.shutdownMode ?? 'stop'}) após concluir cada validação para poupar uso.
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold shrink-0 ${
                    !instaboxConfigured
                      ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/45 dark:text-amber-300 dark:border-amber-800/80'
                      : instaboxState === 'running'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/80'
                        : 'bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700/80'
                  }`}
                >
                  {!instaboxConfigured
                    ? 'Aguardando INSTABOX_API_KEY'
                    : instaboxState === 'running'
                      ? 'Ligada'
                      : instaboxState === 'paused' || instaboxState === 'suspended'
                        ? 'Pausada'
                        : instaboxState === 'stopped'
                          ? 'Desligada (economia)'
                          : 'Status não consultado'}
                </span>
              </div>

              {!instaboxConfigured && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2 dark:bg-amber-950/45 dark:border-amber-800/80 dark:text-amber-200">
                  <span>
                    Configure <code className="font-mono font-semibold">INSTABOX_API_KEY</code> na aba{' '}
                    <strong>Variáveis (.env)</strong> ou em Settings → Secrets para ativar os endpoints de ligar/desligar.
                  </span>
                  {onOpenEnvTab && (
                    <button
                      type="button"
                      onClick={onOpenEnvTab}
                      className="text-xs font-semibold underline shrink-0 cursor-pointer"
                    >
                      Configurar chave
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleInstaboxPower('start')}
                  disabled={instaboxBusy !== null || !instaboxConfigured}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  {instaboxBusy === 'start' ? 'Ligando...' : 'Ligar máquina'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleInstaboxPower('stop')}
                  disabled={instaboxBusy !== null || !instaboxConfigured}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5" />
                  {instaboxBusy === 'stop' ? 'Desligando...' : 'Desligar agora'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRefreshInstabox(true)}
                  disabled={instaboxBusy !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 cursor-pointer dark:text-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${instaboxBusy === 'status' ? 'animate-spin' : ''}`} />
                  Atualizar status
                </button>
              </div>

              <form
                onSubmit={(e) => void handleInstaboxValidate(e)}
                className="pt-3 border-t border-slate-200 space-y-2 dark:border-slate-700/80"
              >
                <label
                  htmlFor="instabox-validate-key"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Apurar licença com ciclo automático (liga → valida → desliga):
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="instabox-validate-key"
                    type="text"
                    value={instaboxLicenseKey}
                    onChange={(e) => setInstaboxLicenseKey(e.target.value)}
                    placeholder="ZAP-XXXX-XXXX-XXXX"
                    className="flex-1 min-w-44 px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 dark:border-slate-600 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={instaboxBusy !== null || !instaboxLicenseKey.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {instaboxBusy === 'validate' ? 'Apurando...' : 'Validar via Instabox'}
                  </button>
                </div>
              </form>

              {instaboxValidationResult && (
                <div
                  className={`rounded-lg border p-3 text-xs space-y-1 ${
                    instaboxValidationResult.validation.allowed
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800/80 dark:text-emerald-200'
                      : 'bg-red-50 border-red-200 text-red-900 dark:bg-red-950/45 dark:border-red-800/80 dark:text-red-200'
                  }`}
                >
                  <p className="font-bold">
                    {instaboxValidationResult.found && instaboxValidationResult.tenant
                      ? `${instaboxValidationResult.tenant.companyName} (${PLAN_SPECS[instaboxValidationResult.tenant.planId]?.name ?? instaboxValidationResult.tenant.planId})`
                      : 'Chave não localizada'}
                  </p>
                  <p>{instaboxValidationResult.validation.reason}</p>
                  <p className="font-mono text-[11px] opacity-85">
                    Ciclo Instabox: {instaboxValidationResult.instabox.startAction} →{' '}
                    {instaboxValidationResult.instabox.stopAction} · Estado final:{' '}
                    {instaboxValidationResult.instabox.finalState} ({instaboxValidationResult.instabox.durationMs}ms)
                  </p>
                </div>
              )}

              {instaboxStatus && instaboxStatus.recentEvents.length > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1.5 dark:border-slate-700/80">
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Histórico recente de ligar / desligar
                  </p>
                  <ul className="space-y-1 max-h-28 overflow-y-auto">
                    {instaboxStatus.recentEvents.slice(0, 5).map((ev) => (
                      <li
                        key={ev.id}
                        className="text-[11px] flex items-center justify-between gap-2 text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-md dark:text-slate-300 dark:bg-slate-950/60"
                      >
                        <span className="truncate">{ev.detail}</span>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {ev.durationMs}ms
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Company Machines Registry */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 dark:bg-slate-900 dark:border-slate-700/80">
              <div>
                <div className="flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    3. Máquinas Disponíveis na Empresa
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 dark:text-slate-400">
                  Cadastre qualquer PC ou servidor da empresa autorizado a assumir o túnel Cloudflare
                  de licenças.
                </p>
              </div>

              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {(snapshot?.machines ?? []).map((machine) => (
                  <div
                    key={machine.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/70 dark:border-slate-700/80 dark:bg-slate-950/60"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate dark:text-slate-100">
                          {machine.label}
                        </span>
                        <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono uppercase text-slate-600 dark:bg-slate-900 dark:border-slate-700/80 dark:text-slate-300">
                          {machine.os}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            machine.status === 'online'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : machine.status === 'standby'
                                ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {machine.status === 'online'
                            ? 'Online'
                            : machine.status === 'standby'
                              ? 'Pronta (Standby)'
                              : 'Offline'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono truncate dark:text-slate-400">
                        {machine.hostname} · porta {machine.localPort}
                        {machine.lastSubdomainReported ? ` · ${machine.lastSubdomainReported}` : ''}
                      </p>
                      {machine.notes && (
                        <p className="text-[11px] text-slate-600 truncate dark:text-slate-300">{machine.notes}</p>
                      )}
                    </div>
                    {confirmDeleteMachineId === machine.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMachineId(null)}
                          className="px-2 py-1 rounded text-[10px] font-medium bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          Não
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteMachineId(null);
                            void handleDeleteMachine(machine.id);
                          }}
                          className="px-2 py-1 rounded text-[10px] font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Remover máquina ${machine.label}`}
                        onClick={() => setConfirmDeleteMachineId(machine.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => void handleAddMachine(e)}
                className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5 dark:border-slate-700/80"
              >
                <div className="space-y-1">
                  <label htmlFor="company-machine-label" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Nome da máquina
                  </label>
                  <input
                    id="company-machine-label"
                    type="text"
                    required
                    value={machineLabel}
                    onChange={(e) => setMachineLabel(e.target.value)}
                    placeholder="Ex: PC-Financeiro-01"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg text-slate-900 dark:border-slate-600 dark:text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="company-machine-os" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Sistema
                    </label>
                    <select
                      id="company-machine-os"
                      value={machineOs}
                      onChange={(e) => setMachineOs(e.target.value as CompanyMachineOs)}
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="windows">Windows</option>
                      <option value="linux">Linux</option>
                      <option value="macos">macOS</option>
                      <option value="docker">Docker</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="company-machine-role" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Papel
                    </label>
                    <select
                      id="company-machine-role"
                      value={machineRole}
                      onChange={(e) =>
                        setMachineRole(e.target.value as 'primary' | 'backup' | 'ondemand')
                      }
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="primary">Principal</option>
                      <option value="backup">Backup</option>
                      <option value="ondemand">Sob Demanda</option>
                    </select>
                  </div>
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    aria-label="Observação da máquina"
                    value={machineNotes}
                    onChange={(e) => setMachineNotes(e.target.value)}
                    placeholder="Observação (ex: Recepção · fica ligada das 08h às 18h)"
                    className="flex-1 min-w-44 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg text-slate-900 dark:border-slate-600 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={addingMachine || !machineLabel.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addingMachine ? 'Adicionando...' : 'Adicionar máquina'}
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Multi-Provider 1-Click Deploy Kit Generator Card */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5 dark:bg-slate-900 dark:border-slate-700/80">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    4. Provedores de Nuvem & Kits Prontos de Deploy (Apuração de Licenças)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
                  Escolha onde publicar o nó exclusivo de licenças (subdomínio{' '}
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {subdomain.trim() || 'licencas.seudominio.com.br'}
                  </span>
                  ). Comece pelos provedores marcados como <span className="font-semibold text-emerald-700 dark:text-emerald-400">Mais fácil</span> — sem precisar digitar código.
                </p>
              </div>
              {previewUrls.healthUrl && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 shrink-0 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300">
                  <Globe className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {previewUrls.healthUrl}
                </span>
              )}
            </div>

            {/* 9-Provider Selector Grid */}
            <div
              role="radiogroup"
              aria-label="Selecionar provedor para o servidor de licenças"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
            >
              {LICENSE_DEPLOY_PROVIDERS.map((provider) => {
                const selected = deployProvider === provider.id;
                const easeMeta = getProviderEaseMeta(provider.id);
                const easeTextColor =
                  easeMeta.easeLevel === 'facil'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : easeMeta.easeLevel === 'medio'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-500 dark:text-slate-400';
                return (
                  <button
                    key={provider.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => selectDeployProvider(provider.id)}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-emerald-600 bg-emerald-50/75 ring-1 ring-emerald-600/30 dark:bg-emerald-950/50'
                        : 'border-slate-200 hover:border-slate-300 bg-white dark:border-slate-700/80 dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{provider.name}</span>
                      <span className={`text-[11px] font-semibold shrink-0 ${easeTextColor}`}>
                        {easeMeta.easeLabel} · {easeMeta.setupTimeLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 dark:text-slate-300">{provider.costSummary}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      {provider.needsCloudflareTunnel
                        ? 'Usa Cloudflare Tunnel no subdomínio'
                        : 'HTTPS nativo no subdomínio (dispensa Tunnel)'}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Assistente de Conexão Rápida (1 Clique) */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/45 p-4 space-y-4 dark:border-emerald-900/70 dark:bg-emerald-950/25">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Conexão Rápida — {activeProviderSpec.name}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {oneClickInfo.easeLabel} ({oneClickInfo.setupTimeLabel})
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {oneClickInfo.oneClickTip}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-600 shrink-0 dark:text-slate-300">
                  {activeProviderSpec.needsCloudflareTunnel ? 'Com Cloudflare Tunnel' : 'HTTPS Direto'}
                </span>
              </div>

              {oneClickInfo.supportsRepoPreFill && (
                <div className="space-y-1">
                  <label
                    htmlFor="one-click-repo-url"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Link do repositório GitHub (opcional para clonar em 1 clique)
                  </label>
                  <input
                    id="one-click-repo-url"
                    type="url"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/usuario/repositorio"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              {/* 3 Primary 1-Click Actions */}
              <div className="flex flex-wrap items-center gap-2.5">
                {deployProvider === 'instabox' ? (
                  <button
                    type="button"
                    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    {oneClickInfo.primaryActionLabel}
                  </button>
                ) : (
                  <a
                    href={oneClickInfo.primaryActionUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {oneClickInfo.primaryActionLabel}
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => void handleDownloadKitZip()}
                  disabled={downloadingZip}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 cursor-pointer dark:bg-slate-900 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <Package className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  {downloadingZip ? 'Gerando .zip...' : 'Baixar Kit Completo (.zip)'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveAndProbe()}
                  disabled={savingAndProbing || saving || probing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 cursor-pointer dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${savingAndProbing ? 'animate-spin' : ''}`} />
                  {savingAndProbing ? 'Salvando e testando...' : 'Salvar & Testar Conexão'}
                </button>
              </div>

              {/* Variáveis prontas (1 clique para copiar) */}
              <div className="rounded-lg bg-white border border-slate-200 p-3 space-y-2.5 dark:bg-slate-900 dark:border-slate-700/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    Variáveis prontas (nenhum segredo incluído)
                  </p>
                  <button
                    type="button"
                    onClick={() => void copyText('env-all', envBlockText)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {copiedId === 'env-all' ? (
                      <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedId === 'env-all' ? 'Todas copiadas!' : 'Copiar todas (.env)'}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {oneClickInfo.envPairs.map((pair) => {
                    const pairCopyId = `env-${pair.key}`;
                    return (
                      <div
                        key={pair.key}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 dark:bg-slate-950/60 dark:border-slate-800"
                      >
                        <div className="min-w-0">
                          <p className="text-[10px] font-mono font-semibold text-slate-700 truncate dark:text-slate-200">
                            {pair.key}
                          </p>
                          <p className="text-[10px] font-mono text-slate-500 truncate dark:text-slate-400">
                            {pair.value}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyText(pairCopyId, pair.value)}
                          title={`Copiar valor de ${pair.key}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold text-slate-600 hover:bg-slate-200 shrink-0 cursor-pointer dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {copiedId === pairCopyId ? (
                            <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedId === pairCopyId ? 'Ok' : 'Copiar'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {oneClickInfo.quickCommand && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 min-w-0">
                      <Terminal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <code className="text-[11px] font-mono text-slate-700 truncate dark:text-slate-300">
                        {oneClickInfo.quickCommand}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText('quick-cmd', oneClickInfo.quickCommand)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 shrink-0 cursor-pointer dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {copiedId === 'quick-cmd' ? (
                        <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedId === 'quick-cmd' ? 'Copiado' : 'Copiar comando'}
                    </button>
                  </div>
                )}
              </div>

              <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                {activeProviderSpec.quickSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>

            {/* Progressive Disclosure: Technical Files & Code Viewer */}
            <div className="border-t border-slate-200 pt-3 dark:border-slate-700/80">
              <button
                type="button"
                aria-expanded={showAdvancedFiles}
                onClick={() => setShowAdvancedFiles((open) => !open)}
                className="w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span className="inline-flex items-center gap-2">
                  <Terminal className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  Ver arquivos técnicos e código avançado ({activeProviderSpec.files.length} arquivos)
                </span>
                {showAdvancedFiles ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </button>

              {showAdvancedFiles && (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-700/80">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeProviderSpec.files.map((fileSpec) => (
                        <button
                          key={fileSpec.target}
                          type="button"
                          onClick={() => setScriptTab(fileSpec.target)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            scriptTab === fileSpec.target
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                          }`}
                        >
                          {fileSpec.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void copyText('script', generatedScript.content)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 cursor-pointer dark:text-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
                      >
                        {copiedId === 'script' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === 'script' ? 'Copiado!' : 'Copiar arquivo'}
                      </button>
                      <button
                        type="button"
                        onClick={downloadScriptLocally}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Baixar {generatedScript.filename}
                      </button>
                    </div>
                  </div>

                  <pre className="rounded-xl bg-slate-950 text-slate-100 p-4 text-[11px] font-mono leading-relaxed overflow-x-auto max-h-96">
                    <code>{generatedScript.content}</code>
                  </pre>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
