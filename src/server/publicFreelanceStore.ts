import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALLOWED_ON_DEMAND_CATEGORIES,
  DEFAULT_FREELANCE_ESCROW_CONFIG,
  calculateShiftEscrowAmounts,
  computeHoldReleaseIso,
  createSeedPublicFreelanceState,
  isShiftDueForAutoRelease,
  maskPhoneForPublic,
  sanitizeEscrowConfigInput,
  type DisputeResolution,
  type EscrowLedgerEntry,
  type FreelanceEscrowConfig,
  type OnDemandTradeCategory,
  type PublicFreelanceState,
  type ShiftRequestRecord,
  type ShiftUrgency,
  type ShiftWorkerApplication,
} from '../shared/publicFreelanceEscrow.js';
import {
  evaluateShiftApplicationAntiFraud,
  inspectTextContentSafety,
} from '../shared/contentSafety.js';
import { scoreShiftEscrowRisk, type EscrowRiskAssessment } from '../shared/escrowRisk.js';
import { getQuarantinedIds, recordSecurityEvent } from './securityGuard.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'public-freelance-escrow.json');

let cache: PublicFreelanceState | null = null;

function loadState(): PublicFreelanceState {
  if (cache) return cache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<PublicFreelanceState>;
      if (
        parsed &&
        parsed.config &&
        Array.isArray(parsed.shifts) &&
        Array.isArray(parsed.applications) &&
        Array.isArray(parsed.ledger)
      ) {
        cache = {
          version: 1,
          config: { ...DEFAULT_FREELANCE_ESCROW_CONFIG, ...parsed.config },
          shifts: parsed.shifts,
          applications: parsed.applications,
          ledger: parsed.ledger,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
        return cache;
      }
    }
  } catch {
    // fall through to seed
  }
  cache = createSeedPublicFreelanceState();
  saveState();
  return cache;
}

function saveState(): void {
  const state = loadState();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // ignore fs errors in restricted environments
  }
}

