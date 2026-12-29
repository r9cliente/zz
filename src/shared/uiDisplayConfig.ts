export type UiNavGroupKey = 'root' | 'agentes' | 'conectar' | 'operacao' | 'gestao';

export type UiEffectPresetId =
  | 'emerald_spring'
  | 'minimal_flat'
  | 'neon_glow'
  | 'soft_pill'
  | 'outline_focus';

export type UiActiveBgStyle = 'solid_soft' | 'gradient' | 'outline' | 'none';
export type UiActiveIndicatorStyle = 'left_bar' | 'right_bar' | 'bottom_bar' | 'dot' | 'none';
export type UiHoverEffectStyle = 'gradient_lift' | 'soft_fill' | 'border_glow' | 'underline' | 'none';
export type UiIconMotionStyle = 'scale' | 'bounce' | 'nudge' | 'none';
export type UiTransitionSpeed = 'off' | 'snappy' | 'normal' | 'smooth';
export type UiShadowIntensity = 'none' | 'subtle' | 'medium' | 'strong';
export type UiSidebarPosition = 'left' | 'right';
export type UiSidebarWidth = 'compact' | 'normal' | 'wide';
export type UiButtonAlign = 'left' | 'center' | 'right';
export type UiElementSide = 'left' | 'right';
export type UiBadgePosition = 'right' | 'inline';
export type UiMenuDensity = 'compact' | 'normal' | 'comfortable';
export type UiButtonRadius = 'sharp' | 'rounded' | 'pill';

export interface UiDisplayConfig {
  effectPreset: UiEffectPresetId;
  activeBgStyle: UiActiveBgStyle;
  activeIndicatorStyle: UiActiveIndicatorStyle;
  hoverEffect: UiHoverEffectStyle;
  iconMotion: UiIconMotionStyle;
  transitionSpeed: UiTransitionSpeed;
  shadowIntensity: UiShadowIntensity;
  showBadges: boolean;
  showActiveIndicator: boolean;
  reduceMotion: boolean;
  sidebarPosition: UiSidebarPosition;
  sidebarWidth: UiSidebarWidth;
  sidebarDefaultCollapsed: boolean;
  buttonContentAlign: UiButtonAlign;
  iconPosition: UiElementSide;
  badgePosition: UiBadgePosition;
  menuDensity: UiMenuDensity;
  buttonRadius: UiButtonRadius;
  navGroupOrder: UiNavGroupKey[];
  itemOrderByGroup: Partial<Record<UiNavGroupKey, string[]>>;
  hiddenNavItems: string[];
  updatedAt: string;
  updatedBy: string;
}

export interface UiNavGroupMeta {
  key: UiNavGroupKey;
  label: string;
  title: string | null;
}

export interface UiNavItemCatalogEntry {
  key: string;
  label: string;
  group: UiNavGroupKey;
  protected?: boolean;
}

export const ALL_UI_NAV_GROUPS: UiNavGroupKey[] = [
  'root',
  'agentes',
  'conectar',
  'operacao',
  'gestao',
];

export const UI_NAV_GROUPS_META: Record<UiNavGroupKey, UiNavGroupMeta> = {
  root: { key: 'root', label: 'Principal (Dashboard)', title: null },
  agentes: { key: 'agentes', label: 'Agentes & Automação', title: 'AGENTES' },
  conectar: { key: 'conectar', label: 'Conectar & APIs', title: 'CONECTAR' },
  operacao: { key: 'operacao', label: 'Operação & Vendas', title: 'OPERAÇÃO' },
  gestao: { key: 'gestao', label: 'Gestão & Apps', title: 'GESTÃO' },
};

