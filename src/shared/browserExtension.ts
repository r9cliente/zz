export type ExtensionDockPosition = 'right' | 'left';

export type ExtensionDefaultSection =
  | 'conversas'
  | 'dashboard_ia'
  | 'crm'
  | 'followup'
  | 'catalogo';

export interface BrowserExtensionConfig {
  enabled: boolean;
  autoOpenOnWhatsAppWeb: boolean;
  autoSyncActiveContact: boolean;
  dockPosition: ExtensionDockPosition;
  panelWidthPx: number;
  defaultSection: ExtensionDefaultSection;
  shortcut: string;
  version: string;
  updatedAt?: string;
}

export interface WhatsAppWebContextPayload {
  active: boolean;
  contactName: string;
  contactPhone?: string;
  lastIncomingMessage?: string;
  updatedAt: string;
}

export type ExtensionBridgeMessage =
  | {
      source: 'zapsaaspro-wpp-extension';
      type: 'wpp_ext_context';
      payload: WhatsAppWebContextPayload;
    }
  | {
      source: 'zapsaaspro-wpp-extension';
      type: 'wpp_ext_insert_text';
      payload: { text: string; autoSend?: boolean };
    }
  | {
      source: 'zapsaaspro-wpp-extension';
      type: 'wpp_ext_ready';
      payload: { version: string };
    }
  | {
      source: 'zapsaaspro-wpp-extension';
      type: 'wpp_ext_toggle_panel';
      payload: { open?: boolean };
    };

export const EXTENSION_BRIDGE_SOURCE = 'zapsaaspro-wpp-extension' as const;
export const EXTENSION_CURRENT_VERSION = '1.0.0';

export const EXTENSION_ALLOWED_SECTIONS: ReadonlyArray<{
  value: ExtensionDefaultSection;
  label: string;
}> = [
  { value: 'conversas', label: 'Chat & Estoque' },
  { value: 'dashboard_ia', label: 'Dashboard IA' },
  { value: 'crm', label: 'Kanban / CRM' },
  { value: 'followup', label: 'Follow-up' },
  { value: 'catalogo', label: 'Catálogo Business' },
];

export function createDefaultBrowserExtensionConfig(): BrowserExtensionConfig {
  return {
    enabled: true,
    autoOpenOnWhatsAppWeb: true,
    autoSyncActiveContact: true,
    dockPosition: 'right',
    panelWidthPx: 420,
    defaultSection: 'conversas',
    shortcut: 'Alt+Shift+Z',
    version: EXTENSION_CURRENT_VERSION,
  };
}

export function sanitizeExtensionSlug(raw: string): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || 'zapsaaspro';
}

export function buildExtensionDownloadFilename(slug: string): string {
  return `zapsaaspro-extensao-${sanitizeExtensionSlug(slug)}.zip`;
}

export function normalizeBaseOrigin(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return 'http://localhost:3000';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'http://localhost:3000';
    }
    return parsed.origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function buildExtensionSidePanelUrl(params: {
  baseUrl: string;
  tenantSlug?: string;
  defaultSection?: ExtensionDefaultSection;
}): string {
  const origin = normalizeBaseOrigin(params.baseUrl);
  const section = params.defaultSection ?? 'conversas';
  const qs = new URLSearchParams({
    mode: 'extension',
    section,
  });
  if (params.tenantSlug) {
    qs.set('tenant', sanitizeExtensionSlug(params.tenantSlug));
  }
  return `${origin}/app?${qs.toString()}`;
}

