import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Cookie,
  ExternalLink,
  Lock,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { CookieConsentStatus } from '../../shared/siteAnalytics';
import {
  DEFAULT_LGPD_BANNER_CONFIG,
  buildDefaultConsentPreferences,
  resolveConsentStatusFromPreferences,
  type LgpdBannerConfig,
  type LgpdBannerRadius,
  type LgpdConsentPreferences,
} from '../../shared/lgpdBanner';
import { fetchPublicLgpdBannerApi } from '../api';
import { getSavedConsentPreferences } from '../siteTracker';
import { useTheme } from './ThemeProvider';

interface CookieConsentBannerProps {
  consent: CookieConsentStatus;
  onDecide: (
    status: CookieConsentStatus,
    prefs?: LgpdConsentPreferences,
    expirationDays?: number,
  ) => void;
  /** Optional preview config for the Super Admin live editor */
  previewConfig?: LgpdBannerConfig;
  /** Render inside a preview container rather than fixed to the window */
  embeddedPreview?: boolean;
  /** Optional controlled open state for granular preferences in preview */
  initialPreferencesOpen?: boolean;
}

const RADIUS_CLASS_MAP: Record<LgpdBannerRadius, string> = {
  none: 'rounded-none',
  md: 'rounded-lg',
  xl: 'rounded-xl',
  '2xl': 'rounded-2xl',
};

