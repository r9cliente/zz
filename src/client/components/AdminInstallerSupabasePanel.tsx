import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Database,
  Download,
  FileArchive,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { AdminOperationProgress } from './AdminOperationProgress';
import { PLAN_SPECS, resolveTenantInstallSerial, type TenantRecord } from '../../shared/tenants';
import {
  buildTenantEnvTemplate,
  buildUnixShellInstaller,
  buildWindowsPowerShellInstaller,
  type SupabasePublicConfig,
  type TenantInstallerExeMetadata,
} from '../../shared/tenantInstaller';
import { MascotDuo } from './BrandMascots';
import { safeCopyToClipboard } from '../utils/clipboard';
import { TenantAndroidApkModal } from './TenantAndroidApkModal';
import { AdminTrialLicensePanel } from './AdminTrialLicensePanel';

interface AdminInstallerSupabasePanelProps {
  tenants: TenantRecord[];
  supabaseConfig: SupabasePublicConfig;
  onSaveSupabaseConfig: (patch: {
    projectUrl?: string;
    autoSyncTenants?: boolean;
  }) => Promise<void>;
  onTestSupabase: () => Promise<{ ok: boolean; message: string }>;
  onDownloadInstallerExe: (
    tenantId: string,
    slug: string,
    options: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
  ) => Promise<{ filename: string; installSerial: string; sha256: string }>;
  onDownloadInstallerZip: (
    tenantId: string,
    slug: string,
    options: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
  ) => Promise<void>;
  onFetchInstallerMetadata: (
    tenantId: string,
    options?: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
  ) => Promise<TenantInstallerExeMetadata>;
  onFetchSupabaseSql: () => Promise<string>;
}

