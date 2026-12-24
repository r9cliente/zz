import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_PLATFORM_FEE_PERCENT,
  computeAddonRevenueSplit,
  createSeedMarketplaceAddons,
  filterMarketplaceAddons,
  sanitizeAddonConfigValues,
  validateMarketplaceAddonInput,
  type AddonCategory,
  type AddonPricingModel,
  type MarketplaceAddonRecord,
  type MarketplaceAddonStatus,
  type TenantAddonSubscription,
} from '../shared/addonMarketplace.js';
import { computeSourceFilesFingerprint } from '../shared/addonCodeStudio.js';

interface PersistedMarketplaceFile {
  version: 1;
  addons: MarketplaceAddonRecord[];
  subscriptions: TenantAddonSubscription[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'addon-marketplace.json');

let cache: PersistedMarketplaceFile | null = null;

function loadStore(): PersistedMarketplaceFile {
  if (cache) return cache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<PersistedMarketplaceFile>;
      if (Array.isArray(parsed.addons) && Array.isArray(parsed.subscriptions)) {
        cache = {
          version: 1,
          addons: parsed.addons,
          subscriptions: parsed.subscriptions,
        };
        return cache;
      }
    }
  } catch {
    // fall through to seed
  }
  cache = {
    version: 1,
    addons: createSeedMarketplaceAddons(),
    subscriptions: [],
  };
  saveStore();
  return cache;
}

function saveStore(): void {
  const store = loadStore();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // ignore write failures in restricted environments
  }
}

export function listPublishedMarketplaceAddons(filters?: {
  search?: string;
  category?: AddonCategory | 'all';
  pricing?: AddonPricingModel | 'all';
}): MarketplaceAddonRecord[] {
  const published = loadStore().addons.filter((a) => a.status === 'publicado');
  const sorted = [...published].sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return b.installCount - a.installCount;
  });
  return filters ? filterMarketplaceAddons(sorted, filters) : sorted;
}

