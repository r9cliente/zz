import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildTenantServiceOffer,
  computeModuleExperimentScorecard,
  createSeedServiceModulesState,
  maskCnpjForDisplay,
  resolveTenantCohort,
  sanitizeServiceModuleConfigPatch,
  validateTenantSubscriptionInput,
  type ExperimentComparisonSummary,
  type ServiceFulfillmentMode,
  type ServiceModuleConfig,
  type ServiceModuleId,
  type ServiceModuleSubscription,
  type ServiceModulesState,
  type ServicePartnerFirm,
  type ServiceSubscriptionStatus,
  type TenantServiceOfferPublic,
} from '../shared/serviceModuleExperiments.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'service-modules-ab.json');

let cache: ServiceModulesState | null = null;

function roundBRL(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function loadState(): ServiceModulesState {
  if (cache) return cache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<ServiceModulesState>;
      if (
        parsed &&
        Array.isArray(parsed.modules) &&
        Array.isArray(parsed.partners) &&
        Array.isArray(parsed.impressions) &&
        Array.isArray(parsed.subscriptions)
      ) {
        cache = {
          version: 1,
          modules: parsed.modules,
          partners: parsed.partners,
          overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
          impressions: parsed.impressions,
          subscriptions: parsed.subscriptions,
        };
        return cache;
      }
    }
  } catch {
    // Fallback to clean seed if file unreadable
  }
  cache = createSeedServiceModulesState();
  saveState(cache);
  return cache;
}

function saveState(state: ServiceModulesState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}

export function getTenantServiceOffers(tenantId: string): {
  offers: TenantServiceOfferPublic[];
} {
  const state = loadState();
  const offers: TenantServiceOfferPublic[] = [];
  let changed = false;

  for (const mod of state.modules) {
    if (!mod.enabled) continue;
    const assignedMode = resolveTenantCohort({
      module: mod,
      tenantId,
      overrides: state.overrides,
    });

    const alreadyRecorded = state.impressions.some(
      (i) => i.moduleId === mod.id && i.tenantId === tenantId,
    );
    if (!alreadyRecorded) {
      state.impressions.push({
        moduleId: mod.id,
        tenantId,
        mode: assignedMode,
        recordedAt: new Date().toISOString(),
      });
      changed = true;
    }

    const existingSub =
      state.subscriptions.find(
        (s) => s.moduleId === mod.id && s.tenantId === tenantId && s.status !== 'cancelado',
      ) ?? null;

    offers.push(
      buildTenantServiceOffer({
        module: mod,
        assignedMode,
        partners: state.partners,
        existingSub,
      }),
    );
  }

  if (changed) saveState(state);
  return { offers };
}

