import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Keyboard,
  LayoutPanelLeft,
  MessageSquare,
  PackageSearch,
  PanelRight,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import type { TenantRecord } from '../../shared/tenants';
import {
  EXTENSION_ALLOWED_SECTIONS,
  buildExtensionDownloadFilename,
  createDefaultBrowserExtensionConfig,
  type BrowserExtensionConfig,
  type ExtensionDefaultSection,
  type ExtensionDockPosition,
} from '../../shared/browserExtension';
import {
  downloadBrowserExtensionZipApi,
  fetchBrowserExtensionConfigApi,
  updateBrowserExtensionConfigApi,
} from '../api';

interface WhatsAppExtensionHubViewProps {
  activeTenant: TenantRecord;
  leads: Lead[];
  isExtensionMode: boolean;
  onToggleExtensionMode: (next: boolean) => void;
  onOpenSection: (section: ExtensionDefaultSection) => void;
}

const INSTALL_STEPS = [
  {
    step: '01',
    title: 'Baixe o pacote .zip',
    desc: 'Clique em "Baixar extensão (.zip)" acima. O arquivo já sai configurado com o endereço da sua empresa.',
  },
  {
    step: '02',
    title: 'Extraia a pasta',
    desc: 'Descompacte o arquivo em uma pasta fixa do computador para o navegador poder lê-la sempre.',
  },
  {
    step: '03',
    title: 'Ative no navegador',
    desc: 'Acesse chrome://extensions (ou edge://extensions), ligue o "Modo do desenvolvedor" e clique em "Carregar sem compactação".',
  },
  {
    step: '04',
    title: 'Abra o WhatsApp Web',
    desc: 'Entre em web.whatsapp.com. O painel abre automaticamente ao lado das conversas (ou pelo atalho configurado).',
  },
];