export const UI_NAV_ITEMS_CATALOG: UiNavItemCatalogEntry[] = [
  { key: 'dashboard_ia', label: 'Dashboard', group: 'root', protected: true },
  { key: 'adestrar_mascote', label: 'Adestrar Mascote', group: 'agentes' },
  { key: 'editor_agente', label: 'Agentes & Estúdio', group: 'agentes' },
  { key: 'followup', label: 'Follow-up', group: 'agentes' },
  { key: 'campanhas', label: 'Campanhas', group: 'agentes' },
  { key: 'modelos', label: 'Modelos WhatsApp', group: 'agentes' },
  { key: 'integracoes', label: 'Integrações & MCP', group: 'conectar' },
  { key: 'webhooks', label: 'Webhooks', group: 'conectar' },
  { key: 'chaves', label: 'Chaves de API', group: 'conectar' },
  { key: 'dev_portal', label: 'Dev & Docs', group: 'conectar' },
  { key: 'marketplace', label: 'Marketplace', group: 'conectar' },
  { key: 'configuracoes', label: 'WhatsApp e IA', group: 'conectar', protected: true },
  { key: 'extensao_web', label: 'Extensão WhatsApp', group: 'conectar' },
  { key: 'conversas', label: 'Chat', group: 'operacao' },
  { key: 'crm', label: 'Kanban / CRM', group: 'operacao' },
  { key: 'catalogo', label: 'Catálogo Business', group: 'operacao' },
  { key: 'delivery', label: 'Delivery & Rotas', group: 'operacao' },
  { key: 'simulador', label: 'Propostas e Cards', group: 'operacao' },
  { key: 'faturas', label: 'Faturas e PIX', group: 'operacao' },
  { key: 'nichos', label: 'Ambientes (Nichos)', group: 'gestao' },
  { key: 'apps_android', label: 'Apps Android (.apk)', group: 'gestao' },
];

const PROTECTED_NAV_KEYS = new Set(
  UI_NAV_ITEMS_CATALOG.filter((item) => item.protected).map((item) => item.key),
);

const VALID_NAV_ITEM_KEYS = new Set(UI_NAV_ITEMS_CATALOG.map((item) => item.key));

export const DEFAULT_UI_DISPLAY_CONFIG: UiDisplayConfig = {
  effectPreset: 'emerald_spring',
  activeBgStyle: 'solid_soft',
  activeIndicatorStyle: 'left_bar',
  hoverEffect: 'gradient_lift',
  iconMotion: 'scale',
  transitionSpeed: 'normal',
  shadowIntensity: 'subtle',
  showBadges: true,
  showActiveIndicator: true,
  reduceMotion: false,
  sidebarPosition: 'left',
  sidebarWidth: 'normal',
  sidebarDefaultCollapsed: false,
  buttonContentAlign: 'left',
  iconPosition: 'left',
  badgePosition: 'right',
  menuDensity: 'normal',
  buttonRadius: 'rounded',
  navGroupOrder: [...ALL_UI_NAV_GROUPS],
  itemOrderByGroup: {},
  hiddenNavItems: [],
  updatedAt: '',
  updatedBy: 'system',
};

export interface UiEffectPresetSpec {
  id: UiEffectPresetId;
  label: string;
  description: string;
  patch: Partial<UiDisplayConfig>;
}

