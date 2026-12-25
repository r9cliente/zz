export type TalentCategory =
  | 'desenvolvimento'
  | 'design_ui'
  | 'ia_automacao'
  | 'marketing_trafego'
  | 'vendas_crm'
  | 'delivery_operacoes'
  | 'suporte_cs'
  | 'financeiro_juridico';

export type TalentWorkMode = 'remoto' | 'hibrido' | 'presencial';
export type TalentBudgetType = 'fixo' | 'hora' | 'mensal';
export type TalentJobStatus = 'aberta' | 'em_andamento' | 'concluida' | 'cancelada';
export type FreelancerAvailability = 'disponivel' | 'parcial' | 'ocupado';
export type ReviewDirection = 'tenant_to_freelancer' | 'freelancer_to_tenant';
export type ReputationTier = 'Novo' | 'Bronze' | 'Prata' | 'Ouro' | 'Elite';

export interface TalentCategoryMeta {
  id: TalentCategory;
  label: string;
  shortLabel: string;
  accentHex: string;
}

export const TALENT_CATEGORIES: TalentCategoryMeta[] = [
  { id: 'desenvolvimento', label: 'Desenvolvimento & APIs', shortLabel: 'Dev & APIs', accentHex: '#0ea5e9' },
  { id: 'ia_automacao', label: 'IA, Agentes & Automação', shortLabel: 'IA & Automação', accentHex: '#10b981' },
  { id: 'design_ui', label: 'Design, UI/UX & Branding', shortLabel: 'Design & UX', accentHex: '#8b5cf6' },
  { id: 'marketing_trafego', label: 'Marketing, Tráfego & Copy', shortLabel: 'Marketing', accentHex: '#f59e0b' },
  { id: 'vendas_crm', label: 'Vendas, SDR & CRM', shortLabel: 'Vendas & CRM', accentHex: '#14b8a6' },
  { id: 'delivery_operacoes', label: 'Delivery, Logística & Operações', shortLabel: 'Delivery & Ops', accentHex: '#f97316' },
  { id: 'suporte_cs', label: 'Suporte & Customer Success', shortLabel: 'Suporte & CS', accentHex: '#ec4899' },
  { id: 'financeiro_juridico', label: 'Financeiro & Jurídico', shortLabel: 'Fin. & Jurídico', accentHex: '#64748b' },
];

export const TALENT_CATEGORY_MAP: Record<TalentCategory, TalentCategoryMeta> = Object.fromEntries(
  TALENT_CATEGORIES.map((c) => [c.id, c]),
) as Record<TalentCategory, TalentCategoryMeta>;

export const ALLOWED_TALENT_CATEGORIES = new Set<TalentCategory>(TALENT_CATEGORIES.map((c) => c.id));

export interface FreelancerProfileRecord {
  id: string;
  ownerTenantId: string;
  name: string;
  headline: string;
  bio: string;
  category: TalentCategory;
  secondaryCategories: TalentCategory[];
  qualifications: string[];
  interests: string[];
  skills: string[];
  portfolioUrl: string;
  hourlyRateBRL: number;
  availability: FreelancerAvailability;
  workMode: TalentWorkMode;
  city: string;
  completedJobs: number;
  ratingAvg: number;
  reviewCount: number;
  reputationScore: number;
  reputationTier: ReputationTier;
  createdAt: string;
  updatedAt: string;
}