export function createTenantServiceSubscription(
  tenantId: string,
  companyName: string,
  moduleId: ServiceModuleId,
  rawInput: unknown,
):
  | { ok: true; subscription: ServiceModuleSubscription; offer: TenantServiceOfferPublic }
  | { ok: false; status: number; error: string } {
  const state = loadState();
  const mod = state.modules.find((m) => m.id === moduleId && m.enabled);
  if (!mod) {
    return { ok: false, status: 404, error: 'Módulo de serviço não encontrado ou indisponível.' };
  }

  const existing = state.subscriptions.find(
    (s) => s.moduleId === moduleId && s.tenantId === tenantId && s.status !== 'cancelado',
  );
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: 'Sua empresa já possui uma solicitação ou assinatura ativa para este módulo.',
    };
  }

  const check = validateTenantSubscriptionInput(rawInput);
  if (!check.valid) {
    return { ok: false, status: 400, error: check.error };
  }

  // Server-authoritative cohort & pricing lock (never trust client-sent amounts or mode)
  const assignedMode = resolveTenantCohort({
    module: mod,
    tenantId,
    overrides: state.overrides,
  });

  const nowIso = new Date().toISOString();
  const isInternal = assignedMode === 'in_house';

  let assignedPartner: ServicePartnerFirm | undefined;
  if (!isInternal) {
    const activePartners = state.partners.filter((p) => p.moduleId === moduleId && p.active);
    assignedPartner = check.data.preferredPartnerId
      ? activePartners.find((p) => p.id === check.data.preferredPartnerId)
      : undefined;
    if (!assignedPartner) {
      assignedPartner = activePartners[0];
    }
  }

  const monthlyPriceBRL = isInternal
    ? mod.inHouse.monthlyPriceBRL
    : mod.partnerBridge.partnerMonthlyPriceBRL;
  const commissionPct = isInternal ? 0 : mod.partnerBridge.platformCommissionPercent;
  const platformGrossRevenueBRL = isInternal
    ? monthlyPriceBRL
    : roundBRL((monthlyPriceBRL * commissionPct) / 100);
  const variableCostBRL = isInternal ? mod.inHouse.variableCostPerTenantBRL : 0;

  const sub: ServiceModuleSubscription = {
    id: `srv-sub-${crypto.randomBytes(6).toString('hex')}`,
    moduleId,
    tenantId,
    companyName: companyName.trim().slice(0, 120) || 'Empresa',
    assignedMode,
    status: 'solicitado',
    taxRegime: check.data.taxRegime,
    cnpjMasked: maskCnpjForDisplay(check.data.cnpjRaw),
    contactWhatsapp: check.data.contactWhatsapp,
    notes: check.data.notes,
    monthlyPriceBRL,
    platformGrossRevenueBRL,
    variableCostBRL,
    commissionPercentSnapshot: commissionPct,
    assignedPartnerId: assignedPartner?.id,
    assignedPartnerName: assignedPartner?.name,
    assignedInternalLead: isInternal ? mod.inHouse.leadAccountantName : undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  state.subscriptions.unshift(sub);
  saveState(state);

  return {
    ok: true,
    subscription: sub,
    offer: buildTenantServiceOffer({
      module: mod,
      assignedMode,
      partners: state.partners,
      existingSub: sub,
    }),
  };
}

export interface AdminServiceModulesPayload {
  modules: ServiceModuleConfig[];
  partners: ServicePartnerFirm[];
  subscriptions: ServiceModuleSubscription[];
  overrides: Record<string, ServiceFulfillmentMode>;
  scorecards: ExperimentComparisonSummary[];
}

export function getAdminServiceModulesSnapshot(): AdminServiceModulesPayload {
  const state = loadState();
  const scorecards = state.modules.map((mod) =>
    computeModuleExperimentScorecard(mod, state.impressions, state.subscriptions),
  );
  return {
    modules: state.modules,
    partners: state.partners,
    subscriptions: state.subscriptions,
    overrides: state.overrides,
    scorecards,
  };
}

export function updateServiceModuleConfig(
  moduleId: ServiceModuleId,
  rawPatch: unknown,
): { ok: true; payload: AdminServiceModulesPayload } | { ok: false; status: number; error: string } {
  const state = loadState();
  const idx = state.modules.findIndex((m) => m.id === moduleId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Módulo não encontrado.' };
  }
  const check = sanitizeServiceModuleConfigPatch(rawPatch, state.modules[idx]);
  if (!check.valid) {
    return { ok: false, status: 400, error: check.error };
  }
  state.modules[idx] = check.next;
  saveState(state);
  return { ok: true, payload: getAdminServiceModulesSnapshot() };
}

export function addServicePartnerFirm(
  moduleId: ServiceModuleId,
  raw: unknown,
): { ok: true; partner: ServicePartnerFirm; payload: AdminServiceModulesPayload } | { ok: false; status: number; error: string } {
  const state = loadState();
  if (!state.modules.some((m) => m.id === moduleId)) {
    return { ok: false, status: 404, error: 'Módulo não encontrado.' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, status: 400, error: 'Dados do escritório parceiro inválidos.' };
  }
  const body = raw as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
  const crcOrLicense = typeof body.crcOrLicense === 'string' ? body.crcOrLicense.trim().slice(0, 40) : '';
  const city = typeof body.city === 'string' ? body.city.trim().slice(0, 80) : '';
  const whatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.replace(/\D/g, '').slice(0, 13) : '';
  const specialties = Array.isArray(body.specialties)
    ? body.specialties.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
    : typeof body.specialties === 'string'
      ? body.specialties.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6)
      : [];

  if (name.length < 3) {
    return { ok: false, status: 400, error: 'Informe o nome do escritório parceiro.' };
  }
  if (whatsapp.length < 10) {
    return { ok: false, status: 400, error: 'Informe um WhatsApp válido do escritório parceiro.' };
  }

  const partner: ServicePartnerFirm = {
    id: `srv-partner-${crypto.randomBytes(5).toString('hex')}`,
    moduleId,
    name,
    crcOrLicense: crcOrLicense || 'Em validação',
    city: city || 'Brasil',
    whatsapp,
    specialties,
    active: true,
    createdAt: new Date().toISOString(),
  };
  state.partners.unshift(partner);
  saveState(state);
  return { ok: true, partner, payload: getAdminServiceModulesSnapshot() };
}