export const UI_EFFECT_PRESETS: UiEffectPresetSpec[] = [
  {
    id: 'emerald_spring',
    label: 'Esmeralda Fluido',
    description: 'Fundo suave animado, barra lateral esquerda e elevação leve no hover.',
    patch: {
      effectPreset: 'emerald_spring',
      activeBgStyle: 'solid_soft',
      activeIndicatorStyle: 'left_bar',
      hoverEffect: 'gradient_lift',
      iconMotion: 'scale',
      transitionSpeed: 'normal',
      shadowIntensity: 'subtle',
      buttonRadius: 'rounded',
      reduceMotion: false,
      showActiveIndicator: true,
    },
  },
  {
    id: 'minimal_flat',
    label: 'Minimalista Plano',
    description: 'Visual limpo sem sombras, transições rápidas e destaque sutil.',
    patch: {
      effectPreset: 'minimal_flat',
      activeBgStyle: 'solid_soft',
      activeIndicatorStyle: 'none',
      hoverEffect: 'soft_fill',
      iconMotion: 'none',
      transitionSpeed: 'snappy',
      shadowIntensity: 'none',
      buttonRadius: 'sharp',
      reduceMotion: false,
      showActiveIndicator: false,
    },
  },
  {
    id: 'neon_glow',
    label: 'Destaque Luminoso',
    description: 'Gradiente vibrante no botão ativo, contorno suave e sombras marcantes.',
    patch: {
      effectPreset: 'neon_glow',
      activeBgStyle: 'gradient',
      activeIndicatorStyle: 'left_bar',
      hoverEffect: 'border_glow',
      iconMotion: 'bounce',
      transitionSpeed: 'smooth',
      shadowIntensity: 'strong',
      buttonRadius: 'rounded',
      reduceMotion: false,
      showActiveIndicator: true,
    },
  },
  {
    id: 'soft_pill',
    label: 'Pílula Suave',
    description: 'Botões arredondados em pílula, indicador por ponto e hover acolhedor.',
    patch: {
      effectPreset: 'soft_pill',
      activeBgStyle: 'solid_soft',
      activeIndicatorStyle: 'dot',
      hoverEffect: 'soft_fill',
      iconMotion: 'nudge',
      transitionSpeed: 'smooth',
      shadowIntensity: 'subtle',
      buttonRadius: 'pill',
      reduceMotion: false,
      showActiveIndicator: true,
    },
  },
  {
    id: 'outline_focus',
    label: 'Contorno Foco',
    description: 'Fundo transparente com borda nítida e barra inferior no item ativo.',
    patch: {
      effectPreset: 'outline_focus',
      activeBgStyle: 'outline',
      activeIndicatorStyle: 'bottom_bar',
      hoverEffect: 'underline',
      iconMotion: 'scale',
      transitionSpeed: 'snappy',
      shadowIntensity: 'none',
      buttonRadius: 'sharp',
      reduceMotion: false,
      showActiveIndicator: true,
    },
  },
];

const VALID_PRESETS = new Set<UiEffectPresetId>(UI_EFFECT_PRESETS.map((p) => p.id));
const VALID_ACTIVE_BG = new Set<UiActiveBgStyle>(['solid_soft', 'gradient', 'outline', 'none']);
const VALID_INDICATOR = new Set<UiActiveIndicatorStyle>(['left_bar', 'right_bar', 'bottom_bar', 'dot', 'none']);
const VALID_HOVER = new Set<UiHoverEffectStyle>(['gradient_lift', 'soft_fill', 'border_glow', 'underline', 'none']);
const VALID_ICON_MOTION = new Set<UiIconMotionStyle>(['scale', 'bounce', 'nudge', 'none']);
const VALID_SPEED = new Set<UiTransitionSpeed>(['off', 'snappy', 'normal', 'smooth']);
const VALID_SHADOW = new Set<UiShadowIntensity>(['none', 'subtle', 'medium', 'strong']);
const VALID_SIDE = new Set<UiElementSide>(['left', 'right']);
const VALID_WIDTH = new Set<UiSidebarWidth>(['compact', 'normal', 'wide']);
const VALID_ALIGN = new Set<UiButtonAlign>(['left', 'center', 'right']);
const VALID_BADGE_POS = new Set<UiBadgePosition>(['right', 'inline']);
const VALID_DENSITY = new Set<UiMenuDensity>(['compact', 'normal', 'comfortable']);
const VALID_RADIUS = new Set<UiButtonRadius>(['sharp', 'rounded', 'pill']);

export function resolveEffectiveNavGroupOrder(rawOrder?: readonly string[]): UiNavGroupKey[] {
  const result: UiNavGroupKey[] = [];
  const seen = new Set<UiNavGroupKey>();
  if (Array.isArray(rawOrder)) {
    for (const key of rawOrder) {
      if (ALL_UI_NAV_GROUPS.includes(key as UiNavGroupKey) && !seen.has(key as UiNavGroupKey)) {
        seen.add(key as UiNavGroupKey);
        result.push(key as UiNavGroupKey);
      }
    }
  }
  for (const key of ALL_UI_NAV_GROUPS) {
    if (!seen.has(key)) {
      result.push(key);
    }
  }
  return result;
}