export function listAllMarketplaceAddons(): MarketplaceAddonRecord[] {
  return [...loadStore().addons].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function listCreatorMarketplaceAddons(ownerTenantId: string, includeAll = false): MarketplaceAddonRecord[] {
  const all = loadStore().addons;
  const list = includeAll ? all : all.filter((a) => a.ownerTenantId === ownerTenantId);
  return [...list].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function listTenantAddonSubscriptions(tenantId: string): TenantAddonSubscription[] {
  return loadStore().subscriptions
    .filter((s) => s.tenantId === tenantId)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function listAllAddonSubscriptions(): TenantAddonSubscription[] {
  return [...loadStore().subscriptions];
}

export function createMarketplaceAddonDraft(input: {
  ownerTenantId: string;
  authorEmail: string;
  payload: unknown;
}): { ok: true; addon: MarketplaceAddonRecord } | { ok: false; errors: string[] } {
  const check = validateMarketplaceAddonInput(input.payload);
  if (!check.valid) return { ok: false, errors: check.errors };

  const store = loadStore();
  if (store.addons.some((a) => a.slug === check.data.slug)) {
    return {
      ok: false,
      errors: [`O slug "${check.data.slug}" já está em uso no Marketplace. Escolha outro identificador.`],
    };
  }

  const nowIso = new Date().toISOString();
  const status: MarketplaceAddonStatus = 'rascunho';

  const record: MarketplaceAddonRecord = {
    id: `mkp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    ...check.data,
    authorEmail: input.authorEmail.trim().toLowerCase() || 'dev@parceiro.local',
    ownerTenantId: input.ownerTenantId,
    platformFeePercent: check.data.pricingModel === 'gratis' ? 0 : DEFAULT_PLATFORM_FEE_PERCENT,
    status,
    featured: false,
    installCount: 0,
    ratingAvg: 5,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  store.addons.unshift(record);
  saveStore();
  return { ok: true, addon: record };
}

export function updateMarketplaceAddonDraft(input: {
  addonId: string;
  ownerTenantId: string;
  isSuperAdmin: boolean;
  payload: unknown;
}): { ok: true; addon: MarketplaceAddonRecord } | { ok: false; status: number; errors: string[] } {
  const store = loadStore();
  const existing = store.addons.find((a) => a.id === input.addonId);
  if (!existing) {
    return { ok: false, status: 404, errors: ['Add-on não encontrado.'] };
  }
  if (!input.isSuperAdmin && existing.ownerTenantId !== input.ownerTenantId) {
    return { ok: false, status: 403, errors: ['Você só pode editar add-ons criados por sua conta.'] };
  }

  const merged = {
    ...existing,
    ...(input.payload && typeof input.payload === 'object' ? (input.payload as Record<string, unknown>) : {}),
  };
  const check = validateMarketplaceAddonInput(merged);
  if (!check.valid) return { ok: false, status: 400, errors: check.errors };

  if (store.addons.some((a) => a.id !== existing.id && a.slug === check.data.slug)) {
    return { ok: false, status: 409, errors: [`O slug "${check.data.slug}" já está em uso.`] };
  }

  const wasPublished = existing.status === 'publicado';
  const prevCodeFp = computeSourceFilesFingerprint(existing.sourceFiles || []);
  const nextCodeFp = computeSourceFilesFingerprint(check.data.sourceFiles || []);
  const changedCode = prevCodeFp !== nextCodeFp;
  const changedSensitiveField =
    changedCode ||
    existing.endpointUrl !== check.data.endpointUrl ||
    existing.docsUrl !== check.data.docsUrl ||
    existing.configSchemaJson !== check.data.configSchemaJson ||
    existing.pricingModel !== check.data.pricingModel ||
    existing.priceBRL !== check.data.priceBRL ||
    existing.extensionPoint !== check.data.extensionPoint;

  Object.assign(existing, check.data);
  existing.platformFeePercent = check.data.pricingModel === 'gratis' ? 0 : DEFAULT_PLATFORM_FEE_PERCENT;
  if (wasPublished && (!input.isSuperAdmin || changedSensitiveField)) {
    existing.status = 'em_revisao';
    existing.reviewNote = changedCode
      ? 'Código-fonte alterado: enviado automaticamente para nova aprovação antes de voltar à loja.'
      : 'Alterações enviadas automaticamente para nova aprovação antes de voltar à loja.';
  }
  existing.updatedAt = new Date().toISOString();
  saveStore();
  return { ok: true, addon: existing };
}

export function submitMarketplaceAddonForReview(input: {
  addonId: string;
  ownerTenantId: string;
  isSuperAdmin: boolean;
}): { ok: true; addon: MarketplaceAddonRecord } | { ok: false; status: number; error: string } {
  const store = loadStore();
  const addon = store.addons.find((a) => a.id === input.addonId);
  if (!addon) return { ok: false, status: 404, error: 'Add-on não encontrado.' };
  if (!input.isSuperAdmin && addon.ownerTenantId !== input.ownerTenantId) {
    return { ok: false, status: 403, error: 'Permissão negada para enviar este add-on.' };
  }

  const nowIso = new Date().toISOString();
  addon.status = 'em_revisao';
  addon.reviewNote = 'Aguardando aprovação obrigatória do Super Admin antes de ir para a loja.';
  addon.updatedAt = nowIso;
  saveStore();
  return { ok: true, addon };
}

export function reviewMarketplaceAddon(input: {
  addonId: string;
  decision: 'publicado' | 'rejeitado' | 'suspenso';
  reviewNote?: string;
  featured?: boolean;
}): { ok: true; addon: MarketplaceAddonRecord } | { ok: false; error: string } {
  const store = loadStore();
  const addon = store.addons.find((a) => a.id === input.addonId);
  if (!addon) return { ok: false, error: 'Add-on não encontrado.' };

  const nowIso = new Date().toISOString();
  addon.status = input.decision;
  if (typeof input.reviewNote === 'string') {
    addon.reviewNote = input.reviewNote.trim().slice(0, 300) || undefined;
  }
  if (typeof input.featured === 'boolean') {
    addon.featured = input.featured;
  }
  if (input.decision === 'publicado' && !addon.publishedAt) {
    addon.publishedAt = nowIso;
  }
  addon.updatedAt = nowIso;
  saveStore();
  return { ok: true, addon };
}

export function deleteMarketplaceAddon(input: {
  addonId: string;
  ownerTenantId: string;
  isSuperAdmin: boolean;
}): { ok: true } | { ok: false; status: number; error: string } {
  const store = loadStore();
  const idx = store.addons.findIndex((a) => a.id === input.addonId);
  if (idx === -1) return { ok: false, status: 404, error: 'Add-on não encontrado.' };
  const addon = store.addons[idx];
  if (!input.isSuperAdmin && addon.ownerTenantId !== input.ownerTenantId) {
    return { ok: false, status: 403, error: 'Permissão negada para remover este add-on.' };
  }
  const activeSubs = store.subscriptions.filter(
    (s) => s.addonId === addon.id && (s.status === 'ativa' || s.status === 'trial'),
  );
  if (activeSubs.length > 0 && !input.isSuperAdmin) {
    return {
      ok: false,
      status: 409,
      error: `Não é possível excluir: existem ${activeSubs.length} tenant(s) com contratação ativa.`,
    };
  }
  store.addons.splice(idx, 1);
  saveStore();
  return { ok: true };
}

export function subscribeTenantToAddon(input: {
  tenantId: string;
  tenantName: string;
  addonId: string;
  configValues?: unknown;
}):
  | { ok: true; subscription: TenantAddonSubscription; addon: MarketplaceAddonRecord }
  | { ok: false; status: number; error: string } {
  const store = loadStore();
  const addon = store.addons.find((a) => a.id === input.addonId && a.status === 'publicado');
  if (!addon) {
    return { ok: false, status: 404, error: 'Add-on não encontrado ou ainda não publicado.' };
  }

  const existing = store.subscriptions.find(
    (s) => s.tenantId === input.tenantId && s.addonId === addon.id && (s.status === 'ativa' || s.status === 'trial'),
  );
  if (existing) {
    return { ok: false, status: 409, error: 'Seu workspace já possui este add-on ativo.' };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const isTrial = addon.trialDays > 0 && addon.pricingModel !== 'gratis';
  const split = computeAddonRevenueSplit(addon.priceBRL, addon.platformFeePercent);

  const sub: TenantAddonSubscription = {
    id: `asub_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    tenantId: input.tenantId,
    tenantName: input.tenantName,
    addonId: addon.id,
    addonSlug: addon.slug,
    addonName: addon.name,
    authorTenantId: addon.ownerTenantId,
    status: isTrial ? 'trial' : 'ativa',
    pricingModel: addon.pricingModel,
    monthlyPriceBRL: split.grossBRL,
    platformFeeBRL: split.platformFeeBRL,
    devPayoutBRL: split.devPayoutBRL,
    configValues: sanitizeAddonConfigValues(input.configValues),
    subscribedAt: nowIso,
    ...(isTrial ? { trialEndsAt: new Date(nowMs + addon.trialDays * 86_400_000).toISOString() } : {}),
    updatedAt: nowIso,
  };

  store.subscriptions.unshift(sub);
  addon.installCount += 1;
  addon.updatedAt = nowIso;
  saveStore();

  return { ok: true, subscription: sub, addon };
}

export function updateTenantAddonConfig(input: {
  tenantId: string;
  subscriptionId: string;
  configValues: unknown;
}): { ok: true; subscription: TenantAddonSubscription } | { ok: false; error: string } {
  const store = loadStore();
  const sub = store.subscriptions.find(
    (s) => s.id === input.subscriptionId && s.tenantId === input.tenantId,
  );
  if (!sub) return { ok: false, error: 'Assinatura não encontrada.' };
  sub.configValues = sanitizeAddonConfigValues(input.configValues);
  sub.updatedAt = new Date().toISOString();
  saveStore();
  return { ok: true, subscription: sub };
}

export function cancelTenantAddonSubscription(input: {
  tenantId: string;
  subscriptionId: string;
}): { ok: true; subscription: TenantAddonSubscription } | { ok: false; error: string } {
  const store = loadStore();
  const sub = store.subscriptions.find(
    (s) => s.id === input.subscriptionId && s.tenantId === input.tenantId,
  );
  if (!sub) return { ok: false, error: 'Assinatura não encontrada.' };
  if (sub.status === 'cancelada') return { ok: true, subscription: sub };

  const nowIso = new Date().toISOString();
  sub.status = 'cancelada';
  sub.cancelledAt = nowIso;
  sub.updatedAt = nowIso;
  saveStore();
  return { ok: true, subscription: sub };
}

export function purgeMarketplaceTestRecords(addonIds: string[], subIds: string[]): void {
  const store = loadStore();
  const aSet = new Set(addonIds);
  const sSet = new Set(subIds);
  store.addons = store.addons.filter((a) => !aSet.has(a.id));
  store.subscriptions = store.subscriptions.filter((s) => !sSet.has(s.id));
  saveStore();
}