export function toggleServicePartnerFirm(
  partnerId: string,
  active: boolean,
): { ok: true; payload: AdminServiceModulesPayload } | { ok: false; status: number; error: string } {
  const state = loadState();
  const partner = state.partners.find((p) => p.id === partnerId);
  if (!partner) {
    return { ok: false, status: 404, error: 'Escritório parceiro não encontrado.' };
  }
  partner.active = Boolean(active);
  saveState(state);
  return { ok: true, payload: getAdminServiceModulesSnapshot() };
}

export function deleteServicePartnerFirm(
  partnerId: string,
): { ok: true; payload: AdminServiceModulesPayload } | { ok: false; status: number; error: string } {
  const state = loadState();
  const idx = state.partners.findIndex((p) => p.id === partnerId);
  if (idx < 0) {
    return { ok: false, status: 404, error: 'Escritório parceiro não encontrado.' };
  }
  state.partners.splice(idx, 1);
  saveState(state);
  return { ok: true, payload: getAdminServiceModulesSnapshot() };
}

export function updateServiceSubscriptionStatus(
  subscriptionId: string,
  patch: { status?: unknown; assignedPartnerId?: unknown },
): { ok: true; subscription: ServiceModuleSubscription; payload: AdminServiceModulesPayload } | { ok: false; status: number; error: string } {
  const state = loadState();
  const sub = state.subscriptions.find((s) => s.id === subscriptionId);
  if (!sub) {
    return { ok: false, status: 404, error: 'Solicitação de módulo não encontrada.' };
  }
  const validStatuses: ServiceSubscriptionStatus[] = [
    'solicitado',
    'em_triagem',
    'ativo',
    'cancelado',
  ];
  if (patch.status !== undefined) {
    if (!validStatuses.includes(patch.status as ServiceSubscriptionStatus)) {
      return { ok: false, status: 400, error: 'Status inválido.' };
    }
    sub.status = patch.status as ServiceSubscriptionStatus;
    if (sub.status === 'ativo' && !sub.activatedAt) {
      sub.activatedAt = new Date().toISOString();
    }
  }
  if (typeof patch.assignedPartnerId === 'string' && patch.assignedPartnerId.trim()) {
    const partner = state.partners.find((p) => p.id === patch.assignedPartnerId);
    if (partner) {
      sub.assignedPartnerId = partner.id;
      sub.assignedPartnerName = partner.name;
    }
  }
  sub.updatedAt = new Date().toISOString();
  saveState(state);
  return { ok: true, subscription: sub, payload: getAdminServiceModulesSnapshot() };
}

export function setTenantServiceOverride(
  moduleId: ServiceModuleId,
  tenantId: string,
  mode: ServiceFulfillmentMode | null,
): { ok: true; payload: AdminServiceModulesPayload } | { ok: false; status: number; error: string } {
  const state = loadState();
  if (!state.modules.some((m) => m.id === moduleId)) {
    return { ok: false, status: 404, error: 'Módulo não encontrado.' };
  }
  const safeTenantId = tenantId.trim().slice(0, 120);
  if (!safeTenantId) {
    return { ok: false, status: 400, error: 'Tenant inválido.' };
  }
  const key = `${moduleId}:${safeTenantId}`;
  if (mode === null) {
    delete state.overrides[key];
  } else if (mode === 'in_house' || mode === 'partner_bridge') {
    state.overrides[key] = mode;
  } else {
    return { ok: false, status: 400, error: 'Modalidade de override inválida.' };
  }
  saveState(state);
  return { ok: true, payload: getAdminServiceModulesSnapshot() };
}
