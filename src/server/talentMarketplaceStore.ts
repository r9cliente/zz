import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getQuarantinedIds } from './securityGuard.js';
import { inspectTextContentSafety } from '../shared/contentSafety.js';
import {
  ALLOWED_TALENT_CATEGORIES,
  computeReputationStats,
  createSeedTalentMarketplaceState,
  isSafeHttpUrl,
  sanitizeStringList,
  validateMutualReviewInput,
  type FreelancerAvailability,
  type FreelancerProfileRecord,
  type JobApplicationRecord,
  type TalentBudgetType,
  type TalentCategory,
  type TalentJobStatus,
  type TalentMarketplaceState,
  type TalentReviewRecord,
  type TalentWorkMode,
  type TenantJobRecord,
  type TenantReputationSummary,
} from '../shared/talentMarketplace.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'talent-marketplace.json');

let cache: TalentMarketplaceState | null = null;

function loadState(): TalentMarketplaceState {
  if (cache) return cache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<TalentMarketplaceState>;
      if (
        parsed &&
        Array.isArray(parsed.freelancers) &&
        Array.isArray(parsed.jobs) &&
        Array.isArray(parsed.applications) &&
        Array.isArray(parsed.reviews)
      ) {
        cache = {
          version: 1,
          freelancers: parsed.freelancers,
          jobs: parsed.jobs,
          applications: parsed.applications,
          reviews: parsed.reviews,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
        return cache;
      }
    }
  } catch {
    // fall through to seed
  }
  cache = createSeedTalentMarketplaceState();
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

function recomputeFreelancerReputation(state: TalentMarketplaceState, freelancerId: string): void {
  const freela = state.freelancers.find((f) => f.id === freelancerId);
  if (!freela) return;
  const reviews = state.reviews.filter(
    (r) => r.direction === 'tenant_to_freelancer' && r.targetId === freelancerId,
  );
  const stats = computeReputationStats(reviews, freela.completedJobs);
  freela.ratingAvg = stats.ratingAvg;
  freela.reviewCount = stats.reviewCount;
  freela.reputationScore = stats.reputationScore;
  freela.reputationTier = stats.reputationTier;
}

function buildTenantReputations(state: TalentMarketplaceState): Record<string, TenantReputationSummary> {
  const names = new Map<string, string>();
  const completedCount = new Map<string, number>();

  for (const job of state.jobs) {
    names.set(job.ownerTenantId, job.tenantName);
    if (job.status === 'concluida') {
      completedCount.set(job.ownerTenantId, (completedCount.get(job.ownerTenantId) ?? 0) + 1);
    }
  }
  for (const rev of state.reviews) {
    if (rev.direction === 'freelancer_to_tenant' && !names.has(rev.targetId)) {
      names.set(rev.targetId, rev.targetName);
    }
  }

  const out: Record<string, TenantReputationSummary> = {};
  for (const [tenantId, tenantName] of names.entries()) {
    const tReviews = state.reviews.filter(
      (r) => r.direction === 'freelancer_to_tenant' && r.targetId === tenantId,
    );
    const done = completedCount.get(tenantId) ?? 0;
    const stats = computeReputationStats(tReviews, done);
    out[tenantId] = {
      tenantId,
      tenantName,
      completedJobs: done,
      ...stats,
    };
  }
  return out;
}