export function AdminInstallerSupabasePanel({
  tenants,
  supabaseConfig,
  onSaveSupabaseConfig,
  onTestSupabase,
  onDownloadInstallerExe,
  onDownloadInstallerZip,
  onFetchInstallerMetadata,
  onFetchSupabaseSql,
}: AdminInstallerSupabasePanelProps) {
  const defaultOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://seu-painel.zapsaaspro.com.br';

  // Installer state
  const [selectedTenantId, setSelectedTenantId] = useState<string>(tenants[0]?.id ?? '');
  const [superAdminUrl, setSuperAdminUrl] = useState<string>(defaultOrigin);
  const [localPort, setLocalPort] = useState<number>(3845);
  const [previewTab, setPreviewTab] = useState<'env' | 'windows' | 'unix'>('env');
  const [downloadingExe, setDownloadingExe] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [buildKind, setBuildKind] = useState<'exe' | 'zip'>('exe');
  const [buildDoneMsg, setBuildDoneMsg] = useState<string | null>(null);
  const [buildErrMsg, setBuildErrMsg] = useState<string | null>(null);
  const [apkModalOpen, setApkModalOpen] = useState(false);
  const [exeMeta, setExeMeta] = useState<TenantInstallerExeMetadata | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(false);

  // Supabase state
  const [projectUrl, setProjectUrl] = useState<string>(supabaseConfig.projectUrl || '');
  const [autoSync, setAutoSync] = useState<boolean>(supabaseConfig.autoSyncTenants);
  const [savingSupa, setSavingSupa] = useState(false);
  const [testingSupa, setTestingSupa] = useState(false);
  const [schemaSql, setSchemaSql] = useState<string>('');
  const [showSql, setShowSql] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Keep Supabase form fields synced when parent state refreshes.
  useEffect(() => {
    setProjectUrl(supabaseConfig.projectUrl || '');
    setAutoSync(supabaseConfig.autoSyncTenants);
  }, [supabaseConfig.projectUrl, supabaseConfig.autoSyncTenants]);

  // Keep selected tenant valid when tenants list updates.
  useEffect(() => {
    if (tenants.length === 0) {
      setSelectedTenantId('');
      return;
    }
    if (!tenants.some((t) => t.id === selectedTenantId)) {
      setSelectedTenantId(tenants[0].id);
    }
  }, [tenants, selectedTenantId]);

  const selectedTenant = useMemo(
    () => tenants.find((t) => t.id === selectedTenantId) ?? tenants[0],
    [tenants, selectedTenantId],
  );

  const resolvedSerial = useMemo(
    () => (selectedTenant ? resolveTenantInstallSerial(selectedTenant) : ''),
    [selectedTenant],
  );

  useEffect(() => {
    if (!selectedTenant) return;
    let cancelled = false;
    setLoadingMeta(true);
    void onFetchInstallerMetadata(selectedTenant.id, {
      superAdminUrl,
      supabaseUrl: projectUrl,
      port: localPort,
    })
      .then((meta) => {
        if (!cancelled) setExeMeta(meta);
      })
      .catch(() => {
        if (!cancelled) setExeMeta(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingMeta(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTenant, superAdminUrl, projectUrl, localPort, onFetchInstallerMetadata]);

  useEffect(() => {
    if (showSql && !schemaSql) {
      void onFetchSupabaseSql()
        .then(setSchemaSql)
        .catch(() => setSchemaSql('-- Erro ao carregar schema SQL.'));
    }
  }, [showSql, schemaSql, onFetchSupabaseSql]);

  const previewContent = useMemo(() => {
    if (!selectedTenant) return '';
    const opts = {
      superAdminUrl,
      supabaseUrl: projectUrl,
      appPort: localPort,
    };
    if (previewTab === 'windows') return buildWindowsPowerShellInstaller(selectedTenant, opts);
    if (previewTab === 'unix') return buildUnixShellInstaller(selectedTenant, opts);
    return buildTenantEnvTemplate(selectedTenant, opts);
  }, [selectedTenant, superAdminUrl, projectUrl, localPort, previewTab]);

  const copyText = async (key: string, text: string) => {
    const ok = await safeCopyToClipboard(text);
    if (!ok) {
      setFeedback({
        kind: 'err',
        text: 'Não foi possível copiar automaticamente. Selecione o conteúdo e copie manualmente.',
      });
      return;
    }
    setCopiedId(key);
    window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleDownloadExe = async () => {
    if (!selectedTenant) return;
    setBuildKind('exe');
    setBuildDoneMsg(null);
    setBuildErrMsg(null);
    setDownloadingExe(true);
    setFeedback(null);
    try {
      const res = await onDownloadInstallerExe(selectedTenant.id, selectedTenant.slug, {
        superAdminUrl,
        supabaseUrl: projectUrl,
        port: localPort,
      });
      const okMsg = `Executável compilado e ofuscado gerado: ${res.filename} · Serial ${res.installSerial || resolvedSerial} · SHA-256 ${res.sha256 ? res.sha256.slice(0, 16) + '...' : 'verificado'}.`;
      setBuildDoneMsg(okMsg);
      setFeedback({
        kind: 'ok',
        text: okMsg,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao compilar o instalador .exe.';
      setBuildErrMsg(msg);
      setFeedback({
        kind: 'err',
        text: msg,
      });
    } finally {
      setDownloadingExe(false);
    }
  };

  const handleDownloadZip = async () => {
    if (!selectedTenant) return;
    setBuildKind('zip');
    setBuildDoneMsg(null);
    setBuildErrMsg(null);
    setDownloadingZip(true);
    setFeedback(null);
    try {
      await onDownloadInstallerZip(selectedTenant.id, selectedTenant.slug, {
        superAdminUrl,
        supabaseUrl: projectUrl,
        port: localPort,
      });
      const okMsg = `Pacote completo (.zip) gerado para ${selectedTenant.companyName} contendo o executável .exe ofuscado + scripts macOS/Linux + schema SQL.`;
      setBuildDoneMsg(okMsg);
      setFeedback({
        kind: 'ok',
        text: okMsg,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao gerar pacote .zip do instalador.';
      setBuildErrMsg(msg);
      setFeedback({
        kind: 'err',
        text: msg,
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleSaveSupabase = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSupa(true);
    setFeedback(null);
    try {
      await onSaveSupabaseConfig({
        projectUrl: projectUrl.trim(),
        autoSyncTenants: autoSync,
      });
      setFeedback({
        kind: 'ok',
        text: 'Configuração pública do Supabase salva e vinculada aos novos instaladores compilados.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar configuração Supabase.',
      });
    } finally {
      setSavingSupa(false);
    }
  };

  const handleTestSupabase = async () => {
    setTestingSupa(true);
    setFeedback(null);
    try {
      const res = await onTestSupabase();
      setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Falha ao testar conexão com Supabase.',
      });
    } finally {
      setTestingSupa(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-lg border text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Per-Tenant Compiled & Obfuscated Windows .exe Installer */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-800 border border-emerald-400/50 shadow-sm flex items-center justify-center shrink-0 overflow-hidden"
              title="Ícone dos mascotes embutido no .exe e na bandeja do Windows"
            >
              <MascotDuo size={40} />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Compilador de Instalador Desktop (.exe GUI + Bandeja Windows)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Compila um executável Windows x64 com ícone dos mascotes, janela animada de instalação, motor WhatsApp local em segundo plano e bandeja do sistema
              </p>
            </div>
          </div>

          {selectedTenant && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="admin-download-exe-btn"
                disabled={downloadingExe || downloadingZip}
                onClick={() => void handleDownloadExe()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-50 cursor-pointer"
              >
                {downloadingExe ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {downloadingExe ? 'Compilando .exe...' : 'Baixar Instalador (.exe Ofuscado)'}
              </button>
              <button
                type="button"
                data-testid="admin-download-zip-btn"
                disabled={downloadingZip || downloadingExe}
                onClick={() => void handleDownloadZip()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md disabled:opacity-50 cursor-pointer"
              >
                {downloadingZip ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <FileArchive className="w-3.5 h-3.5" />
                )}
                {downloadingZip ? 'Empacotando...' : 'Pacote .zip (Linux/macOS)'}
              </button>
            </div>
          )}
        </div>

        <AdminOperationProgress
          active={downloadingExe || downloadingZip}
          testId="admin-installer-compile-progress"
          title={
            buildKind === 'exe'
              ? `Compilando instalador Windows (.exe) para ${selectedTenant?.companyName || 'tenant'}`
              : `Gerando pacote completo (.zip) para ${selectedTenant?.companyName || 'tenant'}`
          }
          stages={
            buildKind === 'exe'
              ? [
                  'Preparando licença, serial e metadados da conta...',
                  'Empacotando interface gráfica e ícone dos mascotes...',
                  'Aplicando ofuscação e cálculo de integridade SHA-256...',
                  'Finalizando executável PE32+ x64 (.exe)...',
                ]
              : [
                  'Compilando executável Windows (.exe)...',
                  'Gerando scripts macOS, Linux e inicializadores silenciosos...',
                  'Anexando schema SQL e compactando pacote (.zip)...',
                ]
          }
          estimatedMs={buildKind === 'exe' ? 3800 : 4200}
          completeMessage={buildDoneMsg}
          errorMessage={buildErrMsg}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label
              htmlFor="installer-tenant-select"
              className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Tenant Selecionado
            </label>
            <select
              id="installer-tenant-select"
              value={selectedTenant?.id ?? ''}
              onChange={(e) => setSelectedTenantId(e.target.value)}
              disabled={tenants.length === 0}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
            >
              {tenants.length === 0 ? (
                <option value="">Nenhum tenant cadastrado</option>
              ) : (
                tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.companyName} · {PLAN_SPECS[t.planId].name} ({t.licenseKey})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="installer-superadmin-url"
              className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              URL do Servidor de Licenças (SUPER_ADMIN_URL)
            </label>
            <input
              id="installer-superadmin-url"
              type="url"
              value={superAdminUrl}
              onChange={(e) => setSuperAdminUrl(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="installer-local-port"
              className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Porta Local no PC do Cliente
            </label>
            <input
              id="installer-local-port"
              type="number"
              min={1024}
              max={65535}
              value={localPort}
              onChange={(e) => setLocalPort(Number(e.target.value))}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Pre-configured Serial, License & Compiled PE32+ .exe Specification */}
        {selectedTenant && (
          <div className="border border-slate-200 dark:border-slate-700/80 rounded-lg bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Credenciais Pré-Configuradas &amp; Assinatura do Binário (.exe)
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                {loadingMeta
                  ? 'Calculando assinatura PE32+...'
                  : exeMeta
                    ? `${exeMeta.exeFilename} · ${exeMeta.architecture} · ${
                        exeMeta.exeSizeBytes >= 1024 * 1024
                          ? `${(exeMeta.exeSizeBytes / (1024 * 1024)).toFixed(1)} MB`
                          : `${(exeMeta.exeSizeBytes / 1024).toFixed(1)} KB`
                      }${
                        exeMeta.offlineComplete
                          ? ` · 100% offline (Node.js ${exeMeta.bundledNodeVersion || 'v20'} + ${exeMeta.bundledPackageCount || 0} pacotes)`
                          : ''
                      }`
                    : `ZapSaaSPro-Setup-${selectedTenant.slug}.exe · Windows x64 (PE32+)`}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-md p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Lock className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                    Serial de Instalação
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('install-serial', exeMeta?.installSerial || resolvedSerial)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {copiedId === 'install-serial' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedId === 'install-serial' ? 'Copiada' : 'Copiar'}
                  </button>
                </div>
                <p
                  data-testid="installer-serial-value"
                  className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums text-xs"
                >
                  {exeMeta?.installSerial || resolvedSerial}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-md p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <KeyRound className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                    Licença Pré-Configurada
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('license-key', selectedTenant.licenseKey)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {copiedId === 'license-key' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedId === 'license-key' ? 'Copiada' : 'Copiar'}
                  </button>
                </div>
                <p
                  data-testid="installer-license-value"
                  className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums text-xs"
                >
                  {selectedTenant.licenseKey}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-md p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Integridade SHA-256 (.exe)
                  </span>
                  {exeMeta?.sha256 && (
                    <button
                      type="button"
                      onClick={() => void copyText('exe-sha256', exeMeta.sha256)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {copiedId === 'exe-sha256' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedId === 'exe-sha256' ? 'Copiado' : 'Copiar'}
                    </button>
                  )}
                </div>
                <p
                  data-testid="installer-sha256-value"
                  className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate"
                  title={exeMeta?.sha256 || ''}
                >
                  {exeMeta?.sha256 ? `${exeMeta.sha256.slice(0, 28)}...` : 'Aguardando compilação...'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px] text-slate-600 dark:text-slate-300">
              {(exeMeta?.obfuscationLayers ?? [
                'Compilação nativa Windows PE32+ x64 (.exe)',
                'Camada 1: Stub x86-64 com decodificação XOR rotativa em memória (.data)',
                'Camada 2: Payload Deflate + XOR 24 bytes + identificadores PowerShell ofuscados',
                'Integridade binária: PE CheckSum + assinatura SHA-256 (ZSPX)',
              ]).map((layer) => (
                <div
                  key={layer}
                  className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-md px-3 py-2 flex items-start gap-2"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">{layer}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {selectedTenant && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-md text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewTab('env')}
                  className={`px-3 py-1 rounded font-medium cursor-pointer ${
                    previewTab === 'env'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  .env embutido
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('windows')}
                  className={`px-3 py-1 rounded font-medium cursor-pointer ${
                    previewTab === 'windows'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  Fluxo Windows (Ofuscado no .exe)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('unix')}
                  className={`px-3 py-1 rounded font-medium cursor-pointer ${
                    previewTab === 'unix'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  macOS / Linux (.sh)
                </button>
              </div>

              <button
                type="button"
                onClick={() => void copyText('installer-preview', previewContent)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md cursor-pointer"
              >
                {copiedId === 'installer-preview' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === 'installer-preview' ? 'Copiado' : 'Copiar modelo'}
              </button>
            </div>

            <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-[11px] font-mono overflow-x-auto max-h-60 leading-relaxed border border-slate-800">
              {previewContent}
            </pre>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="border border-slate-200 dark:border-slate-700/80 bg-slate-50/40 dark:bg-slate-950/40 rounded-md p-3">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  1. Instalador Animado com Mascotes
                </p>
                <p className="mt-1">
                  Abre janela Windows GUI (sem tela preta CMD) com Verdinho &amp; Laranjinha validando{' '}
                  <span className="font-mono font-semibold">{resolvedSerial}</span> e{' '}
                  <span className="font-mono font-semibold">{selectedTenant.licenseKey}</span>.
                </p>
              </div>
              <div className="border border-slate-200 dark:border-slate-700/80 bg-slate-50/40 dark:bg-slate-950/40 rounded-md p-3">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  2. Motor WhatsApp Local Real
                </p>
                <p className="mt-1">
                  Descompacta em memória o <span className="font-mono">package.json</span> +{' '}
                  <span className="font-mono">agent.mjs</span> (Baileys Multi-Device + QR Code local na porta{' '}
                  <span className="font-mono">{localPort}</span>) com Zero erro de <span className="font-mono">npm start</span>.
                </p>
              </div>
              <div className="border border-slate-200 dark:border-slate-700/80 bg-slate-50/40 dark:bg-slate-950/40 rounded-md p-3">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  3. Segundo Plano &amp; Bandeja Windows
                </p>
                <p className="mt-1">
                  Cria atalho com o ícone dos mascotes, inicia silenciosamente na bandeja ao lado do relógio e envia heartbeats com carência de {selectedTenant.graceHours}h.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. Supabase Pre-Configuration Kit */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Pré-Configuração Supabase (PostgreSQL Multi-Tenant + RLS)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Schema SQL completo com 10 tabelas e Row-Level Security pronto para colar no SQL Editor do Supabase e embarcar nos instaladores
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/supabase/schema.sql"
              download="zapsaaspro-supabase-schema.sql"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar schema.sql
            </a>
            <button
              type="button"
              onClick={() => setShowSql((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              {showSql ? 'Ocultar SQL' : 'Ver Schema SQL (RLS)'}
            </button>
          </div>
        </div>

        {/* Env status strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-md p-3 flex items-center justify-between gap-2">
            <span className="font-mono text-slate-700 dark:text-slate-300 truncate">SUPABASE_URL</span>
            <span
              className={`font-semibold shrink-0 ${
                supabaseConfig.projectUrl
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {supabaseConfig.projectUrl ? 'Configurada' : 'Pendente'}
            </span>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-md p-3 flex items-center justify-between gap-2">
            <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
              SUPABASE_ANON_KEY
            </span>
            <span
              className={`font-semibold shrink-0 ${
                supabaseConfig.anonKeyConfigured
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {supabaseConfig.anonKeyConfigured ? supabaseConfig.anonKeyMasked : 'Pendente no .env'}
            </span>
          </div>
          <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-md p-3 flex items-center justify-between gap-2">
            <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
              SUPABASE_SERVICE_ROLE_KEY
            </span>
            <span
              className={`font-semibold shrink-0 ${
                supabaseConfig.serviceRoleConfigured
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {supabaseConfig.serviceRoleConfigured ? 'Ativa no servidor' : 'Pendente no .env'}
            </span>
          </div>
        </div>

        <form
          onSubmit={handleSaveSupabase}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end text-xs"
        >
          <div className="sm:col-span-6">
            <label
              htmlFor="supabase-project-url"
              className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              URL do Projeto Supabase (HTTPS)
            </label>
            <input
              id="supabase-project-url"
              type="url"
              placeholder="https://seu-projeto.supabase.co"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="sm:col-span-3 pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => setAutoSync(e.target.checked)}
              />
              Pré-preencher nos instaladores
            </label>
          </div>

          <div className="sm:col-span-3 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={testingSupa}
              onClick={() => void handleTestSupabase()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testingSupa ? 'animate-spin' : ''}`} />
              Testar
            </button>
            <button
              type="submit"
              disabled={savingSupa}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-600 rounded-md disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Salvar
            </button>
          </div>
        </form>

        {supabaseConfig.lastTestMessage && (
          <p
            className={`text-xs font-medium ${
              supabaseConfig.lastTestOk
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-700 dark:text-red-400'
            }`}
          >
            Último teste: {supabaseConfig.lastTestMessage}
          </p>
        )}

        {showSql && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                supabase/schema.sql (10 tabelas multi-tenant + Row-Level Security)
              </p>
              <button
                type="button"
                onClick={() => void copyText('supa-sql', schemaSql)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded cursor-pointer"
              >
                {copiedId === 'supa-sql' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === 'supa-sql' ? 'SQL Copiado' : 'Copiar SQL'}
              </button>
            </div>
            <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed border border-slate-800">
              {schemaSql || 'Carregando schema SQL...'}
            </pre>
          </div>
        )}
      </section>

      {/* Universal Installer: Single-Use Hardware-Bound Trial & Ed25519 Signature */}
      <AdminTrialLicensePanel />

      {/* 3. Per-Tenant Android App / APK Kit for Collaborators */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              App Android dos Colaboradores (.apk / PWA)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Personalize ícone, cores, nome, pacote Android e baixe o Kit APK (.zip) com workflow de compilação na nuvem para o tenant{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {selectedTenant ? selectedTenant.companyName : 'selecionado'}
              </strong>
              .
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="admin-open-apk-modal-btn"
          disabled={!selectedTenant}
          onClick={() => setApkModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-4 h-4" />
          Configurar App Android (.apk)
        </button>
      </section>

      {apkModalOpen && selectedTenant && (
        <TenantAndroidApkModal
          tenant={selectedTenant}
          onClose={() => setApkModalOpen(false)}
        />
      )}
    </div>
  );
}
