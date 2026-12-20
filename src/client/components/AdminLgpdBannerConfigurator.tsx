import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  FileText,
  Layers,
  Loader2,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_LGPD_BANNER_CONFIG,
  LGPD_ACCENT_SWATCHES,
  LGPD_BANNER_PRESETS,
  type LgpdBannerConfig,
  type LgpdBannerLayout,
  type LgpdBannerRadius,
  type LgpdBannerTheme,
} from '../../shared/lgpdBanner';
import { CookieConsentBanner } from './CookieConsentBanner';

interface AdminLgpdBannerConfiguratorProps {
  config: LgpdBannerConfig;
  onSave: (next: LgpdBannerConfig) => Promise<void>;
  onReset: () => Promise<void>;
}

type ConfigSectionKey = 'visual' | 'copy' | 'categories' | 'behavior';

const LAYOUT_OPTIONS: Array<{
  id: LgpdBannerLayout;
  label: string;
  hint: string;
}> = [
  { id: 'bar', label: 'Barra no rodapé', hint: 'Largura total ancorada embaixo' },
  { id: 'floating_center', label: 'Flutuante central', hint: 'Faixa central com margem' },
  { id: 'card_left', label: 'Cartão esquerdo', hint: 'Compacto no canto inferior' },
  { id: 'card_right', label: 'Cartão direito', hint: 'Compacto no canto direito' },
];

const THEME_OPTIONS: Array<{
  id: LgpdBannerTheme;
  label: string;
  swatchClass: string;
}> = [
  { id: 'light', label: 'Claro', swatchClass: 'bg-white border-slate-300' },
  { id: 'dark', label: 'Escuro', swatchClass: 'bg-slate-900 border-slate-700' },
  { id: 'emerald', label: 'Verde Marca', swatchClass: 'bg-emerald-950 border-emerald-700' },
];

const RADIUS_OPTIONS: Array<{ id: LgpdBannerRadius; label: string }> = [
  { id: 'none', label: 'Reto' },
  { id: 'md', label: 'Suave' },
  { id: 'xl', label: 'Arredondado' },
  { id: '2xl', label: 'Pílula' },
];

