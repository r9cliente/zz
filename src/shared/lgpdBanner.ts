import type { CookieConsentStatus } from './siteAnalytics.js';

export type LgpdBannerLayout = 'bar' | 'floating_center' | 'card_left' | 'card_right';
export type LgpdBannerTheme = 'light' | 'dark' | 'emerald';
export type LgpdBannerRadius = 'none' | 'md' | 'xl' | '2xl';

export interface LgpdCategoryConfig {
  enabled: boolean;
  defaultChecked: boolean;
  label: string;
  description: string;
}

export interface LgpdConsentPreferences {
  essential: true;
  analytics: boolean;
  marketing: boolean;
  personalization: boolean;
  updatedAt?: string;
}

export interface LgpdBannerConfig {
  enabled: boolean;
  layout: LgpdBannerLayout;
  theme: LgpdBannerTheme;
  accentColor: string;
  borderRadius: LgpdBannerRadius;
  showBackdropBlur: boolean;
  delaySeconds: number;
  consentExpirationDays: number;
  showReopenButton: boolean;
  reopenButtonLabel: string;
  title: string;
  description: string;
  acceptAllLabel: string;
  essentialOnlyLabel: string;
  preferencesButtonLabel: string;
  savePreferencesLabel: string;
  privacyPolicyLabel: string;
  privacyPolicyUrl: string;
  dpoContactEmail: string;
  allowGranularPreferences: boolean;
  categories: {
    essential: {
      label: string;
      description: string;
    };
    analytics: LgpdCategoryConfig;
    marketing: LgpdCategoryConfig;
    personalization: LgpdCategoryConfig;
  };
  updatedAt: string;
}

export interface LgpdBannerPreset {
  id: string;
  name: string;
  description: string;
  patch: Partial<
    Pick<
      LgpdBannerConfig,
      'layout' | 'theme' | 'accentColor' | 'borderRadius' | 'showBackdropBlur'
    >
  >;
}

export const LGPD_ACCENT_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#059669', label: 'Esmeralda' },
  { hex: '#0f172a', label: 'Grafite' },
  { hex: '#2563eb', label: 'Azul Royal' },
  { hex: '#7c3aed', label: 'Violeta' },
  { hex: '#0891b2', label: 'Ciano' },
  { hex: '#d97706', label: 'Âmbar' },
];

export const LGPD_BANNER_PRESETS: LgpdBannerPreset[] = [
  {
    id: 'barra_corporativa_clara',
    name: 'Barra Corporativa Clara',
    description: 'Faixa limpa em toda a largura do rodapé, ideal para máxima clareza jurídica.',
    patch: {
      layout: 'bar',
      theme: 'light',
      accentColor: '#059669',
      borderRadius: 'md',
      showBackdropBlur: true,
    },
  },
  {
    id: 'flutuante_conversao',
    name: 'Rodapé Flutuante Moderno',
    description: 'Barra centralizada flutuante com cantos arredondados e alto contraste.',
    patch: {
      layout: 'floating_center',
      theme: 'dark',
      accentColor: '#059669',
      borderRadius: '2xl',
      showBackdropBlur: true,
    },
  },
  {
    id: 'card_discreto_esquerdo',
    name: 'Cartão Discreto (Canto Esquerdo)',
    description: 'Cartão compacto no rodapé esquerdo que não cobre os botões principais.',
    patch: {
      layout: 'card_left',
      theme: 'light',
      accentColor: '#059669',
      borderRadius: '2xl',
      showBackdropBlur: true,
    },
  },
  {
    id: 'destaque_marca_emerald',
    name: 'Destaque Verde Marca',
    description: 'Visual em verde esmeralda profundo com foco em confiança e transparência.',
    patch: {
      layout: 'floating_center',
      theme: 'emerald',
      accentColor: '#059669',
      borderRadius: 'xl',
      showBackdropBlur: true,
    },
  },
];

