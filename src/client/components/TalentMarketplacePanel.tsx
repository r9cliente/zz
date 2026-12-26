import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Briefcase,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ReportContentModal, type ReportContentTarget } from './ReportContentModal';
import {
  TALENT_CATEGORIES,
  TALENT_CATEGORY_MAP,
  isSafeHttpUrl,
  sanitizeStringList,
  type FreelancerAvailability,
  type FreelancerProfileRecord,
  type ReputationTier,
  type ReviewDirection,
  type TalentBudgetType,
  type TalentCategory,
  type TalentJobStatus,
  type TalentReviewRecord,
  type TalentWorkMode,
  type TenantJobRecord,
} from '../../shared/talentMarketplace';
import {
  acceptTalentJobApplicationApi,
  applyToTalentJobApi,
  completeTalentJobApi,
  createTalentJobApi,
  createTalentReviewApi,
  deleteTalentJobApi,
  fetchTalentMarketplaceApi,
  upsertFreelancerProfileApi,
  type TalentMarketplacePayload,
} from '../api';

export interface TalentMarketplacePanelProps {
  mode: 'jobs' | 'freelancers';
  tenantId: string;
  companyName: string;
  isSuperAdmin: boolean;
  refreshSignal?: number;
  onStatsChange?: (stats: { openJobs: number; totalFreelancers: number }) => void;
  onNotify?: (tone: 'ok' | 'error', text: string) => void;
}

const WORK_MODE_LABELS: Record<TalentWorkMode, string> = {
  remoto: 'Remoto',
  hibrido: 'Híbrido',
  presencial: 'Presencial',
};

const BUDGET_TYPE_LABELS: Record<TalentBudgetType, string> = {
  fixo: 'Valor fixo',
  hora: 'Por hora',
  mensal: 'Mensal',
};