export function WhatsAppExtensionHubView({
  activeTenant,
  leads,
  isExtensionMode,
  onToggleExtensionMode,
  onOpenSection,
}: WhatsAppExtensionHubViewProps) {
  const [config, setConfig] = useState<BrowserExtensionConfig>(() =>
    activeTenant.browserExtensionConfig ?? createDefaultBrowserExtensionConfig(),
  );
  const [sidePanelUrl, setSidePanelUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [previewLeadIdx, setPreviewLeadIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    fetchBrowserExtensionConfigApi(activeTenant.id)
      .then((res) => {
        if (cancelled) return;
        setConfig(res.config);
        setSidePanelUrl(res.sidePanelUrl);
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = activeTenant.browserExtensionConfig ?? createDefaultBrowserExtensionConfig();
        setConfig(fallback);
        setSidePanelUrl(`${window.location.origin}/app?mode=extension&section=${fallback.defaultSection}`);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTenant.id]);

  const previewLeads = leads.slice(0, 3);
  const selectedPreviewLead = previewLeads[previewLeadIdx] ?? previewLeads[0] ?? null;

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await updateBrowserExtensionConfigApi(activeTenant.id, config);
      setConfig(res.config);
      setSidePanelUrl(res.sidePanelUrl);
      setNotice('Configurações da extensão salvas. Baixe novamente o .zip se alterar a posição ou o comportamento automático.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível salvar as configurações.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const fallbackName = buildExtensionDownloadFilename(activeTenant.slug);
      const filename = await downloadBrowserExtensionZipApi(activeTenant.id, fallbackName);
      setNotice(`Pacote ${filename} baixado com sucesso. Siga o passo a passo abaixo para ativar no navegador.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar pacote da extensão.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!sidePanelUrl) return;
    try {
      await navigator.clipboard.writeText(sidePanelUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setErrorMsg('Não foi possível copiar o link automaticamente.');
    }
  };

  return (
    <div data-testid="whatsapp-extension-hub" className="space-y-5">
      {/* Hero */}
      <section className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/70 bg-white dark:bg-[#111B21] p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#008069] dark:text-[#00A884]">
              <Puzzle className="w-4 h-4 shrink-0" />
              <span>Extensão Chrome, Edge, Brave e Opera · Manifest V3</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Toda a interface ativa dentro do WhatsApp Web
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#AEBAC1] leading-relaxed">
              Use Chat, Estoque &amp; Cotação Auto, Dashboard IA, CRM, Follow-up e Catálogo em uma barra lateral integrada ao{' '}
              <span className="font-mono text-xs text-slate-800 dark:text-slate-200">web.whatsapp.com</span>, com leitura automática do contato aberto e inserção de respostas em 1 clique.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              disabled={downloading}
              data-testid="extension-download-btn"
              onClick={() => void handleDownload()}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 text-sm font-semibold text-white bg-[#008069] hover:bg-[#006B58] disabled:opacity-60 rounded-xl cursor-pointer whitespace-nowrap"
            >
              {downloading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {downloading ? 'Gerando .zip...' : 'Baixar extensão (.zip)'}
            </button>

            <button
              type="button"
              data-testid="extension-toggle-mode-btn"
              onClick={() => onToggleExtensionMode(!isExtensionMode)}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 text-sm font-semibold text-slate-800 dark:text-white bg-slate-100 hover:bg-slate-200 dark:bg-[#202C33] dark:hover:bg-[#2A3942] border border-slate-200 dark:border-[#374248] rounded-xl cursor-pointer whitespace-nowrap"
            >
              <PanelRight className="w-4 h-4 text-[#008069] dark:text-[#00A884]" />
              {isExtensionMode ? 'Voltar ao painel amplo' : 'Ativar modo extensão'}
            </button>
          </div>
        </div>

        {/* Direct Side Panel URL bar */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#2A3942] flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-[#8696A0] font-medium shrink-0">
            URL do Side Panel:
          </span>
          <div className="flex-1 min-w-0 flex items-center gap-2 bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#374248] rounded-lg px-2.5 py-1.5">
            <code className="flex-1 min-w-0 truncate text-[11px] font-mono text-slate-700 dark:text-[#E9EDEF]">
              {loading ? 'Carregando endereço...' : sidePanelUrl}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-[#008069] dark:text-[#00A884] hover:bg-emerald-500/10 cursor-pointer"
            >
              {copiedUrl ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? 'Copiado' : 'Copiar'}
            </button>
            <a
              href={sidePanelUrl || '/app?mode=extension'}
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#2A3942]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 px-3 py-2 text-xs rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300"
          >
            {errorMsg}
          </div>
        )}
        {notice && (
          <div className="mt-3 px-3 py-2 text-xs rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}
      </section>

      {/* Main grid: Interactive Preview + Settings */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Live WhatsApp Web Preview */}
        <section className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-[#2A3942] bg-white dark:bg-[#111B21] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#2A3942] bg-slate-50 dark:bg-[#202C33] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex gap-1 shrink-0" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-[#8696A0] truncate">
                https://web.whatsapp.com
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen((v) => !v)}
              className="text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer shrink-0"
            >
              {previewOpen ? 'Recolher extensão' : 'Expandir extensão'}
            </button>
          </div>

          <div
            className={`min-h-[340px] flex ${
              config.dockPosition === 'left' ? 'flex-row-reverse' : 'flex-row'
            } bg-[#EFEAE2] dark:bg-[#0B141A]`}
          >
            {/* Simulated WhatsApp Web area */}
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="h-11 px-3 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200/80 dark:border-[#2A3942] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {selectedPreviewLead ? selectedPreviewLead.name : 'Larissa Gomes'}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-[#8696A0] truncate">
                    {selectedPreviewLead?.phone || '+55 11 96610-3320'} · online
                  </p>
                </div>
                {!previewOpen && (
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#008069] text-white cursor-pointer shrink-0"
                  >
                    Abrir painel
                  </button>
                )}
              </div>

              <div className="flex-1 p-3 space-y-2.5 overflow-hidden">
                {previewLeads.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {previewLeads.map((l, idx) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setPreviewLeadIdx(idx)}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer border transition-colors ${
                          idx === previewLeadIdx
                            ? 'bg-white dark:bg-[#202C33] text-[#008069] dark:text-[#00A884] border-emerald-300 dark:border-emerald-700'
                            : 'bg-white/60 dark:bg-[#182229] text-slate-600 dark:text-[#AEBAC1] border-transparent'
                        }`}
                      >
                        {l.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                )}

                <div className="max-w-[85%] rounded-lg rounded-tl-none bg-white dark:bg-[#202C33] px-3 py-2 shadow-2xs text-xs text-slate-800 dark:text-[#E9EDEF]">
                  Vocês têm esse item à pronta entrega? Pode verificar o valor e prazo?
                </div>
                <div className="ml-auto max-w-[85%] rounded-lg rounded-tr-none bg-[#D9FDD3] dark:bg-[#005C4B] px-3 py-2 shadow-2xs text-xs text-slate-900 dark:text-[#E9EDEF]">
                  Verificando no catálogo e fornecedores em tempo real pela barra lateral...
                </div>
              </div>
            </div>

            {/* Docked Extension Sidebar Preview */}
            {previewOpen && (
              <aside
                className={`w-[210px] sm:w-[240px] shrink-0 bg-white dark:bg-[#111B21] flex flex-col ${
                  config.dockPosition === 'left'
                    ? 'border-r border-slate-200 dark:border-[#2A3942]'
                    : 'border-l border-slate-200 dark:border-[#2A3942]'
                }`}
              >
                <div className="h-11 px-2.5 bg-[#008069] text-white flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Puzzle className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px] font-bold truncate">
                      {activeTenant.companyName}
                    </span>
                  </div>
                  <span className="text-[9px] font-mono bg-white/15 px-1.5 py-0.5 rounded shrink-0">
                    {config.panelWidthPx}px
                  </span>
                </div>

                <div className="p-2.5 space-y-2 text-[11px] flex-1">
                  <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 p-2">
                    <p className="text-[10px] font-semibold text-[#008069] dark:text-[#00A884] flex items-center gap-1">
                      <Zap className="w-3 h-3" />
                      {config.autoSyncActiveContact ? 'Contato sincronizado' : 'Modo manual'}
                    </p>
                    <p className="font-bold text-slate-900 dark:text-white truncate mt-0.5">
                      {selectedPreviewLead ? selectedPreviewLead.name : 'Larissa Gomes'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenSection('conversas')}
                      className="p-2 rounded-lg border border-slate-200 dark:border-[#2A3942] bg-slate-50 dark:bg-[#182229] text-left hover:border-emerald-300 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#008069] dark:text-[#00A884]" />
                      <span className="block font-semibold text-[10px] text-slate-800 dark:text-slate-100 mt-1">
                        Chat &amp; IA
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSection('conversas')}
                      className="p-2 rounded-lg border border-slate-200 dark:border-[#2A3942] bg-slate-50 dark:bg-[#182229] text-left hover:border-emerald-300 cursor-pointer"
                    >
                      <PackageSearch className="w-3.5 h-3.5 text-[#008069] dark:text-[#00A884]" />
                      <span className="block font-semibold text-[10px] text-slate-800 dark:text-slate-100 mt-1">
                        Estoque
                      </span>
                    </button>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-[#2A3942] p-2 space-y-1">
                    <p className="text-[10px] font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      Resposta pronta
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-[#8696A0] leading-snug">
                      Insere preço, similares e status da cotação direto no campo do WhatsApp Web.
                    </p>
                  </div>
                </div>
              </aside>
            )}
          </div>
        </section>

        {/* Settings Form */}
        <section className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-[#2A3942] bg-white dark:bg-[#111B21] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Configurações da extensão
            </h3>
            <span className="text-[11px] font-mono text-slate-500 dark:text-[#8696A0]">
              v{config.version}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-100 block">
                  Abrir automaticamente no WhatsApp Web
                </span>
                <span className="text-[11px] text-slate-500 dark:text-[#8696A0]">
                  Exibe a barra lateral ao entrar em web.whatsapp.com.
                </span>
              </div>
              <input
                type="checkbox"
                checked={config.autoOpenOnWhatsAppWeb}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, autoOpenOnWhatsAppWeb: e.target.checked }))
                }
                className="w-4 h-4 accent-[#008069] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <span className="font-semibold text-slate-800 dark:text-slate-100 block">
                  Sincronizar contato e última mensagem
                </span>
                <span className="text-[11px] text-slate-500 dark:text-[#8696A0]">
                  Atualiza o painel ao trocar de conversa no WhatsApp Web.
                </span>
              </div>
              <input
                type="checkbox"
                checked={config.autoSyncActiveContact}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, autoSyncActiveContact: e.target.checked }))
                }
                className="w-4 h-4 accent-[#008069] shrink-0"
              />
            </label>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-200 block">
                  Posição
                </span>
                <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-[#202C33] p-1 rounded-lg">
                  {(['right', 'left'] as ExtensionDockPosition[]).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, dockPosition: pos }))}
                      className={`py-1.5 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                        config.dockPosition === pos
                          ? 'bg-white dark:bg-[#111B21] text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500 dark:text-[#8696A0]'
                      }`}
                    >
                      {pos === 'left' ? (
                        <LayoutPanelLeft className="w-3 h-3" />
                      ) : (
                        <PanelRight className="w-3 h-3" />
                      )}
                      {pos === 'left' ? 'Esq.' : 'Dir.'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700 dark:text-slate-200 block">
                  Largura ({config.panelWidthPx}px)
                </span>
                <input
                  type="range"
                  min={340}
                  max={560}
                  step={10}
                  value={config.panelWidthPx}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, panelWidthPx: Number(e.target.value) }))
                  }
                  className="w-full accent-[#008069] mt-2"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700 dark:text-slate-200 block">
                  Aba inicial
                </span>
                <select
                  value={config.defaultSection}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      defaultSection: e.target.value as ExtensionDefaultSection,
                    }))
                  }
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-[#374248] bg-slate-50 dark:bg-[#202C33] text-slate-900 dark:text-white text-xs"
                >
                  {EXTENSION_ALLOWED_SECTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                  <Keyboard className="w-3.5 h-3.5" />
                  Atalho
                </span>
                <input
                  type="text"
                  value={config.shortcut}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, shortcut: e.target.value }))
                  }
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-[#374248] bg-slate-50 dark:bg-[#202C33] text-slate-900 dark:text-white text-xs font-mono"
                />
              </label>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            data-testid="extension-save-config-btn"
            onClick={() => void handleSave()}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[40px] px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-60 rounded-xl cursor-pointer"
          >
            {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            {saving ? 'Salvando...' : 'Salvar configurações'}
          </button>

          <p className="text-[11px] text-slate-500 dark:text-[#8696A0] flex items-start gap-1.5 leading-snug">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00A884] shrink-0 mt-0.5" />
            Comunicação isolada por origem entre o WhatsApp Web e o seu painel, sem enviar senhas para terceiros.
          </p>
        </section>
      </div>

      {/* Installation Steps */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#2A3942] bg-white dark:bg-[#111B21] p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Como instalar em 1 minuto
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {INSTALL_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-slate-100 dark:border-[#2A3942] bg-slate-50/70 dark:bg-[#182229] p-3.5 space-y-1.5"
            >
              <span className="text-[11px] font-mono font-bold text-[#008069] dark:text-[#00A884]">
                PASSO {item.step}
              </span>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">{item.title}</h4>
              <p className="text-[11px] text-slate-600 dark:text-[#AEBAC1] leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
