import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  Laptop,
  RefreshCw,
  Save,
  Terminal,
} from 'lucide-react';
import { PLAN_SPECS, type TenantRecord } from '../../shared/tenants';
import {
  buildTenantEnvTemplate,
  buildUnixShellInstaller,
  buildWindowsPowerShellInstaller,
  type SupabasePublicConfig,
} from '../../shared/tenantInstaller';

interface AdminInstallerSupabasePanelProps {
  tenants: TenantRecord[];
  supabaseConfig: SupabasePublicConfig;
  onSaveSupabaseConfig: (patch: {
    projectUrl?: string;
    autoSyncTenants?: boolean;
  }) => Promise<void>;
  onTestSupabase: () => Promise<{ ok: boolean; message: string }>;
  onDownloadInstallerZip: (
    tenantId: string,
    slug: string,
    options: { superAdminUrl?: string; supabaseUrl?: string; port?: number },
  ) => Promise<void>;
  onFetchSupabaseSql: () => Promise<string>;
}

export function AdminInstallerSupabasePanel({
  tenants,
  supabaseConfig,
  onSaveSupabaseConfig,
  onTestSupabase,
  onDownloadInstallerZip,
  onFetchSupabaseSql,
}: AdminInstallerSupabasePanelProps) {
  const defaultOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://seu-painel.zapsaaspro.com.br';

  // Installer state
  const [selectedTenantId, setSelectedTenantId] = useState<string>(tenants[0]?.id ?? '');
  const [superAdminUrl, setSuperAdminUrl] = useState<string>(defaultOrigin);
  const [localPort, setLocalPort] = useState<number>(3000);
  const [previewTab, setPreviewTab] = useState<'env' | 'windows' | 'unix'>('env');
  const [downloading, setDownloading] = useState(false);

  // Supabase state
  const [projectUrl, setProjectUrl] = useState<string>(supabaseConfig.projectUrl || '');
  const [autoSync, setAutoSync] = useState<boolean>(supabaseConfig.autoSyncTenants);
  const [savingSupa, setSavingSupa] = useState(false);
  const [testingSupa, setTestingSupa] = useState(false);
  const [schemaSql, setSchemaSql] = useState<string>('');
  const [showSql, setShowSql] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const selectedTenant = useMemo(
    () => tenants.find((t) => t.id === selectedTenantId) ?? tenants[0],
    [tenants, selectedTenantId],
  );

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

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleDownloadZip = async () => {
    if (!selectedTenant) return;
    setDownloading(true);
    setFeedback(null);
    try {
      await onDownloadInstallerZip(selectedTenant.id, selectedTenant.slug, {
        superAdminUrl,
        supabaseUrl: projectUrl,
        port: localPort,
      });
      setFeedback({
        kind: 'ok',
        text: `Pacote instalador gerado para ${selectedTenant.companyName} (Windows .bat/.ps1, macOS/Linux .sh, .env.tenant, supabase-schema.sql e LEIA-ME).`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao gerar pacote .zip do instalador.',
      });
    } finally {
      setDownloading(false);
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
        text: 'Configuração pública do Supabase salva e vinculada aos novos pacotes instaladores.',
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
          className={`px-4 py-3 rounded-lg border text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Per-Tenant Desktop Installer Generator */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Laptop className="w-4 h-4 text-emerald-700" />
              Gerador de Instalador Local por Tenant (.zip)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Gere um pacote pronto para cada cliente instalar e rodar sua própria licença no Windows, macOS ou Linux com validação automática no Super Admin
            </p>
          </div>

          {selectedTenant && (
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadZip()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {downloading
                ? 'Gerando pacote .zip...'
                : `Baixar Instalador (${selectedTenant.slug}.zip)`}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Tenant Selecionado</label>
            <select
              value={selectedTenant?.id ?? ''}
              onChange={(e) => setSelectedTenantId(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.companyName} · {PLAN_SPECS[t.planId].name} ({t.licenseKey})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">
              URL do Servidor de Licenças (SUPER_ADMIN_URL)
            </label>
            <input
              type="url"
              value={superAdminUrl}
              onChange={(e) => setSuperAdminUrl(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-mono"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Porta Local no PC do Cliente</label>
            <input
              type="number"
              min={1024}
              max={65535}
              value={localPort}
              onChange={(e) => setLocalPort(Number(e.target.value))}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-mono"
            />
          </div>
        </div>

        {selectedTenant && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewTab('env')}
                  className={`px-3 py-1 rounded font-medium cursor-pointer ${
                    previewTab === 'env' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  .env.tenant
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('windows')}
                  className={`px-3 py-1 rounded font-medium cursor-pointer ${
                    previewTab === 'windows' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Windows (.ps1 + .bat)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('unix')}
                  className={`px-3 py-1 rounded font-medium cursor-pointer ${
                    previewTab === 'unix' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  macOS / Linux (.sh)
                </button>
              </div>

              <button
                type="button"
                onClick={() => copyText('installer-preview', previewContent)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                {copiedId === 'installer-preview' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === 'installer-preview' ? 'Copiado' : 'Copiar arquivo'}
              </button>
            </div>

            <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-[11px] font-mono overflow-x-auto max-h-64 leading-relaxed">
              {previewContent}
            </pre>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600">
              <div className="border border-slate-200 rounded-md p-3">
                <p className="font-semibold text-slate-900">1. Validação online obrigatória</p>
                <p className="mt-1">
                  O instalador consulta <span className="font-mono">/api/licenses/validate</span> com a chave{' '}
                  <span className="font-mono font-semibold">{selectedTenant.licenseKey}</span> antes de ativar.
                </p>
              </div>
              <div className="border border-slate-200 rounded-md p-3">
                <p className="font-semibold text-slate-900">2. Dependências automáticas</p>
                <p className="mt-1">
                  Verifica e instala Node.js 20+ e FFmpeg (para áudios PTT do WhatsApp) via WinGet no Windows e cria atalho na Área de Trabalho.
                </p>
              </div>
              <div className="border border-slate-200 rounded-md p-3">
                <p className="font-semibold text-slate-900">3. Heartbeat &amp; Telemetria</p>
                <p className="mt-1">
                  Envia heartbeat ao Super Admin com status de licença, carência de {selectedTenant.graceHours}h e nicho{' '}
                  <span className="font-mono">{selectedTenant.nicheId}</span> pré-carregado.
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. Supabase Pre-Configuration Kit */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-700" />
              Pré-Configuração Supabase (PostgreSQL Multi-Tenant + RLS)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Schema SQL completo com 10 tabelas e Row-Level Security pronto para colar no SQL Editor do Supabase e embarcar nos instaladores
            </p>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/api/supabase/schema.sql"
              download="zapsaaspro-supabase-schema.sql"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar schema.sql
            </a>
            <button
              type="button"
              onClick={() => setShowSql((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              {showSql ? 'Ocultar SQL' : 'Ver Schema SQL (RLS)'}
            </button>
          </div>
        </div>

        {/* Env status strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 flex items-center justify-between">
            <span className="font-mono text-slate-700">SUPABASE_URL</span>
            <span
              className={`font-semibold ${
                supabaseConfig.projectUrl ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {supabaseConfig.projectUrl ? 'Configurada' : 'Pendente'}
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 flex items-center justify-between">
            <span className="font-mono text-slate-700">SUPABASE_ANON_KEY</span>
            <span
              className={`font-semibold ${
                supabaseConfig.anonKeyConfigured ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {supabaseConfig.anonKeyConfigured ? supabaseConfig.anonKeyMasked : 'Pendente no .env'}
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 flex items-center justify-between">
            <span className="font-mono text-slate-700">SUPABASE_SERVICE_ROLE_KEY</span>
            <span
              className={`font-semibold ${
                supabaseConfig.serviceRoleConfigured ? 'text-emerald-700' : 'text-amber-700'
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
            <label className="block font-medium text-slate-700 mb-1">
              URL do Projeto Supabase (HTTPS)
            </label>
            <input
              type="url"
              placeholder="https://seu-projeto.supabase.co"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-mono"
            />
          </div>

          <div className="sm:col-span-3 pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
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
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testingSupa ? 'animate-spin' : ''}`} />
              Testar
            </button>
            <button
              type="submit"
              disabled={savingSupa}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Salvar
            </button>
          </div>
        </form>

        {supabaseConfig.lastTestMessage && (
          <p
            className={`text-xs font-medium ${
              supabaseConfig.lastTestOk ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            Último teste: {supabaseConfig.lastTestMessage}
          </p>
        )}

        {showSql && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">
                supabase/schema.sql (10 tabelas multi-tenant + Row-Level Security)
              </p>
              <button
                type="button"
                onClick={() => copyText('supa-sql', schemaSql)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded cursor-pointer"
              >
                {copiedId === 'supa-sql' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === 'supa-sql' ? 'SQL Copiado' : 'Copiar SQL'}
              </button>
            </div>
            <pre className="bg-slate-950 text-slate-100 rounded-lg p-4 text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed">
              {schemaSql || 'Carregando schema SQL...'}
            </pre>
          </div>
        )}
      </section>
    </div>
  );
}
