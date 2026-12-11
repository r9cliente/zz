import { useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  Check,
  Cloud,
  Code2,
  Copy,
  Download,
  GitBranch,
  GitCommit,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  buildCommitDeployCommand,
  buildVpsDockerCompose,
  buildVpsSetupScript,
  DEFAULT_SITE_CONTENT,
  VPS_PROVIDER_SPECS,
  VPS_ROLE_LABELS,
  type AffiliateLicenseStatus,
  type DeployEnvironment,
  type SiteAccentPreset,
  type SiteContentSpec,
  type SiteVersionRecord,
  type StudioTelemetryOverview,
  type SuperAdminStudioState,
  type VpsBlueprintRecord,
  type VpsProviderId,
  type VpsSetupRole,
} from '../../shared/superAdminStudio';
import { PLAN_SPECS, type PlanId, type TenantRecord } from '../../shared/tenants';
import type { PartnerAffiliateRecord } from '../../shared/billing';

type StudioSubTab = 'site_editor' | 'github_deploy' | 'vps_setup' | 'affiliate_licenses';

interface AdminStudioSuiteProps {
  studio: SuperAdminStudioState;
  overview: StudioTelemetryOverview;
  tenants: TenantRecord[];
  partners: PartnerAffiliateRecord[];
  onSaveSiteVersion: (payload: {
    id?: string;
    versionTag: string;
    name: string;
    notes?: string;
    commitSha?: string;
    content: SiteContentSpec;
    publishNow?: boolean;
  }) => Promise<void>;
  onActivateSiteVersion: (versionId: string) => Promise<void>;
  onDeleteSiteVersion: (versionId: string) => Promise<void>;
  onUpdateGitHubConfig: (payload: {
    repoOwner?: string;
    repoName?: string;
    defaultBranch?: string;
    deployTargetUrl?: string;
    deployWebhookUrl?: string;
    autoTelemetryPing?: boolean;
    githubToken?: string;
    clearGithubToken?: boolean;
  }) => Promise<void>;
  onSyncGitHubCommits: () => Promise<{ count: number }>;
  onDeployGitHubCommit: (payload: {
    commitSha: string;
    commitMessage?: string;
    branch?: string;
    environment: DeployEnvironment;
    siteVersionId?: string;
  }) => Promise<void>;
  onCreateVpsBlueprint: (payload: {
    name: string;
    role: VpsSetupRole;
    provider: VpsProviderId;
    osImage: 'ubuntu-24.04' | 'debian-12';
    domain?: string;
    appPort?: number;
    enableSsl?: boolean;
    enableFirewall?: boolean;
    telemetryIntervalSec?: number;
    targetTenantId?: string;
    targetPartnerId?: string;
    licenseKey?: string;
    pinnedBranch?: string;
    pinnedCommitSha?: string;
  }) => Promise<void>;
  onDeleteVpsBlueprint: (id: string) => Promise<void>;
  onSimulateVpsHeartbeat: (id: string) => Promise<void>;
  onDownloadVpsScript: (id: string, slug: string) => Promise<void>;
  onCreateMasterLicense: (payload: {
    partnerId?: string;
    partnerName: string;
    partnerCode: string;
    maxSubLicenses: number;
    allowedPlans?: PlanId[];
    vpsAllowed?: boolean;
    whiteLabelBrand?: string;
    validityDays?: number;
  }) => Promise<void>;
  onUpdateMasterLicense: (
    masterId: string,
    patch: {
      status?: AffiliateLicenseStatus;
      maxSubLicenses?: number;
      vpsAllowed?: boolean;
      renewDays?: number;
      cascadeStatusToSubLicenses?: boolean;
    },
  ) => Promise<void>;
  onDeleteMasterLicense: (masterId: string) => Promise<void>;
  onIssueSubLicense: (
    masterId: string,
    payload: {
      clientCompanyName: string;
      clientEmail: string;
      planId: PlanId;
      assignedDomain?: string;
      vpsBlueprintId?: string;
      validityDays?: number;
    },
  ) => Promise<void>;
  onUpdateSubLicense: (
    subId: string,
    patch: {
      status?: AffiliateLicenseStatus;
      planId?: PlanId;
      renewDays?: number;
      assignedDomain?: string;
    },
  ) => Promise<void>;
  onDeleteSubLicense: (subId: string) => Promise<void>;
}

const SECTION_LABELS: Array<{ key: keyof SiteContentSpec['sectionVisibility']; label: string }> = [
  { key: 'howToConnect', label: 'Como Conectar (5 Passos)' },
  { key: 'videos', label: 'Vídeos Demonstrativos & MCP' },
  { key: 'controlFollowUp', label: 'Controle IA & Follow-up' },
  { key: 'segments', label: '10 Segmentos & Cadastro' },
  { key: 'testimonials', label: 'Depoimentos WhatsApp' },
  { key: 'pricing', label: 'Planos & Preços' },
  { key: 'whiteLabel', label: 'Faixa White-Label / Super Admin' },
  { key: 'faq', label: 'Perguntas Frequentes (FAQ)' },
];

const ACCENT_PREVIEW_MAP: Record<SiteAccentPreset, { label: string; swatch: string; btn: string }> = {
  emerald: { label: 'Esmeralda', swatch: 'bg-emerald-600', btn: 'bg-emerald-600 text-white' },
  blue: { label: 'Azul Tech', swatch: 'bg-blue-600', btn: 'bg-blue-600 text-white' },
  violet: { label: 'Violeta IA', swatch: 'bg-violet-600', btn: 'bg-violet-600 text-white' },
  slate: { label: 'Grafite Executivo', swatch: 'bg-slate-900', btn: 'bg-slate-900 text-white' },
};

const ALL_PLANS: PlanId[] = ['trial', 'starter', 'pro', 'enterprise'];