export function resolveEffectiveItemOrder(
  groupKey: UiNavGroupKey,
  defaultKeys: readonly string[],
  config?: Partial<UiDisplayConfig> | null,
): string[] {
  const custom = config?.itemOrderByGroup?.[groupKey];
  if (!Array.isArray(custom) || custom.length === 0) {
    return [...defaultKeys];
  }
  const allowed = new Set(defaultKeys);
  const result: string[] = [];
  const seen = new Set<string>();
  for (const k of custom) {
    if (allowed.has(k) && !seen.has(k)) {
      seen.add(k);
      result.push(k);
    }
  }
  for (const k of defaultKeys) {
    if (!seen.has(k)) {
      result.push(k);
    }
  }
  return result;
}

export function sanitizeUiDisplayConfig(
  raw: unknown,
  fallbackUpdatedBy = 'superadmin',
): UiDisplayConfig {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pickEnum = <T extends string>(val: unknown, valid: Set<T>, fallback: T): T =>
    typeof val === 'string' && valid.has(val as T) ? (val as T) : fallback;

  const rawItemOrder =
    src.itemOrderByGroup && typeof src.itemOrderByGroup === 'object'
      ? (src.itemOrderByGroup as Record<string, unknown>)
      : {};
  const itemOrderByGroup: Partial<Record<UiNavGroupKey, string[]>> = {};
  for (const groupKey of ALL_UI_NAV_GROUPS) {
    const groupItems = UI_NAV_ITEMS_CATALOG.filter((item) => item.group === groupKey).map((i) => i.key);
    const list = rawItemOrder[groupKey];
    if (Array.isArray(list)) {
      const cleaned = resolveEffectiveItemOrder(groupKey, groupItems, {
        itemOrderByGroup: {
          [groupKey]: list.filter((x): x is string => typeof x === 'string'),
        },
      });
      itemOrderByGroup[groupKey] = cleaned;
    }
  }

  const hiddenNavItems = Array.isArray(src.hiddenNavItems)
    ? Array.from(
        new Set(
          src.hiddenNavItems.filter(
            (k): k is string =>
              typeof k === 'string' && VALID_NAV_ITEM_KEYS.has(k) && !PROTECTED_NAV_KEYS.has(k),
          ),
        ),
      )
    : [];

  return {
    effectPreset: pickEnum(src.effectPreset, VALID_PRESETS, DEFAULT_UI_DISPLAY_CONFIG.effectPreset),
    activeBgStyle: pickEnum(src.activeBgStyle, VALID_ACTIVE_BG, DEFAULT_UI_DISPLAY_CONFIG.activeBgStyle),
    activeIndicatorStyle: pickEnum(
      src.activeIndicatorStyle,
      VALID_INDICATOR,
      DEFAULT_UI_DISPLAY_CONFIG.activeIndicatorStyle,
    ),
    hoverEffect: pickEnum(src.hoverEffect, VALID_HOVER, DEFAULT_UI_DISPLAY_CONFIG.hoverEffect),
    iconMotion: pickEnum(src.iconMotion, VALID_ICON_MOTION, DEFAULT_UI_DISPLAY_CONFIG.iconMotion),
    transitionSpeed: pickEnum(src.transitionSpeed, VALID_SPEED, DEFAULT_UI_DISPLAY_CONFIG.transitionSpeed),
    shadowIntensity: pickEnum(src.shadowIntensity, VALID_SHADOW, DEFAULT_UI_DISPLAY_CONFIG.shadowIntensity),
    showBadges: typeof src.showBadges === 'boolean' ? src.showBadges : DEFAULT_UI_DISPLAY_CONFIG.showBadges,
    showActiveIndicator:
      typeof src.showActiveIndicator === 'boolean'
        ? src.showActiveIndicator
        : DEFAULT_UI_DISPLAY_CONFIG.showActiveIndicator,
    reduceMotion: typeof src.reduceMotion === 'boolean' ? src.reduceMotion : DEFAULT_UI_DISPLAY_CONFIG.reduceMotion,
    sidebarPosition: pickEnum(src.sidebarPosition, VALID_SIDE, DEFAULT_UI_DISPLAY_CONFIG.sidebarPosition),
    sidebarWidth: pickEnum(src.sidebarWidth, VALID_WIDTH, DEFAULT_UI_DISPLAY_CONFIG.sidebarWidth),
    sidebarDefaultCollapsed:
      typeof src.sidebarDefaultCollapsed === 'boolean'
        ? src.sidebarDefaultCollapsed
        : DEFAULT_UI_DISPLAY_CONFIG.sidebarDefaultCollapsed,
    buttonContentAlign: pickEnum(
      src.buttonContentAlign,
      VALID_ALIGN,
      DEFAULT_UI_DISPLAY_CONFIG.buttonContentAlign,
    ),
    iconPosition: pickEnum(src.iconPosition, VALID_SIDE, DEFAULT_UI_DISPLAY_CONFIG.iconPosition),
    badgePosition: pickEnum(src.badgePosition, VALID_BADGE_POS, DEFAULT_UI_DISPLAY_CONFIG.badgePosition),
    menuDensity: pickEnum(src.menuDensity, VALID_DENSITY, DEFAULT_UI_DISPLAY_CONFIG.menuDensity),
    buttonRadius: pickEnum(src.buttonRadius, VALID_RADIUS, DEFAULT_UI_DISPLAY_CONFIG.buttonRadius),
    navGroupOrder: resolveEffectiveNavGroupOrder(
      Array.isArray(src.navGroupOrder)
        ? src.navGroupOrder.filter((x): x is string => typeof x === 'string')
        : undefined,
    ),
    itemOrderByGroup,
    hiddenNavItems,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt.slice(0, 64) : '',
    updatedBy:
      typeof src.updatedBy === 'string' && src.updatedBy.trim()
        ? src.updatedBy.trim().slice(0, 120)
        : fallbackUpdatedBy,
  };
}