function appendLedger(state: PublicFreelanceState, entry: Omit<EscrowLedgerEntry, 'id'>): EscrowLedgerEntry {
  const created: EscrowLedgerEntry = {
    id: `led_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    ...entry,
  };
  state.ledger.unshift(created);
  if (state.ledger.length > 250) state.ledger.length = 250;
  return created;
}

export function runEscrowAutoReleaseSweep(nowMs = Date.now()): {
  releasedCount: number;
  releasedIds: string[];
  heldForRiskIds: string[];
} {
  const state = loadState();
  if (!state.config.autoReleaseEnabled) {
    return { releasedCount: 0, releasedIds: [], heldForRiskIds: [] };
  }
  const releasedIds: string[] = [];
  const heldForRiskIds: string[] = [];
  const nowIso = new Date(nowMs).toISOString();

  for (const shift of state.shifts) {
    if (isShiftDueForAutoRelease(shift, state.config, nowMs)) {
      const tenantShifts = state.shifts.filter((s) => s.ownerTenantId === shift.ownerTenantId);
      const priorDisputesByTenant = tenantShifts.filter(
        (s) => s.id !== shift.id && (s.status === 'em_disputa' || Boolean(s.dispute)),
      ).length;
      const risk = scoreShiftEscrowRisk(
        {
          grossTotalBRL: shift.grossTotalBRL,
          quantityNeeded: shift.quantityNeeded,
          urgency: shift.urgency,
          roleTitle: shift.roleTitle,
          description: shift.description,
        },
        {
          priorDisputesByTenant,
          totalShiftsByTenant: tenantShifts.length,
        },
      );

      if (risk.shouldHoldAutoRelease) {
        shift.status = 'em_disputa';
        shift.escrowStatus = 'em_disputa';
        shift.updatedAt = nowIso;
        shift.dispute = shift.dispute ?? {
          openedAt: nowIso,
          openedBy: 'empresa',
          openedByName: 'Antifraude Automático',
          reason: `Revisão automática de risco (nota ${risk.score}/100): ${risk.reasons.join(' ')}`.slice(0, 320),
        };
        heldForRiskIds.push(shift.id);
        appendLedger(state, {
          shiftId: shift.id,
          shiftTitle: shift.roleTitle,
          tenantName: shift.tenantName,
          type: 'disputa_aberta',
          grossAmountBRL: shift.grossTotalBRL,
          platformFeeBRL: shift.platformFeeBRL,
          netToWorkersBRL: shift.netPayoutBRL,
          note: `Liberação automática pausada pelo antifraude (risco ${risk.score}/100) para revisão manual do Super Admin.`,
          createdAt: nowIso,
        });
        recordSecurityEvent({
          kind: 'escrow_risk_hold',
          severity: 'critical',
          ip: 'system',
          route: 'escrow_auto_release_sweep',
          summary: `Escrow ${shift.id} retido para revisão manual (risco ${risk.score}/100): ${risk.reasons[0] || 'alto risco'}.`,
          nowMs,
        });
        continue;
      }

      shift.status = 'liberado';
      shift.escrowStatus = 'liberado_auto';
      shift.releasedAt = nowIso;
      shift.updatedAt = nowIso;
      releasedIds.push(shift.id);
      appendLedger(state, {
        shiftId: shift.id,
        shiftTitle: shift.roleTitle,
        tenantName: shift.tenantName,
        type: 'liberacao_automatica',
        grossAmountBRL: shift.grossTotalBRL,
        platformFeeBRL: shift.platformFeeBRL,
        netToWorkersBRL: shift.netPayoutBRL,
        note: `Prazo de ${shift.holdDaysApplied} dia(s) encerrado sem disputa (risco ${risk.score}/100). Pagamento liberado automaticamente.`,
        createdAt: nowIso,
      });
    }
  }

  if (releasedIds.length > 0 || heldForRiskIds.length > 0) {
    state.updatedAt = nowIso;
    saveState();
  }
  return { releasedCount: releasedIds.length, releasedIds, heldForRiskIds };
}

export function getPublicFreelanceConfig(): FreelanceEscrowConfig {
  return { ...loadState().config };
}

export function getPublicFreelanceShifts(options?: {
  category?: string;
  urgency?: string;
  search?: string;
}): {
  enabled: boolean;
  allowPublicListing: boolean;
  holdDays: number;
  autoReleaseEnabled: boolean;
  shifts: Array<Omit<ShiftRequestRecord, 'dispute'> & { slotsRemaining: number }>;
  stats: {
    openShifts: number;
    openSlots: number;
    paidAutomaticallyCount: number;
  };
} {
  runEscrowAutoReleaseSweep();
  const state = loadState();
  const catFilter =
    options?.category &&
    options.category !== 'all' &&
    ALLOWED_ON_DEMAND_CATEGORIES.has(options.category as OnDemandTradeCategory)
      ? (options.category as OnDemandTradeCategory)
      : null;
  const urgencyFilter =
    options?.urgency &&
    (options.urgency === 'urgente_hoje' || options.urgency === 'em_24h' || options.urgency === 'agendado')
      ? (options.urgency as ShiftUrgency)
      : null;
  const q = (options?.search || '').trim().toLowerCase();

  const quarantinedShiftIds = getQuarantinedIds('shift');
  let list = state.config.enabled && state.config.allowPublicListing
    ? state.shifts.filter(
        (s) => s.status === 'aberto' && s.acceptedCount < s.quantityNeeded && !quarantinedShiftIds.has(s.id),
      )
    : [];

  if (catFilter) list = list.filter((s) => s.category === catFilter);
  if (urgencyFilter) list = list.filter((s) => s.urgency === urgencyFilter);
  if (q) {
    list = list.filter((s) => {
      const hay = `${s.roleTitle} ${s.description} ${s.tenantName} ${s.city} ${s.neighborhood}`.toLowerCase();
      return hay.includes(q);
    });
  }

  const urgencyRank: Record<ShiftUrgency, number> = { urgente_hoje: 0, em_24h: 1, agendado: 2 };
  list.sort((a, b) => {
    const ur = urgencyRank[a.urgency] - urgencyRank[b.urgency];
    if (ur !== 0) return ur;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });

  const openShiftsAll = state.shifts.filter((s) => s.status === 'aberto' && s.acceptedCount < s.quantityNeeded);
  return {
    enabled: state.config.enabled,
    allowPublicListing: state.config.allowPublicListing,
    holdDays: state.config.holdDays,
    autoReleaseEnabled: state.config.autoReleaseEnabled,
    shifts: list.map(({ dispute: _d, ...rest }) => ({
      ...rest,
      slotsRemaining: Math.max(0, rest.quantityNeeded - rest.acceptedCount),
    })),
    stats: {
      openShifts: openShiftsAll.length,
      openSlots: openShiftsAll.reduce((sum, s) => sum + Math.max(0, s.quantityNeeded - s.acceptedCount), 0),
      paidAutomaticallyCount: state.shifts.filter((s) => s.escrowStatus === 'liberado_auto').length,
    },
  };
}

export function getTenantFreelanceShiftsSnapshot(options: {
  viewerTenantId: string;
  isSuperAdmin: boolean;
  category?: string;
  search?: string;
}): {
  config: FreelanceEscrowConfig;
  shifts: ShiftRequestRecord[];
  applications: ShiftWorkerApplication[];
  stats: {
    openShifts: number;
    inProgressShifts: number;
    heldEscrowShifts: number;
    heldEscrowAmountBRL: number;
    disputedShifts: number;
    releasedShifts: number;
  };
} {
  runEscrowAutoReleaseSweep();
  const state = loadState();
  const catFilter =
    options.category &&
    options.category !== 'all' &&
    ALLOWED_ON_DEMAND_CATEGORIES.has(options.category as OnDemandTradeCategory)
      ? (options.category as OnDemandTradeCategory)
      : null;
  const q = (options.search || '').trim().toLowerCase();

  let shifts = [...state.shifts];
  if (catFilter) shifts = shifts.filter((s) => s.category === catFilter);
  if (q) {
    shifts = shifts.filter((s) => {
      const hay = `${s.roleTitle} ${s.description} ${s.tenantName} ${s.city} ${s.neighborhood}`.toLowerCase();
      return hay.includes(q);
    });
  }

  const order: Record<string, number> = {
    aberto: 0,
    em_andamento: 1,
    concluido_retido: 2,
    em_disputa: 3,
    liberado: 4,
    reembolsado: 5,
    cancelado: 6,
  };
  shifts.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || Date.parse(b.createdAt) - Date.parse(a.createdAt));

  // Mask worker phones for anyone who is not the shift owner, applicant, or Super Admin
  const ownedIds = new Set(
    state.shifts.filter((s) => options.isSuperAdmin || s.ownerTenantId === options.viewerTenantId).map((s) => s.id),
  );
  const applications = state.applications
    .filter((a) => options.isSuperAdmin || ownedIds.has(a.shiftId) || a.applicantTenantId === options.viewerTenantId)
    .map((a) => ({
      ...a,
      workerPhone:
        options.isSuperAdmin || ownedIds.has(a.shiftId) || a.applicantTenantId === options.viewerTenantId
          ? a.workerPhone
          : maskPhoneForPublic(a.workerPhone),
    }));

  const held = state.shifts.filter((s) => s.escrowStatus === 'retido');
  return {
    config: { ...state.config },
    shifts,
    applications,
    stats: {
      openShifts: state.shifts.filter((s) => s.status === 'aberto').length,
      inProgressShifts: state.shifts.filter((s) => s.status === 'em_andamento').length,
      heldEscrowShifts: held.length,
      heldEscrowAmountBRL: Number(held.reduce((sum, s) => sum + s.grossTotalBRL, 0).toFixed(2)),
      disputedShifts: state.shifts.filter((s) => s.status === 'em_disputa').length,
      releasedShifts: state.shifts.filter((s) => s.status === 'liberado').length,
    },
  };
}

export function createShiftRequest(
  ownerTenantId: string,
  tenantName: string,
  payload: Record<string, unknown>,
): { ok: true; shift: ShiftRequestRecord } | { ok: false; status: number; error: string } {
  const state = loadState();
  if (!state.config.enabled) {
    return { ok: false, status: 403, error: 'O Marketplace Público de Freelas está temporariamente pausado pelo Super Admin.' };
  }

  const category = payload.category as OnDemandTradeCategory;
  if (!ALLOWED_ON_DEMAND_CATEGORIES.has(category)) {
    return { ok: false, status: 400, error: 'Selecione uma categoria profissional válida.' };
  }

  const roleTitle = typeof payload.roleTitle === 'string' ? payload.roleTitle.trim().slice(0, 120) : '';
  const description = typeof payload.description === 'string' ? payload.description.trim().slice(0, 1200) : '';
  const city = typeof payload.city === 'string' ? payload.city.trim().slice(0, 80) : '';
  const neighborhood = typeof payload.neighborhood === 'string' ? payload.neighborhood.trim().slice(0, 80) : '';
  const shiftDate = typeof payload.shiftDate === 'string' ? payload.shiftDate.trim().slice(0, 16) : new Date().toISOString().slice(0, 10);
  const shiftHours = typeof payload.shiftHours === 'string' ? payload.shiftHours.trim().slice(0, 40) : '09:00 às 17:00';
  const urgency: ShiftUrgency =
    payload.urgency === 'urgente_hoje' || payload.urgency === 'em_24h' ? payload.urgency : 'agendado';

  if (roleTitle.length < 4) {
    return { ok: false, status: 400, error: 'Informe a função necessária (ex.: 2 Garçons para hoje).' };
  }
  if (description.length < 10) {
    return { ok: false, status: 400, error: 'Descreva rapidamente o turno ou serviço (mínimo 10 caracteres).' };
  }
  if (city.length < 2) {
    return { ok: false, status: 400, error: 'Informe a cidade onde o colaborador vai atuar.' };
  }
  const shiftSafety = inspectTextContentSafety(`${roleTitle}\n${description}`);
  if (shiftSafety.blocked) {
    return {
      ok: false,
      status: 400,
      error: shiftSafety.primaryMessage || 'Descrição do chamado bloqueada por segurança.',
    };
  }

  const qtyRaw = Number(payload.quantityNeeded ?? 1);
  if (!Number.isFinite(qtyRaw) || qtyRaw < 1 || qtyRaw > state.config.maxWorkersPerRequest) {
    return {
      ok: false,
      status: 400,
      error: `A quantidade deve ficar entre 1 e ${state.config.maxWorkersPerRequest} colaboradores.`,
    };
  }
  const quantityNeeded = Math.round(qtyRaw);

  const rateRaw = Number(payload.ratePerWorkerBRL ?? 0);
  if (!Number.isFinite(rateRaw) || rateRaw < state.config.minShiftRateBRL || rateRaw > 10_000) {
    return {
      ok: false,
      status: 400,
      error: `O valor por colaborador deve ser no mínimo R$ ${state.config.minShiftRateBRL}.`,
    };
  }
  const ratePerWorkerBRL = Number(rateRaw.toFixed(2));
  const amounts = calculateShiftEscrowAmounts(
    quantityNeeded,
    ratePerWorkerBRL,
    state.config.platformFeePercent,
  );
  const nowIso = new Date().toISOString();

  const shift: ShiftRequestRecord = {
    id: `shift_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    ownerTenantId,
    tenantName: tenantName.trim().slice(0, 80) || 'Empresa Parceira',
    category,
    roleTitle,
    description,
    quantityNeeded,
    acceptedCount: 0,
    ratePerWorkerBRL,
    ...amounts,
    platformFeePercent: state.config.platformFeePercent,
    shiftDate,
    shiftHours,
    city,
    neighborhood: neighborhood || 'Centro',
    urgency,
    status: 'aberto',
    escrowStatus: 'em_garantia',
    holdDaysApplied: state.config.holdDays,
    applicationsCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  state.shifts.unshift(shift);
  state.updatedAt = nowIso;
  saveState();
  return { ok: true, shift };
}

export function applyToPublicShift(
  shiftId: string,
  payload: Record<string, unknown>,
  applicantTenantId?: string,
): { ok: true; application: ShiftWorkerApplication } | { ok: false; status: number; error: string } {
  const state = loadState();
  if (!state.config.enabled) {
    return { ok: false, status: 403, error: 'O Marketplace Público de Freelas está temporariamente pausado.' };
  }
  const shift = state.shifts.find((s) => s.id === shiftId);
  if (!shift) return { ok: false, status: 404, error: 'Chamado não encontrado.' };
  if (shift.status !== 'aberto' || shift.acceptedCount >= shift.quantityNeeded) {
    return { ok: false, status: 400, error: 'Este chamado já preencheu todas as vagas.' };
  }

  const workerName = typeof payload.workerName === 'string' ? payload.workerName.trim().slice(0, 80) : '';
  const workerRole = typeof payload.workerRole === 'string' ? payload.workerRole.trim().slice(0, 80) : '';
  const workerPhone = typeof payload.workerPhone === 'string' ? payload.workerPhone.replace(/[^\d+()\s-]/g, '').trim().slice(0, 24) : '';
  const workerCity = typeof payload.workerCity === 'string' ? payload.workerCity.trim().slice(0, 80) : '';
  const experienceNote = typeof payload.experienceNote === 'string' ? payload.experienceNote.trim().slice(0, 500) : '';

  const phoneDigits = workerPhone.replace(/\D/g, '');
  if (workerName.length < 2) return { ok: false, status: 400, error: 'Informe seu nome completo.' };
  if (phoneDigits.length < 8) return { ok: false, status: 400, error: 'Informe um WhatsApp/telefone válido para confirmação.' };
  if (experienceNote.length < 8) return { ok: false, status: 400, error: 'Conte rapidamente sua experiência (mínimo 8 caracteres).' };

  const antiFraud = evaluateShiftApplicationAntiFraud({
    ownerTenantId: shift.ownerTenantId,
    applicantTenantId,
    workerName,
    experienceNote,
  });
  if (!antiFraud.allowed) {
    return {
      ok: false,
      status: 400,
      error: antiFraud.error || 'Candidatura bloqueada por segurança.',
    };
  }

  const duplicate = state.applications.find(
    (a) => a.shiftId === shiftId && a.workerPhone.replace(/\D/g, '') === phoneDigits,
  );
  if (duplicate) {
    return { ok: false, status: 409, error: 'Este telefone já enviou candidatura para este chamado.' };
  }

  const application: ShiftWorkerApplication = {
    id: `sapp_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    shiftId,
    workerName,
    workerRole: workerRole || shift.roleTitle,
    workerPhone,
    workerCity: workerCity || shift.city,
    applicantTenantId,
    experienceNote,
    status: 'pendente',
    createdAt: new Date().toISOString(),
  };

  state.applications.unshift(application);
  shift.applicationsCount = state.applications.filter((a) => a.shiftId === shiftId).length;
  shift.updatedAt = application.createdAt;
  state.updatedAt = application.createdAt;
  saveState();
  return { ok: true, application };
}

export function acceptShiftWorker(
  actorTenantId: string,
  isSuperAdmin: boolean,
  shiftId: string,
  applicationId: string,
): { ok: true; shift: ShiftRequestRecord; application: ShiftWorkerApplication } | { ok: false; status: number; error: string } {
  const state = loadState();
  const shift = state.shifts.find((s) => s.id === shiftId);
  if (!shift) return { ok: false, status: 404, error: 'Chamado não encontrado.' };
  if (!isSuperAdmin && shift.ownerTenantId !== actorTenantId) {
    return { ok: false, status: 403, error: 'Apenas a empresa solicitante pode confirmar colaboradores.' };
  }
  if (shift.status !== 'aberto') {
    return { ok: false, status: 400, error: 'Este chamado não está mais aceitando novas confirmações.' };
  }
  const app = state.applications.find((a) => a.id === applicationId && a.shiftId === shiftId);
  if (!app) return { ok: false, status: 404, error: 'Candidatura não encontrada.' };
  if (app.status === 'aceito') return { ok: false, status: 409, error: 'Este colaborador já foi confirmado.' };
  if (shift.acceptedCount >= shift.quantityNeeded) {
    return { ok: false, status: 400, error: 'Todas as vagas deste chamado já foram preenchidas.' };
  }

  const nowIso = new Date().toISOString();
  app.status = 'aceito';
  shift.acceptedCount = state.applications.filter((a) => a.shiftId === shiftId && a.status === 'aceito').length;
  if (shift.acceptedCount >= shift.quantityNeeded) {
    shift.status = 'em_andamento';
  }
  shift.updatedAt = nowIso;
  state.updatedAt = nowIso;
  saveState();
  return { ok: true, shift, application: app };
}

export function markShiftCompletedIntoEscrow(
  actorTenantId: string,
  isSuperAdmin: boolean,
  shiftId: string,
): { ok: true; shift: ShiftRequestRecord } | { ok: false; status: number; error: string } {
  const state = loadState();
  const shift = state.shifts.find((s) => s.id === shiftId);
  if (!shift) return { ok: false, status: 404, error: 'Chamado não encontrado.' };
  if (!isSuperAdmin && shift.ownerTenantId !== actorTenantId) {
    return { ok: false, status: 403, error: 'Apenas a empresa solicitante pode confirmar o término do serviço.' };
  }
  if (shift.status !== 'aberto' && shift.status !== 'em_andamento') {
    return { ok: false, status: 400, error: 'Este chamado não está em aberto ou em andamento.' };
  }
  if (shift.acceptedCount < 1) {
    return { ok: false, status: 400, error: 'Confirme pelo menos 1 colaborador antes de encerrar e reter o pagamento.' };
  }

  const nowIso = new Date().toISOString();
  shift.holdDaysApplied = state.config.holdDays;
  shift.completedAt = nowIso;
  shift.holdReleaseAt = computeHoldReleaseIso(nowIso, shift.holdDaysApplied);
  shift.status = 'concluido_retido';
  shift.escrowStatus = 'retido';
  shift.updatedAt = nowIso;

  appendLedger(state, {
    shiftId: shift.id,
    shiftTitle: shift.roleTitle,
    tenantName: shift.tenantName,
    type: 'retencao_escrow',
    grossAmountBRL: shift.grossTotalBRL,
    platformFeeBRL: shift.platformFeeBRL,
    netToWorkersBRL: shift.netPayoutBRL,
    note: `Pagamento retido por ${shift.holdDaysApplied} dia(s) para segurança anti-fraude.`,
    createdAt: nowIso,
  });

  state.updatedAt = nowIso;
  saveState();
  return { ok: true, shift };
}

export function openShiftDispute(
  actorTenantId: string,
  actorName: string,
  isSuperAdmin: boolean,
  shiftId: string,
  payload: Record<string, unknown>,
): { ok: true; shift: ShiftRequestRecord } | { ok: false; status: number; error: string } {
  const state = loadState();
  const shift = state.shifts.find((s) => s.id === shiftId);
  if (!shift) return { ok: false, status: 404, error: 'Chamado não encontrado.' };
  if (shift.escrowStatus !== 'retido' || shift.status !== 'concluido_retido') {
    return { ok: false, status: 400, error: 'Só é possível contestar enquanto o pagamento está retido na plataforma.' };
  }

  const isOwner = shift.ownerTenantId === actorTenantId;
  const isAcceptedWorker = state.applications.some(
    (a) => a.shiftId === shiftId && a.status === 'aceito' && a.applicantTenantId === actorTenantId,
  );
  if (!isSuperAdmin && !isOwner && !isAcceptedWorker) {
    return { ok: false, status: 403, error: 'Apenas a empresa ou o colaborador confirmado podem abrir disputa.' };
  }

  const reason = typeof payload.reason === 'string' ? payload.reason.trim().slice(0, 600) : '';
  if (reason.length < 10) {
    return { ok: false, status: 400, error: 'Descreva o motivo da contestação (mínimo 10 caracteres).' };
  }

  const nowIso = new Date().toISOString();
  shift.status = 'em_disputa';
  shift.escrowStatus = 'em_disputa';
  shift.dispute = {
    openedBy: isOwner ? 'empresa' : 'freela',
    openedByName: actorName.trim().slice(0, 80) || (isOwner ? shift.tenantName : 'Colaborador'),
    reason,
    openedAt: nowIso,
  };
  shift.updatedAt = nowIso;

  appendLedger(state, {
    shiftId: shift.id,
    shiftTitle: shift.roleTitle,
    tenantName: shift.tenantName,
    type: 'disputa_aberta',
    grossAmountBRL: shift.grossTotalBRL,
    platformFeeBRL: shift.platformFeeBRL,
    netToWorkersBRL: shift.netPayoutBRL,
    note: `Liberação automática pausada: ${reason.slice(0, 140)}`,
    createdAt: nowIso,
  });

  state.updatedAt = nowIso;
  saveState();
  return { ok: true, shift };
}

export function resolveShiftDispute(
  shiftId: string,
  resolution: DisputeResolution,
  adminNoteRaw?: string,
): { ok: true; shift: ShiftRequestRecord } | { ok: false; status: number; error: string } {
  const state = loadState();
  const shift = state.shifts.find((s) => s.id === shiftId);
  if (!shift) return { ok: false, status: 404, error: 'Chamado não encontrado.' };
  if (shift.escrowStatus !== 'em_disputa' && shift.escrowStatus !== 'retido') {
    return { ok: false, status: 400, error: 'Este chamado não possui saldo retido ou em disputa.' };
  }
  if (resolution !== 'liberar_freela' && resolution !== 'reembolsar_tenant' && resolution !== 'dividir_50_50') {
    return { ok: false, status: 400, error: 'Resolução inválida.' };
  }

  const nowIso = new Date().toISOString();
  const adminNote = (adminNoteRaw || '').trim().slice(0, 300);

  if (shift.dispute) {
    shift.dispute.resolvedAt = nowIso;
    shift.dispute.resolution = resolution;
    shift.dispute.adminNote = adminNote;
  }

  let ledgerType: EscrowLedgerEntry['type'] = 'liberacao_manual';
  let netToWorkers = shift.netPayoutBRL;
  let platformFee = shift.platformFeeBRL;
  let note = adminNote || 'Resolvido manualmente pelo Super Admin.';

  if (resolution === 'liberar_freela') {
    shift.status = 'liberado';
    shift.escrowStatus = 'liberado_manual';
    ledgerType = 'liberacao_manual';
    note = adminNote || 'Disputa encerrada a favor do(s) freelancer(s). Repasse liberado.';
  } else if (resolution === 'reembolsar_tenant') {
    shift.status = 'reembolsado';
    shift.escrowStatus = 'reembolsado';
    ledgerType = 'reembolso_empresa';
    netToWorkers = 0;
    platformFee = 0;
    note = adminNote || 'Disputa encerrada com reembolso integral à empresa.';
  } else {
    shift.status = 'liberado';
    shift.escrowStatus = 'dividido';
    ledgerType = 'divisao_disputa';
    netToWorkers = Number((shift.netPayoutBRL / 2).toFixed(2));
    platformFee = Number((shift.platformFeeBRL / 2).toFixed(2));
    note = adminNote || 'Acordo 50/50 aplicado: metade liberada ao freela e metade reembolsada.';
  }

  shift.releasedAt = nowIso;
  shift.updatedAt = nowIso;
  appendLedger(state, {
    shiftId: shift.id,
    shiftTitle: shift.roleTitle,
    tenantName: shift.tenantName,
    type: ledgerType,
    grossAmountBRL: shift.grossTotalBRL,
    platformFeeBRL: platformFee,
    netToWorkersBRL: netToWorkers,
    note,
    createdAt: nowIso,
  });

  state.updatedAt = nowIso;
  saveState();
  return { ok: true, shift };
}

export function getAdminEscrowOverview(): {
  config: FreelanceEscrowConfig;
  shifts: Array<ShiftRequestRecord & { riskAssessment: EscrowRiskAssessment }>;
  ledger: EscrowLedgerEntry[];
  totals: {
    heldAmountBRL: number;
    heldCount: number;
    disputedAmountBRL: number;
    disputedCount: number;
    autoReleasedCount: number;
    platformFeeRevenueBRL: number;
    openPublicShifts: number;
    highRiskCount: number;
  };
} {
  runEscrowAutoReleaseSweep();
  const state = loadState();
  const held = state.shifts.filter((s) => s.escrowStatus === 'retido');
  const disputed = state.shifts.filter((s) => s.escrowStatus === 'em_disputa');
  const released = state.shifts.filter(
    (s) => s.escrowStatus === 'liberado_auto' || s.escrowStatus === 'liberado_manual',
  );
  const divided = state.shifts.filter((s) => s.escrowStatus === 'dividido');

  const platformFeeRevenueBRL = Number(
    (
      released.reduce((sum, s) => sum + s.platformFeeBRL, 0) +
      divided.reduce((sum, s) => sum + s.platformFeeBRL / 2, 0)
    ).toFixed(2),
  );

  const enrichedShifts = [...state.shifts]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .map((shift) => {
      const tenantShifts = state.shifts.filter((s) => s.ownerTenantId === shift.ownerTenantId);
      const priorDisputesByTenant = tenantShifts.filter(
        (s) => s.id !== shift.id && (s.status === 'em_disputa' || Boolean(s.dispute)),
      ).length;
      const riskAssessment = scoreShiftEscrowRisk(
        {
          grossTotalBRL: shift.grossTotalBRL,
          quantityNeeded: shift.quantityNeeded,
          urgency: shift.urgency,
          roleTitle: shift.roleTitle,
          description: shift.description,
        },
        {
          priorDisputesByTenant,
          totalShiftsByTenant: tenantShifts.length,
        },
      );
      return { ...shift, riskAssessment };
    });

  return {
    config: { ...state.config },
    shifts: enrichedShifts,
    ledger: state.ledger.slice(0, 60),
    totals: {
      heldAmountBRL: Number(held.reduce((sum, s) => sum + s.grossTotalBRL, 0).toFixed(2)),
      heldCount: held.length,
      disputedAmountBRL: Number(disputed.reduce((sum, s) => sum + s.grossTotalBRL, 0).toFixed(2)),
      disputedCount: disputed.length,
      autoReleasedCount: state.shifts.filter((s) => s.escrowStatus === 'liberado_auto').length,
      platformFeeRevenueBRL,
      openPublicShifts: state.shifts.filter((s) => s.status === 'aberto').length,
      highRiskCount: enrichedShifts.filter(
        (s) =>
          (s.escrowStatus === 'retido' || s.escrowStatus === 'em_disputa') &&
          s.riskAssessment.level === 'alto',
      ).length,
    },
  };
}

export function updateAdminEscrowConfig(
  patch: Record<string, unknown>,
): { ok: true; config: FreelanceEscrowConfig } | { ok: false; status: number; error: string } {
  const state = loadState();
  const validated = sanitizeEscrowConfigInput(state.config, patch);
  if (!validated.ok) return { ok: false, status: 400, error: validated.error };
  state.config = validated.config;
  state.updatedAt = validated.config.updatedAt;
  saveState();
  return { ok: true, config: { ...state.config } };
}

export function purgePublicShiftTestRecords(filter: { ownerTenantId?: string; shiftIds?: string[] }): void {
  const state = loadState();
  const sSet = new Set(filter.shiftIds ?? []);
  const owner = filter.ownerTenantId;
  const removed = new Set<string>();
  state.shifts = state.shifts.filter((s) => {
    const drop = sSet.has(s.id) || (owner && s.ownerTenantId === owner);
    if (drop) removed.add(s.id);
    return !drop;
  });
  state.applications = state.applications.filter((a) => !removed.has(a.shiftId));
  state.ledger = state.ledger.filter((l) => !removed.has(l.shiftId));
  saveState();
}

export function setShiftHoldReleaseForTest(shiftId: string, holdReleaseAtIso: string): void {
  const state = loadState();
  const shift = state.shifts.find((s) => s.id === shiftId);
  if (shift) {
    shift.holdReleaseAt = holdReleaseAtIso;
    saveState();
  }
}