export interface TenantJobRecord {
  id: string;
  ownerTenantId: string;
  tenantName: string;
  title: string;
  description: string;
  category: TalentCategory;
  skills: string[];
  budgetType: TalentBudgetType;
  budgetMinBRL: number;
  budgetMaxBRL: number;
  deadlineDays: number;
  workMode: TalentWorkMode;
  status: TalentJobStatus;
  hiredFreelancerId?: string;
  hiredFreelancerName?: string;
  applicantsCount: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface JobApplicationRecord {
  id: string;
  jobId: string;
  freelancerId: string;
  freelancerTenantId: string;
  freelancerName: string;
  coverLetter: string;
  proposedBudgetBRL: number;
  estimatedDays: number;
  status: 'pendente' | 'aceita' | 'recusada';
  createdAt: string;
}

export interface ReviewCriteriaScores {
  primary: number; // Qualidade (para freela) ou Clareza do escopo (para tenant)
  secondary: number; // Prazo (para freela) ou Pontualidade pagamento (para tenant)
  communication: number; // Comunicação (ambos)
}

export interface TalentReviewRecord {
  id: string;
  jobId: string;
  jobTitle: string;
  direction: ReviewDirection;
  reviewerTenantId: string;
  reviewerName: string;
  targetId: string; // freelancerId OR ownerTenantId
  targetName: string;
  rating: number; // 1..5
  criteria: ReviewCriteriaScores;
  comment: string;
  createdAt: string;
}

export interface TenantReputationSummary {
  tenantId: string;
  tenantName: string;
  ratingAvg: number;
  reviewCount: number;
  completedJobs: number;
  reputationScore: number;
  reputationTier: ReputationTier;
}

export interface TalentMarketplaceState {
  version: 1;
  freelancers: FreelancerProfileRecord[];
  jobs: TenantJobRecord[];
  applications: JobApplicationRecord[];
  reviews: TalentReviewRecord[];
  updatedAt: string;
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true; // optional field
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeStringList(input: unknown, maxItems = 10, maxLen = 48): string[] {
  const rawList = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(/[,;\n]+/)
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function clampStarRating(value: unknown, fallback = 5): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.min(5, Math.round(parsed)));
}

export function getReputationTier(score: number, reviewCount: number): ReputationTier {
  if (reviewCount === 0 && score < 50) return 'Novo';
  if (score >= 860) return 'Elite';
  if (score >= 700) return 'Ouro';
  if (score >= 520) return 'Prata';
  return 'Bronze';
}

export function computeReputationStats(
  reviews: ReadonlyArray<{ rating: number; criteria?: Partial<ReviewCriteriaScores> }>,
  completedJobs: number,
): {
  ratingAvg: number;
  reviewCount: number;
  reputationScore: number;
  reputationTier: ReputationTier;
} {
  const reviewCount = reviews.length;
  if (reviewCount === 0) {
    const baseScore = Math.min(320, Math.max(0, completedJobs * 40));
    return {
      ratingAvg: 0,
      reviewCount: 0,
      reputationScore: baseScore,
      reputationTier: getReputationTier(baseScore, 0),
    };
  }

  let sumRating = 0;
  let sumCriteria = 0;
  let criteriaSamples = 0;
  for (const r of reviews) {
    sumRating += clampStarRating(r.rating);
    if (r.criteria) {
      const vals = [r.criteria.primary, r.criteria.secondary, r.criteria.communication].filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v),
      );
      if (vals.length > 0) {
        sumCriteria += vals.reduce((a, b) => a + clampStarRating(b), 0) / vals.length;
        criteriaSamples += 1;
      }
    }
  }

  const ratingAvg = Number((sumRating / reviewCount).toFixed(1));
  const criteriaAvg = criteriaSamples > 0 ? sumCriteria / criteriaSamples : ratingAvg;

  // Bayesian smoothed quality score (0..780 pts) + volume/experience bonus (0..220 pts)
  const priorWeight = 1.5;
  const priorMean = 4.0;
  const combinedQuality = (ratingAvg * 0.7 + criteriaAvg * 0.3);
  const smoothed = (combinedQuality * reviewCount + priorMean * priorWeight) / (reviewCount + priorWeight);
  const qualityPoints = (smoothed / 5) * 780;
  const volumeBonus = Math.min(100, reviewCount * 22);
  const completionBonus = Math.min(120, Math.max(0, completedJobs) * 18);

  const reputationScore = Math.round(Math.max(0, Math.min(1000, qualityPoints + volumeBonus + completionBonus)));
  return {
    ratingAvg,
    reviewCount,
    reputationScore,
    reputationTier: getReputationTier(reputationScore, reviewCount),
  };
}