export const DEFAULT_LGPD_BANNER_CONFIG: LgpdBannerConfig = {
  enabled: true,
  layout: 'bar',
  theme: 'light',
  accentColor: '#059669',
  borderRadius: 'xl',
  showBackdropBlur: true,
  delaySeconds: 0,
  consentExpirationDays: 180,
  showReopenButton: true,
  reopenButtonLabel: 'Privacidade e cookies',
  title: 'Sua privacidade e transparência (LGPD)',
  description:
    'Utilizamos cookies essenciais para o funcionamento do site e, com o seu consentimento, cookies analíticos e de personalização para melhorar sua experiência. Nenhum dado sensível ou credencial é coletado.',
  acceptAllLabel: 'Aceitar todos',
  essentialOnlyLabel: 'Apenas essenciais',
  preferencesButtonLabel: 'Personalizar',
  savePreferencesLabel: 'Salvar preferências',
  privacyPolicyLabel: 'Política de Privacidade',
  privacyPolicyUrl: '',
  dpoContactEmail: '',
  allowGranularPreferences: true,
  categories: {
    essential: {
      label: 'Estritamente necessários',
      description:
        'Garantem segurança básica, navegação e registro da sua escolha de privacidade. Sempre ativos.',
    },
    analytics: {
      enabled: true,
      defaultChecked: false,
      label: 'Desempenho e métricas',
      description:
        'Ajudam a entender quais seções são mais úteis e a melhorar velocidade e clareza das páginas (IPs mascarados).',
    },
    marketing: {
      enabled: true,
      defaultChecked: false,
      label: 'Campanhas e atribuição',
      description:
        'Permitem medir a origem de campanhas (UTM) sem coletar dados sensíveis de sessão.',
    },
    personalization: {
      enabled: true,
      defaultChecked: false,
      label: 'Personalização de experiência',
      description:
        'Lembram o segmento escolhido e preferências de interface durante suas visitas.',
    },
  },
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const VALID_LAYOUTS = new Set<LgpdBannerLayout>([
  'bar',
  'floating_center',
  'card_left',
  'card_right',
]);
const VALID_THEMES = new Set<LgpdBannerTheme>(['light', 'dark', 'emerald']);
const VALID_RADII = new Set<LgpdBannerRadius>(['none', 'md', 'xl', '2xl']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cleanText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function cleanOptionalText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isSafePrivacyPolicyUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/[\s<>"'`]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateLgpdBannerConfig(
  raw: unknown,
  base: LgpdBannerConfig = DEFAULT_LGPD_BANNER_CONFIG,
): { valid: true; config: LgpdBannerConfig } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Configuração do banner LGPD inválida.' };
  }
  const input = raw as Partial<LgpdBannerConfig>;

  const layout: LgpdBannerLayout =
    input.layout && VALID_LAYOUTS.has(input.layout) ? input.layout : base.layout;
  const theme: LgpdBannerTheme =
    input.theme && VALID_THEMES.has(input.theme) ? input.theme : base.theme;
  const borderRadius: LgpdBannerRadius =
    input.borderRadius && VALID_RADII.has(input.borderRadius)
      ? input.borderRadius
      : base.borderRadius;

  const accentColorRaw =
    typeof input.accentColor === 'string' ? input.accentColor.trim() : base.accentColor;
  if (!HEX_COLOR_RE.test(accentColorRaw)) {
    return {
      valid: false,
      error: 'Cor de destaque inválida. Use formato hexadecimal como #059669.',
    };
  }

  const delayNum =
    input.delaySeconds !== undefined ? Number(input.delaySeconds) : base.delaySeconds;
  if (!Number.isFinite(delayNum) || delayNum < 0 || delayNum > 30) {
    return {
      valid: false,
      error: 'O atraso de exibição deve estar entre 0 e 30 segundos.',
    };
  }

  const expNum =
    input.consentExpirationDays !== undefined
      ? Number(input.consentExpirationDays)
      : base.consentExpirationDays;
  if (!Number.isFinite(expNum) || expNum < 7 || expNum > 365) {
    return {
      valid: false,
      error: 'A validade do consentimento deve estar entre 7 e 365 dias.',
    };
  }

  const title = cleanText(input.title, base.title, 90);
  const description = cleanText(input.description, base.description, 420);
  if (description.length < 15) {
    return {
      valid: false,
      error: 'A mensagem principal do aviso LGPD deve ter pelo menos 15 caracteres.',
    };
  }

  const privacyPolicyUrl = cleanOptionalText(
    input.privacyPolicyUrl ?? base.privacyPolicyUrl,
    240,
  );
  if (!isSafePrivacyPolicyUrl(privacyPolicyUrl)) {
    return {
      valid: false,
      error: 'URL da Política de Privacidade inválida. Use https://... ou um caminho interno (/privacidade).',
    };
  }

  const dpoContactEmail = cleanOptionalText(input.dpoContactEmail ?? base.dpoContactEmail, 120);
  if (dpoContactEmail && !EMAIL_RE.test(dpoContactEmail)) {
    return {
      valid: false,
      error: 'E-mail do encarregado (DPO) inválido.',
    };
  }

  const incomingCats =
    input.categories && typeof input.categories === 'object' ? input.categories : undefined;

  const mergeCategory = (
    incoming: Partial<LgpdCategoryConfig> | undefined,
    fallback: LgpdCategoryConfig,
  ): LgpdCategoryConfig => ({
    enabled: typeof incoming?.enabled === 'boolean' ? incoming.enabled : fallback.enabled,
    defaultChecked:
      typeof incoming?.defaultChecked === 'boolean'
        ? incoming.defaultChecked
        : fallback.defaultChecked,
    label: cleanText(incoming?.label, fallback.label, 60),
    description: cleanText(incoming?.description, fallback.description, 220),
  });

  const config: LgpdBannerConfig = {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : base.enabled,
    layout,
    theme,
    accentColor: accentColorRaw.toLowerCase(),
    borderRadius,
    showBackdropBlur:
      typeof input.showBackdropBlur === 'boolean'
        ? input.showBackdropBlur
        : base.showBackdropBlur,
    delaySeconds: Math.round(delayNum),
    consentExpirationDays: Math.round(expNum),
    showReopenButton:
      typeof input.showReopenButton === 'boolean'
        ? input.showReopenButton
        : base.showReopenButton,
    reopenButtonLabel: cleanText(input.reopenButtonLabel, base.reopenButtonLabel, 40),
    title,
    description,
    acceptAllLabel: cleanText(input.acceptAllLabel, base.acceptAllLabel, 40),
    essentialOnlyLabel: cleanText(input.essentialOnlyLabel, base.essentialOnlyLabel, 40),
    preferencesButtonLabel: cleanText(
      input.preferencesButtonLabel,
      base.preferencesButtonLabel,
      40,
    ),
    savePreferencesLabel: cleanText(input.savePreferencesLabel, base.savePreferencesLabel, 40),
    privacyPolicyLabel: cleanText(input.privacyPolicyLabel, base.privacyPolicyLabel, 50),
    privacyPolicyUrl,
    dpoContactEmail,
    allowGranularPreferences:
      typeof input.allowGranularPreferences === 'boolean'
        ? input.allowGranularPreferences
        : base.allowGranularPreferences,
    categories: {
      essential: {
        label: cleanText(
          incomingCats?.essential?.label,
          base.categories.essential.label,
          60,
        ),
        description: cleanText(
          incomingCats?.essential?.description,
          base.categories.essential.description,
          220,
        ),
      },
      analytics: mergeCategory(incomingCats?.analytics, base.categories.analytics),
      marketing: mergeCategory(incomingCats?.marketing, base.categories.marketing),
      personalization: mergeCategory(
        incomingCats?.personalization,
        base.categories.personalization,
      ),
    },
    updatedAt: new Date().toISOString(),
  };

  return { valid: true, config };
}

export function resolveConsentStatusFromPreferences(
  prefs: LgpdConsentPreferences,
): CookieConsentStatus {
  if (prefs.analytics || prefs.marketing || prefs.personalization) {
    return 'aceito';
  }
  return 'essenciais';
}

export function buildDefaultConsentPreferences(
  config: LgpdBannerConfig = DEFAULT_LGPD_BANNER_CONFIG,
): LgpdConsentPreferences {
  return {
    essential: true,
    analytics: config.categories.analytics.enabled && config.categories.analytics.defaultChecked,
    marketing: config.categories.marketing.enabled && config.categories.marketing.defaultChecked,
    personalization:
      config.categories.personalization.enabled && config.categories.personalization.defaultChecked,
  };
}
