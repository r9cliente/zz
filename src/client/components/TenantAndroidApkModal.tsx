import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileArchive,
  FileJson,
  Loader2,
  Save,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { TenantRecord } from '../../shared/tenants';
import {
  ALLOWED_APK_SECTIONS,
  extractMonogram,
  type TenantAndroidAppMetadata,
  type TenantApkDefaultSection,
} from '../../shared/tenantApk';
import {
  downloadTenantApkKitZip,
  downloadTenantAssetLinksApi,
  fetchTenantApkMetadataApi,
  saveTenantApkConfigApi,
} from '../api';
import { safeCopyToClipboard } from '../utils/clipboard';
import { PWAInstallButton } from './PWAInstallPrompt';

interface TenantAndroidApkModalProps {
  tenant: TenantRecord;
  onClose: () => void;
}

const SECTION_LABELS: Record<TenantApkDefaultSection, string> = {
  conversas: 'Conversas (Atendimento)',
  dashboard_ia: 'Painel da IA',
  crm: 'Funil CRM',
  followup: 'Follow-up',
};

export function TenantAndroidApkModal({ tenant, onClose }: TenantAndroidApkModalProps) {
  const [meta, setMeta] = useState<TenantAndroidAppMetadata | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingLinks, setDownloadingLinks] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Editable form state
  const [appName, setAppName] = useState('');
  const [shortName, setShortName] = useState('');
  const [packageId, setPackageId] = useState('');
  const [themeColor, setThemeColor] = useState('#047857');
  const [backgroundColor, setBackgroundColor] = useState('#0f172a');
  const [versionName, setVersionName] = useState('1.0.0');
  const [versionCode, setVersionCode] = useState('1');
  const [serverUrl, setServerUrl] = useState('');
  const [defaultSection, setDefaultSection] = useState<TenantApkDefaultSection>('conversas');
  const [fingerprintsText, setFingerprintsText] = useState('');

  const hydrateForm = (next: TenantAndroidAppMetadata) => {
    setMeta(next);
    setAppName(next.config.appName);
    setShortName(next.config.shortName);
    setPackageId(next.config.packageId);
    setThemeColor(next.config.themeColor);
    setBackgroundColor(next.config.backgroundColor);
    setVersionName(next.config.versionName);
    setVersionCode(String(next.config.versionCode));
    setServerUrl(next.config.serverUrl);
    setDefaultSection(next.config.defaultSection);
    setFingerprintsText(next.config.sha256Fingerprints.join('\n'));
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFeedback(null);
    fetchTenantApkMetadataApi(tenant.id)
      .then((next) => {
        if (active) hydrateForm(next);
      })
      .catch((err) => {
        if (active) {
          setFeedback({
            kind: 'err',
            text:
              err instanceof Error
                ? err.message
                : 'Não foi possível carregar a configuração do aplicativo Android.',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tenant.id]);

  const handleCopy = async (key: string, value: string) => {
    const copied = await safeCopyToClipboard(value);
    if (copied) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } else {
      setFeedback({
        kind: 'err',
        text: 'Não foi possível copiar automaticamente. Selecione e copie o texto manualmente.',
      });
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const fingerprints = fingerprintsText
        .split(/[\n,;]+/)
        .map((line) => line.trim())
        .filter(Boolean);
      const updated = await saveTenantApkConfigApi(tenant.id, {
        appName: appName.trim(),
        shortName: shortName.trim(),
        packageId: packageId.trim(),
        themeColor: themeColor.trim(),
        backgroundColor: backgroundColor.trim(),
        versionName: versionName.trim(),
        versionCode: Number(versionCode),
        serverUrl: serverUrl.trim(),
        defaultSection,
        sha256Fingerprints: fingerprints,
      });
      hydrateForm(updated);
      setFeedback({
        kind: 'ok',
        text: 'Configuração do app Android salva! O manifesto e o kit .zip já usam estes dados.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Erro ao salvar configuração do aplicativo Android.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    setFeedback(null);
    try {
      const fallback = meta?.zipFilename ?? `${tenant.slug}-android-apk-kit.zip`;
      await downloadTenantApkKitZip(tenant.id, fallback);
      setFeedback({
        kind: 'ok',
        text: 'Kit APK Android (.zip) baixado com projeto Gradle, workflow na nuvem, ícones PNG e instruções.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível gerar o kit APK Android (.zip).',
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadAssetLinks = async () => {
    setDownloadingLinks(true);
    setFeedback(null);
    try {
      await downloadTenantAssetLinksApi(tenant.id, tenant.slug);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível baixar o assetlinks.json.',
      });
    } finally {
      setDownloadingLinks(false);
    }
  };

  const safeHex = (val: string, fallback: string) =>
    /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim() : fallback;

  const monogram = extractMonogram(tenant.companyName);
  const previewTheme = safeHex(themeColor, '#047857');
  const previewBg = safeHex(backgroundColor, '#0f172a');

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto app-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tenant-apk-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-5 space-y-5 app-modal-enter">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-12 h-12 rounded-2xl shadow-sm flex items-center justify-center shrink-0 text-white font-bold text-base tracking-tight relative border border-white/20"
              style={{
                background: `linear-gradient(135deg, ${previewTheme}, #0f172a)`,
              }}
              aria-hidden="true"
            >
              <span>{monogram}</span>
              <span className="w-3 h-3 rounded-full bg-orange-400 border-2 border-white absolute -top-0.5 -right-0.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="tenant-apk-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2"
              >
                <Smartphone className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span className="truncate">App Android dos Colaboradores (.apk)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tenant.companyName} · aplicativo personalizado por tenant para atendimento no celular
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar central do App Android"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {feedback && (
          <div
            role={feedback.kind === 'err' ? 'alert' : 'status'}
            className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium ${
              feedback.kind === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Carregando configuração Android do tenant...</span>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Live Preview + Quick Install Link */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {/* Launcher Preview */}
              <div
                className="md:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col items-center justify-center gap-3 text-center"
                style={{ backgroundColor: previewBg }}
              >
                <div
                  className="w-16 h-16 rounded-[18px] shadow-lg flex items-center justify-center text-white font-bold text-2xl tracking-tight relative border border-white/25"
                  style={{
                    background: `linear-gradient(135deg, ${previewTheme}, #0f172a)`,
                  }}
                >
                  <span>{monogram}</span>
                  <span className="w-4 h-4 rounded-full bg-orange-400 border-2 border-white absolute -top-1 -right-1" />
                </div>
                <div className="space-y-0.5 max-w-full">
                  <p className="text-xs font-semibold text-white truncate">
                    {shortName || 'App'}
                  </p>
                  <p className="text-[11px] text-slate-300 font-mono tabular-nums truncate">
                    v{versionName || '1.0.0'} · build {versionCode || '1'}
                  </p>
                </div>
              </div>

              {/* Distribution Options */}
              <div className="md:col-span-8 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Link de instalação direta para a equipe
                  </span>
                  <PWAInstallButton label="Instalar agora" />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={meta?.installUrl ?? ''}
                    aria-label="Link direto de instalação no Android"
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-200 truncate"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy('install-url', meta?.installUrl ?? '')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedKey === 'install-url' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === 'install-url' ? 'Copiado' : 'Copiar'}
                  </button>
                </div>

                <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                  <p>
                    <strong className="text-slate-800 dark:text-slate-200">No Android (imediato):</strong>{' '}
                    envie o link acima no WhatsApp da equipe. No Chrome, toque em <strong>Instalar aplicativo</strong>.
                  </p>
                  <p>
                    <strong className="text-slate-800 dark:text-slate-200">Arquivo .apk compilado:</strong>{' '}
                    este servidor web não possui Android SDK instalado para assinar o binário diretamente, então o <strong>Kit APK (.zip)</strong> já vem pronto com projeto Gradle, ícones PNG em todas as densidades e um workflow do GitHub Actions que gera o <code className="font-mono">.apk</code> na nuvem sem precisar instalar Android Studio.
                  </p>
                </div>
              </div>
            </div>

            {/* Config Form */}
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label
                    htmlFor="apk-app-name"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Nome completo do app
                  </label>
                  <input
                    id="apk-app-name"
                    type="text"
                    required
                    maxLength={48}
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="apk-short-name"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Nome no ícone (máx. 12)
                  </label>
                  <input
                    id="apk-short-name"
                    type="text"
                    required
                    maxLength={12}
                    value={shortName}
                    onChange={(e) => setShortName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="apk-default-section"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Tela inicial ao abrir
                  </label>
                  <select
                    id="apk-default-section"
                    value={defaultSection}
                    onChange={(e) => setDefaultSection(e.target.value as TenantApkDefaultSection)}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {ALLOWED_APK_SECTIONS.map((sec) => (
                      <option key={sec} value={sec}>
                        {SECTION_LABELS[sec]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="apk-package-id"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Identificador do pacote Android (applicationId)
                  </label>
                  <input
                    id="apk-package-id"
                    type="text"
                    required
                    value={packageId}
                    onChange={(e) => setPackageId(e.target.value)}
                    placeholder="br.com.zapsaas.minha_empresa"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="apk-version-name"
                      className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Versão
                    </label>
                    <input
                      id="apk-version-name"
                      type="text"
                      required
                      value={versionName}
                      onChange={(e) => setVersionName(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="apk-version-code"
                      className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Build
                    </label>
                    <input
                      id="apk-version-code"
                      type="number"
                      min={1}
                      max={999999}
                      required
                      value={versionCode}
                      onChange={(e) => setVersionCode(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="apk-theme-color"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Cor principal
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="apk-theme-color"
                      type="color"
                      value={previewTheme}
                      onChange={(e) => setThemeColor(e.target.value)}
                      className="h-9 w-11 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={themeColor}
                      onChange={(e) => setThemeColor(e.target.value)}
                      aria-label="Código hexadecimal da cor principal"
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="apk-bg-color"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Cor de fundo
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="apk-bg-color"
                      type="color"
                      value={previewBg}
                      onChange={(e) => setBackgroundColor(e.target.value)}
                      className="h-9 w-11 rounded border border-slate-300 dark:border-slate-700 bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={backgroundColor}
                      onChange={(e) => setBackgroundColor(e.target.value)}
                      aria-label="Código hexadecimal da cor de fundo"
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="apk-server-url"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    URL pública do painel (HTTPS)
                  </label>
                  <input
                    id="apk-server-url"
                    type="url"
                    required
                    value={serverUrl}
                    onChange={(e) => setServerUrl(e.target.value)}
                    placeholder="https://app.suaempresa.com.br"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label
                    htmlFor="apk-sha256"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Impressões digitais SHA-256 da chave de assinatura (opcional, para TWA tela cheia)
                  </label>
                  <textarea
                    id="apk-sha256"
                    rows={2}
                    value={fingerprintsText}
                    onChange={(e) => setFingerprintsText(e.target.value)}
                    placeholder="Ex.: AB:CD:EF:... (uma por linha, usada em /.well-known/assetlinks.json)"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 resize-y"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  Sem chaves de licença, senhas ou credenciais embutidas no pacote.
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Salvando...' : 'Salvar identidade do app'}
                </button>
              </div>
            </form>

            {/* Download Actions */}
            <div className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {meta?.manifestUrl && (
                  <a
                    href={meta.manifestUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Manifesto PWA
                  </a>
                )}
                <button
                  type="button"
                  disabled={downloadingLinks}
                  onClick={() => void handleDownloadAssetLinks()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  {downloadingLinks ? 'Baixando...' : 'assetlinks.json'}
                </button>
              </div>

              <button
                type="button"
                data-testid="apk-download-kit-btn"
                disabled={downloadingZip}
                onClick={() => void handleDownloadZip()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {downloadingZip ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileArchive className="w-3.5 h-3.5" />
                )}
                {downloadingZip ? 'Empacotando kit APK...' : 'Baixar Kit APK Android (.zip)'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