function formatDateTimeBR(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateBR(iso?: string): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function AdminStudioSuite({
  studio,
  overview,
  tenants,
  partners,
  onSaveSiteVersion,
  onActivateSiteVersion,
  onDeleteSiteVersion,
  onUpdateGitHubConfig,
  onSyncGitHubCommits,
  onDeployGitHubCommit,
  onCreateVpsBlueprint,
  onDeleteVpsBlueprint,
  onSimulateVpsHeartbeat,
  onDownloadVpsScript,
  onCreateMasterLicense,
  onUpdateMasterLicense,
  onDeleteMasterLicense,
  onIssueSubLicense,
  onUpdateSubLicense,
  onDeleteSubLicense,
}: AdminStudioSuiteProps) {
  const [subTab, setSubTab] = useState<StudioSubTab>('site_editor');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // --- Site Editor & Versioning state ---
  const activeVersion = useMemo(
    () => studio.versions.find((v) => v.id === studio.activeVersionId) ?? studio.versions[0],
    [studio.versions, studio.activeVersionId],
  );
  const [editingVersionId, setEditingVersionId] = useState<string | undefined>(activeVersion?.id);
  const [verTag, setVerTag] = useState(activeVersion?.versionTag ?? 'v1.0.0');
  const [verName, setVerName] = useState(activeVersion?.name ?? 'Produção Atual');
  const [verNotes, setVerNotes] = useState(activeVersion?.notes ?? '');
  const [verCommitSha, setVerCommitSha] = useState(activeVersion?.commitSha ?? '');
  const [contentDraft, setContentDraft] = useState<SiteContentSpec>(
    activeVersion?.content ?? DEFAULT_SITE_CONTENT,
  );

  // --- GitHub & Deploy state ---
  const [ghOwner, setGhOwner] = useState(studio.github.repoOwner);
  const [ghRepo, setGhRepo] = useState(studio.github.repoName);
  const [ghBranch, setGhBranch] = useState(studio.github.defaultBranch);
  const [ghTargetUrl, setGhTargetUrl] = useState(studio.github.deployTargetUrl);
  const [ghWebhookUrl, setGhWebhookUrl] = useState(studio.github.deployWebhookUrl);
  const [ghAutoTelemetry, setGhAutoTelemetry] = useState(studio.github.autoTelemetryPing);
  const [ghTokenInput, setGhTokenInput] = useState('');
  const [deployEnv, setDeployEnv] = useState<DeployEnvironment>('producao');
  const [deploySiteVersionId, setDeploySiteVersionId] = useState<string>(studio.activeVersionId);
  const [manualCommitSha, setManualCommitSha] = useState('');
  const [manualCommitMsg, setManualCommitMsg] = useState('');

  // --- VPS Setup state ---
  const [showVpsForm, setShowVpsForm] = useState(false);
  const [vpsName, setVpsName] = useState('');
  const [vpsRole, setVpsRole] = useState<VpsSetupRole>('tenant');
  const [vpsProvider, setVpsProvider] = useState<VpsProviderId>('hetzner');
  const [vpsOs, setVpsOs] = useState<'ubuntu-24.04' | 'debian-12'>('ubuntu-24.04');
  const [vpsDomain, setVpsDomain] = useState('');
  const [vpsPort, setVpsPort] = useState('3000');
  const [vpsEnableSsl, setVpsEnableSsl] = useState(true);
  const [vpsEnableFirewall, setVpsEnableFirewall] = useState(true);
  const [vpsIntervalSec, setVpsIntervalSec] = useState('60');
  const [vpsTargetTenantId, setVpsTargetTenantId] = useState('');
  const [vpsTargetPartnerId, setVpsTargetPartnerId] = useState('');
  const [vpsLicenseKey, setVpsLicenseKey] = useState('');
  const [vpsPinnedBranch, setVpsPinnedBranch] = useState(studio.github.defaultBranch || 'main');
  const [vpsPinnedCommit, setVpsPinnedCommit] = useState(
    studio.github.activeCommitSha ? studio.github.activeCommitSha.slice(0, 7) : '',
  );
  const [inspectVpsId, setInspectVpsId] = useState<string | null>(null);
  const [inspectMode, setInspectMode] = useState<'bash' | 'docker'>('bash');

  // --- Affiliate Master & Sub-License state ---
  const [showMasterForm, setShowMasterForm] = useState(false);
  const [masterPartnerId, setMasterPartnerId] = useState('');
  const [masterPartnerName, setMasterPartnerName] = useState('');
  const [masterPartnerCode, setMasterPartnerCode] = useState('');
  const [masterMaxSubs, setMasterMaxSubs] = useState('25');
  const [masterValidityDays, setMasterValidityDays] = useState('365');
  const [masterBrand, setMasterBrand] = useState('');
  const [masterVpsAllowed, setMasterVpsAllowed] = useState(true);
  const [masterPlans, setMasterPlans] = useState<PlanId[]>(['starter', 'pro', 'enterprise']);

  const [issuingSubForMasterId, setIssuingSubForMasterId] = useState<string | null>(null);
  const [subCompany, setSubCompany] = useState('');
  const [subEmail, setSubEmail] = useState('');
  const [subPlan, setSubPlan] = useState<PlanId>('pro');
  const [subDomain, setSubDomain] = useState('');
  const [subVpsId, setSubVpsId] = useState('');
  const [subValidityDays, setSubValidityDays] = useState('30');

  const notify = (msg: string) => {
    setErrorMsg(null);
    setFeedback(msg);
  };

  const notifyError = (err: unknown, fallback: string) => {
    setFeedback(null);
    setErrorMsg(err instanceof Error ? err.message : fallback);
  };

  const copyText = (id: string, value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  const loadVersionIntoEditor = (ver: SiteVersionRecord) => {
    setEditingVersionId(ver.id);
    setVerTag(ver.versionTag);
    setVerName(ver.name);
    setVerNotes(ver.notes);
    setVerCommitSha(ver.commitSha ?? '');
    setContentDraft({
      ...ver.content,
      sectionVisibility: { ...ver.content.sectionVisibility },
    });
    notify(`Versão ${ver.versionTag} carregada no editor.`);
  };

  const startNewVersionDraft = () => {
    const nextMinor = studio.versions.length + 1;
    setEditingVersionId(undefined);
    setVerTag(`v1.${nextMinor}.0`);
    setVerName(`Nova Versão ${nextMinor}`);
    setVerNotes('');
    setVerCommitSha(studio.github.activeCommitSha ? studio.github.activeCommitSha.slice(0, 7) : '');
    setContentDraft({
      ...(activeVersion?.content ?? DEFAULT_SITE_CONTENT),
      sectionVisibility: { ...(activeVersion?.content ?? DEFAULT_SITE_CONTENT).sectionVisibility },
    });
    notify('Novo rascunho iniciado a partir da versão publicada.');
  };

  const handleSaveVersion = async (publishNow: boolean) => {
    setBusyKey(publishNow ? 'publish_version' : 'save_version');
    try {
      await onSaveSiteVersion({
        id: editingVersionId,
        versionTag: verTag.trim() || `v1.${studio.versions.length}.0`,
        name: verName.trim() || 'Versão do Site',
        notes: verNotes.trim(),
        commitSha: verCommitSha.trim() || undefined,
        content: contentDraft,
        publishNow,
      });
      notify(
        publishNow
          ? `Versão ${verTag} salva e publicada ao vivo no site!`
          : `Rascunho ${verTag} salvo com sucesso.`,
      );
    } catch (err) {
      notifyError(err, 'Falha ao salvar versão do site.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleActivateVersion = async (ver: SiteVersionRecord) => {
    setBusyKey(`activate-${ver.id}`);
    try {
      await onActivateSiteVersion(ver.id);
      loadVersionIntoEditor(ver);
      notify(`Site alternado para a versão ${ver.versionTag} (${ver.name}).`);
    } catch (err) {
      notifyError(err, 'Falha ao ativar versão.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteVersion = async (ver: SiteVersionRecord) => {
    setBusyKey(`delete-${ver.id}`);
    try {
      await onDeleteSiteVersion(ver.id);
      notify(`Versão ${ver.versionTag} removida.`);
    } catch (err) {
      notifyError(err, 'Não foi possível excluir a versão.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveGitHub = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('save_gh');
    try {
      await onUpdateGitHubConfig({
        repoOwner: ghOwner.trim(),
        repoName: ghRepo.trim(),
        defaultBranch: ghBranch.trim() || 'main',
        deployTargetUrl: ghTargetUrl.trim(),
        deployWebhookUrl: ghWebhookUrl.trim(),
        autoTelemetryPing: ghAutoTelemetry,
        githubToken: ghTokenInput.trim() || undefined,
      });
      setGhTokenInput('');
      notify('Configuração do GitHub e webhook de deploy salva.');
    } catch (err) {
      notifyError(err, 'Erro ao salvar configuração GitHub.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearGitHubToken = async () => {
    setBusyKey('clear_gh_token');
    try {
      await onUpdateGitHubConfig({ clearGithubToken: true });
      notify('Token GitHub removido do cofre.');
    } catch (err) {
      notifyError(err, 'Erro ao remover token GitHub.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSyncCommits = async () => {
    setBusyKey('sync_gh');
    try {
      const res = await onSyncGitHubCommits();
      notify(`${res.count} commit(s) sincronizados do GitHub (${ghOwner}/${ghRepo}).`);
    } catch (err) {
      notifyError(err, 'Não foi possível sincronizar commits do GitHub.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeployCommit = async (
    commitSha: string,
    commitMessage: string,
    branch: string,
    env: DeployEnvironment,
    versionId?: string,
  ) => {
    setBusyKey(`deploy-${commitSha}`);
    try {
      await onDeployGitHubCommit({
        commitSha,
        commitMessage,
        branch,
        environment: env,
        siteVersionId: versionId || undefined,
      });
      notify(`Deploy do commit ${commitSha.slice(0, 7)} registrado em ${env}.`);
    } catch (err) {
      notifyError(err, 'Erro ao disparar deploy.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleManualDeploySubmit = async (e: FormEvent) => {
    e.preventDefault();
    await handleDeployCommit(
      manualCommitSha.trim(),
      manualCommitMsg.trim() || `Deploy manual ${manualCommitSha.trim().slice(0, 7)}`,
      ghBranch.trim() || 'main',
      deployEnv,
      deploySiteVersionId || undefined,
    );
    setManualCommitSha('');
    setManualCommitMsg('');
  };

  const handleCreateVps = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('create_vps');
    try {
      await onCreateVpsBlueprint({
        name: vpsName.trim(),
        role: vpsRole,
        provider: vpsProvider,
        osImage: vpsOs,
        domain: vpsDomain.trim() || undefined,
        appPort: Number(vpsPort) || 3000,
        enableSsl: vpsEnableSsl,
        enableFirewall: vpsEnableFirewall,
        telemetryIntervalSec: Number(vpsIntervalSec) || 60,
        targetTenantId: vpsTargetTenantId || undefined,
        targetPartnerId: vpsTargetPartnerId || undefined,
        licenseKey: vpsLicenseKey.trim() || undefined,
        pinnedBranch: vpsPinnedBranch.trim() || 'main',
        pinnedCommitSha: vpsPinnedCommit.trim() || undefined,
      });
      setVpsName('');
      setVpsDomain('');
      setVpsLicenseKey('');
      setVpsTargetTenantId('');
      setVpsTargetPartnerId('');
      setShowVpsForm(false);
      notify('Configuração de VPS criada! Script 1-clique e telemetria prontos.');
    } catch (err) {
      notifyError(err, 'Erro ao criar perfil de VPS.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateMaster = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey('create_master');
    try {
      await onCreateMasterLicense({
        partnerId: masterPartnerId || undefined,
        partnerName: masterPartnerName.trim(),
        partnerCode: masterPartnerCode.trim(),
        maxSubLicenses: Number(masterMaxSubs) || 20,
        allowedPlans: masterPlans.length > 0 ? masterPlans : ['starter', 'pro'],
        vpsAllowed: masterVpsAllowed,
        whiteLabelBrand: masterBrand.trim() || undefined,
        validityDays: Number(masterValidityDays) || 365,
      });
      setMasterPartnerId('');
      setMasterPartnerName('');
      setMasterPartnerCode('');
      setMasterBrand('');
      setShowMasterForm(false);
      notify('Licença Master de afiliado emitida com sucesso!');
    } catch (err) {
      notifyError(err, 'Erro ao emitir licença master.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleIssueSub = async (e: FormEvent, masterId: string) => {
    e.preventDefault();
    setBusyKey(`issue-sub-${masterId}`);
    try {
      await onIssueSubLicense(masterId, {
        clientCompanyName: subCompany.trim(),
        clientEmail: subEmail.trim(),
        planId: subPlan,
        assignedDomain: subDomain.trim() || undefined,
        vpsBlueprintId: subVpsId || undefined,
        validityDays: Number(subValidityDays) || 30,
      });
      setSubCompany('');
      setSubEmail('');
      setSubDomain('');
      setSubVpsId('');
      setIssuingSubForMasterId(null);
      notify('Sub-licença emitida e vinculada ao afiliado!');
    } catch (err) {
      notifyError(err, 'Erro ao emitir sub-licença.');
    } finally {
      setBusyKey(null);
    }
  };

  const superAdminOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://app.zapsaaspro.com.br';

  const inspectedVps: VpsBlueprintRecord | null = useMemo(
    () => studio.vpsBlueprints.find((b) => b.id === inspectVpsId) ?? null,
    [studio.vpsBlueprints, inspectVpsId],
  );

  const inspectedScript = useMemo(() => {
    if (!inspectedVps) return '';
    return inspectMode === 'bash'
      ? buildVpsSetupScript(inspectedVps, {
          superAdminUrl: superAdminOrigin,
          githubRepoOwner: studio.github.repoOwner,
          githubRepoName: studio.github.repoName,
        })
      : buildVpsDockerCompose(inspectedVps, superAdminOrigin);
  }, [inspectedVps, inspectMode, superAdminOrigin, studio.github.repoOwner, studio.github.repoName]);

  return (
    <div className="space-y-6">
      {/* Top Studio Telemetry Strip */}
      <section
        aria-label="Telemetria consolidada do Studio Super Admin"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Site Publicado & Commit</span>
            <Globe className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {overview.publishedVersionTag}{' '}
            <span className="text-sm font-medium text-emerald-700">· {overview.activeCommitShort}</span>
          </p>
          <p className="text-xs text-slate-500">
            {overview.totalVersions} versões salvas · {overview.totalDeployments} deploys
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Frota VPS & Telemetria</span>
            <Server className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {overview.onlineVpsNodes} / {overview.totalVpsNodes}{' '}
            <span className="text-xs font-semibold text-emerald-700">online</span>
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Média CPU {overview.avgVpsCpuPercent}% · RAM {overview.avgVpsRamPercent}%
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Licenças Master Afiliados</span>
            <KeyRound className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
            {overview.totalMasterLicenses} parceiros
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Cota combinada: {overview.subLicenseQuotaCapacity} sub-licenças
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Sub-Licenças Ativas</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-emerald-700 font-mono tabular-nums">
            {overview.activeSubLicenses} / {overview.totalSubLicenses}
          </p>
          <p className="text-xs text-slate-500">
            {Math.max(0, overview.subLicenseQuotaCapacity - overview.totalSubLicenses)} slots disponíveis
          </p>
        </div>
      </section>

      {/* Studio Module Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Módulos do Studio Super Admin"
        className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap items-center gap-1"
      >
        {(
          [
            { key: 'site_editor', label: 'Editor do Site & Versões', icon: Palette },
            { key: 'github_deploy', label: 'GitHub & Deploy por Commit', icon: GitBranch },
            { key: 'vps_setup', label: 'Setup VPS & Telemetria', icon: Server },
            { key: 'affiliate_licenses', label: 'Licenças & Sub-Licenças Afiliados', icon: ShieldCheck },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSubTab(tab.key);
                setFeedback(null);
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Feedback / Error Banners */}
      {feedback && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg px-4 py-2.5 text-xs flex items-center justify-between gap-2"
        >
          <span>{feedback}</span>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-4 py-2.5 text-xs flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            aria-label="Fechar erro"
            onClick={() => setErrorMsg(null)}
            className="text-red-700 hover:text-red-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: SITE EDITOR & VERSIONING                                       */}
      {/* ===================================================================== */}
      {subTab === 'site_editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Versions Sidebar */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Versões do Site</h2>
                <p className="text-xs text-slate-500">Alterne ou faça rollback em 1 clique</p>
              </div>
              <button
                type="button"
                onClick={startNewVersionDraft}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova versão
              </button>
            </div>

            <div className="space-y-2.5">
              {studio.versions.map((ver) => {
                const isLive = ver.id === studio.activeVersionId;
                const isEditing = ver.id === editingVersionId;
                return (
                  <div
                    key={ver.id}
                    className={`rounded-lg border p-3 space-y-2 transition-colors ${
                      isLive
                        ? 'border-emerald-500 bg-emerald-50/40'
                        : isEditing
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {ver.versionTag}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              isLive
                                ? 'bg-emerald-100 text-emerald-800'
                                : ver.status === 'draft'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {isLive ? 'No ar' : ver.status === 'draft' ? 'Rascunho' : 'Arquivada'}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-800 mt-0.5 truncate">
                          {ver.name}
                        </p>
                      </div>
                      {ver.commitSha && (
                        <span className="font-mono text-[10px] text-slate-500 shrink-0">
                          #{ver.commitSha.slice(0, 7)}
                        </span>
                      )}
                    </div>

                    {ver.notes && (
                      <p className="text-[11px] text-slate-600 line-clamp-2">{ver.notes}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => loadVersionIntoEditor(ver)}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                      >
                        Editar
                      </button>
                      {!isLive && (
                        <button
                          type="button"
                          disabled={busyKey === `activate-${ver.id}`}
                          onClick={() => void handleActivateVersion(ver)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer disabled:opacity-50"
                        >
                          <Rocket className="w-3 h-3" />
                          Usar esta versão
                        </button>
                      )}
                      {!isLive && (
                        <button
                          type="button"
                          aria-label={`Excluir versão ${ver.versionTag}`}
                          disabled={busyKey === `delete-${ver.id}`}
                          onClick={() => void handleDeleteVersion(ver)}
                          className="ml-auto p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Main Site Studio Editor + Live Mini Preview */}
          <div className="lg:col-span-8 space-y-5">
            {/* Live Hero Preview Card */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  Pré-visualização ao vivo da Home ({verTag})
                </span>
                <span className="text-[11px] text-slate-500">
                  Tema: {ACCENT_PREVIEW_MAP[contentDraft.accentPreset].label}
                </span>
              </div>
              {contentDraft.announcementBannerEnabled && (
                <div className="bg-slate-900 text-white px-4 py-1.5 text-[11px] flex items-center justify-center gap-2 text-center">
                  <span>{contentDraft.announcementText}</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold text-[10px]">
                    {contentDraft.announcementCtaLabel}
                  </span>
                </div>
              )}
              <div className="p-5 text-center space-y-3 bg-white">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs">
                  <span className="font-extrabold">
                    <span className="text-emerald-600">{contentDraft.brandHighlight}</span>
                    <span className="text-slate-900">{contentDraft.brandRest}</span>
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${ACCENT_PREVIEW_MAP[contentDraft.accentPreset].btn}`}
                  >
                    {contentDraft.headerCtaLabel}
                  </span>
                </div>
                <p className="text-lg sm:text-xl font-extrabold text-slate-950 leading-snug">
                  {contentDraft.heroTitlePrefix}{' '}
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-slate-950">
                    {contentDraft.heroBadgeText}
                  </span>{' '}
                  {contentDraft.heroTitleSuffix}
                </p>
                <p className="text-xs text-slate-600 max-w-xl mx-auto">{contentDraft.heroSubtitle}</p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <span
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${ACCENT_PREVIEW_MAP[contentDraft.accentPreset].btn}`}
                  >
                    {contentDraft.primaryCtaLabel}
                  </span>
                  <span className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-800">
                    {contentDraft.secondaryCtaLabel}
                  </span>
                  {contentDraft.sectionVisibility.videos && (
                    <span className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {contentDraft.videoCtaLabel}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">{contentDraft.trustStripText}</p>
              </div>
            </div>

            {/* Editor Fields Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="studio-ver-tag" className="block text-xs font-medium text-slate-700">
                    Tag da Versão
                  </label>
                  <input
                    id="studio-ver-tag"
                    type="text"
                    value={verTag}
                    onChange={(e) => setVerTag(e.target.value)}
                    placeholder="v1.2.0"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="studio-ver-name" className="block text-xs font-medium text-slate-700">
                    Nome da Versão
                  </label>
                  <input
                    id="studio-ver-name"
                    type="text"
                    value={verName}
                    onChange={(e) => setVerName(e.target.value)}
                    placeholder="Ex: Campanha Lançamento API Oficial"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="studio-ver-notes" className="block text-xs font-medium text-slate-700">
                    Notas da Release
                  </label>
                  <input
                    id="studio-ver-notes"
                    type="text"
                    value={verNotes}
                    onChange={(e) => setVerNotes(e.target.value)}
                    placeholder="O que mudou nesta versão..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="studio-ver-sha" className="block text-xs font-medium text-slate-700">
                    Commit Git (opcional)
                  </label>
                  <input
                    id="studio-ver-sha"
                    type="text"
                    value={verCommitSha}
                    onChange={(e) => setVerCommitSha(e.target.value)}
                    placeholder="9c4f2a1"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              {/* Announcement Banner */}
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contentDraft.announcementBannerEnabled}
                    onChange={(e) =>
                      setContentDraft((prev) => ({
                        ...prev,
                        announcementBannerEnabled: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Ativar barra de anúncio promocional no topo do site
                </label>
                {contentDraft.announcementBannerEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      aria-label="Texto da barra de anúncio"
                      value={contentDraft.announcementText}
                      onChange={(e) =>
                        setContentDraft((prev) => ({ ...prev, announcementText: e.target.value }))
                      }
                      className="sm:col-span-2 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <input
                      type="text"
                      aria-label="Botão da barra de anúncio"
                      value={contentDraft.announcementCtaLabel}
                      onChange={(e) =>
                        setContentDraft((prev) => ({
                          ...prev,
                          announcementCtaLabel: e.target.value,
                        }))
                      }
                      className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
              </div>

              {/* Brand & Accent */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="studio-brand-hi" className="block text-xs font-medium text-slate-700">
                    Marca (destaque)
                  </label>
                  <input
                    id="studio-brand-hi"
                    type="text"
                    value={contentDraft.brandHighlight}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, brandHighlight: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="studio-brand-rest" className="block text-xs font-medium text-slate-700">
                    Marca (complemento)
                  </label>
                  <input
                    id="studio-brand-rest"
                    type="text"
                    value={contentDraft.brandRest}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, brandRest: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-xs font-medium text-slate-700">Cor de Destaque</span>
                  <div className="flex items-center gap-1.5 pt-1">
                    {(Object.keys(ACCENT_PREVIEW_MAP) as SiteAccentPreset[]).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setContentDraft((prev) => ({ ...prev, accentPreset: preset }))
                        }
                        className={`px-2 py-1 text-[11px] font-medium rounded-md border flex items-center gap-1 cursor-pointer ${
                          contentDraft.accentPreset === preset
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${ACCENT_PREVIEW_MAP[preset].swatch}`}
                        />
                        {ACCENT_PREVIEW_MAP[preset].label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Hero Copy */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="studio-hero-prefix" className="block text-xs font-medium text-slate-700">
                    Título (início)
                  </label>
                  <input
                    id="studio-hero-prefix"
                    type="text"
                    value={contentDraft.heroTitlePrefix}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, heroTitlePrefix: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="studio-hero-badge" className="block text-xs font-medium text-slate-700">
                    Palavra em destaque
                  </label>
                  <input
                    id="studio-hero-badge"
                    type="text"
                    value={contentDraft.heroBadgeText}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, heroBadgeText: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="studio-hero-suffix" className="block text-xs font-medium text-slate-700">
                    Título (fechamento)
                  </label>
                  <input
                    id="studio-hero-suffix"
                    type="text"
                    value={contentDraft.heroTitleSuffix}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, heroTitleSuffix: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="studio-hero-sub" className="block text-xs font-medium text-slate-700">
                  Subtítulo da Proposta
                </label>
                <textarea
                  id="studio-hero-sub"
                  rows={2}
                  value={contentDraft.heroSubtitle}
                  onChange={(e) =>
                    setContentDraft((prev) => ({ ...prev, heroSubtitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              {/* CTA Labels */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label htmlFor="studio-cta-primary" className="block text-xs font-medium text-slate-700">
                    Botão Principal
                  </label>
                  <input
                    id="studio-cta-primary"
                    type="text"
                    value={contentDraft.primaryCtaLabel}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, primaryCtaLabel: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="studio-cta-secondary" className="block text-xs font-medium text-slate-700">
                    Botão Painel
                  </label>
                  <input
                    id="studio-cta-secondary"
                    type="text"
                    value={contentDraft.secondaryCtaLabel}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, secondaryCtaLabel: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="studio-cta-video" className="block text-xs font-medium text-slate-700">
                    Botão Vídeos
                  </label>
                  <input
                    id="studio-cta-video"
                    type="text"
                    value={contentDraft.videoCtaLabel}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, videoCtaLabel: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="studio-cta-header" className="block text-xs font-medium text-slate-700">
                    Botão do Topo
                  </label>
                  <input
                    id="studio-cta-header"
                    type="text"
                    value={contentDraft.headerCtaLabel}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, headerCtaLabel: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="studio-trust-strip" className="block text-xs font-medium text-slate-700">
                    Linha de Confiança (Hero)
                  </label>
                  <input
                    id="studio-trust-strip"
                    type="text"
                    value={contentDraft.trustStripText}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, trustStripText: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="studio-footer-note" className="block text-xs font-medium text-slate-700">
                    Frase do Rodapé
                  </label>
                  <input
                    id="studio-footer-note"
                    type="text"
                    value={contentDraft.customFooterNote}
                    onChange={(e) =>
                      setContentDraft((prev) => ({ ...prev, customFooterNote: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Section Visibility Switches */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-800">Seções visíveis na Landing Page</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SECTION_LABELS.map((sec) => (
                    <label
                      key={sec.key}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 text-xs text-slate-700 cursor-pointer hover:bg-slate-100"
                    >
                      <input
                        type="checkbox"
                        checked={contentDraft.sectionVisibility[sec.key]}
                        onChange={(e) =>
                          setContentDraft((prev) => ({
                            ...prev,
                            sectionVisibility: {
                              ...prev.sectionVisibility,
                              [sec.key]: e.target.checked,
                            },
                          }))
                        }
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>{sec.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Save / Publish Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleSaveVersion(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {busyKey === 'save_version' ? 'Salvando...' : 'Salvar rascunho'}
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleSaveVersion(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  {busyKey === 'publish_version' ? 'Publicando...' : 'Salvar e publicar no site'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: GITHUB & COMMIT DEPLOY                                         */}
      {/* ===================================================================== */}
      {subTab === 'github_deploy' && (
        <div className="space-y-6">
          {/* GitHub Repository Config */}
          <form
            onSubmit={(e) => void handleSaveGitHub(e)}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-emerald-600" />
                  Repositório GitHub & Webhook de Deploy
                </h2>
                <p className="text-xs text-slate-500">
                  Sincronize commits reais da API oficial do GitHub e dispare deploys por SHA.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleSyncCommits()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyKey === 'sync_gh' ? 'animate-spin' : ''}`} />
                  {busyKey === 'sync_gh' ? 'Sincronizando...' : 'Sincronizar commits GitHub'}
                </button>
                <button
                  type="submit"
                  disabled={busyKey !== null}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {busyKey === 'save_gh' ? 'Salvando...' : 'Salvar config'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label htmlFor="gh-owner" className="block text-xs font-medium text-slate-700">
                  Organização / Usuário
                </label>
                <input
                  id="gh-owner"
                  type="text"
                  required
                  value={ghOwner}
                  onChange={(e) => setGhOwner(e.target.value)}
                  placeholder="sua-org"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="gh-repo" className="block text-xs font-medium text-slate-700">
                  Repositório
                </label>
                <input
                  id="gh-repo"
                  type="text"
                  required
                  value={ghRepo}
                  onChange={(e) => setGhRepo(e.target.value)}
                  placeholder="zapsaaspro-platform"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="gh-branch" className="block text-xs font-medium text-slate-700">
                  Branch padrão
                </label>
                <input
                  id="gh-branch"
                  type="text"
                  required
                  value={ghBranch}
                  onChange={(e) => setGhBranch(e.target.value)}
                  placeholder="main"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="gh-target" className="block text-xs font-medium text-slate-700">
                  URL de Produção
                </label>
                <input
                  id="gh-target"
                  type="url"
                  value={ghTargetUrl}
                  onChange={(e) => setGhTargetUrl(e.target.value)}
                  placeholder="https://app.seudominio.com.br"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="gh-webhook" className="block text-xs font-medium text-slate-700">
                  Webhook HTTPS de Deploy (opcional — Coolify, Dokploy, Easypanel, CI/CD)
                </label>
                <input
                  id="gh-webhook"
                  type="url"
                  value={ghWebhookUrl}
                  onChange={(e) => setGhWebhookUrl(e.target.value)}
                  placeholder="https://deploy.seudominio.com.br/hooks/zapsaaspro"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="gh-token" className="block text-xs font-medium text-slate-700">
                    Token GitHub (opcional — para repositórios privados)
                  </label>
                  {studio.github.tokenConfigured && (
                    <span className="text-[11px] font-medium text-emerald-700">
                      Cofre ativo ({studio.github.tokenMasked})
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="gh-token"
                    type="password"
                    autoComplete="off"
                    value={ghTokenInput}
                    onChange={(e) => setGhTokenInput(e.target.value)}
                    placeholder={
                      studio.github.tokenConfigured
                        ? 'Digite um novo token para substituir...'
                        : 'ghp_... (armazenado criptografado no servidor)'
                    }
                    className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  {studio.github.tokenConfigured && (
                    <button
                      type="button"
                      onClick={() => void handleClearGitHubToken()}
                      className="px-2.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={ghAutoTelemetry}
                onChange={(e) => setGhAutoTelemetry(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              Registrar telemetria automática dos deploys no Super Admin
            </label>
          </form>

          {/* Commit Selector + Manual Commit Deploy */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Deploy por Commit</h3>
                <p className="text-xs text-slate-500">
                  Escolha o ambiente, vincule opcionalmente uma versão do site e clique em Deploy.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Ambiente de deploy"
                  value={deployEnv}
                  onChange={(e) => setDeployEnv(e.target.value as DeployEnvironment)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                >
                  <option value="producao">Ambiente: Produção</option>
                  <option value="staging">Ambiente: Staging</option>
                  <option value="canary_vps">Ambiente: Canary VPS</option>
                </select>
                <select
                  aria-label="Versão do site vinculada ao deploy"
                  value={deploySiteVersionId}
                  onChange={(e) => setDeploySiteVersionId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Sem alterar versão do site</option>
                  {studio.versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      Publicar junto: {v.versionTag} ({v.name})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Manual SHA Form */}
            <form
              onSubmit={(e) => void handleManualDeploySubmit(e)}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-slate-50 p-3 rounded-lg border border-slate-200"
            >
              <div className="sm:col-span-3 space-y-1">
                <label htmlFor="manual-sha" className="block text-[11px] font-medium text-slate-700">
                  Commit SHA manual
                </label>
                <input
                  id="manual-sha"
                  type="text"
                  required
                  value={manualCommitSha}
                  onChange={(e) => setManualCommitSha(e.target.value)}
                  placeholder="ex: 9c4f2a1"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="sm:col-span-6 space-y-1">
                <label htmlFor="manual-msg" className="block text-[11px] font-medium text-slate-700">
                  Nota do deploy (opcional)
                </label>
                <input
                  id="manual-msg"
                  type="text"
                  value={manualCommitMsg}
                  onChange={(e) => setManualCommitMsg(e.target.value)}
                  placeholder="Ex: Hotfix webhook PIX + nova landing"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={busyKey !== null || !manualCommitSha.trim()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  Deploy SHA
                </button>
              </div>
            </form>

            {/* Commits List */}
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
              {studio.recentCommits.map((commit) => {
                const isActiveCommit = studio.github.activeCommitSha.startsWith(commit.shortSha);
                const cmd = buildCommitDeployCommand({
                  commitSha: commit.shortSha,
                  branch: commit.branch,
                  environment: deployEnv,
                });
                return (
                  <div
                    key={commit.sha}
                    className="p-3.5 bg-white hover:bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                          <GitCommit className="w-3 h-3 text-emerald-700" />
                          {commit.shortSha}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">{commit.branch}</span>
                        {isActiveCommit && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            Em produção
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-slate-900 truncate">{commit.message}</p>
                      <p className="text-[11px] text-slate-500">
                        {commit.authorName} · {formatDateTimeBR(commit.committedAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyText(`cmd-${commit.sha}`, cmd)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                      >
                        {copiedId === `cmd-${commit.sha}` ? (
                          <Check className="w-3 h-3 text-emerald-700" />
                        ) : (
                          <Terminal className="w-3 h-3" />
                        )}
                        {copiedId === `cmd-${commit.sha}` ? 'Comando copiado' : 'Copiar SSH'}
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `deploy-${commit.sha}`}
                        onClick={() =>
                          void handleDeployCommit(
                            commit.sha,
                            commit.message,
                            commit.branch,
                            deployEnv,
                            deploySiteVersionId || undefined,
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
                      >
                        <Rocket className="w-3 h-3" />
                        {busyKey === `deploy-${commit.sha}` ? 'Publicando...' : 'Fazer Deploy'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Deployment History */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Histórico de Deploys & Rollback</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Commit</th>
                    <th className="py-2 pr-3 font-medium">Ambiente</th>
                    <th className="py-2 pr-3 font-medium">Versão Site</th>
                    <th className="py-2 pr-3 font-medium">Status & Webhook</th>
                    <th className="py-2 pr-3 font-medium">Data</th>
                    <th className="py-2 text-right font-medium">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studio.deployments.map((dep) => (
                    <tr key={dep.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 pr-3">
                        <p className="font-mono font-bold text-slate-900">{dep.shortSha}</p>
                        <p className="text-[11px] text-slate-500 max-w-xs truncate">
                          {dep.commitMessage}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-700">{dep.environment}</td>
                      <td className="py-2.5 pr-3 font-mono text-slate-700">
                        {dep.siteVersionTag ?? '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                            dep.status === 'sucesso'
                              ? 'bg-emerald-100 text-emerald-800'
                              : dep.status === 'falha'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {dep.status}
                        </span>
                        <p className="text-[11px] text-slate-500 mt-0.5 max-w-xs truncate">
                          {dep.webhookMessage}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                        {formatDateTimeBR(dep.createdAt)}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void handleDeployCommit(
                              dep.commitSha,
                              `Rollback para ${dep.shortSha}: ${dep.commitMessage}`,
                              dep.branch,
                              dep.environment,
                              dep.siteVersionId,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Rollback
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: EASY VPS SETUP & TELEMETRY                                     */}
      {/* ===================================================================== */}
      {subTab === 'vps_setup' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-emerald-600" />
                  Setup Fácil de VPS (Tenant, Afiliado ou Suporte) com Telemetria
                </h2>
                <p className="text-xs text-slate-500">
                  Gere um instalador bash 1-clique com Node 20, PM2, Nginx, SSL, licença vinculada e
                  agente de telemetria reportando CPU, RAM e commit direto para o Super Admin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowVpsForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                {showVpsForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {showVpsForm ? 'Fechar assistente' : 'Novo Setup de VPS'}
              </button>
            </div>

            {showVpsForm && (
              <form
                onSubmit={(e) => void handleCreateVps(e)}
                className="pt-4 border-t border-slate-200 space-y-4"
              >
                {/* Role Picker */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(['tenant', 'afiliado', 'suporte'] as VpsSetupRole[]).map((role) => {
                    const selected = vpsRole === role;
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setVpsRole(role)}
                        className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'border-emerald-600 bg-emerald-50/50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900">
                          {VPS_ROLE_LABELS[role].label}
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {VPS_ROLE_LABELS[role].description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Optional Link to existing Tenant or Partner */}
                {vpsRole === 'tenant' && tenants.length > 0 && (
                  <div className="space-y-1">
                    <label htmlFor="vps-tenant-select" className="block text-xs font-medium text-slate-700">
                      Vincular a um Tenant existente (opcional — preenche licença automaticamente)
                    </label>
                    <select
                      id="vps-tenant-select"
                      value={vpsTargetTenantId}
                      onChange={(e) => {
                        const tid = e.target.value;
                        setVpsTargetTenantId(tid);
                        const found = tenants.find((t) => t.id === tid);
                        if (found) {
                          setVpsName(`VPS · ${found.companyName}`);
                          setVpsLicenseKey(found.licenseKey);
                        }
                      }}
                      className="w-full sm:w-96 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Novo servidor independente</option>
                      {tenants.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.companyName} ({t.licenseKey})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {vpsRole === 'afiliado' && partners.length > 0 && (
                  <div className="space-y-1">
                    <label htmlFor="vps-partner-select" className="block text-xs font-medium text-slate-700">
                      Vincular a um Afiliado (opcional)
                    </label>
                    <select
                      id="vps-partner-select"
                      value={vpsTargetPartnerId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        setVpsTargetPartnerId(pid);
                        const found = partners.find((p) => p.id === pid);
                        if (found) {
                          setVpsName(`VPS Afiliado · ${found.name}`);
                        }
                      }}
                      className="w-full sm:w-96 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Selecionar parceiro...</option>
                      {partners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.referralCode})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="vps-name" className="block text-xs font-medium text-slate-700">
                      Nome do Servidor
                    </label>
                    <input
                      id="vps-name"
                      type="text"
                      required
                      value={vpsName}
                      onChange={(e) => setVpsName(e.target.value)}
                      placeholder="Ex: VPS Tenant Clínica Alpha"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="vps-provider" className="block text-xs font-medium text-slate-700">
                      Provedor Cloud
                    </label>
                    <select
                      id="vps-provider"
                      value={vpsProvider}
                      onChange={(e) => setVpsProvider(e.target.value as VpsProviderId)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {(Object.keys(VPS_PROVIDER_SPECS) as VpsProviderId[]).map((pid) => (
                        <option key={pid} value={pid}>
                          {VPS_PROVIDER_SPECS[pid].name} ({VPS_PROVIDER_SPECS[pid].estimatedCost})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="vps-domain" className="block text-xs font-medium text-slate-700">
                      Domínio (para Nginx + SSL)
                    </label>
                    <input
                      id="vps-domain"
                      type="text"
                      value={vpsDomain}
                      onChange={(e) => setVpsDomain(e.target.value)}
                      placeholder="bot.cliente.com.br"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="vps-os" className="block text-xs font-medium text-slate-700">
                      Sistema Operacional
                    </label>
                    <select
                      id="vps-os"
                      value={vpsOs}
                      onChange={(e) => setVpsOs(e.target.value as 'ubuntu-24.04' | 'debian-12')}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="ubuntu-24.04">Ubuntu 24.04 LTS</option>
                      <option value="debian-12">Debian 12 Bookworm</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="vps-license" className="block text-xs font-medium text-slate-700">
                      Chave de Licença (vazio = auto)
                    </label>
                    <input
                      id="vps-license"
                      type="text"
                      value={vpsLicenseKey}
                      onChange={(e) => setVpsLicenseKey(e.target.value)}
                      placeholder="ZSP-VPS-..."
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="vps-branch" className="block text-xs font-medium text-slate-700">
                      Branch Git
                    </label>
                    <input
                      id="vps-branch"
                      type="text"
                      value={vpsPinnedBranch}
                      onChange={(e) => setVpsPinnedBranch(e.target.value)}
                      placeholder="main"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="vps-commit" className="block text-xs font-medium text-slate-700">
                      Pin Commit SHA (opcional)
                    </label>
                    <input
                      id="vps-commit"
                      type="text"
                      value={vpsPinnedCommit}
                      onChange={(e) => setVpsPinnedCommit(e.target.value)}
                      placeholder="9c4f2a1"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor="vps-port" className="block text-xs font-medium text-slate-700">
                        Porta
                      </label>
                      <input
                        id="vps-port"
                        type="number"
                        min={1024}
                        max={65535}
                        value={vpsPort}
                        onChange={(e) => setVpsPort(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="vps-interval" className="block text-xs font-medium text-slate-700">
                        Ping (s)
                      </label>
                      <input
                        id="vps-interval"
                        type="number"
                        min={15}
                        max={3600}
                        value={vpsIntervalSec}
                        onChange={(e) => setVpsIntervalSec(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={vpsEnableSsl}
                        onChange={(e) => setVpsEnableSsl(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      SSL Automático (Certbot / Let&apos;s Encrypt)
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={vpsEnableFirewall}
                        onChange={(e) => setVpsEnableFirewall(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      Firewall UFW (22, 80, 443)
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={busyKey === 'create_vps'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Server className="w-3.5 h-3.5" />
                    {busyKey === 'create_vps' ? 'Gerando...' : 'Gerar Configuração VPS'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* VPS Fleet Telemetry Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {studio.vpsBlueprints.map((vps) => {
              const t = vps.telemetry;
              const isOnline = t.status === 'online';
              return (
                <article
                  key={vps.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{vps.name}</h3>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {VPS_ROLE_LABELS[vps.role].label}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            isOnline
                              ? 'bg-emerald-100 text-emerald-800'
                              : t.status === 'degradado'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isOnline
                            ? 'Online'
                            : t.status === 'aguardando_setup'
                              ? 'Aguardando setup'
                              : t.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 font-mono truncate">
                        {vps.domain || `${vps.slug}.local`} · {VPS_PROVIDER_SPECS[vps.provider].name} ·{' '}
                        {vps.osImage}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        Licença: {vps.licenseKey} · Commit: {t.runningCommitSha || vps.pinnedBranch}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Excluir VPS ${vps.name}`}
                      onClick={() => void onDeleteVpsBlueprint(vps.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Telemetry Bars */}
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    {[
                      { label: 'CPU', val: t.cpuPercent },
                      { label: 'RAM', val: t.ramPercent },
                      { label: 'Disco', val: t.diskPercent },
                    ].map((m) => (
                      <div key={m.label} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">{m.label}</span>
                          <span className="font-mono font-semibold text-slate-800">{m.val}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              m.val > 80
                                ? 'bg-red-500'
                                : m.val > 60
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(2, m.val))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    <span className="font-mono">
                      Latência {t.latencyMs}ms · Uptime {t.uptimeHours}h · {t.activeWhatsappSessions}{' '}
                      sessões WA
                    </span>
                    <span>Último ping: {formatDateTimeBR(t.lastHeartbeatAt)}</span>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setInspectVpsId((curr) => (curr === vps.id ? null : vps.id));
                        setInspectMode('bash');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      {inspectVpsId === vps.id ? 'Fechar script' : 'Script setup-vps.sh & Docker'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDownloadVpsScript(vps.id, vps.slug)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Baixar .sh
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `ping-${vps.id}`}
                      onClick={async () => {
                        setBusyKey(`ping-${vps.id}`);
                        try {
                          await onSimulateVpsHeartbeat(vps.id);
                          notify(`Telemetria recebida do servidor ${vps.name}.`);
                        } catch (err) {
                          notifyError(err, 'Falha no ping de telemetria.');
                        } finally {
                          setBusyKey(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      Testar telemetria
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Script Inspector Drawer */}
          {inspectedVps && (
            <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-sm">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-emerald-700" />
                  <span className="text-xs font-bold text-slate-900">
                    Setup 1-Clique · {inspectedVps.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setInspectMode('bash')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                      inspectMode === 'bash'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    setup-vps-{inspectedVps.slug}.sh
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectMode('docker')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                      inspectMode === 'docker'
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    docker-compose.yml
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(`script-${inspectedVps.id}`, inspectedScript)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                  >
                    {copiedId === `script-${inspectedVps.id}` ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedId === `script-${inspectedVps.id}` ? 'Copiado' : 'Copiar'}
                  </button>
                  <button
                    type="button"
                    aria-label="Fechar inspetor de script"
                    onClick={() => setInspectVpsId(null)}
                    className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <pre className="p-4 text-[11px] leading-relaxed font-mono bg-slate-950 text-emerald-100 overflow-x-auto max-h-96">
                <code>{inspectedScript}</code>
              </pre>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: AFFILIATE MASTER LICENSES & SUB-LICENSES                       */}
      {/* ===================================================================== */}
      {subTab === 'affiliate_licenses' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Licenças Master & Sub-Licenças de Afiliados
                </h2>
                <p className="text-xs text-slate-500">
                  Controle cotas de sub-licenças, marca white-label, permissão de VPS própria e
                  revogação individual ou em cascata por afiliado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMasterForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                {showMasterForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                {showMasterForm ? 'Fechar formulário' : 'Nova Licença Master'}
              </button>
            </div>

            {showMasterForm && (
              <form
                onSubmit={(e) => void handleCreateMaster(e)}
                className="pt-4 border-t border-slate-200 space-y-3"
              >
                {partners.length > 0 && (
                  <div className="space-y-1">
                    <label htmlFor="master-partner-pick" className="block text-xs font-medium text-slate-700">
                      Preencher a partir de um parceiro cadastrado (opcional)
                    </label>
                    <select
                      id="master-partner-pick"
                      value={masterPartnerId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        setMasterPartnerId(pid);
                        const found = partners.find((p) => p.id === pid);
                        if (found) {
                          setMasterPartnerName(found.name);
                          setMasterPartnerCode(found.referralCode);
                          setMasterBrand(found.name);
                        }
                      }}
                      className="w-full sm:w-80 px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Novo afiliado manual</option>
                      {partners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.referralCode})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="master-name" className="block text-xs font-medium text-slate-700">
                      Nome do Afiliado
                    </label>
                    <input
                      id="master-name"
                      type="text"
                      required
                      value={masterPartnerName}
                      onChange={(e) => setMasterPartnerName(e.target.value)}
                      placeholder="Ex: Agência Escala"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="master-code" className="block text-xs font-medium text-slate-700">
                      Código do Afiliado
                    </label>
                    <input
                      id="master-code"
                      type="text"
                      required
                      value={masterPartnerCode}
                      onChange={(e) => setMasterPartnerCode(e.target.value.toUpperCase())}
                      placeholder="ESCALA20"
                      className="w-full px-3 py-2 text-xs font-mono uppercase border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="master-brand" className="block text-xs font-medium text-slate-700">
                      Marca White-Label
                    </label>
                    <input
                      id="master-brand"
                      type="text"
                      value={masterBrand}
                      onChange={(e) => setMasterBrand(e.target.value)}
                      placeholder="EscalaBot IA"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="master-quota" className="block text-xs font-medium text-slate-700">
                      Cota Sub-Licenças
                    </label>
                    <input
                      id="master-quota"
                      type="number"
                      min={1}
                      max={500}
                      value={masterMaxSubs}
                      onChange={(e) => setMasterMaxSubs(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="master-days" className="block text-xs font-medium text-slate-700">
                      Validade (dias)
                    </label>
                    <input
                      id="master-days"
                      type="number"
                      min={7}
                      max={1095}
                      value={masterValidityDays}
                      onChange={(e) => setMasterValidityDays(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    <span className="font-medium">Planos liberados:</span>
                    {ALL_PLANS.map((pid) => (
                      <label key={pid} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={masterPlans.includes(pid)}
                          onChange={(e) =>
                            setMasterPlans((prev) =>
                              e.target.checked ? [...prev, pid] : prev.filter((x) => x !== pid),
                            )
                          }
                          className="rounded border-slate-300 text-emerald-600"
                        />
                        {PLAN_SPECS[pid].name}
                      </label>
                    ))}
                    <label className="inline-flex items-center gap-1.5 pl-2 border-l border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={masterVpsAllowed}
                        onChange={(e) => setMasterVpsAllowed(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      Permitir VPS dedicada
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={busyKey === 'create_master'}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                  >
                    Emitir Licença Master
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Affiliate Master License Cards */}
          <div className="space-y-4">
            {studio.affiliateLicenses.map((master) => {
              const used = master.subLicenses.length;
              const pct = Math.min(100, Math.round((used / Math.max(1, master.maxSubLicenses)) * 100));
              const isIssuingHere = issuingSubForMasterId === master.id;
              return (
                <section
                  key={master.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900">{master.partnerName}</h3>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {master.partnerCode}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                            master.status === 'ativa'
                              ? 'bg-emerald-100 text-emerald-800'
                              : master.status === 'pausada'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {master.status}
                        </span>
                        {master.vpsAllowed && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200">
                            VPS liberada
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span className="font-mono font-semibold text-slate-800">
                          {master.masterLicenseKey}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(`mst-${master.id}`, master.masterLicenseKey)}
                          className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline cursor-pointer"
                        >
                          {copiedId === `mst-${master.id}` ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedId === `mst-${master.id}` ? 'Copiada' : 'Copiar'}
                        </button>
                        <span>· Marca: {master.whiteLabelBrand}</span>
                        <span>· Expira em {formatDateBR(master.expiresAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setIssuingSubForMasterId(isIssuingHere ? null : master.id)
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Emitir Sub-Licença
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateMasterLicense(master.id, { renewDays: 30, status: 'ativa' })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        +30d
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateMasterLicense(master.id, {
                            maxSubLicenses: master.maxSubLicenses + 5,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        +5 cota
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateMasterLicense(master.id, {
                            status: master.status === 'ativa' ? 'pausada' : 'ativa',
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                      >
                        {master.status === 'ativa' ? 'Pausar' : 'Reativar'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateMasterLicense(master.id, {
                            status: 'revogada',
                            cascadeStatusToSubLicenses: true,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
                      >
                        Revogar cascata
                      </button>
                      <button
                        type="button"
                        aria-label={`Excluir licença master ${master.partnerName}`}
                        onClick={() => void onDeleteMasterLicense(master.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Quota Progress */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span>Uso da cota de sub-licenças</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {used} / {master.maxSubLicenses} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Inline Issue Sub-License Form */}
                  {isIssuingHere && (
                    <form
                      onSubmit={(e) => void handleIssueSub(e, master.id)}
                      className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
                    >
                      <div className="space-y-1">
                        <label htmlFor={`sub-co-${master.id}`} className="block text-[11px] font-medium text-slate-700">
                          Empresa Cliente
                        </label>
                        <input
                          id={`sub-co-${master.id}`}
                          type="text"
                          required
                          value={subCompany}
                          onChange={(e) => setSubCompany(e.target.value)}
                          placeholder="Ex: Loja Express"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor={`sub-em-${master.id}`} className="block text-[11px] font-medium text-slate-700">
                          E-mail Cliente
                        </label>
                        <input
                          id={`sub-em-${master.id}`}
                          type="email"
                          required
                          value={subEmail}
                          onChange={(e) => setSubEmail(e.target.value)}
                          placeholder="contato@cliente.com"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor={`sub-plan-${master.id}`} className="block text-[11px] font-medium text-slate-700">
                          Plano
                        </label>
                        <select
                          id={`sub-plan-${master.id}`}
                          value={subPlan}
                          onChange={(e) => setSubPlan(e.target.value as PlanId)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          {master.allowedPlans.map((pid) => (
                            <option key={pid} value={pid}>
                              {PLAN_SPECS[pid].name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor={`sub-dom-${master.id}`} className="block text-[11px] font-medium text-slate-700">
                          Domínio (opcional)
                        </label>
                        <input
                          id={`sub-dom-${master.id}`}
                          type="text"
                          value={subDomain}
                          onChange={(e) => setSubDomain(e.target.value)}
                          placeholder="app.cliente.com.br"
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor={`sub-days-${master.id}`} className="block text-[11px] font-medium text-slate-700">
                          Validade (dias)
                        </label>
                        <input
                          id={`sub-days-${master.id}`}
                          type="number"
                          min={7}
                          max={730}
                          value={subValidityDays}
                          onChange={(e) => setSubValidityDays(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busyKey === `issue-sub-${master.id}`}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                      >
                        Criar Sub-Chave
                      </button>
                    </form>
                  )}

                  {/* Sub-Licenses Table */}
                  {master.subLicenses.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      Nenhuma sub-licença emitida ainda para este afiliado.
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                            <th className="py-2 px-3 font-medium">Cliente</th>
                            <th className="py-2 px-3 font-medium">Sub-Licença</th>
                            <th className="py-2 px-3 font-medium">Plano</th>
                            <th className="py-2 px-3 font-medium">Status</th>
                            <th className="py-2 px-3 font-medium">Telemetria</th>
                            <th className="py-2 px-3 font-medium">Validade</th>
                            <th className="py-2 px-3 text-right font-medium">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {master.subLicenses.map((sub) => (
                            <tr key={sub.id} className="hover:bg-slate-50/50">
                              <td className="py-2.5 px-3">
                                <p className="font-semibold text-slate-900">
                                  {sub.clientCompanyName}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {sub.clientEmail}
                                  {sub.assignedDomain ? ` · ${sub.assignedDomain}` : ''}
                                </p>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-800">
                                  <span>{sub.licenseKey}</span>
                                  <button
                                    type="button"
                                    aria-label={`Copiar chave ${sub.licenseKey}`}
                                    onClick={() => copyText(`sub-${sub.id}`, sub.licenseKey)}
                                    className="text-slate-400 hover:text-emerald-700 cursor-pointer"
                                  >
                                    {copiedId === `sub-${sub.id}` ? (
                                      <Check className="w-3 h-3 text-emerald-700" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-700">
                                {PLAN_SPECS[sub.planId].name}
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                    sub.status === 'ativa'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : sub.status === 'pausada'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-red-100 text-red-800'
                                  }`}
                                >
                                  {sub.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-[11px] font-mono text-slate-600">
                                {sub.activeSessions} WA · {sub.messagesUsedMonth.toLocaleString('pt-BR')} msgs
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                {formatDateBR(sub.expiresAt)}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onUpdateSubLicense(sub.id, {
                                        status: sub.status === 'ativa' ? 'pausada' : 'ativa',
                                      })
                                    }
                                    className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                                  >
                                    {sub.status === 'ativa' ? 'Pausar' : 'Ativar'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onUpdateSubLicense(sub.id, {
                                        renewDays: 30,
                                        status: 'ativa',
                                      })
                                    }
                                    className="px-2 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded cursor-pointer"
                                  >
                                    +30d
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Remover sub-licença ${sub.clientCompanyName}`}
                                    onClick={() => void onDeleteSubLicense(sub.id)}
                                    className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