export function getTalentMarketplaceSnapshot(options?: {
  viewerTenantId?: string;
  viewerTenantName?: string;
  isSuperAdmin?: boolean;
  category?: string;
  search?: string;
}): {
  jobs: TenantJobRecord[];
  freelancers: FreelancerProfileRecord[];
  applications: JobApplicationRecord[];
  reviews: TalentReviewRecord[];
  tenantReputations: Record<string, TenantReputationSummary>;
  myFreelancerProfile: FreelancerProfileRecord | null;
  myTenantReputation: TenantReputationSummary | null;
  stats: {
    openJobs: number;
    inProgressJobs: number;
    completedJobs: number;
    totalFreelancers: number;
    availableFreelancers: number;
    totalReviews: number;
    avgCommunityRating: number;
  };
} {
  const state = loadState();
  const viewerId = options?.viewerTenantId || '';
  const viewerName = options?.viewerTenantName || 'Minha Empresa';
  const catFilter =
    options?.category && options.category !== 'all' && ALLOWED_TALENT_CATEGORIES.has(options.category as TalentCategory)
      ? (options.category as TalentCategory)
      : null;
  const searchNorm = (options?.search || '').trim().toLowerCase();

  const quarantinedJobs = getQuarantinedIds('job');
  const quarantinedFreelancers = getQuarantinedIds('freelancer');
  let jobs = state.jobs.filter((j) => options?.isSuperAdmin || !quarantinedJobs.has(j.id));
  let freelancers = state.freelancers.filter(
    (f) => options?.isSuperAdmin || !quarantinedFreelancers.has(f.id),
  );

  if (catFilter) {
    jobs = jobs.filter((j) => j.category === catFilter);
    freelancers = freelancers.filter(
      (f) => f.category === catFilter || f.secondaryCategories.includes(catFilter),
    );
  }

  if (searchNorm) {
    jobs = jobs.filter((j) => {
      const hay = `${j.title} ${j.description} ${j.tenantName} ${j.skills.join(' ')}`.toLowerCase();
      return hay.includes(searchNorm);
    });
    freelancers = freelancers.filter((f) => {
      const hay = `${f.name} ${f.headline} ${f.bio} ${f.skills.join(' ')} ${f.qualifications.join(' ')} ${f.interests.join(' ')}`.toLowerCase();
      return hay.includes(searchNorm);
    });
  }

  // Sort jobs: open first, newest first. Sort freelancers: highest reputationScore first.
  const statusOrder: Record<TalentJobStatus, number> = {
    aberta: 0,
    em_andamento: 1,
    concluida: 2,
    cancelada: 3,
  };
  jobs.sort((a, b) => {
    const so = statusOrder[a.status] - statusOrder[b.status];
    if (so !== 0) return so;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
  freelancers.sort((a, b) => b.reputationScore - a.reputationScore || b.ratingAvg - a.ratingAvg);

  const tenantReputations = buildTenantReputations(state);
  const myFreelancerProfile =
    state.freelancers.find((f) => f.ownerTenantId === viewerId) ?? null;

  const myTenantReputation =
    (viewerId && tenantReputations[viewerId]) ||
    (viewerId
      ? {
          tenantId: viewerId,
          tenantName: viewerName,
          ratingAvg: 0,
          reviewCount: 0,
          completedJobs: 0,
          reputationScore: 0,
          reputationTier: 'Novo' as const,
        }
      : null);

  // Only expose applications relevant to job owner, applicant, or super admin
  const visibleJobIds = new Set(
    state.jobs
      .filter((j) => options?.isSuperAdmin || j.ownerTenantId === viewerId)
      .map((j) => j.id),
  );
  const applications = state.applications.filter(
    (a) =>
      options?.isSuperAdmin ||
      visibleJobIds.has(a.jobId) ||
      a.freelancerTenantId === viewerId,
  );

  const totalReviews = state.reviews.length;
  const avgCommunityRating =
    totalReviews > 0
      ? Number((state.reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1))
      : 0;

  return {
    jobs,
    freelancers,
    applications,
    reviews: [...state.reviews].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    tenantReputations,
    myFreelancerProfile,
    myTenantReputation,
    stats: {
      openJobs: state.jobs.filter((j) => j.status === 'aberta').length,
      inProgressJobs: state.jobs.filter((j) => j.status === 'em_andamento').length,
      completedJobs: state.jobs.filter((j) => j.status === 'concluida').length,
      totalFreelancers: state.freelancers.length,
      availableFreelancers: state.freelancers.filter((f) => f.availability === 'disponivel').length,
      totalReviews,
      avgCommunityRating,
    },
  };
}

export function createTenantJob(
  ownerTenantId: string,
  tenantName: string,
  payload: Record<string, unknown>,
): { ok: true; job: TenantJobRecord } | { ok: false; status: number; error: string } {
  const title = typeof payload.title === 'string' ? payload.title.trim().slice(0, 120) : '';
  const description = typeof payload.description === 'string' ? payload.description.trim().slice(0, 1500) : '';
  const category = payload.category as TalentCategory;
  const budgetType: TalentBudgetType =
    payload.budgetType === 'hora' || payload.budgetType === 'mensal' ? payload.budgetType : 'fixo';
  const workMode: TalentWorkMode =
    payload.workMode === 'hibrido' || payload.workMode === 'presencial' ? payload.workMode : 'remoto';

  if (title.length < 5) {
    return { ok: false, status: 400, error: 'Informe um título claro para a vaga (mínimo 5 caracteres).' };
  }
  if (description.length < 15) {
    return { ok: false, status: 400, error: 'Descreva melhor o escopo da vaga (mínimo 15 caracteres).' };
  }
  if (!ALLOWED_TALENT_CATEGORIES.has(category)) {
    return { ok: false, status: 400, error: 'Escolha uma categoria válida para a vaga.' };
  }
  const jobSafety = inspectTextContentSafety(`${title}\n${description}`);
  if (jobSafety.blocked) {
    return {
      ok: false,
      status: 400,
      error: jobSafety.primaryMessage || 'Conteúdo da vaga bloqueado por segurança.',
    };
  }

  const budgetMinRaw = Number(payload.budgetMinBRL ?? 0);
  const budgetMaxRaw = Number(payload.budgetMaxBRL ?? budgetMinRaw);
  if (!Number.isFinite(budgetMinRaw) || budgetMinRaw < 0 || !Number.isFinite(budgetMaxRaw) || budgetMaxRaw < 0) {
    return { ok: false, status: 400, error: 'Valores de orçamento inválidos.' };
  }
  const budgetMinBRL = Math.round(Math.min(500_000, budgetMinRaw));
  const budgetMaxBRL = Math.round(Math.min(500_000, Math.max(budgetMinBRL, budgetMaxRaw)));

  const deadlineRaw = Number(payload.deadlineDays ?? 7);
  const deadlineDays = Number.isFinite(deadlineRaw)
    ? Math.max(1, Math.min(365, Math.round(deadlineRaw)))
    : 7;

  const skills = sanitizeStringList(payload.skills, 10, 32);
  const nowIso = new Date().toISOString();

  const job: TenantJobRecord = {
    id: `job_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    ownerTenantId,
    tenantName: tenantName.trim().slice(0, 80) || 'Empresa Parceira',
    title,
    description,
    category,
    skills,
    budgetType,
    budgetMinBRL,
    budgetMaxBRL,
    deadlineDays,
    workMode,
    status: 'aberta',
    applicantsCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const state = loadState();
  state.jobs.unshift(job);
  state.updatedAt = nowIso;
  saveState();
  return { ok: true, job };
}

export function deleteTenantJob(
  actorTenantId: string,
  isSuperAdmin: boolean,
  jobId: string,
): { ok: true } | { ok: false; status: number; error: string } {
  const state = loadState();
  const idx = state.jobs.findIndex((j) => j.id === jobId);
  if (idx === -1) return { ok: false, status: 404, error: 'Vaga não encontrada.' };
  const job = state.jobs[idx];
  if (!isSuperAdmin && job.ownerTenantId !== actorTenantId) {
    return { ok: false, status: 403, error: 'Apenas a empresa que publicou esta vaga pode excluí-la.' };
  }
  state.jobs.splice(idx, 1);
  state.applications = state.applications.filter((a) => a.jobId !== jobId);
  state.updatedAt = new Date().toISOString();
  saveState();
  return { ok: true };
}

export function upsertFreelancerProfile(
  ownerTenantId: string,
  payload: Record<string, unknown>,
): { ok: true; freelancer: FreelancerProfileRecord; created: boolean } | { ok: false; status: number; error: string } {
  const name = typeof payload.name === 'string' ? payload.name.trim().slice(0, 80) : '';
  const headline = typeof payload.headline === 'string' ? payload.headline.trim().slice(0, 140) : '';
  const bio = typeof payload.bio === 'string' ? payload.bio.trim().slice(0, 1200) : '';
  const category = payload.category as TalentCategory;
  const portfolioUrl = typeof payload.portfolioUrl === 'string' ? payload.portfolioUrl.trim().slice(0, 260) : '';
  const city = typeof payload.city === 'string' ? payload.city.trim().slice(0, 80) : 'Brasil';
  const availability: FreelancerAvailability =
    payload.availability === 'parcial' || payload.availability === 'ocupado'
      ? payload.availability
      : 'disponivel';
  const workMode: TalentWorkMode =
    payload.workMode === 'hibrido' || payload.workMode === 'presencial'
      ? payload.workMode
      : 'remoto';

  if (name.length < 2) return { ok: false, status: 400, error: 'Informe seu nome profissional.' };
  if (headline.length < 6) return { ok: false, status: 400, error: 'Informe um título profissional (mínimo 6 caracteres).' };
  if (!ALLOWED_TALENT_CATEGORIES.has(category)) return { ok: false, status: 400, error: 'Selecione uma categoria principal válida.' };
  if (!isSafeHttpUrl(portfolioUrl)) {
    return { ok: false, status: 400, error: 'A URL do portfólio deve começar com https:// ou http://.' };
  }
  const profileSafety = inspectTextContentSafety(`${name}\n${headline}\n${bio}`);
  if (profileSafety.blocked) {
    return {
      ok: false,
      status: 400,
      error: profileSafety.primaryMessage || 'Conteúdo do perfil bloqueado por segurança.',
    };
  }

  const hourlyRaw = Number(payload.hourlyRateBRL ?? 100);
  const hourlyRateBRL = Number.isFinite(hourlyRaw)
    ? Math.max(15, Math.min(5000, Math.round(hourlyRaw)))
    : 100;

  const secondaryCategories = Array.isArray(payload.secondaryCategories)
    ? (payload.secondaryCategories.filter(
        (c): c is TalentCategory =>
          typeof c === 'string' && c !== category && ALLOWED_TALENT_CATEGORIES.has(c as TalentCategory),
      ).slice(0, 3))
    : [];

  const qualifications = sanitizeStringList(payload.qualifications, 12, 80);
  const interests = sanitizeStringList(payload.interests, 12, 60);
  const skills = sanitizeStringList(payload.skills, 15, 36);

  const state = loadState();
  const nowIso = new Date().toISOString();
  const existing = state.freelancers.find((f) => f.ownerTenantId === ownerTenantId);

  if (existing) {
    existing.name = name;
    existing.headline = headline;
    existing.bio = bio;
    existing.category = category;
    existing.secondaryCategories = secondaryCategories;
    existing.qualifications = qualifications;
    existing.interests = interests;
    existing.skills = skills;
    existing.portfolioUrl = portfolioUrl;
    existing.hourlyRateBRL = hourlyRateBRL;
    existing.availability = availability;
    existing.workMode = workMode;
    existing.city = city || 'Brasil';
    existing.updatedAt = nowIso;
    recomputeFreelancerReputation(state, existing.id);
    state.updatedAt = nowIso;
    saveState();
    return { ok: true, freelancer: existing, created: false };
  }

  const stats = computeReputationStats([], 0);
  const freelancer: FreelancerProfileRecord = {
    id: `freela_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    ownerTenantId,
    name,
    headline,
    bio,
    category,
    secondaryCategories,
    qualifications,
    interests,
    skills,
    portfolioUrl,
    hourlyRateBRL,
    availability,
    workMode,
    city: city || 'Brasil',
    completedJobs: 0,
    ...stats,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  state.freelancers.unshift(freelancer);
  state.updatedAt = nowIso;
  saveState();
  return { ok: true, freelancer, created: true };
}

export function applyToTenantJob(
  applicantTenantId: string,
  jobId: string,
  payload: Record<string, unknown>,
): { ok: true; application: JobApplicationRecord } | { ok: false; status: number; error: string } {
  const state = loadState();
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return { ok: false, status: 404, error: 'Vaga não encontrada.' };
  if (job.status !== 'aberta') {
    return { ok: false, status: 400, error: 'Esta vaga não está mais aceitando candidaturas.' };
  }
  if (job.ownerTenantId === applicantTenantId) {
    return { ok: false, status: 400, error: 'Você não pode se candidatar à própria vaga.' };
  }

  const freelancer = state.freelancers.find((f) => f.ownerTenantId === applicantTenantId);
  if (!freelancer) {
    return {
      ok: false,
      status: 400,
      error: 'Crie primeiro seu Perfil na aba "Freelancers" (qualificações e interesses) antes de se candidatar.',
    };
  }

  const duplicate = state.applications.find(
    (a) => a.jobId === jobId && a.freelancerId === freelancer.id,
  );
  if (duplicate) {
    return { ok: false, status: 409, error: 'Você já enviou uma proposta para esta vaga.' };
  }

  const coverLetter = typeof payload.coverLetter === 'string' ? payload.coverLetter.trim().slice(0, 800) : '';
  if (coverLetter.length < 10) {
    return { ok: false, status: 400, error: 'Escreva uma apresentação curta (mínimo 10 caracteres).' };
  }
  const proposedRaw = Number(payload.proposedBudgetBRL ?? job.budgetMinBRL);
  const proposedBudgetBRL = Number.isFinite(proposedRaw) && proposedRaw >= 0
    ? Math.round(Math.min(500_000, proposedRaw))
    : job.budgetMinBRL;
  const daysRaw = Number(payload.estimatedDays ?? job.deadlineDays);
  const estimatedDays = Number.isFinite(daysRaw) ? Math.max(1, Math.min(365, Math.round(daysRaw))) : job.deadlineDays;

  const application: JobApplicationRecord = {
    id: `app_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    jobId,
    freelancerId: freelancer.id,
    freelancerTenantId: applicantTenantId,
    freelancerName: freelancer.name,
    coverLetter,
    proposedBudgetBRL,
    estimatedDays,
    status: 'pendente',
    createdAt: new Date().toISOString(),
  };

  state.applications.unshift(application);
  job.applicantsCount = state.applications.filter((a) => a.jobId === jobId).length;
  job.updatedAt = application.createdAt;
  state.updatedAt = application.createdAt;
  saveState();
  return { ok: true, application };
}

export function acceptJobApplication(
  actorTenantId: string,
  isSuperAdmin: boolean,
  jobId: string,
  applicationId: string,
): { ok: true; job: TenantJobRecord; application: JobApplicationRecord } | { ok: false; status: number; error: string } {
  const state = loadState();
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return { ok: false, status: 404, error: 'Vaga não encontrada.' };
  if (!isSuperAdmin && job.ownerTenantId !== actorTenantId) {
    return { ok: false, status: 403, error: 'Apenas a empresa dona da vaga pode selecionar o freelancer.' };
  }
  if (job.status !== 'aberta') {
    return { ok: false, status: 400, error: 'Esta vaga já não está mais aberta.' };
  }
  const app = state.applications.find((a) => a.id === applicationId && a.jobId === jobId);
  if (!app) return { ok: false, status: 404, error: 'Candidatura não encontrada.' };

  const nowIso = new Date().toISOString();
  app.status = 'aceita';
  for (const other of state.applications) {
    if (other.jobId === jobId && other.id !== applicationId && other.status === 'pendente') {
      other.status = 'recusada';
    }
  }
  job.status = 'em_andamento';
  job.hiredFreelancerId = app.freelancerId;
  job.hiredFreelancerName = app.freelancerName;
  job.updatedAt = nowIso;
  state.updatedAt = nowIso;
  saveState();
  return { ok: true, job, application: app };
}

export function completeTenantJob(
  actorTenantId: string,
  isSuperAdmin: boolean,
  jobId: string,
): { ok: true; job: TenantJobRecord } | { ok: false; status: number; error: string } {
  const state = loadState();
  const job = state.jobs.find((j) => j.id === jobId);
  if (!job) return { ok: false, status: 404, error: 'Vaga não encontrada.' };
  if (!isSuperAdmin && job.ownerTenantId !== actorTenantId) {
    return { ok: false, status: 403, error: 'Apenas a empresa dona da vaga pode concluí-la.' };
  }
  if (job.status !== 'em_andamento') {
    return { ok: false, status: 400, error: 'Apenas vagas em andamento podem ser marcadas como concluídas.' };
  }

  const nowIso = new Date().toISOString();
  job.status = 'concluida';
  job.completedAt = nowIso;
  job.updatedAt = nowIso;

  if (job.hiredFreelancerId) {
    const freela = state.freelancers.find((f) => f.id === job.hiredFreelancerId);
    if (freela) {
      freela.completedJobs += 1;
      freela.updatedAt = nowIso;
      recomputeFreelancerReputation(state, freela.id);
    }
  }

  state.updatedAt = nowIso;
  saveState();
  return { ok: true, job };
}

export function createMutualReview(
  reviewerTenantId: string,
  reviewerName: string,
  isSuperAdmin: boolean,
  payload: Record<string, unknown>,
): { ok: true; review: TalentReviewRecord } | { ok: false; status: number; error: string } {
  const validated = validateMutualReviewInput(payload);
  if (!validated.ok) return { ok: false, status: 400, error: validated.error };

  const state = loadState();
  const job = state.jobs.find((j) => j.id === validated.jobId);
  if (!job) return { ok: false, status: 404, error: 'Vaga não encontrada.' };
  if (job.status !== 'concluida' && job.status !== 'em_andamento') {
    return { ok: false, status: 400, error: 'Só é possível avaliar após contratação ou conclusão da vaga.' };
  }
  if (!job.hiredFreelancerId) {
    return { ok: false, status: 400, error: 'Esta vaga ainda não possui freelancer contratado.' };
  }

  const freelancer = state.freelancers.find((f) => f.id === job.hiredFreelancerId);
  if (!freelancer) return { ok: false, status: 404, error: 'Freelancer contratado não encontrado.' };

  const dup = state.reviews.find(
    (r) => r.jobId === job.id && r.direction === validated.direction,
  );
  if (dup) {
    return { ok: false, status: 409, error: 'Esta avaliação já foi registrada para esta vaga.' };
  }

  let targetId = '';
  let targetName = '';
  let effectiveReviewerName = reviewerName.trim().slice(0, 80) || 'Participante';

  if (validated.direction === 'tenant_to_freelancer') {
    if (!isSuperAdmin && job.ownerTenantId !== reviewerTenantId) {
      return { ok: false, status: 403, error: 'Apenas a empresa contratante pode avaliar este freelancer.' };
    }
    targetId = freelancer.id;
    targetName = freelancer.name;
    effectiveReviewerName = job.tenantName;
  } else {
    if (!isSuperAdmin && freelancer.ownerTenantId !== reviewerTenantId) {
      return { ok: false, status: 403, error: 'Apenas o freelancer contratado pode avaliar a empresa.' };
    }
    targetId = job.ownerTenantId;
    targetName = job.tenantName;
    effectiveReviewerName = freelancer.name;
  }

  const review: TalentReviewRecord = {
    id: `rev_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    jobId: job.id,
    jobTitle: job.title,
    direction: validated.direction,
    reviewerTenantId,
    reviewerName: effectiveReviewerName,
    targetId,
    targetName,
    rating: validated.rating,
    criteria: validated.criteria,
    comment: validated.comment,
    createdAt: new Date().toISOString(),
  };

  state.reviews.unshift(review);
  if (validated.direction === 'tenant_to_freelancer') {
    recomputeFreelancerReputation(state, freelancer.id);
  }
  state.updatedAt = review.createdAt;
  saveState();
  return { ok: true, review };
}

export function purgeTalentTestRecords(filter: {
  jobIds?: string[];
  freelancerIds?: string[];
  ownerTenantId?: string;
}): void {
  const state = loadState();
  const jSet = new Set(filter.jobIds ?? []);
  const fSet = new Set(filter.freelancerIds ?? []);
  const owner = filter.ownerTenantId;

  const removedJobIds = new Set<string>();
  state.jobs = state.jobs.filter((j) => {
    const drop = jSet.has(j.id) || (owner && j.ownerTenantId === owner);
    if (drop) removedJobIds.add(j.id);
    return !drop;
  });

  const removedFreelaIds = new Set<string>();
  state.freelancers = state.freelancers.filter((f) => {
    const drop = fSet.has(f.id) || (owner && f.ownerTenantId === owner);
    if (drop) removedFreelaIds.add(f.id);
    return !drop;
  });

  state.applications = state.applications.filter(
    (a) =>
      !removedJobIds.has(a.jobId) &&
      !removedFreelaIds.has(a.freelancerId) &&
      !(owner && a.freelancerTenantId === owner),
  );
  state.reviews = state.reviews.filter(
    (r) =>
      !removedJobIds.has(r.jobId) &&
      !removedFreelaIds.has(r.targetId) &&
      !(owner && r.reviewerTenantId === owner),
  );
  saveState();
}
