import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTenantIntelligencePromptBlock,
  collectCrawlTargetsFromProfile,
  extractStructuredSignalsFromHtml,
  normalizeSocialUrl,
  synthesizeTenantOperationalDossier,
  validatePublicCrawlUrl,
  validateTenantCompanyProfile,
  type ScannedKnowledgeSource,
} from './tenantKnowledge.js';

test('validatePublicCrawlUrl normalizes bare domains and blocks SSRF/private/unsafe schemes', () => {
  const okBare = validatePublicCrawlUrl('minhaempresa.com.br/sobre');
  assert.equal(okBare.valid, true);
  if (okBare.valid) {
    assert.equal(okBare.normalizedUrl, 'https://minhaempresa.com.br/sobre');
  }

  const blockedCases = [
    'http://127.0.0.1/admin',
    'http://localhost:3000/api/state',
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.5/internal',
    'http://192.168.1.10/router',
    'http://172.16.0.2/service',
    'https://user:pass@example.com/secret',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'http://2130706433/',
    'http://intranet.internal/docs',
  ];

  for (const bad of blockedCases) {
    const res = validatePublicCrawlUrl(bad);
    assert.equal(res.valid, false, `Expected "${bad}" to be blocked`);
  }
});

test('normalizeSocialUrl converts @handles into canonical URLs and validates full links', () => {
  const ig = normalizeSocialUrl('instagram', '@clinica_prime');
  assert.equal(ig.valid, true);
  if (ig.valid) {
    assert.equal(ig.normalizedUrl, 'https://www.instagram.com/clinica_prime');
  }

  const li = normalizeSocialUrl('linkedin', 'https://www.linkedin.com/company/prime-credito');
  assert.equal(li.valid, true);
  if (li.valid) {
    assert.equal(li.normalizedUrl, 'https://www.linkedin.com/company/prime-credito');
  }

  const badSocial = normalizeSocialUrl('facebook', 'http://127.0.0.1/fb');
  assert.equal(badSocial.valid, false);
});

test('extractStructuredSignalsFromHtml strips scripts/styles and extracts title, meta, headings and keywords', () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <title>Clínica Odontológica Sorriso Real — Implantes e Estética</title>
        <meta name="description" content="Especialistas em implantes dent&#xe1;rios, lentes de contato e harmoniza&#xe7;&#xe3;o facial em Campinas." />
        <style>body { color: red; }</style>
        <script>alert('xss')</script>
      </head>
      <body>
        <h1>Sorriso Real Odontologia</h1>
        <h2>Implantes dentários com carga imediata</h2>
        <h2>Atendimento humanizado e financiamento facilitado</h2>
        <p>Mais de 15 anos transformando sorrisos em Campinas com tecnologia 3D e implantes dentários seguros.</p>
      </body>
    </html>
  `;

  const signals = extractStructuredSignalsFromHtml(html);
  assert.equal(signals.title, 'Clínica Odontológica Sorriso Real — Implantes e Estética');
  assert.match(signals.description ?? '', /implantes dentários/i);
  assert.match(signals.description ?? '', /harmonização facial/i);
  assert.equal(signals.headings.length, 3);
  assert.ok(!signals.excerpt.includes('alert'));
  assert.ok(!signals.excerpt.includes('color: red'));
  assert.ok(signals.keywords.includes('implantes'));
});

test('validateTenantCompanyProfile, collectCrawlTargetsFromProfile, and dossier synthesis build AI prompt block', () => {
  const validated = validateTenantCompanyProfile({
    segmentDetails: 'Energia solar residencial e comercial',
    cityRegion: 'Curitiba - PR',
    targetAudience: 'Proprietários de imóveis e indústrias com conta acima de R$ 600',
    differentials: 'Garantia de 25 anos nos painéis e homologação completa na Copel',
    productsServicesSummary: 'Kits fotovoltaicos residenciais, comerciais e usinas de solo',
    businessHours: 'Seg a Sex, 08h às 18h',
    communicationTone: 'consultivo',
    websiteUrl: 'solartechpr.com.br',
    socialLinks: {
      instagram: '@solartechpr',
      linkedin: 'solartech-energia',
    },
    referenceUrls: 'https://solartechpr.com.br/blog/como-funciona-energia-solar\nhttps://portalenergia.com.br/materias/economia-solar',
  });

  assert.equal(validated.valid, true);
  if (!validated.valid) return;

  const targets = collectCrawlTargetsFromProfile(validated.profile);
  assert.equal(targets.length, 5);
  assert.equal(targets[0]?.sourceType, 'website');
  assert.equal(targets[1]?.sourceType, 'instagram');
  assert.equal(targets[3]?.sourceType, 'blog');
  assert.equal(targets[4]?.sourceType, 'artigo');

  const scannedSources: ScannedKnowledgeSource[] = [
    {
      id: 'src-1',
      url: 'https://solartechpr.com.br/',
      sourceType: 'website',
      label: 'Site oficial',
      status: 'varrido',
      httpStatus: 200,
      title: 'SolarTech PR — Energia Solar com até 95% de economia',
      description: 'Projetos fotovoltaicos chave na mão em Curitiba e região.',
      headings: ['Economize até 95% na conta de luz', 'Homologação Copel inclusa'],
      excerpt: 'Atuamos com inversores de primeira linha e garantia estendida.',
      keywords: ['energia', 'solar', 'economia', 'copel'],
      scannedAt: new Date().toISOString(),
    },
  ];

  const dossier = synthesizeTenantOperationalDossier({
    companyName: 'SolarTech PR',
    nicheName: 'Energia Solar',
    profile: validated.profile,
    sources: scannedSources,
  });

  assert.match(dossier.operationalBriefing, /SolarTech PR/);
  assert.match(dossier.operationalBriefing, /Curitiba - PR/);
  assert.match(dossier.operationalBriefing, /Garantia de 25 anos/);
  assert.ok(dossier.leadHandlingGuidelines.length >= 4);

  const promptBlock = buildTenantIntelligencePromptBlock('SolarTech PR', {
    profile: validated.profile,
    sources: scannedSources,
    operationalBriefing: dossier.operationalBriefing,
    leadHandlingGuidelines: dossier.leadHandlingGuidelines,
    extractedKeywords: dossier.extractedKeywords,
    scanStatus: 'concluido',
    lastScannedAt: new Date().toISOString(),
  });

  assert.match(promptBlock, /INTELIGÊNCIA OPERACIONAL DA EMPRESA \(SolarTech PR\)/);
  assert.match(promptBlock, /Diretrizes de atendimento aos leads/);
  assert.match(promptBlock, /Vocabulário e temas da marca/);
});