export function applyUiDisplayPreset(
  current: UiDisplayConfig,
  presetId: UiEffectPresetId,
): UiDisplayConfig {
  const preset = UI_EFFECT_PRESETS.find((p) => p.id === presetId);
  if (!preset) return current;
  return sanitizeUiDisplayConfig({ ...current, ...preset.patch }, current.updatedBy);
}

export function getSidebarMotionTransition(
  config: UiDisplayConfig,
  osPrefersReducedMotion = false,
): { duration?: number; type?: 'spring'; stiffness?: number; damping?: number; mass?: number } {
  if (osPrefersReducedMotion || config.reduceMotion || config.transitionSpeed === 'off') {
    return { duration: 0 };
  }
  if (config.transitionSpeed === 'snappy') {
    return { type: 'spring', stiffness: 460, damping: 34, mass: 0.65 };
  }
  if (config.transitionSpeed === 'smooth') {
    return { type: 'spring', stiffness: 190, damping: 24, mass: 0.95 };
  }
  return { type: 'spring', stiffness: 280, damping: 28, mass: 0.8 };
}

export function getSectionDurationScale(config: UiDisplayConfig): number {
  if (config.reduceMotion || config.transitionSpeed === 'off') return 0;
  if (config.transitionSpeed === 'snappy') return 0.6;
  if (config.transitionSpeed === 'smooth') return 1.35;
  return 1;
}

export function getButtonRadiusClass(radius: UiButtonRadius): string {
  if (radius === 'sharp') return 'rounded-lg';
  if (radius === 'pill') return 'rounded-full';
  return 'rounded-xl';
}

export function getSidebarWidthClass(width: UiSidebarWidth, collapsed: boolean): string {
  if (collapsed) return 'w-[76px]';
  if (width === 'compact') return 'w-56';
  if (width === 'wide') return 'w-72';
  return 'w-64';
}

export function getButtonDensityClass(density: UiMenuDensity, collapsed: boolean): string {
  if (collapsed) return 'w-11 h-10 mx-auto justify-center px-0';
  if (density === 'compact') return 'w-full px-2.5 py-1.5 text-[12.5px]';
  if (density === 'comfortable') return 'w-full px-3.5 py-2.5 text-[13.5px]';
  return 'w-full px-3 py-2 text-[13px]';
}

