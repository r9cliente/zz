import type { NicheId } from './niches';
import type { PlanId } from './tenants';

export type TenantSignupChannel =
  | 'agent_sales_page'
  | 'landing_page'
  | 'signup_page'
  | 'admin_panel';

export type TenantAuthMethod = 'google' | 'email' | 'admin';

export interface AgentCreatorProvisionMeta {
  agentName: string;
  agentRole: string;
  promptText: string;
  websiteUrl?: string;
  instagramHandle?: string;
  detectedTools?: string[];
  mascotId?: string;
  presetId?: string;
  sourceChannel?: TenantSignupChannel;
  authMethod?: TenantAuthMethod;
  ownerPhotoUrl?: string;
  googleWorkspaceAuthorized?: boolean;
  googleWorkspaceScopes?: string[];
}

export interface SuperAdminTenantNotificationProfile {
  tenantId: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  ownerPhotoUrl?: string;
  nicheId: string;
  nicheName: string;
  planId: PlanId;
  licenseKey: string;
  installSerial?: string;
  agentName?: string;
  agentRole?: string;
  agentPromptSummary?: string;
  detectedTools?: string[];
  websiteUrl?: string;
  instagramHandle?: string;
  mascotId?: string;
  authMethod: TenantAuthMethod;
  googleWorkspaceAuthorized?: boolean;
  googleWorkspaceScopes?: string[];
}

export interface SuperAdminTenantNotification {
  id: string;
  type: 'new_tenant_signup';
  title: string;
  summary: string;
  createdAt: string;
  read: boolean;
  sourceChannel: TenantSignupChannel;
  tenantProfile: SuperAdminTenantNotificationProfile;
}

export interface BuildNewTenantNotificationInput {
  tenantId: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  nicheId: string;
  nicheName: string;
  planId: PlanId;
  licenseKey: string;
  installSerial?: string;
  createdAt?: string;
  agentCreator?: AgentCreatorProvisionMeta;
}

