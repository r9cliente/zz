import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeKnowledgeSummaryMetrics,
  createEmptyKnowledgeBase,
  filterKnowledgeSources,
  normalizeSocialUrl,
  removeKnowledgeSourceAndResynthesize,
  validatePublicCrawlUrl,
  validateTenantCompanyProfile,
  type ScannedKnowledgeSource,
} from './tenantKnowledge';

const SAMPLE_SOURCES: ScannedKnowledgeSource[] = [
  {
    id: 'src-1',
    url: 'https://clinicaexemplo.com.br/',
    sourceType: 'website',
    label: 'Site oficial',
    status: 'varrido',
    httpStatus: 200,
    title: 'Clínica Exemplo Odontologia',
    description: 'Implantes dentários e ortodontia digital em São Paulo.',
    headings: ['Implantes', 'Ortodontia'],
    keywords: ['implantes', 'odontologia'],
    scannedAt: '2026-12-20T10:00:00.000Z',
  },
  {
    id: 'src-2',
    url: 'https://www.instagram.com/clinicaexemplo',
    sourceType: 'instagram',
    label: 'Instagram',
    status: 'parcial',
    title: '@clinicaexemplo',
    headings: [],
    keywords: ['sorriso'],
    scannedAt: '2026-12-20T10:00:00.000Z',
  },
  {
    id: 'src-3',
    url: 'https://clinicaexemplo.com.br/blog-antigo',
    sourceType: 'blog',
    label: 'Blog',
    status: 'erro',
    httpStatus: 404,
    headings: [],
    keywords: [],
    scannedAt: '2026-12-20T10:00:00.000Z',
    error: 'Página retornou 404.',
  },
];

describe('tenantKnowledge pure logic', () => {
  it('blocks dangerous schemes and private/loopback URLs (SSRF safe)', () => {
    assert.equal(validatePublicCrawlUrl('clinicaexemplo.com.br').valid, true);
    assert.equal(validatePublicCrawlUrl('javascript:alert(1)').valid, false);
    assert.equal(validatePublicCrawlUrl('data:text/html,hi').valid, false);
    assert.equal(validatePublicCrawlUrl('http://localhost:3000').valid, false);
    assert.equal(validatePublicCrawlUrl('http://127.0.0.1').valid, false);
    assert.equal(validatePublicCrawlUrl('http://169.254.169.254/latest').valid, false);
    assert.equal(validatePublicCrawlUrl('http://192.168.1.10').valid, false);
    assert.equal(validatePublicCrawlUrl('http://2130706433').valid, false);
    assert.equal(validatePublicCrawlUrl('https://user:pass@exemplo.com.br').valid, false);
  });

  it('normalizes social handles and validates complete tenant profiles', () => {
    const ig = normalizeSocialUrl('instagram', '@clinicaexemplo');
    assert.equal(ig.valid, true);
    if (ig.valid) {
      assert.equal(ig.normalizedUrl, 'https://www.instagram.com/clinicaexemplo');
    }

    const profile = validateTenantCompanyProfile({
      websiteUrl: 'clinicaexemplo.com.br',
      communicationTone: 'consultivo',
      socialLinks: { instagram: '@clinicaexemplo' },
      referenceUrls: ['https://clinicaexemplo.com.br/blog'],
    });
    assert.equal(profile.valid, true);
    if (profile.valid) {
      assert.equal(profile.profile.websiteUrl, 'https://clinicaexemplo.com.br/');
      assert.equal(profile.profile.socialLinks.instagram, 'https://www.instagram.com/clinicaexemplo');
      assert.equal(profile.profile.referenceUrls.length, 1);
    }
  });

  it('filters knowledge sources by status and accent-insensitive search query', () => {
    assert.equal(filterKnowledgeSources(SAMPLE_SOURCES, { status: 'todas' }).length, 3);
    assert.equal(filterKnowledgeSources(SAMPLE_SOURCES, { status: 'varrido' }).length, 1);
    assert.equal(filterKnowledgeSources(SAMPLE_SOURCES, { status: 'erro' }).length, 1);

    const search = filterKnowledgeSources(SAMPLE_SOURCES, { query: 'clinica odontologia' });
    assert.equal(search.length, 0);
    const search2 = filterKnowledgeSources(SAMPLE_SOURCES, { query: 'ortodontia' });
    assert.equal(search2.length, 1);
    assert.equal(search2[0].id, 'src-1');

    const errSearch = filterKnowledgeSources(SAMPLE_SOURCES, { query: '404' });
    assert.equal(errSearch.length, 1);
    assert.equal(errSearch[0].id, 'src-3');
  });

  it('computes accurate summary KPIs for knowledge base completeness and sources', () => {
    const kb = createEmptyKnowledgeBase({
      cityRegion: 'São Paulo - SP',
      businessHours: 'Seg a Sex, 8h às 18h',
      productsServicesSummary: 'Implantes e ortodontia',
      differentials: 'Atendimento humanizado',
      websiteUrl: 'https://clinicaexemplo.com.br/',
      socialLinks: { instagram: 'https://www.instagram.com/clinicaexemplo' },
      referenceUrls: ['https://clinicaexemplo.com.br/blog'],
    });
    kb.sources = SAMPLE_SOURCES;
    kb.extractedKeywords = ['implantes', 'ortodontia', 'sorriso'];
    kb.leadHandlingGuidelines = ['Diretriz 1', 'Diretriz 2'];
    kb.operationalBriefing = 'Briefing ativo.';

    const metrics = computeKnowledgeSummaryMetrics(kb);
    assert.equal(metrics.profileCompletenessPercent, 100);
    assert.equal(metrics.totalSources, 3);
    assert.equal(metrics.scannedOkCount, 1);
    assert.equal(metrics.partialCount, 1);
    assert.equal(metrics.errorCount, 1);
    assert.equal(metrics.socialChannelsCount, 1);
    assert.equal(metrics.keywordsCount, 3);
    assert.equal(metrics.guidelinesCount, 2);
    assert.equal(metrics.hasOperationalBriefing, true);
  });

  it('removes a single source or clears all sources and resynthesizes the dossier', () => {
    const kb = createEmptyKnowledgeBase({
      websiteUrl: 'https://clinicaexemplo.com.br/',
    });
    kb.sources = [...SAMPLE_SOURCES];

    const single = removeKnowledgeSourceAndResynthesize({
      companyName: 'Clínica Exemplo',
      nicheName: 'Clínicas & Odontologia',
      knowledgeBase: kb,
      sourceId: 'src-3',
    });
    assert.equal(single.removedCount, 1);
    assert.equal(single.knowledgeBase.sources.length, 2);
    assert.equal(single.knowledgeBase.scanStatus, 'parcial');

    const cleared = removeKnowledgeSourceAndResynthesize({
      companyName: 'Clínica Exemplo',
      nicheName: 'Clínicas & Odontologia',
      knowledgeBase: single.knowledgeBase,
      clearAll: true,
    });
    assert.equal(cleared.removedCount, 2);
    assert.equal(cleared.knowledgeBase.sources.length, 0);
    assert.equal(cleared.knowledgeBase.scanStatus, 'nao_varrido');
  });
});