export function getButtonAlignClass(align: UiButtonAlign, collapsed: boolean): string {
  if (collapsed) return 'justify-center';
  if (align === 'center') return 'justify-center';
  if (align === 'right') return 'justify-end';
  return 'justify-between';
}

export function getActiveBgClasses(config: UiDisplayConfig): string {
  const radius = getButtonRadiusClass(config.buttonRadius);
  if (config.activeBgStyle === 'none') return '';
  if (config.activeBgStyle === 'gradient') {
    return `absolute inset-0 ${radius} bg-gradient-to-r from-emerald-500/20 via-teal-400/15 to-emerald-400/10 dark:from-emerald-500/30 dark:via-teal-500/20 dark:to-emerald-400/10`;
  }
  if (config.activeBgStyle === 'outline') {
    return `absolute inset-0 ${radius} bg-transparent ring-1 ring-inset ring-emerald-500/70 dark:ring-emerald-400/70`;
  }
  return `absolute inset-0 ${radius} bg-emerald-50/95 dark:bg-emerald-500/15`;
}

export function getActiveIndicatorClasses(config: UiDisplayConfig): string {
  if (!config.showActiveIndicator || config.activeIndicatorStyle === 'none') return '';
  if (config.activeIndicatorStyle === 'right_bar') {
    return 'absolute right-0 top-1.5 bottom-1.5 w-[3px] rounded-l-full bg-[#00bc7d] z-10';
  }
  if (config.activeIndicatorStyle === 'bottom_bar') {
    return 'absolute left-3 right-3 bottom-0 h-[2.5px] rounded-t-full bg-[#00bc7d] z-10';
  }
  if (config.activeIndicatorStyle === 'dot') {
    return 'absolute left-1.5 top-1/2 -translate-y-1/2 h-2 w-2 rounded-full bg-[#00bc7d] z-10';
  }
  return 'absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#00bc7d] z-10';
}

export function getActiveShadowClass(intensity: UiShadowIntensity): string {
  if (intensity === 'none') return '';
  if (intensity === 'medium') return 'shadow-[0_4px_14px_-4px_rgba(0,153,102,0.34)]';
  if (intensity === 'strong') return 'shadow-[0_8px_22px_-4px_rgba(0,188,125,0.45)]';
  return 'shadow-[0_2px_8px_-3px_rgba(0,153,102,0.24)]';
}

export function getHoverButtonClasses(config: UiDisplayConfig): string {
  if (config.hoverEffect === 'none') return '';
  if (config.hoverEffect === 'soft_fill') {
    return 'hover:bg-slate-100/90 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white';
  }
  if (config.hoverEffect === 'border_glow') {
    return 'hover:bg-emerald-50/70 dark:hover:bg-emerald-500/12 hover:text-emerald-900 dark:hover:text-emerald-200 hover:border-emerald-300/90 dark:hover:border-emerald-400/50 hover:shadow-[0_0_0_1px_rgba(0,188,125,0.22),0_6px_16px_-6px_rgba(0,188,125,0.35)]';
  }
  if (config.hoverEffect === 'underline') {
    return 'hover:text-emerald-800 dark:hover:text-emerald-300 hover:border-b-emerald-500/70';
  }
  return 'hover:bg-gradient-to-r hover:from-emerald-50/95 hover:to-teal-50/55 dark:hover:from-emerald-500/15 dark:hover:to-teal-500/10 hover:text-emerald-900 dark:hover:text-emerald-200 hover:border-emerald-200/80 dark:hover:border-emerald-500/30 hover:shadow-[0_8px_18px_-8px_rgba(15,23,42,0.18),0_2px_8px_-2px_rgba(0,188,125,0.2)]';
}

export function getIconMotionClass(iconMotion: UiIconMotionStyle, reduceMotion: boolean): string {
  if (reduceMotion || iconMotion === 'none') return '';
  if (iconMotion === 'bounce') return 'transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110';
  if (iconMotion === 'nudge') return 'transition-transform duration-200 group-hover:translate-x-0.5';
  return 'transition-transform duration-200 group-hover:scale-110';
}

export function moveArrayItem<T>(list: readonly T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
    return [...list];
  }
  const copy = [...list];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}