const JOB_STATUS_META: Record<TalentJobStatus, { label: string; className: string }> = {
  aberta: {
    label: 'Aberta',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  em_andamento: {
    label: 'Em andamento',
    className: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  },
  concluida: {
    label: 'Concluída',
    className: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
  },
  cancelada: {
    label: 'Cancelada',
    className: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

const AVAILABILITY_META: Record<FreelancerAvailability, { label: string; dot: string; badge: string }> = {
  disponivel: {
    label: 'Disponível',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900',
  },
  parcial: {
    label: 'Parcial',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900',
  },
  ocupado: {
    label: 'Ocupado',
    dot: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

const TIER_STYLES: Record<ReputationTier, string> = {
  Elite: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800',
  Ouro: 'bg-yellow-100 text-yellow-800 border-yellow-300 dark:bg-yellow-950/60 dark:text-yellow-300 dark:border-yellow-800',
  Prata: 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-600',
  Bronze: 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  Novo: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
};

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatDateShort(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(new Date(ts));
}

function ScoreBadge({
  score,
  tier,
  ratingAvg,
  reviewCount,
  compact = false,
}: {
  score: number;
  tier: ReputationTier;
  ratingAvg: number;
  reviewCount: number;
  compact?: boolean;
}) {
  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${compact ? 'text-[11px]' : 'text-xs'}`}>
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${TIER_STYLES[tier]}`}>
        <Award className="w-3 h-3" />
        <span>{tier}</span>
        <span className="font-mono">{score} pts</span>
      </span>
      <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
        <span>{reviewCount > 0 ? ratingAvg.toFixed(1) : '—'}</span>
        <span className="text-slate-500 dark:text-slate-400 font-normal">({reviewCount})</span>
      </span>
    </div>
  );
}

function StarPicker({
  label,
  value,
  onChange,
  testId,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  testId?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <div className="flex items-center gap-1" role="group" aria-label={label} data-testid={testId}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-label={`${n} estrela${n > 1 ? 's' : ''}`}
            className="p-0.5 cursor-pointer transition-transform hover:scale-110"
          >
            <Star
              className={`w-4 h-4 ${
                n <= value ? 'text-amber-500 fill-amber-500' : 'text-slate-300 dark:text-slate-600'
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

function ReviewItemCard({ review }: { review: TalentReviewRecord }) {
  const isToFreela = review.direction === 'tenant_to_freelancer';
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${
              isToFreela
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
            }`}
          >
            {isToFreela ? 'Empresa → Freelancer' : 'Freelancer → Empresa'}
          </span>
          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {review.reviewerName} → {review.targetName}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs shrink-0">
          <span className="inline-flex items-center gap-0.5 font-bold text-amber-600 dark:text-amber-400">
            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            {review.rating.toFixed(1)}
          </span>
          <span className="text-slate-400">{formatDateShort(review.createdAt)}</span>
        </div>
      </div>
      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">"{review.comment}"</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
        <span>Vaga: <strong className="text-slate-700 dark:text-slate-300">{review.jobTitle}</strong></span>
        <span>{isToFreela ? 'Qualidade' : 'Escopo'}: {review.criteria.primary}/5</span>
        <span>{isToFreela ? 'Prazo' : 'Pagamento'}: {review.criteria.secondary}/5</span>
        <span>Comunicação: {review.criteria.communication}/5</span>
      </div>
    </div>
  );
}

export const TalentMarketplacePanel: React.FC<TalentMarketplacePanelProps> = ({
  mode,
  tenantId,
  companyName,
  isSuperAdmin,
  refreshSignal = 0,
  onStatsChange,
  onNotify,
}) => {
  const [data, setData] = useState<TalentMarketplacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<TalentCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [jobStatusFilter, setJobStatusFilter] = useState<TalentJobStatus | 'all'>('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<FreelancerAvailability | 'all'>('all');

  // Modals
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [confirmDeleteJobId, setConfirmDeleteJobId] = useState<string | null>(null);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [selectedFreelaId, setSelectedFreelaId] = useState<string | null>(null);

  const [reviewDraft, setReviewDraft] = useState<{
    job: TenantJobRecord;
    direction: ReviewDirection;
    targetLabel: string;
  } | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewPrimary, setReviewPrimary] = useState(5);
  const [reviewSecondary, setReviewSecondary] = useState(5);
  const [reviewComm, setReviewComm] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [selectedQualifications, setSelectedQualifications] = useState<string[]>([]);
  const [reportTarget, setReportTarget] = useState<ReportContentTarget | null>(null);

  const toggleQualificationHighlight = useCallback((qualification: string) => {
    const cleanLabel = qualification.trim();
    const key = cleanLabel.toLowerCase();
    if (!key) return;
    setSelectedQualifications((prev) =>
      prev.some((item) => item.toLowerCase() === key)
        ? prev.filter((item) => item.toLowerCase() !== key)
        : [...prev, cleanLabel],
    );
  }, []);

  // Create Job form
  const [jobTitle, setJobTitle] = useState('');
  const [jobCategory, setJobCategory] = useState<TalentCategory>('desenvolvimento');
  const [jobDescription, setJobDescription] = useState('');
  const [jobSkills, setJobSkills] = useState('');
  const [jobBudgetType, setJobBudgetType] = useState<TalentBudgetType>('fixo');
  const [jobBudgetMin, setJobBudgetMin] = useState('1200');
  const [jobBudgetMax, setJobBudgetMax] = useState('2500');
  const [jobDeadlineDays, setJobDeadlineDays] = useState('10');
  const [jobWorkMode, setJobWorkMode] = useState<TalentWorkMode>('remoto');

  // Apply form
  const [coverLetter, setCoverLetter] = useState('');
  const [proposedBudget, setProposedBudget] = useState('');
  const [estimatedDays, setEstimatedDays] = useState('');

  // Freelancer profile form
  const [fpName, setFpName] = useState('');
  const [fpHeadline, setFpHeadline] = useState('');
  const [fpBio, setFpBio] = useState('');
  const [fpCategory, setFpCategory] = useState<TalentCategory>('desenvolvimento');
  const [fpSecondaryCats, setFpSecondaryCats] = useState<TalentCategory[]>([]);
  const [fpQualifications, setFpQualifications] = useState('');
  const [fpInterests, setFpInterests] = useState('');
  const [fpSkills, setFpSkills] = useState('');
  const [fpPortfolioUrl, setFpPortfolioUrl] = useState('');
  const [fpHourlyRate, setFpHourlyRate] = useState('120');
  const [fpAvailability, setFpAvailability] = useState<FreelancerAvailability>('disponivel');
  const [fpWorkMode, setFpWorkMode] = useState<TalentWorkMode>('remoto');
  const [fpCity, setFpCity] = useState('São Paulo, SP');

  const notify = useCallback(
    (tone: 'ok' | 'error', text: string) => {
      onNotify?.(tone, text);
    },
    [onNotify],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const snapshot = await fetchTalentMarketplaceApi({
        category: categoryFilter,
        search,
      });
      setData(snapshot);
      onStatsChange?.({
        openJobs: snapshot.stats.openJobs,
        totalFreelancers: snapshot.stats.totalFreelancers,
      });
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Falha ao carregar Vagas e Freelancers.');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, search, notify, onStatsChange]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadData();
    }, 150);
    return () => window.clearTimeout(t);
  }, [loadData, tenantId, refreshSignal]);

  const openProfileModal = () => {
    const existing = data?.myFreelancerProfile;
    if (existing) {
      setFpName(existing.name);
      setFpHeadline(existing.headline);
      setFpBio(existing.bio);
      setFpCategory(existing.category);
      setFpSecondaryCats(existing.secondaryCategories);
      setFpQualifications(existing.qualifications.join(', '));
      setFpInterests(existing.interests.join(', '));
      setFpSkills(existing.skills.join(', '));
      setFpPortfolioUrl(existing.portfolioUrl);
      setFpHourlyRate(String(existing.hourlyRateBRL));
      setFpAvailability(existing.availability);
      setFpWorkMode(existing.workMode);
      setFpCity(existing.city);
    } else {
      setFpName('');
      setFpHeadline('');
      setFpBio('');
      setFpCategory('desenvolvimento');
      setFpSecondaryCats([]);
      setFpQualifications('');
      setFpInterests('');
      setFpSkills('');
      setFpPortfolioUrl('');
      setFpHourlyRate('120');
      setFpAvailability('disponivel');
      setFpWorkMode('remoto');
      setFpCity('São Paulo, SP');
    }
    setProfileModalOpen(true);
  };

  const openJobDetails = (job: TenantJobRecord) => {
    setSelectedJobId(job.id);
    setConfirmDeleteJobId(null);
    setCoverLetter('');
    setProposedBudget(String(job.budgetMinBRL || 1000));
    setEstimatedDays(String(job.deadlineDays || 7));
  };

  const openReviewModal = (job: TenantJobRecord, direction: ReviewDirection, targetLabel: string) => {
    setReviewDraft({ job, direction, targetLabel });
    setReviewRating(5);
    setReviewPrimary(5);
    setReviewSecondary(5);
    setReviewComm(5);
    setReviewComment('');
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createTalentJobApi({
        title: jobTitle.trim(),
        description: jobDescription.trim(),
        category: jobCategory,
        skills: sanitizeStringList(jobSkills, 10, 32),
        budgetType: jobBudgetType,
        budgetMinBRL: Number(jobBudgetMin || 0),
        budgetMaxBRL: Number(jobBudgetMax || jobBudgetMin || 0),
        deadlineDays: Number(jobDeadlineDays || 7),
        workMode: jobWorkMode,
      });
      setJobModalOpen(false);
      setJobTitle('');
      setJobDescription('');
      setJobSkills('');
      notify('ok', 'Vaga publicada no Marketplace com sucesso!');
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao publicar vaga.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await upsertFreelancerProfileApi({
        name: fpName.trim(),
        headline: fpHeadline.trim(),
        bio: fpBio.trim(),
        category: fpCategory,
        secondaryCategories: fpSecondaryCats.filter((c) => c !== fpCategory).slice(0, 3),
        qualifications: sanitizeStringList(fpQualifications, 12, 80),
        interests: sanitizeStringList(fpInterests, 12, 60),
        skills: sanitizeStringList(fpSkills, 15, 36),
        portfolioUrl: fpPortfolioUrl.trim(),
        hourlyRateBRL: Number(fpHourlyRate || 100),
        availability: fpAvailability,
        workMode: fpWorkMode,
        city: fpCity.trim() || 'Brasil',
      });
      setProfileModalOpen(false);
      notify(
        'ok',
        res.created ? 'Perfil de Freelancer publicado!' : 'Perfil de Freelancer atualizado!',
      );
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar perfil freelancer.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyToJob = async (e: React.FormEvent, jobId: string) => {
    e.preventDefault();
    setBusy(true);
    try {
      await applyToTalentJobApi(jobId, {
        coverLetter: coverLetter.trim(),
        proposedBudgetBRL: Number(proposedBudget || 0),
        estimatedDays: Number(estimatedDays || 7),
      });
      setCoverLetter('');
      notify('ok', 'Proposta enviada para a empresa!');
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Não foi possível enviar candidatura.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptApplication = async (jobId: string, appId: string) => {
    setBusy(true);
    try {
      await acceptTalentJobApplicationApi(jobId, appId);
      notify('ok', 'Freelancer contratado! Vaga marcada como em andamento.');
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Falha ao contratar freelancer.');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteJob = async (jobId: string) => {
    setBusy(true);
    try {
      await completeTalentJobApi(jobId);
      notify('ok', 'Vaga concluída! Agora ambos podem enviar suas avaliações mútuas.');
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Falha ao concluir vaga.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    setBusy(true);
    try {
      await deleteTalentJobApi(jobId);
      setSelectedJobId(null);
      setConfirmDeleteJobId(null);
      notify('ok', 'Vaga removida do Marketplace.');
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Falha ao remover vaga.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewDraft) return;
    setBusy(true);
    try {
      await createTalentReviewApi({
        jobId: reviewDraft.job.id,
        direction: reviewDraft.direction,
        rating: reviewRating,
        criteria: {
          primary: reviewPrimary,
          secondary: reviewSecondary,
          communication: reviewComm,
        },
        comment: reviewComment.trim(),
      });
      setReviewDraft(null);
      notify('ok', 'Avaliação registrada! Pontuação e ranking atualizados.');
      await loadData();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Falha ao enviar avaliação.');
    } finally {
      setBusy(false);
    }
  };

  const filteredJobs = useMemo(() => {
    const all = data?.jobs ?? [];
    if (jobStatusFilter === 'all') return all;
    return all.filter((j) => j.status === jobStatusFilter);
  }, [data, jobStatusFilter]);

  const selectedQualKeys = useMemo(
    () => selectedQualifications.map((q) => q.trim().toLowerCase()),
    [selectedQualifications],
  );

  const baseAvailableFreelancers = useMemo(() => {
    const all = data?.freelancers ?? [];
    if (availabilityFilter === 'all') return all;
    return all.filter((f) => f.availability === availabilityFilter);
  }, [data, availabilityFilter]);

  const filteredFreelancers = useMemo(() => {
    if (selectedQualKeys.length === 0) return baseAvailableFreelancers;
    return baseAvailableFreelancers.filter((f) => {
      const fQuals = f.qualifications.map((q) => q.trim().toLowerCase());
      return selectedQualKeys.every((sk) => fQuals.includes(sk));
    });
  }, [baseAvailableFreelancers, selectedQualKeys]);

  const topTenants = useMemo(() => {
    const reps = Object.values(data?.tenantReputations ?? {});
    return reps
      .sort((a, b) => b.reputationScore - a.reputationScore || b.ratingAvg - a.ratingAvg)
      .slice(0, 4);
  }, [data]);

  const topFreelancers = useMemo(() => {
    return [...(data?.freelancers ?? [])]
      .sort((a, b) => b.reputationScore - a.reputationScore || b.ratingAvg - a.ratingAvg)
      .slice(0, 4);
  }, [data]);

  const selectedJob = useMemo(
    () => (selectedJobId ? (data?.jobs.find((j) => j.id === selectedJobId) ?? null) : null),
    [data, selectedJobId],
  );

  const selectedFreelancer = useMemo(
    () => (selectedFreelaId ? (data?.freelancers.find((f) => f.id === selectedFreelaId) ?? null) : null),
    [data, selectedFreelaId],
  );

  const toggleSecondaryCat = (cat: TalentCategory) => {
    if (cat === fpCategory) return;
    setFpSecondaryCats((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : prev.length < 3 ? [...prev, cat] : prev,
    );
  };

  return (
    <div className="space-y-6" data-testid={mode === 'jobs' ? 'talent-jobs-panel' : 'talent-freelancers-panel'}>
      {/* Summary KPI Strip */}
      {mode === 'jobs' ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Vagas abertas</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
              {data?.stats.openJobs ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Em andamento</p>
            <p className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1 font-mono">
              {data?.stats.inProgressJobs ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Concluídas</p>
            <p className="text-2xl font-bold text-violet-600 dark:text-violet-400 mt-1 font-mono">
              {data?.stats.completedJobs ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Sua reputação
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-xl font-bold text-slate-900 dark:text-white font-mono">
                {data?.myTenantReputation?.reputationScore ?? 0} pts
              </span>
              <span
                className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                  TIER_STYLES[data?.myTenantReputation?.reputationTier ?? 'Novo']
                }`}
              >
                {data?.myTenantReputation?.reputationTier ?? 'Novo'}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Talentos ativos</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
              {data?.stats.totalFreelancers ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Disponíveis agora</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
              {data?.stats.availableFreelancers ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Média da comunidade</p>
            <div className="mt-1 flex items-center gap-1.5">
              <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
              <span className="text-2xl font-bold text-slate-900 dark:text-white font-mono">
                {data?.stats.avgCommunityRating ? data.stats.avgCommunityRating.toFixed(1) : '—'}
              </span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Avaliações mútuas</p>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1 font-mono">
              {data?.stats.totalReviews ?? 0}
            </p>
          </div>
        </div>
      )}

      {/* Search, Filters & Primary CTA */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                mode === 'jobs'
                  ? 'Buscar vagas por título, empresa ou skill...'
                  : 'Buscar freelancers por nome, qualificação, interesse ou skill...'
              }
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          {mode === 'jobs' ? (
            <select
              value={jobStatusFilter}
              onChange={(e) => setJobStatusFilter(e.target.value as TalentJobStatus | 'all')}
              aria-label="Filtrar vagas por status"
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-200"
            >
              <option value="all">Todos os status</option>
              <option value="aberta">Abertas</option>
              <option value="em_andamento">Em andamento</option>
              <option value="concluida">Concluídas</option>
            </select>
          ) : (
            <select
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value as FreelancerAvailability | 'all')}
              aria-label="Filtrar freelancers por disponibilidade"
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-200"
            >
              <option value="all">Toda disponibilidade</option>
              <option value="disponivel">Disponível</option>
              <option value="parcial">Parcial</option>
              <option value="ocupado">Ocupado</option>
            </select>
          )}

          {mode === 'jobs' ? (
            <button
              type="button"
              data-testid="talent-new-job-btn"
              onClick={() => setJobModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Publicar Vaga</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="talent-my-profile-btn"
              onClick={openProfileModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shadow-sm"
            >
              <UserCheck className="w-4 h-4" />
              <span>{data?.myFreelancerProfile ? 'Editar Meu Perfil' : 'Meu Perfil Freela'}</span>
            </button>
          )}
        </div>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por categoria">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            data-testid="talent-cat-all"
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-emerald-400'
            }`}
          >
            Todas as categorias
          </button>
          {TALENT_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-testid={`talent-cat-${cat.id}`}
                onClick={() => setCategoryFilter(cat.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-emerald-400'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: active ? '#ffffff' : cat.accentHex }}
                />
                <span>{cat.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MODE: JOBS */}
      {mode === 'jobs' && (
        <>
          {loading && !data ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-48 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
              ))}
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-10 text-center space-y-2">
              <Briefcase className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhuma vaga encontrada para este filtro.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ajuste a categoria ou publique uma nova vaga para receber propostas de freelancers.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredJobs.map((job) => {
                const cat = TALENT_CATEGORY_MAP[job.category];
                const statusMeta = JOB_STATUS_META[job.status];
                const tRep = data?.tenantReputations[job.ownerTenantId];
                const isOwner = job.ownerTenantId === tenantId || isSuperAdmin;
                return (
                  <article
                    key={job.id}
                    data-testid={`talent-job-card-${job.id}`}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col gap-3.5 hover:border-emerald-400/60 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold"
                        style={{
                          backgroundColor: `${cat.accentHex}18`,
                          color: cat.accentHex,
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cat.accentHex }} />
                        {cat.shortLabel}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                        <span className="text-[11px] text-slate-400">{formatDateShort(job.createdAt)}</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {job.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {job.description}
                      </p>
                    </div>

                    {/* Tenant & Mutual Reputation */}
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {job.tenantName}
                      </span>
                      <ScoreBadge
                        compact
                        score={tRep?.reputationScore ?? 0}
                        tier={tRep?.reputationTier ?? 'Novo'}
                        ratingAvg={tRep?.ratingAvg ?? 0}
                        reviewCount={tRep?.reviewCount ?? 0}
                      />
                    </div>

                    {/* Budget, Deadline, Mode */}
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Orçamento</p>
                        <p className="font-bold text-emerald-700 dark:text-emerald-400">
                          {job.budgetMinBRL === job.budgetMaxBRL
                            ? formatBRL(job.budgetMinBRL)
                            : `${formatBRL(job.budgetMinBRL)}–${formatBRL(job.budgetMaxBRL)}`}
                        </p>
                        <p className="text-[10px] text-slate-500">{BUDGET_TYPE_LABELS[job.budgetType]}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Prazo</p>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {job.deadlineDays} dias
                        </p>
                        <p className="text-[10px] text-slate-500">{WORK_MODE_LABELS[job.workMode]}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Propostas</p>
                        <p className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {job.applicantsCount}
                        </p>
                        {job.hiredFreelancerName && (
                          <p className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate">
                            {job.hiredFreelancerName}
                          </p>
                        )}
                      </div>
                    </div>

                    {job.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {job.skills.slice(0, 5).map((s) => (
                          <span
                            key={s}
                            className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 mt-auto border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openJobDetails(job)}
                        data-testid={`talent-job-open-${job.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>
                          {job.status === 'aberta' && !isOwner
                            ? 'Candidatar-se'
                            : 'Ver Vaga & Avaliações'}
                        </span>
                      </button>

                      <div className="flex items-center gap-3">
                        {!isOwner && (
                          <button
                            type="button"
                            onClick={() =>
                              setReportTarget({
                                targetType: 'job',
                                targetId: job.id,
                                targetLabel: `${job.title} — ${job.tenantName}`,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-amber-600 cursor-pointer"
                            title="Denunciar vaga suspeita"
                          >
                            <Flag className="w-3 h-3" />
                            <span>Denunciar</span>
                          </button>
                        )}
                        {job.hiredFreelancerName && (job.status === 'concluida' || job.status === 'em_andamento') && (
                          <button
                            type="button"
                            onClick={() => openJobDetails(job)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 fill-amber-500" />
                            <span>Avaliar</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* MODE: FREELANCERS */}
      {mode === 'freelancers' && (
        <>
          {/* Ranking Mútuo Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="talent-ranking-strip">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-500" />
                  <span>Ranking de Freelancers (0–1000 pts)</span>
                </h2>
                <span className="text-[11px] font-medium text-slate-400">Avaliado por empresas</span>
              </div>
              <div className="space-y-2.5">
                {topFreelancers.map((f, idx) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFreelaId(f.id)}
                    className="w-full text-left flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{f.name}</span>
                        <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                          {f.reputationScore} pts
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.min(100, Math.round((f.reputationScore / 1000) * 100))}%` }}
                        />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-500" />
                  <span>Ranking de Empresas (0–1000 pts)</span>
                </h2>
                <span className="text-[11px] font-medium text-slate-400">Avaliado por freelancers</span>
              </div>
              <div className="space-y-2.5">
                {topTenants.map((t, idx) => (
                  <div
                    key={t.tenantId}
                    className="flex items-center gap-3 p-2 rounded-xl bg-slate-50/70 dark:bg-slate-800/30"
                  >
                    <span className="w-6 h-6 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-xs font-bold text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{t.tenantName}</span>
                        <span className="text-xs font-mono font-bold text-sky-600 dark:text-sky-400 shrink-0">
                          {t.reputationScore} pts
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-sky-500"
                          style={{ width: `${Math.min(100, Math.round((t.reputationScore / 1000) * 100))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {selectedQualifications.length > 0 && (
            <div
              data-testid="talent-qualification-filter-bar"
              className="rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Qualificações ativas:
                </span>
                {selectedQualifications.map((qLabel) => (
                  <button
                    key={qLabel}
                    type="button"
                    onClick={() => toggleQualificationHighlight(qLabel)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70 transition-colors cursor-pointer"
                    title="Remover filtro"
                  >
                    <span>{qLabel}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300">
                  {filteredFreelancers.length} de {baseAvailableFreelancers.length} profissiona{baseAvailableFreelancers.length === 1 ? 'l' : 'is'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedQualifications([])}
                  className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              </div>
            </div>
          )}

          {loading && !data ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-56 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
              ))}
            </div>
          ) : filteredFreelancers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-10 text-center space-y-2">
              <Users className="w-8 h-8 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhum freelancer encontrado para este filtro.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Publique seu perfil profissional com qualificações e interesses para aparecer nesta categoria.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredFreelancers.map((f) => {
                const cat = TALENT_CATEGORY_MAP[f.category];
                const avMeta = AVAILABILITY_META[f.availability];
                const safePortfolio = f.portfolioUrl && isSafeHttpUrl(f.portfolioUrl) ? f.portfolioUrl : '';
                const hasSelectedQualification = f.qualifications.some((q) =>
                  selectedQualKeys.includes(q.trim().toLowerCase()),
                );
                return (
                  <article
                    key={f.id}
                    data-testid={`talent-freela-card-${f.id}`}
                    data-selected={hasSelectedQualification ? 'true' : 'false'}
                    className={`freelancer-card rounded-2xl border bg-white dark:bg-slate-900 p-5 flex flex-col gap-3.5 transition-all duration-300 ease-out transform-gpu hover:-translate-y-1 hover:shadow-lg hover:shadow-emerald-950/10 dark:hover:shadow-emerald-500/10 ${
                      hasSelectedQualification
                        ? 'border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/20 dark:ring-emerald-400/25 shadow-md shadow-emerald-950/10 dark:shadow-emerald-500/10'
                        : 'border-slate-200 dark:border-slate-800 hover:border-emerald-400/70 dark:hover:border-emerald-500/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900 dark:text-white">{f.name}</h3>
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${avMeta.badge}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${avMeta.dot}`} />
                            {avMeta.label}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-snug">
                          {f.headline}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 font-mono">
                          {formatBRL(f.hourlyRateBRL)}/h
                        </p>
                        <p className="text-[10px] text-slate-500">{WORK_MODE_LABELS[f.workMode]}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <ScoreBadge
                        compact
                        score={f.reputationScore}
                        tier={f.reputationTier}
                        ratingAvg={f.ratingAvg}
                        reviewCount={f.reviewCount}
                      />
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <MapPin className="w-3 h-3" />
                        {f.city} · {f.completedJobs} projetos
                      </span>
                    </div>

                    {/* Categories */}
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold"
                        style={{ backgroundColor: `${cat.accentHex}1A`, color: cat.accentHex }}
                      >
                        {cat.shortLabel}
                      </span>
                      {f.secondaryCategories.map((sc) => {
                        const scMeta = TALENT_CATEGORY_MAP[sc];
                        return (
                          <span
                            key={sc}
                            className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            {scMeta.shortLabel}
                          </span>
                        );
                      })}
                    </div>

                    {/* Qualifications & Professional Interests */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-3">
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Qualificações</p>
                        <ul className="space-y-1">
                          {f.qualifications.length > 0 ? (
                            f.qualifications.slice(0, 3).map((q) => {
                              const isSelected = selectedQualKeys.includes(q.trim().toLowerCase());
                              return (
                                <li key={q}>
                                  <button
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() => toggleQualificationHighlight(q)}
                                    className={`w-full text-left text-[11px] flex items-start gap-1.5 rounded-md px-1.5 py-1 border transition-all duration-200 ease-out cursor-pointer ${
                                      isSelected
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-500 text-emerald-900 dark:text-emerald-200 font-semibold shadow-sm translate-x-0.5'
                                        : 'bg-transparent border-transparent text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800/80 hover:border-emerald-200 dark:hover:border-emerald-800'
                                    }`}
                                  >
                                    <CheckCircle2
                                      className={`w-3 h-3 shrink-0 mt-0.5 transition-transform duration-200 ease-out ${
                                        isSelected ? 'text-emerald-600 dark:text-emerald-400 scale-110' : 'text-emerald-500'
                                      }`}
                                    />
                                    <span className="leading-tight">{q}</span>
                                  </button>
                                </li>
                              );
                            })
                          ) : (
                            <li className="text-[11px] text-slate-400">Não informado</li>
                          )}
                        </ul>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Interesses profissionais</p>
                        <div className="flex flex-wrap gap-1">
                          {f.interests.length > 0 ? (
                            f.interests.slice(0, 4).map((intItem) => (
                              <span
                                key={intItem}
                                className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-medium text-slate-600 dark:text-slate-300"
                              >
                                {intItem}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400">Não informado</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 mt-auto border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedFreelaId(f.id)}
                        data-testid={`talent-freela-open-${f.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>Ver Perfil & Avaliações</span>
                      </button>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              targetType: 'freelancer',
                              targetId: f.id,
                              targetLabel: f.name,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-amber-600 cursor-pointer"
                          title="Denunciar perfil suspeito"
                        >
                          <Flag className="w-3 h-3" />
                          <span>Denunciar</span>
                        </button>
                        {safePortfolio && (
                          <a
                            href={safePortfolio}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            <span>Portfólio</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Recent Mutual Reviews Section */}
      {data && data.reviews.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Avaliações Mútuas Recentes
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Empresas e freelancers avaliam um ao outro para compor o score de 0 a 1000 pontos.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500 font-mono">
              {data.reviews.length} registro{data.reviews.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {data.reviews.slice(0, 4).map((rev) => (
              <ReviewItemCard key={rev.id} review={rev} />
            ))}
          </div>
        </section>
      )}

      {typeof document !== 'undefined' && createPortal(
        <>
      {/* MODAL: PUBLICAR VAGA */}
      {jobModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Publicar vaga para freelancer"
        >
          <form
            onSubmit={handleCreateJob}
            className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Publicar Nova Vaga</h2>
              <button
                type="button"
                onClick={() => setJobModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Título da vaga *</span>
                <input
                  required
                  minLength={5}
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Ex.: Integrar webhook PIX com sistema ERP"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Categoria *</span>
                  <select
                    value={jobCategory}
                    onChange={(e) => setJobCategory(e.target.value as TalentCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {TALENT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Modelo</span>
                  <select
                    value={jobWorkMode}
                    onChange={(e) => setJobWorkMode(e.target.value as TalentWorkMode)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="remoto">Remoto</option>
                    <option value="hibrido">Híbrido</option>
                    <option value="presencial">Presencial</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Escopo e entregáveis *</span>
                <textarea
                  required
                  minLength={15}
                  rows={4}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Explique o objetivo, entregas esperadas e requisitos..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Cobrança</span>
                  <select
                    value={jobBudgetType}
                    onChange={(e) => setJobBudgetType(e.target.value as TalentBudgetType)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="fixo">Fixo</option>
                    <option value="hora">Por hora</option>
                    <option value="mensal">Mensal</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Mínimo (R$)</span>
                  <input
                    type="number"
                    min={0}
                    value={jobBudgetMin}
                    onChange={(e) => setJobBudgetMin(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Máximo (R$)</span>
                  <input
                    type="number"
                    min={0}
                    value={jobBudgetMax}
                    onChange={(e) => setJobBudgetMax(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Prazo (dias)</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={jobDeadlineDays}
                    onChange={(e) => setJobDeadlineDays(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Habilidades desejadas (separadas por vírgula)
                </span>
                <input
                  value={jobSkills}
                  onChange={(e) => setJobSkills(e.target.value)}
                  placeholder="TypeScript, Node.js, Webhooks, CRM"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </label>
            </div>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 bg-slate-50/70 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setJobModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{busy ? 'Publicando...' : 'Publicar Vaga'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: MEU PERFIL FREELANCER */}
      {profileModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Perfil profissional de freelancer"
        >
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Meu Perfil de Freelancer</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Divulgue suas qualificações, interesses profissionais e categorias de atuação.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Nome profissional *</span>
                  <input
                    required
                    minLength={2}
                    value={fpName}
                    onChange={(e) => setFpName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Cidade / UF</span>
                  <input
                    value={fpCity}
                    onChange={(e) => setFpCity(e.target.value)}
                    placeholder="São Paulo, SP"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Título de destaque *</span>
                <input
                  required
                  minLength={6}
                  value={fpHeadline}
                  onChange={(e) => setFpHeadline(e.target.value)}
                  placeholder="Ex.: Especialista em IA, Prompts & Automação WhatsApp"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Sobre você</span>
                <textarea
                  rows={3}
                  value={fpBio}
                  onChange={(e) => setFpBio(e.target.value)}
                  placeholder="Resumo da sua experiência e tipos de projeto que mais entrega..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Categoria principal *</span>
                  <select
                    value={fpCategory}
                    onChange={(e) => {
                      const next = e.target.value as TalentCategory;
                      setFpCategory(next);
                      setFpSecondaryCats((prev) => prev.filter((c) => c !== next));
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    {TALENT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Valor/hora (R$)</span>
                  <input
                    type="number"
                    min={15}
                    max={5000}
                    value={fpHourlyRate}
                    onChange={(e) => setFpHourlyRate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Disponibilidade</span>
                  <select
                    value={fpAvailability}
                    onChange={(e) => setFpAvailability(e.target.value as FreelancerAvailability)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="disponivel">Disponível</option>
                    <option value="parcial">Parcial</option>
                    <option value="ocupado">Ocupado</option>
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Categorias secundárias (até 3)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {TALENT_CATEGORIES.filter((c) => c.id !== fpCategory).map((c) => {
                    const selected = fpSecondaryCats.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleSecondaryCat(c.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          selected
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {c.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Qualificações e certificações (uma por linha ou vírgula)
                </span>
                <textarea
                  rows={2}
                  value={fpQualifications}
                  onChange={(e) => setFpQualifications(e.target.value)}
                  placeholder="Engenharia de Software, AWS Certified, 5 anos com Node.js"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Interesses profissionais (separe por vírgula)
                </span>
                <input
                  value={fpInterests}
                  onChange={(e) => setFpInterests(e.target.value)}
                  placeholder="Agentes de vendas, Integrações ERP, Landing pages"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Skills técnicas (vírgula)
                  </span>
                  <input
                    value={fpSkills}
                    onChange={(e) => setFpSkills(e.target.value)}
                    placeholder="TypeScript, Figma, Meta Ads, CRM"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Modelo preferido</span>
                  <select
                    value={fpWorkMode}
                    onChange={(e) => setFpWorkMode(e.target.value as TalentWorkMode)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="remoto">Remoto</option>
                    <option value="hibrido">Híbrido</option>
                    <option value="presencial">Presencial</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Link de portfólio / LinkedIn / GitHub (opcional, https://)
                </span>
                <input
                  type="url"
                  value={fpPortfolioUrl}
                  onChange={(e) => setFpPortfolioUrl(e.target.value)}
                  placeholder="https://seuportfolio.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </label>
            </div>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 bg-slate-50/70 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{busy ? 'Salvando...' : 'Salvar Perfil'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: DETALHES DA VAGA, CANDIDATURAS & AVALIAÇÕES */}
      {selectedJob && data && (() => {
        const isOwner = selectedJob.ownerTenantId === tenantId || isSuperAdmin;
        const jobApps = data.applications.filter((a) => a.jobId === selectedJob.id);
        const jobReviews = data.reviews.filter((r) => r.jobId === selectedJob.id);
        const hiredFreela = selectedJob.hiredFreelancerId
          ? data.freelancers.find((f) => f.id === selectedJob.hiredFreelancerId)
          : undefined;
        const isHiredFreela = Boolean(hiredFreela && hiredFreela.ownerTenantId === tenantId);
        const hasTenantReview = jobReviews.some((r) => r.direction === 'tenant_to_freelancer');
        const hasFreelaReview = jobReviews.some((r) => r.direction === 'freelancer_to_tenant');
        const tRep = data.tenantReputations[selectedJob.ownerTenantId];
        const statusMeta = JOB_STATUS_META[selectedJob.status];
        const canApply =
          selectedJob.status === 'aberta' &&
          selectedJob.ownerTenantId !== tenantId &&
          !jobApps.some((a) => a.freelancerTenantId === tenantId);

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={selectedJob.title}
          >
            <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${statusMeta.className}`}>
                      {statusMeta.label}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {TALENT_CATEGORY_MAP[selectedJob.category].label}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {selectedJob.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedJobId(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-5">
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {selectedJob.description}
                </p>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500 uppercase font-semibold">Empresa contratante</p>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{selectedJob.tenantName}</p>
                  </div>
                  <ScoreBadge
                    score={tRep?.reputationScore ?? 0}
                    tier={tRep?.reputationTier ?? 'Novo'}
                    ratingAvg={tRep?.ratingAvg ?? 0}
                    reviewCount={tRep?.reviewCount ?? 0}
                  />
                </div>

                {/* Actions for owner / hired freelancer */}
                {(selectedJob.status === 'em_andamento' || selectedJob.status === 'concluida') &&
                  selectedJob.hiredFreelancerName && (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                          Freelancer contratado: <strong>{selectedJob.hiredFreelancerName}</strong>
                        </p>
                        {isOwner && selectedJob.status === 'em_andamento' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleCompleteJob(selectedJob.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            Marcar como Concluída
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {isOwner && !hasTenantReview && (
                          <button
                            type="button"
                            onClick={() =>
                              openReviewModal(
                                selectedJob,
                                'tenant_to_freelancer',
                                selectedJob.hiredFreelancerName || 'Freelancer',
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 fill-slate-950" />
                            <span>Avaliar Freelancer</span>
                          </button>
                        )}
                        {(isHiredFreela || isSuperAdmin) && !hasFreelaReview && (
                          <button
                            type="button"
                            onClick={() =>
                              openReviewModal(
                                selectedJob,
                                'freelancer_to_tenant',
                                selectedJob.tenantName,
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 fill-white" />
                            <span>Avaliar Empresa</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                {/* Apply Form */}
                {canApply && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Enviar proposta</h3>
                    {!data.myFreelancerProfile ? (
                      <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                        <p>
                          Para se candidatar às vagas, crie primeiro seu Perfil de Freelancer com qualificações e interesses.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedJobId(null);
                            openProfileModal();
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Criar Meu Perfil Freela</span>
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={(e) => void handleApplyToJob(e, selectedJob.id)} className="space-y-3">
                        <textarea
                          required
                          minLength={10}
                          rows={3}
                          value={coverLetter}
                          onChange={(e) => setCoverLetter(e.target.value)}
                          placeholder="Apresente sua experiência relacionada e como vai entregar o projeto..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                        />
                        <div className="grid grid-cols-2 gap-3">
                          <label className="block space-y-1">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Proposta (R$)
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={proposedBudget}
                              onChange={(e) => setProposedBudget(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Prazo estimado (dias)
                            </span>
                            <input
                              type="number"
                              min={1}
                              value={estimatedDays}
                              onChange={(e) => setEstimatedDays(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                            />
                          </label>
                        </div>
                        <button
                          type="submit"
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Enviar Proposta</span>
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {/* Applications List */}
                {jobApps.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Candidaturas ({jobApps.length})
                    </h3>
                    {jobApps.map((app) => (
                      <div
                        key={app.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {app.freelancerName}
                          </span>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatBRL(app.proposedBudgetBRL)} · {app.estimatedDays}d
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold uppercase">
                              {app.status}
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{app.coverLetter}</p>
                        {isOwner && selectedJob.status === 'aberta' && app.status === 'pendente' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAcceptApplication(selectedJob.id, app.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Contratar {app.freelancerName}</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Reviews for this job */}
                {jobReviews.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Avaliações desta vaga ({jobReviews.length})
                    </h3>
                    {jobReviews.map((rev) => (
                      <ReviewItemCard key={rev.id} review={rev} />
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
                <div>
                  {isOwner && (
                    confirmDeleteJobId === selectedJob.id ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-rose-600 font-semibold">Confirmar exclusão?</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteJob(selectedJob.id)}
                          className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Sim, excluir
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteJobId(null)}
                          className="px-2 py-1 text-xs text-slate-500 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteJobId(selectedJob.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir vaga</span>
                      </button>
                    )
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedJobId(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: PERFIL DO FREELANCER & HISTÓRICO DE AVALIAÇÕES */}
      {selectedFreelancer && data && (() => {
        const receivedReviews = data.reviews.filter(
          (r) => r.direction === 'tenant_to_freelancer' && r.targetId === selectedFreelancer.id,
        );
        const givenReviews = data.reviews.filter(
          (r) => r.direction === 'freelancer_to_tenant' && r.reviewerTenantId === selectedFreelancer.ownerTenantId,
        );
        const safePortfolio =
          selectedFreelancer.portfolioUrl && isSafeHttpUrl(selectedFreelancer.portfolioUrl)
            ? selectedFreelancer.portfolioUrl
            : '';

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Perfil de ${selectedFreelancer.name}`}
          >
            <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {selectedFreelancer.name}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {selectedFreelancer.headline}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFreelaId(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 overflow-y-auto space-y-5">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ScoreBadge
                      score={selectedFreelancer.reputationScore}
                      tier={selectedFreelancer.reputationTier}
                      ratingAvg={selectedFreelancer.ratingAvg}
                      reviewCount={selectedFreelancer.reviewCount}
                    />
                    <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 font-mono">
                      {formatBRL(selectedFreelancer.hourlyRateBRL)}/h
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${Math.min(100, Math.round((selectedFreelancer.reputationScore / 1000) * 100))}%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {selectedFreelancer.completedJobs} projetos concluídos · {selectedFreelancer.city} · {WORK_MODE_LABELS[selectedFreelancer.workMode]}
                  </p>
                </div>

                {selectedFreelancer.bio && (
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {selectedFreelancer.bio}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Qualificações
                    </h3>
                    <ul className="space-y-1.5">
                      {selectedFreelancer.qualifications.map((q) => (
                        <li key={q} className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Interesses profissionais
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedFreelancer.interests.map((it) => (
                        <span
                          key={it}
                          className="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-xs font-medium"
                        >
                          {it}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {selectedFreelancer.skills.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Skills</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedFreelancer.skills.map((s) => (
                        <span
                          key={s}
                          className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Avaliações recebidas ({receivedReviews.length})
                  </h3>
                  {receivedReviews.length > 0 ? (
                    receivedReviews.map((rev) => <ReviewItemCard key={rev.id} review={rev} />)
                  ) : (
                    <p className="text-xs text-slate-400">Ainda sem avaliações recebidas.</p>
                  )}
                </div>

                {givenReviews.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Avaliações enviadas para empresas ({givenReviews.length})
                    </h3>
                    {givenReviews.map((rev) => <ReviewItemCard key={rev.id} review={rev} />)}
                  </div>
                )}
              </div>
              <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900">
                <div>
                  {safePortfolio && (
                    <a
                      href={safePortfolio}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      <span>Abrir portfólio</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFreelaId(null)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: AVALIAÇÃO MÚTUA */}
      {reviewDraft && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar avaliação mútua"
        >
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Avaliar {reviewDraft.targetLabel}
                </h2>
                <p className="text-xs text-slate-500">{reviewDraft.job.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setReviewDraft(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <StarPicker label="Nota geral" value={reviewRating} onChange={setReviewRating} testId="review-star-overall" />
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2.5">
                <StarPicker
                  label={reviewDraft.direction === 'tenant_to_freelancer' ? 'Qualidade da entrega' : 'Clareza do escopo'}
                  value={reviewPrimary}
                  onChange={setReviewPrimary}
                />
                <StarPicker
                  label={reviewDraft.direction === 'tenant_to_freelancer' ? 'Cumprimento de prazo' : 'Pontualidade do pagamento'}
                  value={reviewSecondary}
                  onChange={setReviewSecondary}
                />
                <StarPicker label="Comunicação" value={reviewComm} onChange={setReviewComm} />
              </div>
              <label className="block space-y-1 pt-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Comentário *
                </span>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Compartilhe como foi a experiência de trabalho..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </label>
            </div>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 bg-slate-50/70 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setReviewDraft(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
              >
                <Star className="w-3.5 h-3.5 fill-white" />
                <span>{busy ? 'Enviando...' : 'Publicar Avaliação'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
      {reportTarget && (
        <ReportContentModal
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmitted={({ message, quarantined }) => {
            notify('ok', message);
            if (quarantined) {
              void loadData();
            }
          }}
        />
      )}
        </>,
        document.body,
      )}
    </div>
  );
};