export function AdminLgpdBannerConfigurator({
  config,
  onSave,
  onReset,
}: AdminLgpdBannerConfiguratorProps) {
  const [draft, setDraft] = useState<LgpdBannerConfig>(config);
  const [activeSection, setActiveSection] = useState<ConfigSectionKey>('visual');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewPrefsOpen, setPreviewPrefsOpen] = useState(false);
  const [previewActionNote, setPreviewActionNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(config);

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await onSave(draft);
      setFeedback({
        type: 'ok',
        text: 'Configurações do banner LGPD publicadas no rodapé do site.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar configurações do banner LGPD.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setFeedback(null);
    try {
      await onReset();
      setConfirmReset(false);
      setFeedback({
        type: 'ok',
        text: 'Banner LGPD restaurado para o padrão recomendado.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao restaurar padrão.',
      });
    } finally {
      setResetting(false);
    }
  };

  const updateCategory = (
    key: 'analytics' | 'marketing' | 'personalization',
    patch: Partial<LgpdBannerConfig['categories']['analytics']>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      categories: {
        ...prev.categories,
        [key]: {
          ...prev.categories[key],
          ...patch,
        },
      },
    }));
  };

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="h-4.5 w-4.5 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Personalização Avançada do Banner LGPD no Rodapé
              </h3>
              {hasChanges && (
                <span className="rounded-md bg-amber-100 dark:bg-amber-950/70 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                  Alterações não salvas
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Personalize posição, tema, cores, textos jurídicos, categorias granulares de cookies e
              tempo de exibição. Todas as escolhas dos visitantes são respeitadas integralmente (LGPD).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Banner ativo no site</span>
            </label>

            {confirmReset ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1.5">
                <span className="text-xs font-medium text-amber-900 dark:text-amber-200">
                  Restaurar padrão?
                </span>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => void handleReset()}
                  className="rounded bg-amber-700 hover:bg-amber-800 px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {resetting ? '...' : 'Confirmar'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-1.5 py-1 text-[11px] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
                Restaurar padrão
              </button>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {saving ? 'Publicando...' : 'Salvar e publicar'}
            </button>
          </div>
        </div>

        {/* 1-Click Presets Strip */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Modelos prontos de rodapé (1 clique)</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {LGPD_BANNER_PRESETS.map((preset) => {
              const isActive =
                draft.layout === preset.patch.layout &&
                draft.theme === preset.patch.theme &&
                draft.accentColor === preset.patch.accentColor;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      ...preset.patch,
                    }))
                  }
                  className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                    isActive
                      ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 ring-1 ring-emerald-500/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {preset.name}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
              feedback.type === 'ok'
                ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200'
            }`}
          >
            {feedback.type === 'ok' ? (
              <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </section>

      {/* Main 2-Column Studio: Left Controls, Right Live Interactive Preview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Controls */}
        <section className="xl:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3 py-2">
            {(
              [
                { id: 'visual', label: 'Visual & Posição', icon: Palette },
                { id: 'copy', label: 'Textos & Links', icon: FileText },
                { id: 'categories', label: 'Categorias LGPD', icon: SlidersHorizontal },
                { id: 'behavior', label: 'Comportamento', icon: Clock },
              ] as Array<{ id: ConfigSectionKey; label: string; icon: typeof Palette }>
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeSection === tab.id
                      ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs ring-1 ring-slate-200 dark:ring-slate-700'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-5 space-y-5">
            {activeSection === 'visual' && (
              <>
                {/* Layout */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Posição e formato no rodapé
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {LAYOUT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, layout: opt.id }))}
                        className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                          draft.layout === opt.id
                            ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/40'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="mb-2 h-9 w-full rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 relative overflow-hidden">
                          {opt.id === 'bar' && (
                            <div className="absolute inset-x-0 bottom-0 h-3 bg-emerald-600/80" />
                          )}
                          {opt.id === 'floating_center' && (
                            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 h-3 w-4/5 rounded bg-emerald-600/80" />
                          )}
                          {opt.id === 'card_left' && (
                            <div className="absolute bottom-1 left-1 h-4 w-2/5 rounded bg-emerald-600/80" />
                          )}
                          {opt.id === 'card_right' && (
                            <div className="absolute bottom-1 right-1 h-4 w-2/5 rounded bg-emerald-600/80" />
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {opt.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{opt.hint}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Theme */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Tema de fundo
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {THEME_OPTIONS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, theme: t.id }))}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                          draft.theme === t.id
                            ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span className={`h-4 w-4 rounded-full border ${t.swatchClass}`} />
                        <span>{t.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Accent Color */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Cor de destaque (botão principal e chaves ativas)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {LGPD_ACCENT_SWATCHES.map((swatch) => (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        onClick={() => setDraft((prev) => ({ ...prev, accentColor: swatch.hex }))}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer ${
                          draft.accentColor.toLowerCase() === swatch.hex
                            ? 'border-slate-900 dark:border-emerald-500 bg-slate-900 dark:bg-emerald-700 text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/40"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <span>{swatch.label}</span>
                      </button>
                    ))}

                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1">
                      <input
                        type="color"
                        aria-label="Selecionar cor personalizada"
                        value={draft.accentColor}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, accentColor: e.target.value }))
                        }
                        className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                      />
                      <input
                        type="text"
                        value={draft.accentColor}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, accentColor: e.target.value }))
                        }
                        className="w-18 bg-transparent font-mono text-[11px] text-slate-700 dark:text-slate-200 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Radius + Blur */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Arredondamento
                    </label>
                    <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1">
                      {RADIUS_OPTIONS.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setDraft((prev) => ({ ...prev, borderRadius: r.id }))}
                          className={`rounded-md py-1 text-[11px] font-semibold transition cursor-pointer ${
                            draft.borderRadius === r.id
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-end">
                    <label className="flex w-full items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <span>Efeito vidro (backdrop blur)</span>
                      <input
                        type="checkbox"
                        checked={draft.showBackdropBlur}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, showBackdropBlur: e.target.checked }))
                        }
                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600"
                      />
                    </label>
                  </div>
                </div>
              </>
            )}

            {activeSection === 'copy' && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Título do aviso
                  </label>
                  <input
                    type="text"
                    maxLength={90}
                    value={draft.title}
                    onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Mensagem explicativa (LGPD)
                    </label>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                      {draft.description.length}/420
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={420}
                    value={draft.description}
                    onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Botão aceitar todos
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={draft.acceptAllLabel}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, acceptAllLabel: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Botão apenas essenciais
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={draft.essentialOnlyLabel}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, essentialOnlyLabel: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Botão personalizar
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={draft.preferencesButtonLabel}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, preferencesButtonLabel: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Botão salvar escolhas
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={draft.savePreferencesLabel}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, savePreferencesLabel: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-slate-100 dark:border-slate-800 pt-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Texto do link da Política
                    </label>
                    <input
                      type="text"
                      maxLength={50}
                      value={draft.privacyPolicyLabel}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, privacyPolicyLabel: e.target.value }))
                      }
                      placeholder="Política de Privacidade"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      URL da Política de Privacidade (opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={draft.privacyPolicyUrl}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, privacyPolicyUrl: e.target.value }))
                      }
                      placeholder="https://seusite.com.br/privacidade ou /privacidade"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    E-mail do Encarregado de Dados / DPO (opcional)
                  </label>
                  <input
                    type="email"
                    maxLength={120}
                    value={draft.dpoContactEmail}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, dpoContactEmail: e.target.value }))
                    }
                    placeholder="privacidade@zapsaaspro.com.br"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {activeSection === 'categories' && (
              <div className="space-y-4">
                <label className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/40 p-3.5 cursor-pointer">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      Permitir escolha granular por categoria (LGPD Art. 8º)
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Exibe o botão &quot;{draft.preferencesButtonLabel}&quot; para o visitante ativar
                      ou recusar categorias individualmente.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.allowGranularPreferences}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        allowGranularPreferences: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600"
                  />
                </label>

                {/* Essential Category */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      1. Cookies Essenciais
                    </span>
                    <span className="rounded bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
                      Sempre obrigatório
                    </span>
                  </div>
                  <input
                    type="text"
                    value={draft.categories.essential.label}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        categories: {
                          ...prev.categories,
                          essential: { ...prev.categories.essential, label: e.target.value },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={draft.categories.essential.description}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        categories: {
                          ...prev.categories,
                          essential: { ...prev.categories.essential, description: e.target.value },
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                  />
                </div>

                {/* Optional Categories */}
                {(
                  [
                    { key: 'analytics', title: '2. Analíticos e Desempenho' },
                    { key: 'marketing', title: '3. Marketing e Campanhas' },
                    { key: 'personalization', title: '4. Personalização' },
                  ] as const
                ).map(({ key, title }) => {
                  const cat = draft.categories[key];
                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/30 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {title}
                        </span>
                        <div className="flex items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cat.enabled}
                              onChange={(e) => updateCategory(key, { enabled: e.target.checked })}
                              className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600"
                            />
                            <span>Exibir categoria</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!cat.enabled}
                              checked={cat.defaultChecked}
                              onChange={(e) =>
                                updateCategory(key, { defaultChecked: e.target.checked })
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 disabled:opacity-40"
                            />
                            <span>Pré-marcado</span>
                          </label>
                        </div>
                      </div>
                      <input
                        type="text"
                        disabled={!cat.enabled}
                        value={cat.label}
                        onChange={(e) => updateCategory(key, { label: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/60 disabled:text-slate-400 dark:disabled:text-slate-500"
                      />
                      <input
                        type="text"
                        disabled={!cat.enabled}
                        value={cat.description}
                        onChange={(e) => updateCategory(key, { description: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 disabled:bg-slate-50 dark:disabled:bg-slate-800/60 disabled:text-slate-400 dark:disabled:text-slate-500"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {activeSection === 'behavior' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Atraso antes de exibir o banner
                    </label>
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {draft.delaySeconds === 0 ? 'Imediato (0s)' : `${draft.delaySeconds} segundos`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    step={1}
                    value={Math.min(15, draft.delaySeconds)}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, delaySeconds: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-600"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Aguarda alguns segundos antes de aparecer no rodapé para não interromper a
                    primeira leitura da página.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Validade do consentimento salvo
                    </label>
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {draft.consentExpirationDays} dias
                    </span>
                  </div>
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={draft.consentExpirationDays}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        consentExpirationDays: Math.max(
                          7,
                          Math.min(365, Number(e.target.value) || DEFAULT_LGPD_BANNER_CONFIG.consentExpirationDays),
                        ),
                      }))
                    }
                    className="w-32 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Após esse prazo, o aviso volta a solicitar renovação do consentimento ao
                    visitante.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Botão flutuante para revisar/revogar preferências
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Após escolher, exibe um botão discreto no canto inferior esquerdo para o
                        visitante mudar de ideia a qualquer momento (direito de revogação LGPD).
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.showReopenButton}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, showReopenButton: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600"
                    />
                  </label>

                  {draft.showReopenButton && (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Texto do botão flutuante
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={draft.reopenButtonLabel}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, reopenButtonLabel: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Sticky Live Interactive Preview */}
        <section className="xl:col-span-6">
          <div className="sticky top-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Prévia Interativa no Rodapé do Site
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={previewPrefsOpen}
                    onChange={(e) => setPreviewPrefsOpen(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600"
                  />
                  <span>Expandir categorias</span>
                </label>

                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      previewViewport === 'desktop'
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Monitor className="h-3 w-3" />
                    Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      previewViewport === 'mobile'
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Smartphone className="h-3 w-3" />
                    Mobile
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-slate-100/90 dark:bg-slate-950 p-4">
              <div
                className={`mx-auto flex flex-col justify-between overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-gradient-to-b from-white to-slate-100 dark:from-slate-900 dark:to-slate-950 shadow-inner transition-all ${
                  previewViewport === 'mobile' ? 'max-w-[375px] min-h-[460px]' : 'w-full min-h-[420px]'
                }`}
              >
                {/* Simulated Page Content Above Footer */}
                <div className="p-5 space-y-3 opacity-60 select-none">
                  <div className="flex items-center justify-between">
                    <div className="h-3 w-28 rounded bg-slate-300 dark:bg-slate-700" />
                    <div className="flex gap-2">
                      <div className="h-3 w-12 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-3 w-12 rounded bg-slate-200 dark:bg-slate-800" />
                    </div>
                  </div>
                  <div className="pt-4 space-y-2">
                    <div className="h-5 w-3/4 rounded bg-slate-300 dark:bg-slate-700" />
                    <div className="h-3 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-3">
                    <div className="h-14 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
                    <div className="h-14 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
                    <div className="h-14 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800" />
                  </div>
                </div>

                {/* Live Footer Area */}
                <div className={draft.layout === 'bar' ? '' : 'p-3'}>
                  {!draft.enabled ? (
                    <div className="m-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      Banner desativado no site público. Ative a opção &quot;Banner ativo no
                      site&quot; acima para exibi-lo aos visitantes.
                    </div>
                  ) : (
                    <CookieConsentBanner
                      key={`${previewPrefsOpen}-${draft.layout}-${draft.theme}`}
                      consent="pendente"
                      previewConfig={draft}
                      embeddedPreview
                      initialPreferencesOpen={previewPrefsOpen}
                      onDecide={(status, prefs) => {
                        setPreviewActionNote(
                          `Simulação: visitante escolheu "${
                            status === 'aceito' ? 'Aceito' : 'Apenas essenciais'
                          }" (Analíticos: ${prefs?.analytics ? 'Sim' : 'Não'}, Marketing: ${
                            prefs?.marketing ? 'Sim' : 'Não'
                          }, Personalização: ${prefs?.personalization ? 'Sim' : 'Não'}).`,
                        );
                      }}
                    />
                  )}
                </div>
              </div>

              {previewActionNote && (
                <p className="mt-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-[11px] font-medium text-emerald-800 dark:text-emerald-200">
                  {previewActionNote}
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