export function truncatePromptPreview(prompt: string | undefined, maxLen = 180): string | undefined {
  if (!prompt) return undefined;
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return undefined;
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

export function buildNewTenantNotification(
  input: BuildNewTenantNotificationInput,
): SuperAdminTenantNotification {
  const createdAt = input.createdAt || new Date().toISOString();
  const channel: TenantSignupChannel = input.agentCreator?.sourceChannel ?? 'landing_page';
  const authMethod: TenantAuthMethod = input.agentCreator?.authMethod ?? 'email';
  const dedupedTools = Array.from(
    new Set(
      (input.agentCreator?.detectedTools ?? [])
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ).slice(0, 8);
  const promptPreview = truncatePromptPreview(input.agentCreator?.promptText, 180);

  const channelLabel =
    channel === 'agent_sales_page'
      ? 'Página de Vendas (Criador de Agente)'
      : channel === 'signup_page'
        ? 'Cadastro Rápido'
        : channel === 'admin_panel'
          ? 'Painel Super Admin'
          : 'Landing Page';

  const authLabel =
    authMethod === 'google'
      ? 'via Google'
      : authMethod === 'admin'
        ? 'manual'
        : 'via e-mail';

  const agentPart = input.agentCreator?.agentName
    ? ` · Agente "${input.agentCreator.agentName}"`
    : '';

  return {
    id: `notif-${input.tenantId}-${Date.now().toString(36)}`,
    type: 'new_tenant_signup',
    title: `Novo tenant: ${input.companyName}`,
    summary: `${input.ownerName} (${input.ownerEmail}) criou conta ${authLabel} pela ${channelLabel} no nicho ${input.nicheName}${agentPart}.`,
    createdAt,
    read: false,
    sourceChannel: channel,
    tenantProfile: {
      tenantId: input.tenantId,
      companyName: input.companyName,
      ownerName: input.ownerName,
      ownerEmail: input.ownerEmail,
      ownerPhone: input.ownerPhone,
      ...(input.agentCreator?.ownerPhotoUrl ? { ownerPhotoUrl: input.agentCreator.ownerPhotoUrl } : {}),
      nicheId: input.nicheId,
      nicheName: input.nicheName,
      planId: input.planId,
      licenseKey: input.licenseKey,
      ...(input.installSerial ? { installSerial: input.installSerial } : {}),
      ...(input.agentCreator?.agentName ? { agentName: input.agentCreator.agentName.trim() } : {}),
      ...(input.agentCreator?.agentRole ? { agentRole: input.agentCreator.agentRole.trim() } : {}),
      ...(promptPreview ? { agentPromptSummary: promptPreview } : {}),
      ...(dedupedTools.length > 0 ? { detectedTools: dedupedTools } : {}),
      ...(input.agentCreator?.websiteUrl?.trim() ? { websiteUrl: input.agentCreator.websiteUrl.trim() } : {}),
      ...(input.agentCreator?.instagramHandle?.trim()
        ? { instagramHandle: input.agentCreator.instagramHandle.trim() }
        : {}),
      ...(input.agentCreator?.mascotId ? { mascotId: input.agentCreator.mascotId } : {}),
      authMethod,
      ...(typeof input.agentCreator?.googleWorkspaceAuthorized === 'boolean'
        ? { googleWorkspaceAuthorized: input.agentCreator.googleWorkspaceAuthorized }
        : {}),
      ...(input.agentCreator?.googleWorkspaceScopes?.length
        ? { googleWorkspaceScopes: input.agentCreator.googleWorkspaceScopes }
        : {}),
    },
  };
}

export function countUnreadNotifications(notifications: SuperAdminTenantNotification[]): number {
  return notifications.reduce((acc, item) => (item.read ? acc : acc + 1), 0);
}

export function markNotificationsRead(
  notifications: SuperAdminTenantNotification[],
  notificationId?: string,
): SuperAdminTenantNotification[] {
  if (!notificationId) {
    return notifications.map((item) => (item.read ? item : { ...item, read: true }));
  }
  return notifications.map((item) =>
    item.id === notificationId ? { ...item, read: true } : item,
  );
}

const CREATOR_PRESET_TO_NICHE_ID: Record<string, NicheId> = {
  restaurante: 'delivery',
  barbearia: 'estetica',
  clinica: 'clinica',
  consultorio: 'clinica',
  imobiliaria: 'imobiliaria',
  advocacia: 'advocacia',
  ecommerce: 'ecommerce',
  loja: 'ecommerce',
  escola: 'educacao',
  academia: 'estetica',
};

export function resolveNicheIdFromCreatorPreset(
  presetId: string | undefined,
  fallbackNicheId: NicheId = 'ecommerce',
): NicheId {
  if (!presetId) return fallbackNicheId;
  return CREATOR_PRESET_TO_NICHE_ID[presetId] ?? fallbackNicheId;
}

export function deriveCompanyNameForAgentSales(input: {
  explicitCompanyName?: string;
  websiteUrl?: string;
  instagramHandle?: string;
  ownerName?: string;
  agentName?: string;
}): string {
  const explicit = input.explicitCompanyName?.trim();
  if (explicit && explicit.length >= 2) return explicit;

  const ig = input.instagramHandle?.trim().replace(/^@+/, '');
  if (ig && ig.length >= 2) {
    return ig
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim();
  }

  const web = input.websiteUrl?.trim();
  if (web) {
    try {
      const url = new URL(/^https?:\/\//i.test(web) ? web : `https://${web}`);
      const host = url.hostname.replace(/^www\./i, '').split('.')[0];
      if (host && host.length >= 2) {
        return host
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
          .trim();
      }
    } catch {
      // ignore invalid url
    }
  }

  const owner = input.ownerName?.trim();
  if (owner && owner.length >= 2) {
    return `${owner.split(/\s+/)[0]} Workspace`;
  }

  return input.agentName?.trim() ? `Empresa ${input.agentName.trim()}` : 'Novo Negócio ZapSaaSPro';
}