export function validateBrowserExtensionConfigPatch(
  raw: unknown,
  current: BrowserExtensionConfig,
): { ok: true; config: BrowserExtensionConfig } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Configuração da extensão inválida.' };
  }
  const body = raw as Record<string, unknown>;
  const dockPosition: ExtensionDockPosition =
    body.dockPosition === 'left' || body.dockPosition === 'right'
      ? body.dockPosition
      : current.dockPosition;

  const allowedSections = new Set<ExtensionDefaultSection>(
    EXTENSION_ALLOWED_SECTIONS.map((s) => s.value),
  );
  const defaultSection: ExtensionDefaultSection =
    typeof body.defaultSection === 'string' &&
    allowedSections.has(body.defaultSection as ExtensionDefaultSection)
      ? (body.defaultSection as ExtensionDefaultSection)
      : current.defaultSection;

  let panelWidthPx = current.panelWidthPx;
  if (body.panelWidthPx !== undefined) {
    const parsed = Number(body.panelWidthPx);
    if (!Number.isFinite(parsed) || parsed < 340 || parsed > 560) {
      return { ok: false, error: 'A largura do painel deve ficar entre 340px e 560px.' };
    }
    panelWidthPx = Math.round(parsed);
  }

  let shortcut = current.shortcut;
  if (typeof body.shortcut === 'string') {
    const trimmed = body.shortcut.trim().slice(0, 32);
    if (!trimmed) {
      return { ok: false, error: 'Atalho de teclado inválido.' };
    }
    shortcut = trimmed;
  }

  return {
    ok: true,
    config: {
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      autoOpenOnWhatsAppWeb:
        typeof body.autoOpenOnWhatsAppWeb === 'boolean'
          ? body.autoOpenOnWhatsAppWeb
          : current.autoOpenOnWhatsAppWeb,
      autoSyncActiveContact:
        typeof body.autoSyncActiveContact === 'boolean'
          ? body.autoSyncActiveContact
          : current.autoSyncActiveContact,
      dockPosition,
      panelWidthPx,
      defaultSection,
      shortcut,
      version: EXTENSION_CURRENT_VERSION,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function buildExtensionManifestV3(params: {
  companyName: string;
  baseUrl: string;
  config: BrowserExtensionConfig;
}): Record<string, unknown> {
  const origin = normalizeBaseOrigin(params.baseUrl);
  const cleanCompany = String(params.companyName || 'ZapSaaSPro').trim().slice(0, 36);
  const shortTitle = `${cleanCompany} — WhatsApp Web`.slice(0, 45);
  const description =
    'Painel completo de IA, CRM, Estoque em tempo real e Cotação automática integrado ao WhatsApp Web.';

  return {
    manifest_version: 3,
    name: shortTitle,
    short_name: cleanCompany.slice(0, 12),
    version: params.config.version || EXTENSION_CURRENT_VERSION,
    description,
    permissions: ['sidePanel', 'storage', 'activeTab', 'scripting'],
    host_permissions: ['https://web.whatsapp.com/*', `${origin}/*`],
    action: {
      default_title: `Abrir ${cleanCompany} no WhatsApp Web`,
      default_popup: 'popup.html',
      default_icon: {
        '16': 'icons/icon-16.png',
        '32': 'icons/icon-32.png',
        '48': 'icons/icon-48.png',
        '128': 'icons/icon-128.png',
      },
    },
    icons: {
      '16': 'icons/icon-16.png',
      '32': 'icons/icon-32.png',
      '48': 'icons/icon-48.png',
      '128': 'icons/icon-128.png',
    },
    background: {
      service_worker: 'background.js',
    },
    side_panel: {
      default_path: 'sidepanel.html',
    },
    content_scripts: [
      {
        matches: ['https://web.whatsapp.com/*'],
        js: ['content-whatsapp.js'],
        css: ['content-whatsapp.css'],
        run_at: 'document_idle',
      },
    ],
    commands: {
      'toggle-zapsaaspro-panel': {
        suggested_key: {
          default: 'Alt+Shift+Z',
        },
        description: 'Abrir ou recolher o painel lateral no WhatsApp Web',
      },
    },
    web_accessible_resources: [
      {
        resources: ['icons/*', 'sidepanel.html'],
        matches: ['https://web.whatsapp.com/*'],
      },
    ],
  };
}

export function buildInsertTextBridgeMessage(text: string, autoSend = false): ExtensionBridgeMessage {
  return {
    source: EXTENSION_BRIDGE_SOURCE,
    type: 'wpp_ext_insert_text',
    payload: {
      text: String(text || '').slice(0, 4096),
      autoSend: Boolean(autoSend),
    },
  };
}

export function parseExtensionBridgeMessage(data: unknown): ExtensionBridgeMessage | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const raw = data as Record<string, unknown>;
  if (raw.source !== EXTENSION_BRIDGE_SOURCE) return null;
  if (!raw.payload || typeof raw.payload !== 'object' || Array.isArray(raw.payload)) return null;
  const payload = raw.payload as Record<string, unknown>;

  if (raw.type === 'wpp_ext_context') {
    const contactName = typeof payload.contactName === 'string' ? payload.contactName.trim().slice(0, 120) : '';
    const contactPhone =
      typeof payload.contactPhone === 'string' ? payload.contactPhone.trim().slice(0, 40) : undefined;
    const lastIncomingMessage =
      typeof payload.lastIncomingMessage === 'string'
        ? payload.lastIncomingMessage.trim().slice(0, 800)
        : undefined;
    const updatedAt =
      typeof payload.updatedAt === 'string' && payload.updatedAt
        ? payload.updatedAt
        : new Date().toISOString();
    return {
      source: EXTENSION_BRIDGE_SOURCE,
      type: 'wpp_ext_context',
      payload: {
        active: Boolean(payload.active),
        contactName,
        contactPhone,
        lastIncomingMessage,
        updatedAt,
      },
    };
  }

  if (raw.type === 'wpp_ext_insert_text') {
    if (typeof payload.text !== 'string' || !payload.text.trim()) return null;
    return {
      source: EXTENSION_BRIDGE_SOURCE,
      type: 'wpp_ext_insert_text',
      payload: {
        text: payload.text.slice(0, 4096),
        autoSend: Boolean(payload.autoSend),
      },
    };
  }

  if (raw.type === 'wpp_ext_ready') {
    return {
      source: EXTENSION_BRIDGE_SOURCE,
      type: 'wpp_ext_ready',
      payload: {
        version: typeof payload.version === 'string' ? payload.version.slice(0, 24) : EXTENSION_CURRENT_VERSION,
      },
    };
  }

  if (raw.type === 'wpp_ext_toggle_panel') {
    return {
      source: EXTENSION_BRIDGE_SOURCE,
      type: 'wpp_ext_toggle_panel',
      payload: {
        open: typeof payload.open === 'boolean' ? payload.open : undefined,
      },
    };
  }

  return null;
}

export function matchLeadIdByWhatsAppContext<
  T extends { id: string; name: string; phone?: string },
>(leads: T[], context: WhatsAppWebContextPayload | null): string | null {
  if (!context || !context.active) return null;
  const phoneDigits = String(context.contactPhone || '').replace(/\D+/g, '');
  if (phoneDigits.length >= 8) {
    const suffix = phoneDigits.slice(-8);
    const byPhone = leads.find((lead) =>
      String(lead.phone || '').replace(/\D+/g, '').endsWith(suffix),
    );
    if (byPhone) return byPhone.id;
  }
  const normName = String(context.contactName || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (normName.length >= 2) {
    const exact = leads.find(
      (lead) =>
        lead.name
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '') === normName,
    );
    if (exact) return exact.id;
    const partial = leads.find((lead) => {
      const n = lead.name
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return n.includes(normName) || normName.includes(n);
    });
    if (partial) return partial.id;
  }
  return null;
}