export function validateMutualReviewInput(payload: Record<string, unknown>):
  | {
      ok: true;
      jobId: string;
      direction: ReviewDirection;
      rating: number;
      criteria: ReviewCriteriaScores;
      comment: string;
    }
  | { ok: false; error: string } {
  const jobId = typeof payload.jobId === 'string' ? payload.jobId.trim() : '';
  if (!jobId) return { ok: false, error: 'Informe a vaga referente à avaliação.' };

  const direction = payload.direction;
  if (direction !== 'tenant_to_freelancer' && direction !== 'freelancer_to_tenant') {
    return { ok: false, error: 'Tipo de avaliação inválido.' };
  }

  const ratingNum = Number(payload.rating);
  if (!Number.isFinite(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    return { ok: false, error: 'A nota principal deve estar entre 1 e 5 estrelas.' };
  }
  const rating = Math.round(ratingNum);

  const rawCrit =
    payload.criteria && typeof payload.criteria === 'object'
      ? (payload.criteria as Record<string, unknown>)
      : {};
  const criteria: ReviewCriteriaScores = {
    primary: clampStarRating(rawCrit.primary, rating),
    secondary: clampStarRating(rawCrit.secondary, rating),
    communication: clampStarRating(rawCrit.communication, rating),
  };

  const comment = typeof payload.comment === 'string' ? payload.comment.trim().slice(0, 500) : '';
  if (comment.length < 5) {
    return { ok: false, error: 'Escreva um comentário curto (mínimo 5 caracteres) para registrar a avaliação.' };
  }

  return { ok: true, jobId, direction, rating, criteria, comment };
}

export function createSeedTalentMarketplaceState(nowIso = new Date().toISOString()): TalentMarketplaceState {
  const nowMs = Date.now();
  const daysAgo = (d: number) => new Date(nowMs - d * 86_400_000).toISOString();

  const reviews: TalentReviewRecord[] = [
    {
      id: 'rev_seed_1',
      jobId: 'job_seed_5',
      jobTitle: 'Integração Webhook ERP Bling + Alertas WhatsApp',
      direction: 'tenant_to_freelancer',
      reviewerTenantId: 'tenant_seed_loja',
      reviewerName: 'Loja Bot Principal Teste',
      targetId: 'freela_seed_1',
      targetName: 'Lucas Andrade',
      rating: 5,
      criteria: { primary: 5, secondary: 5, communication: 5 },
      comment: 'Entregou a integração 2 dias antes do prazo, código limpo e documentação impecável.',
      createdAt: daysAgo(4),
    },
    {
      id: 'rev_seed_2',
      jobId: 'job_seed_5',
      jobTitle: 'Integração Webhook ERP Bling + Alertas WhatsApp',
      direction: 'freelancer_to_tenant',
      reviewerTenantId: 'tenant_freela_1',
      reviewerName: 'Lucas Andrade',
      targetId: 'tenant_seed_loja',
      targetName: 'Loja Bot Principal Teste',
      rating: 5,
      criteria: { primary: 5, secondary: 5, communication: 5 },
      comment: 'Escopo muito bem definido, acessos liberados rápido e pagamento pontual na entrega.',
      createdAt: daysAgo(4),
    },
    {
      id: 'rev_seed_3',
      jobId: 'job_seed_4',
      jobTitle: 'Redesign de Cardápio & Página de Vendas Delivery',
      direction: 'tenant_to_freelancer',
      reviewerTenantId: 'tenant_seed_brasa',
      reviewerName: 'Brasa Burger Paulista',
      targetId: 'freela_seed_3',
      targetName: 'Camila Rocha',
      rating: 5,
      criteria: { primary: 5, secondary: 4, communication: 5 },
      comment: 'Design super moderno que elevou nossa taxa de conversão em pedidos diretos logo na primeira semana.',
      createdAt: daysAgo(8),
    },
    {
      id: 'rev_seed_4',
      jobId: 'job_seed_4',
      jobTitle: 'Redesign de Cardápio & Página de Vendas Delivery',
      direction: 'freelancer_to_tenant',
      reviewerTenantId: 'tenant_freela_3',
      reviewerName: 'Camila Rocha',
      targetId: 'tenant_seed_brasa',
      targetName: 'Brasa Burger Paulista',
      rating: 4,
      criteria: { primary: 5, secondary: 4, communication: 4 },
      comment: 'Equipe muito receptiva e feedback rápido sobre as telas propostas.',
      createdAt: daysAgo(7),
    },
  ];

  const makeFreelancer = (
    raw: Omit<FreelancerProfileRecord, 'ratingAvg' | 'reviewCount' | 'reputationScore' | 'reputationTier'>,
  ): FreelancerProfileRecord => {
    const fReviews = reviews.filter((r) => r.direction === 'tenant_to_freelancer' && r.targetId === raw.id);
    const stats = computeReputationStats(fReviews, raw.completedJobs);
    return { ...raw, ...stats };
  };

  const freelancers: FreelancerProfileRecord[] = [
    makeFreelancer({
      id: 'freela_seed_1',
      ownerTenantId: 'tenant_freela_1',
      name: 'Lucas Andrade',
      headline: 'Engenheiro Full-Stack TypeScript & Integrações WhatsApp/ERP',
      bio: 'Especialista em criar add-ons, webhooks HMAC, integrações com Bling/Tiny e automações de backend de alta disponibilidade.',
      category: 'desenvolvimento',
      secondaryCategories: ['ia_automacao'],
      qualifications: ['Bacharel em Ciência da Computação', 'AWS Solutions Architect', '6 anos com Node.js/TypeScript'],
      interests: ['Add-ons SaaS', 'APIs & Webhooks', 'Integrações ERP/PIX', 'Microsserviços'],
      skills: ['TypeScript', 'Node.js', 'REST/Webhooks', 'SQL', 'Java'],
      portfolioUrl: 'https://github.com/lucas-andrade-dev',
      hourlyRateBRL: 145,
      availability: 'disponivel',
      workMode: 'remoto',
      city: 'São Paulo, SP',
      completedJobs: 14,
      createdAt: daysAgo(90),
      updatedAt: daysAgo(2),
    }),
    makeFreelancer({
      id: 'freela_seed_2',
      ownerTenantId: 'tenant_freela_2',
      name: 'Mariana Souza',
      headline: 'Especialista em Agentes de IA, Prompts & Fluxos de Atendimento',
      bio: 'Estruturo times de agentes autônomos para clínicas, imobiliárias e e-commerces com foco em conversão e atendimento humanizado.',
      category: 'ia_automacao',
      secondaryCategories: ['vendas_crm'],
      qualifications: ['Pós em Ciência de Dados & IA', 'Certificação Google Cloud GenAI', '18+ agentes em produção'],
      interests: ['Agentes de vendas', 'Base RAG', 'Treinamento de mascotes', 'Automação WhatsApp'],
      skills: ['Prompt Engineering', 'RAG', 'n8n', 'CRM', 'Copywriting IA'],
      portfolioUrl: 'https://marianasouza.ai',
      hourlyRateBRL: 160,
      availability: 'disponivel',
      workMode: 'remoto',
      city: 'Belo Horizonte, MG',
      completedJobs: 11,
      createdAt: daysAgo(75),
      updatedAt: daysAgo(1),
    }),
    makeFreelancer({
      id: 'freela_seed_3',
      ownerTenantId: 'tenant_freela_3',
      name: 'Camila Rocha',
      headline: 'Product Designer UI/UX para SaaS, Lojas & Páginas de Vendas',
      bio: 'Crio interfaces limpas, páginas de alta conversão e identidades visuais para aplicativos, marketplaces e operações de delivery.',
      category: 'design_ui',
      secondaryCategories: ['marketing_trafego'],
      qualifications: ['Design Digital (ESPM)', 'Especialista em Figma Design Systems', '5 anos em SaaS B2B'],
      interests: ['Landing pages de alta conversão', 'Interfaces Mobile', 'Cardápios digitais', 'Identidade visual'],
      skills: ['Figma', 'UI/UX', 'Tailwind CSS', 'Design System', 'Prototipação'],
      portfolioUrl: 'https://behance.net/camilarocha-ui',
      hourlyRateBRL: 120,
      availability: 'parcial',
      workMode: 'remoto',
      city: 'Curitiba, PR',
      completedJobs: 9,
      createdAt: daysAgo(60),
      updatedAt: daysAgo(3),
    }),
    makeFreelancer({
      id: 'freela_seed_4',
      ownerTenantId: 'tenant_freela_4',
      name: 'Rafael Lima',
      headline: 'Gestor de Tráfego Pago & Funis WhatsApp para Negócios Locais',
      bio: 'Foco em ROI direto no WhatsApp com Meta Ads, Google Ads e campanhas de reengajamento para delivery e clínicas.',
      category: 'marketing_trafego',
      secondaryCategories: ['vendas_crm', 'delivery_operacoes'],
      qualifications: ['Meta Media Buying Professional', 'Google Ads Search Certified', 'R$ 1,2M gerenciados em mídia'],
      interests: ['Campanhas WhatsApp', 'Escala para Delivery', 'Recuperação de carrinhos', 'Analytics'],
      skills: ['Meta Ads', 'Google Ads', 'GTM/GA4', 'Copywriting', 'CRM'],
      portfolioUrl: 'https://rafaellima.mkt.br',
      hourlyRateBRL: 110,
      availability: 'disponivel',
      workMode: 'remoto',
      city: 'Florianópolis, SC',
      completedJobs: 7,
      createdAt: daysAgo(45),
      updatedAt: daysAgo(2),
    }),
    makeFreelancer({
      id: 'freela_seed_5',
      ownerTenantId: 'tenant_freela_5',
      name: 'Henrique Alves',
      headline: 'Consultor de Operações Delivery, Roteirização & Frota Própria',
      bio: 'Ajudo restaurantes e dark kitchens a configurar zonas de entrega, tempos de cozinha, fila justa de motoboys e regras automáticas de despacho.',
      category: 'delivery_operacoes',
      secondaryCategories: ['suporte_cs'],
      qualifications: ['Engenharia de Produção', 'Ex-coordenador de expedição em rede com 12 lojas', 'Lean Operations'],
      interests: ['Roteirização automática', 'Redução de tempo de preparo', 'Treinamento de motoboys', 'KPIs logísticos'],
      skills: ['Logística', 'Roteirização', 'KPIs', 'App do Motoboy', 'Processos'],
      portfolioUrl: '',
      hourlyRateBRL: 130,
      availability: 'disponivel',
      workMode: 'hibrido',
      city: 'São Paulo, SP',
      completedJobs: 6,
      createdAt: daysAgo(35),
      updatedAt: daysAgo(1),
    }),
    makeFreelancer({
      id: 'freela_seed_6',
      ownerTenantId: 'tenant_freela_6',
      name: 'Beatriz Martins',
      headline: 'Closer Comercial B2B & Estruturação de Funil CRM',
      bio: 'Configuro cadências de follow-up, scripts de fechamento no WhatsApp e treinamento de equipes comerciais em operações de alto ticket.',
      category: 'vendas_crm',
      secondaryCategories: ['suporte_cs'],
      qualifications: ['MBA em Gestão Comercial', 'Especialista em Inside Sales', '8 anos em vendas consultivas'],
      interests: ['Scripts WhatsApp', 'Follow-up automático', 'Playbook comercial', 'Onboarding de CS'],
      skills: ['CRM Kanban', 'Inside Sales', 'Objeções', 'Follow-up', 'CS'],
      portfolioUrl: '',
      hourlyRateBRL: 95,
      availability: 'parcial',
      workMode: 'remoto',
      city: 'Porto Alegre, RS',
      completedJobs: 5,
      createdAt: daysAgo(30),
      updatedAt: daysAgo(5),
    }),
  ];

  const jobs: TenantJobRecord[] = [
    {
      id: 'job_seed_1',
      ownerTenantId: 'tenant_seed_loja',
      tenantName: 'Loja Bot Principal Teste',
      title: 'Criar Add-on de Sincronização Fiscal NFC-e via API',
      description:
        'Precisamos de um dev TypeScript/Node para desenvolver e publicar um add-on no Marketplace que envia pedidos pagos via PIX para emissão automática de NFC-e.',
      category: 'desenvolvimento',
      skills: ['TypeScript', 'API REST', 'Webhooks', 'PIX'],
      budgetType: 'fixo',
      budgetMinBRL: 2200,
      budgetMaxBRL: 3500,
      deadlineDays: 14,
      workMode: 'remoto',
      status: 'aberta',
      applicantsCount: 1,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(1),
    },
    {
      id: 'job_seed_2',
      ownerTenantId: 'tenant_seed_brasa',
      tenantName: 'Brasa Burger Paulista',
      title: 'Otimizar Regras de Roteirização & Tempo de Coluna Pronto',
      description:
        'Buscamos especialista em delivery para calibrar raio máximo, número de paradas por rota no horário de pico e treinar nossa equipe de expedição.',
      category: 'delivery_operacoes',
      skills: ['Delivery', 'Roteirização', 'KPIs', 'Treinamento'],
      budgetType: 'fixo',
      budgetMinBRL: 900,
      budgetMaxBRL: 1500,
      deadlineDays: 7,
      workMode: 'hibrido',
      status: 'aberta',
      applicantsCount: 1,
      createdAt: daysAgo(3),
      updatedAt: daysAgo(2),
    },
    {
      id: 'job_seed_3',
      ownerTenantId: 'tenant_seed_clinica',
      tenantName: 'Clínica Sorriso Prime',
      title: 'Treinar Agente de IA para Triagem Odontológica e Anti-falta',
      description:
        'Precisamos configurar prompts, base de conhecimento (PDFs de convênios e procedimentos) e cadência de confirmação automática no WhatsApp.',
      category: 'ia_automacao',
      skills: ['Prompt Engineering', 'RAG', 'WhatsApp', 'CRM'],
      budgetType: 'fixo',
      budgetMinBRL: 1200,
      budgetMaxBRL: 1800,
      deadlineDays: 10,
      workMode: 'remoto',
      status: 'aberta',
      applicantsCount: 0,
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
    },
    {
      id: 'job_seed_4',
      ownerTenantId: 'tenant_seed_brasa',
      tenantName: 'Brasa Burger Paulista',
      title: 'Redesign de Cardápio & Página de Vendas Delivery',
      description: 'Atualização visual completa da experiência de pedidos diretos e landing page promocional.',
      category: 'design_ui',
      skills: ['Figma', 'UI/UX', 'Landing Page'],
      budgetType: 'fixo',
      budgetMinBRL: 1400,
      budgetMaxBRL: 2000,
      deadlineDays: 10,
      workMode: 'remoto',
      status: 'concluida',
      hiredFreelancerId: 'freela_seed_3',
      hiredFreelancerName: 'Camila Rocha',
      applicantsCount: 1,
      createdAt: daysAgo(18),
      updatedAt: daysAgo(8),
      completedAt: daysAgo(8),
    },
    {
      id: 'job_seed_5',
      ownerTenantId: 'tenant_seed_loja',
      tenantName: 'Loja Bot Principal Teste',
      title: 'Integração Webhook ERP Bling + Alertas WhatsApp',
      description: 'Integração bidirecional de estoque e aviso automático de separação de pedidos.',
      category: 'desenvolvimento',
      skills: ['Node.js', 'Webhooks', 'Bling ERP'],
      budgetType: 'fixo',
      budgetMinBRL: 1800,
      budgetMaxBRL: 2600,
      deadlineDays: 12,
      workMode: 'remoto',
      status: 'concluida',
      hiredFreelancerId: 'freela_seed_1',
      hiredFreelancerName: 'Lucas Andrade',
      applicantsCount: 1,
      createdAt: daysAgo(16),
      updatedAt: daysAgo(4),
      completedAt: daysAgo(4),
    },
  ];

  const applications: JobApplicationRecord[] = [
    {
      id: 'app_seed_1',
      jobId: 'job_seed_1',
      freelancerId: 'freela_seed_1',
      freelancerTenantId: 'tenant_freela_1',
      freelancerName: 'Lucas Andrade',
      coverLetter: 'Já publiquei 3 integrações fiscais com webhooks assinados HMAC e entrego com testes automatizados.',
      proposedBudgetBRL: 2800,
      estimatedDays: 12,
      status: 'pendente',
      createdAt: daysAgo(1),
    },
    {
      id: 'app_seed_2',
      jobId: 'job_seed_2',
      freelancerId: 'freela_seed_5',
      freelancerTenantId: 'tenant_freela_5',
      freelancerName: 'Henrique Alves',
      coverLetter: 'Atendo dark kitchens na região da Paulista e posso otimizar suas regras de despacho na mesma semana.',
      proposedBudgetBRL: 1200,
      estimatedDays: 5,
      status: 'pendente',
      createdAt: daysAgo(2),
    },
    {
      id: 'app_seed_3',
      jobId: 'job_seed_4',
      freelancerId: 'freela_seed_3',
      freelancerTenantId: 'tenant_freela_3',
      freelancerName: 'Camila Rocha',
      coverLetter: 'Proposta de redesign focada em clareza de cardápio e mobile-first.',
      proposedBudgetBRL: 1700,
      estimatedDays: 9,
      status: 'aceita',
      createdAt: daysAgo(17),
    },
    {
      id: 'app_seed_4',
      jobId: 'job_seed_5',
      freelancerId: 'freela_seed_1',
      freelancerTenantId: 'tenant_freela_1',
      freelancerName: 'Lucas Andrade',
      coverLetter: 'Integração completa com retry exponencial e alertas em tempo real.',
      proposedBudgetBRL: 2200,
      estimatedDays: 10,
      status: 'aceita',
      createdAt: daysAgo(15),
    },
  ];

  return {
    version: 1,
    freelancers,
    jobs,
    applications,
    reviews,
    updatedAt: nowIso,
  };
}
