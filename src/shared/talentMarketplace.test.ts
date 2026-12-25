import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  TALENT_CATEGORIES,
  computeReputationStats,
  isSafeHttpUrl,
  sanitizeStringList,
  validateMutualReviewInput,
} from './talentMarketplace.js';
import {
  acceptJobApplication,
  applyToTenantJob,
  completeTenantJob,
  createMutualReview,
  createTenantJob,
  getTalentMarketplaceSnapshot,
  purgeTalentTestRecords,
  upsertFreelancerProfile,
} from '../server/talentMarketplaceStore.js';

describe('talentMarketplace pure helpers', () => {
  it('exposes 8 organized talent categories', () => {
    assert.equal(TALENT_CATEGORIES.length, 8);
    assert.ok(TALENT_CATEGORIES.some((c) => c.id === 'desenvolvimento'));
    assert.ok(TALENT_CATEGORIES.some((c) => c.id === 'delivery_operacoes'));
  });

  it('validates safe http/https URLs and blocks javascript:/data: protocols', () => {
    assert.equal(isSafeHttpUrl(''), true);
    assert.equal(isSafeHttpUrl('https://github.com/exemplo'), true);
    assert.equal(isSafeHttpUrl('http://exemplo.com.br/portfolio'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeHttpUrl('nao-e-url'), false);
  });

  it('sanitizes, deduplicates and limits string lists', () => {
    const out = sanitizeStringList('TypeScript, react, TypeScript\nNode.js;  AWS  ', 3, 20);
    assert.deepEqual(out, ['TypeScript', 'react', 'Node.js']);
  });

  it('computes bounded 0..1000 Bayesian reputation score and tier progression', () => {
    const fresh = computeReputationStats([], 0);
    assert.equal(fresh.reputationScore, 0);
    assert.equal(fresh.reputationTier, 'Novo');

    const oneFiveStar = computeReputationStats(
      [{ rating: 5, criteria: { primary: 5, secondary: 5, communication: 5 } }],
      1,
    );
    assert.ok(oneFiveStar.reputationScore > 600 && oneFiveStar.reputationScore <= 1000);
    assert.equal(oneFiveStar.ratingAvg, 5);

    const elite = computeReputationStats(
      Array.from({ length: 8 }, () => ({
        rating: 5,
        criteria: { primary: 5, secondary: 5, communication: 5 },
      })),
      10,
    );
    assert.ok(elite.reputationScore >= 860 && elite.reputationScore <= 1000);
    assert.equal(elite.reputationTier, 'Elite');
  });

  it('validates mutual review inputs strictly', () => {
    assert.equal(validateMutualReviewInput({ jobId: '', direction: 'tenant_to_freelancer', rating: 5, comment: 'Excelente' }).ok, false);
    assert.equal(validateMutualReviewInput({ jobId: 'job_1', direction: 'invalid', rating: 5, comment: 'Excelente' }).ok, false);
    assert.equal(validateMutualReviewInput({ jobId: 'job_1', direction: 'tenant_to_freelancer', rating: 6, comment: 'Excelente' }).ok, false);
    assert.equal(validateMutualReviewInput({ jobId: 'job_1', direction: 'tenant_to_freelancer', rating: 4, comment: 'ok' }).ok, false);

    const ok = validateMutualReviewInput({
      jobId: 'job_1',
      direction: 'freelancer_to_tenant',
      rating: 4,
      criteria: { primary: 5, secondary: 4, communication: 99 },
      comment: 'Cliente claro e pagou no prazo combinado.',
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.criteria.communication, 5);
    }
  });
});

describe('talentMarketplaceStore lifecycle', () => {
  const tenantOwner = '__test_tenant_owner__';
  const tenantFreela = '__test_tenant_freela__';
  let createdJobId = '';
  let createdFreelaId = '';

  it('runs full flow: profile -> job -> apply -> accept -> complete -> mutual reviews -> cleanup', () => {
    try {
      // Reject unsafe URL
      const badProfile = upsertFreelancerProfile(tenantFreela, {
        name: 'Dev Teste',
        headline: 'Engenheiro de Testes',
        category: 'desenvolvimento',
        portfolioUrl: 'javascript:alert(1)',
      });
      assert.equal(badProfile.ok, false);

      // Upsert freelancer profile
      const fp = upsertFreelancerProfile(tenantFreela, {
        name: 'Ana Teste QA',
        headline: 'Engenheira de Automação & Testes',
        bio: 'Especialista em qualidade e APIs.',
        category: 'desenvolvimento',
        secondaryCategories: ['ia_automacao'],
        qualifications: ['Ciência da Computação', 'ISTQB'],
        interests: ['Testes E2E', 'Webhooks'],
        skills: ['TypeScript', 'Playwright'],
        portfolioUrl: 'https://github.com/ana-qa',
        hourlyRateBRL: 140,
        availability: 'disponivel',
        workMode: 'remoto',
        city: 'Campinas, SP',
      });
      assert.equal(fp.ok, true);
      if (!fp.ok) return;
      createdFreelaId = fp.freelancer.id;

      // Create job
      const jobRes = createTenantJob(tenantOwner, 'Empresa Teste Alfa', {
        title: 'Automatizar suíte de testes do marketplace',
        description: 'Precisamos validar fluxos completos de contratação e avaliação mútua.',
        category: 'desenvolvimento',
        skills: ['TypeScript', 'Node.js'],
        budgetType: 'fixo',
        budgetMinBRL: 1500,
        budgetMaxBRL: 2200,
        deadlineDays: 7,
        workMode: 'remoto',
      });
      assert.equal(jobRes.ok, true);
      if (!jobRes.ok) return;
      createdJobId = jobRes.job.id;

      // Block self-apply
      const selfApply = applyToTenantJob(tenantOwner, createdJobId, {
        coverLetter: 'Quero me candidatar na minha própria vaga.',
      });
      assert.equal(selfApply.ok, false);

      // Freelancer applies
      const appRes = applyToTenantJob(tenantFreela, createdJobId, {
        coverLetter: 'Tenho experiência sólida com automação e entrego rápido.',
        proposedBudgetBRL: 1800,
        estimatedDays: 6,
      });
      assert.equal(appRes.ok, true);
      if (!appRes.ok) return;

      // Block duplicate application
      const dupApply = applyToTenantJob(tenantFreela, createdJobId, {
        coverLetter: 'Tentando enviar segunda proposta.',
      });
      assert.equal(dupApply.ok, false);
      if (!dupApply.ok) assert.equal(dupApply.status, 409);

      // Non-owner cannot accept
      const unauthorizedAccept = acceptJobApplication(tenantFreela, false, createdJobId, appRes.application.id);
      assert.equal(unauthorizedAccept.ok, false);
      if (!unauthorizedAccept.ok) assert.equal(unauthorizedAccept.status, 403);

      // Owner accepts & completes
      const acceptRes = acceptJobApplication(tenantOwner, false, createdJobId, appRes.application.id);
      assert.equal(acceptRes.ok, true);
      const completeRes = completeTenantJob(tenantOwner, false, createdJobId);
      assert.equal(completeRes.ok, true);

      // Tenant reviews freelancer
      const rev1 = createMutualReview(tenantOwner, 'Empresa Teste Alfa', false, {
        jobId: createdJobId,
        direction: 'tenant_to_freelancer',
        rating: 5,
        criteria: { primary: 5, secondary: 5, communication: 5 },
        comment: 'Entrega exemplar e comunicação objetiva.',
      });
      assert.equal(rev1.ok, true);

      // Block duplicate tenant review
      const rev1Dup = createMutualReview(tenantOwner, 'Empresa Teste Alfa', false, {
        jobId: createdJobId,
        direction: 'tenant_to_freelancer',
        rating: 4,
        comment: 'Tentativa duplicada.',
      });
      assert.equal(rev1Dup.ok, false);
      if (!rev1Dup.ok) assert.equal(rev1Dup.status, 409);

      // Freelancer reviews tenant back
      const rev2 = createMutualReview(tenantFreela, 'Ana Teste QA', false, {
        jobId: createdJobId,
        direction: 'freelancer_to_tenant',
        rating: 5,
        criteria: { primary: 5, secondary: 5, communication: 5 },
        comment: 'Escopo muito claro e pagamento pontual.',
      });
      assert.equal(rev2.ok, true);

      // Verify both scores updated in snapshot
      const snap = getTalentMarketplaceSnapshot({ viewerTenantId: tenantOwner, viewerTenantName: 'Empresa Teste Alfa' });
      const updatedFreela = snap.freelancers.find((f) => f.id === createdFreelaId);
      assert.ok(updatedFreela && updatedFreela.reputationScore > 600 && updatedFreela.completedJobs === 1);
      const updatedTenant = snap.tenantReputations[tenantOwner];
      assert.ok(updatedTenant && updatedTenant.reputationScore > 600 && updatedTenant.reviewCount === 1);
    } finally {
      purgeTalentTestRecords({ ownerTenantId: tenantOwner });
      purgeTalentTestRecords({ ownerTenantId: tenantFreela });
    }
  });
});