export function CookieConsentBanner({
  consent,
  onDecide,
  previewConfig,
  embeddedPreview = false,
  initialPreferencesOpen = false,
}: CookieConsentBannerProps) {
  const { isDark: isUniversalDark } = useTheme();
  const [loadedConfig, setLoadedConfig] = useState<LgpdBannerConfig>(
    previewConfig ?? DEFAULT_LGPD_BANNER_CONFIG,
  );
  const [delayReady, setDelayReady] = useState<boolean>(
    Boolean(previewConfig) || (previewConfig?.delaySeconds ?? 0) === 0,
  );
  const [reopened, setReopened] = useState(false);
  const [showPreferences, setShowPreferences] = useState(initialPreferencesOpen);
  const [prefs, setPrefs] = useState<LgpdConsentPreferences>(
    () =>
      getSavedConsentPreferences() ??
      buildDefaultConsentPreferences(previewConfig ?? DEFAULT_LGPD_BANNER_CONFIG),
  );

  const config = previewConfig ?? loadedConfig;

  useEffect(() => {
    if (previewConfig) {
      setDelayReady(true);
      return;
    }
    let active = true;
    void fetchPublicLgpdBannerApi()
      .then((res) => {
        if (!active || !res?.config) return;
        setLoadedConfig(res.config);
        const saved = getSavedConsentPreferences();
        if (!saved) {
          setPrefs(buildDefaultConsentPreferences(res.config));
        }
      })
      .catch(() => {
        // Keep default LGPD banner config if fetch fails
      });
    return () => {
      active = false;
    };
  }, [previewConfig]);

  useEffect(() => {
    if (previewConfig) return;
    if (config.delaySeconds <= 0) {
      setDelayReady(true);
      return;
    }
    setDelayReady(false);
    const timer = window.setTimeout(() => setDelayReady(true), config.delaySeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [config.delaySeconds, previewConfig]);

  useEffect(() => {
    if (previewConfig) {
      setPrefs(buildDefaultConsentPreferences(previewConfig));
    }
  }, [
    previewConfig?.categories.analytics.enabled,
    previewConfig?.categories.analytics.defaultChecked,
    previewConfig?.categories.marketing.enabled,
    previewConfig?.categories.marketing.defaultChecked,
    previewConfig?.categories.personalization.enabled,
    previewConfig?.categories.personalization.defaultChecked,
  ]);

  if (!config.enabled && !embeddedPreview) return null;

  const isBannerVisible = embeddedPreview || reopened || (consent === 'pendente' && delayReady);

  if (!isBannerVisible) {
    if (consent !== 'pendente' && config.showReopenButton && !embeddedPreview) {
      return (
        <button
          type="button"
          data-track-id="cookie-reopen-preferences"
          onClick={() => {
            setReopened(true);
            setShowPreferences(config.allowGranularPreferences);
          }}
          className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shadow-md backdrop-blur transition hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
        >
          <ShieldCheck className="h-3.5 w-3.5" style={{ color: config.accentColor }} />
          <span className="text-[0px]">{config.reopenButtonLabel}</span>
        </button>
      );
    }
    return null;
  }

  const isDark = config.theme === 'dark' || (!embeddedPreview && config.theme === 'light' && isUniversalDark);
  const isEmerald = config.theme === 'emerald';
  const isBar = config.layout === 'bar';
  const isFloatingCenter = config.layout === 'floating_center';
  const isCardRight = config.layout === 'card_right';

  const surfaceThemeClass = isDark
    ? config.showBackdropBlur
      ? 'bg-slate-950/95 backdrop-blur border-slate-800 text-slate-200'
      : 'bg-slate-950 border-slate-800 text-slate-200'
    : isEmerald
      ? config.showBackdropBlur
        ? 'bg-emerald-950/95 backdrop-blur border-emerald-800/80 text-emerald-50'
        : 'bg-emerald-950 border-emerald-800 text-emerald-50'
      : config.showBackdropBlur
        ? 'bg-white/95 backdrop-blur border-slate-200 text-slate-600'
        : 'bg-white border-slate-200 text-slate-600';

  const titleClass = isDark || isEmerald ? 'text-white' : 'text-slate-900';
  const mutedTextClass = isDark
    ? 'text-slate-400'
    : isEmerald
      ? 'text-emerald-200/80'
      : 'text-slate-500';
  const secondaryBtnClass = isDark
    ? 'border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
    : isEmerald
      ? 'border border-emerald-700 bg-emerald-900/70 text-emerald-100 hover:bg-emerald-900'
      : 'border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200';
  const subtlePanelClass = isDark
    ? 'border-slate-800 bg-slate-900/80'
    : isEmerald
      ? 'border-emerald-800/80 bg-emerald-900/50'
      : 'border-slate-200 bg-slate-50';

  const radiusClass = isBar ? 'rounded-none border-t border-x-0 border-b-0' : RADIUS_CLASS_MAP[config.borderRadius];

  const positionClass = embeddedPreview
    ? isBar
      ? 'w-full'
      : isFloatingCenter
        ? 'w-full max-w-3xl mx-auto'
        : isCardRight
          ? 'w-full max-w-[380px] ml-auto'
          : 'w-full max-w-[380px]'
    : isBar
      ? 'fixed inset-x-0 bottom-0 z-40'
      : isFloatingCenter
        ? 'fixed bottom-4 inset-x-4 z-40 max-w-4xl mx-auto'
        : isCardRight
          ? 'fixed bottom-4 right-4 z-40 w-[calc(100vw-2rem)] max-w-[385px]'
          : 'fixed bottom-4 left-4 z-40 w-[calc(100vw-2rem)] max-w-[385px]';

  const handleAcceptAll = () => {
    const nextPrefs: LgpdConsentPreferences = {
      essential: true,
      analytics: config.categories.analytics.enabled,
      marketing: config.categories.marketing.enabled,
      personalization: config.categories.personalization.enabled,
      updatedAt: new Date().toISOString(),
    };
    setPrefs(nextPrefs);
    setReopened(false);
    setShowPreferences(false);
    onDecide('aceito', nextPrefs, config.consentExpirationDays);
  };

  const handleEssentialOnly = () => {
    const nextPrefs: LgpdConsentPreferences = {
      essential: true,
      analytics: false,
      marketing: false,
      personalization: false,
      updatedAt: new Date().toISOString(),
    };
    setPrefs(nextPrefs);
    setReopened(false);
    setShowPreferences(false);
    onDecide('essenciais', nextPrefs, config.consentExpirationDays);
  };

  const handleSaveGranular = () => {
    const nextPrefs: LgpdConsentPreferences = {
      essential: true,
      analytics: config.categories.analytics.enabled && prefs.analytics,
      marketing: config.categories.marketing.enabled && prefs.marketing,
      personalization: config.categories.personalization.enabled && prefs.personalization,
      updatedAt: new Date().toISOString(),
    };
    const nextStatus = resolveConsentStatusFromPreferences(nextPrefs);
    setPrefs(nextPrefs);
    setReopened(false);
    setShowPreferences(false);
    onDecide(nextStatus, nextPrefs, config.consentExpirationDays);
  };

  const allOptionalCategories: Array<{
    key: 'analytics' | 'marketing' | 'personalization';
    cfg: LgpdBannerConfig['categories']['analytics'];
  }> = [
    { key: 'analytics', cfg: config.categories.analytics },
    { key: 'marketing', cfg: config.categories.marketing },
    { key: 'personalization', cfg: config.categories.personalization },
  ];
  const optionalCategories = allOptionalCategories.filter((item) => item.cfg.enabled);

  const isHorizontalLayout = isBar || isFloatingCenter;

  return (
    <aside
      role="region"
      aria-label="Aviso de cookies e privacidade LGPD"
      data-lgpd-layout={config.layout}
      data-lgpd-theme={config.theme}
      className={`${positionClass} border shadow-xl transition-all ${surfaceThemeClass} ${radiusClass} ${
        embeddedPreview ? '' : 'app-panel-enter'
      }`}
    >
      <div className={`${isBar ? 'mx-auto max-w-7xl px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] sm:px-6 sm:py-4' : 'p-3.5 sm:p-5'} space-y-2.5 sm:space-y-3.5 text-xs`}>
        <div
          className={`flex flex-col gap-2.5 sm:gap-3.5 ${
            isHorizontalLayout ? 'lg:flex-row lg:items-center lg:justify-between' : ''
          }`}
        >
          {/* Copy & Legal Links */}
          <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div
              className="mt-0.5 flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
              style={{ backgroundColor: config.accentColor }}
            >
              <Cookie className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5 sm:space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-xs font-bold leading-snug ${titleClass}`}>{config.title}</h3>
                {reopened && !embeddedPreview && (
                  <button
                    type="button"
                    onClick={() => setReopened(false)}
                    aria-label="Fechar painel de preferências"
                    className={`rounded p-1 ${mutedTextClass} hover:opacity-80 cursor-pointer`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <p className={`leading-snug sm:leading-relaxed text-[11px] sm:text-xs ${showPreferences ? '' : 'line-clamp-2 sm:line-clamp-none'}`}>
                {config.description}
              </p>

              {(config.privacyPolicyUrl || config.dpoContactEmail) && (
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] ${mutedTextClass}`}>
                  {config.privacyPolicyUrl && (
                    <a
                      href={config.privacyPolicyUrl}
                      target={config.privacyPolicyUrl.startsWith('http') ? '_blank' : undefined}
                      rel={
                        config.privacyPolicyUrl.startsWith('http')
                          ? 'noopener noreferrer'
                          : undefined
                      }
                      className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:opacity-85"
                      style={{ color: isDark || isEmerald ? '#6ee7b7' : config.accentColor }}
                    >
                      <span>{config.privacyPolicyLabel}</span>
                      {config.privacyPolicyUrl.startsWith('http') && (
                        <ExternalLink className="h-3 w-3" />
                      )}
                    </a>
                  )}
                  {config.dpoContactEmail && (
                    <a
                      href={`mailto:${config.dpoContactEmail}`}
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      <Mail className="h-3 w-3" />
                      <span>DPO: {config.dpoContactEmail}</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Primary Actions */}
          <div
            className={`flex flex-wrap items-center gap-2 shrink-0 ${
              isHorizontalLayout ? 'lg:justify-end' : ''
            }`}
          >
            {config.allowGranularPreferences && optionalCategories.length > 0 && (
              <button
                type="button"
                data-track-id="cookie-toggle-preferences"
                onClick={() => setShowPreferences((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 font-semibold transition-colors cursor-pointer ${secondaryBtnClass}`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{config.preferencesButtonLabel}</span>
                {showPreferences ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              data-track-id="cookie-essential-only"
              onClick={handleEssentialOnly}
              className={`rounded-lg px-3 py-2 font-semibold transition-colors cursor-pointer ${secondaryBtnClass}`}
            >
              {config.essentialOnlyLabel}
            </button>

            <button
              type="button"
              data-track-id="cookie-accept-all"
              onClick={handleAcceptAll}
              style={{ backgroundColor: config.accentColor }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 font-semibold text-white shadow-xs transition hover:brightness-110 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{config.acceptAllLabel}</span>
            </button>
          </div>
        </div>

        {/* Granular LGPD Category Preferences Panel */}
        {config.allowGranularPreferences && showPreferences && (
          <div className={`rounded-xl border p-3.5 space-y-3 ${subtlePanelClass}`}>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {/* Essential — always active */}
              <div
                className={`flex items-start justify-between gap-3 rounded-lg border p-2.5 ${
                  isDark
                    ? 'border-slate-800 bg-slate-950/60'
                    : isEmerald
                      ? 'border-emerald-800/70 bg-emerald-950/50'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div className="space-y-0.5">
                  <div className={`flex items-center gap-1.5 font-semibold ${titleClass}`}>
                    <Lock className="h-3 w-3 opacity-70" />
                    <span>{config.categories.essential.label}</span>
                  </div>
                  <p className={`text-[11px] leading-snug ${mutedTextClass}`}>
                    {config.categories.essential.description}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                  Sempre ativo
                </span>
              </div>

              {/* Optional categories */}
              {optionalCategories.map(({ key, cfg }) => {
                const checked = prefs[key];
                return (
                  <label
                    key={key}
                    className={`flex items-start justify-between gap-3 rounded-lg border p-2.5 cursor-pointer ${
                      isDark
                        ? 'border-slate-800 bg-slate-950/60'
                        : isEmerald
                          ? 'border-emerald-800/70 bg-emerald-950/50'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <span className={`block font-semibold ${titleClass}`}>{cfg.label}</span>
                      <span className={`block text-[11px] leading-snug ${mutedTextClass}`}>
                        {cfg.description}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      aria-label={cfg.label}
                      onClick={() =>
                        setPrefs((prev) => ({
                          ...prev,
                          [key]: !prev[key],
                        }))
                      }
                      style={{
                        backgroundColor: checked ? config.accentColor : undefined,
                      }}
                      className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        checked ? '' : isDark || isEmerald ? 'bg-slate-700' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                          checked ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className={`text-[11px] ${mutedTextClass}`}>
                Sua escolha fica salva por {config.consentExpirationDays} dias e pode ser alterada a
                qualquer momento.
              </span>
              <button
                type="button"
                data-track-id="cookie-save-preferences"
                onClick={handleSaveGranular}
                style={{ backgroundColor: config.accentColor }}
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:brightness-110 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{config.savePreferencesLabel}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
