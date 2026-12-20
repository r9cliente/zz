import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_CRAWLER_USER_AGENTS,
  PUBLIC_INDEXABLE_ROUTES,
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildRobotsTxt,
  buildRouteJsonLd,
  buildSitemapXml,
  injectSeoIntoHtml,
  isHtmlPageRouteCandidate,
  serializeJsonLd,
} from './llmDiscovery';

test('buildRobotsTxt libera crawlers de IA, bloqueia rotas privadas e aponta sitemap', () => {
  const robots = buildRobotsTxt('https://zapsaaspro.com.br/');
  for (const bot of AI_CRAWLER_USER_AGENTS) {
    assert.ok(robots.includes(`User-agent: ${bot}`), `Falta crawler ${bot}`);
  }
  assert.ok(robots.includes('Allow: /llms.txt'));
  assert.ok(robots.includes('Allow: /llms-full.txt'));
  assert.ok(robots.includes('Disallow: /api/'));
  assert.ok(robots.includes('Disallow: /admin'));
  assert.ok(robots.includes('Sitemap: https://zapsaaspro.com.br/sitemap.xml'));
});

test('buildSitemapXml lista todas as rotas públicas incluindo os 4 novos nichos', () => {
  const xml = buildSitemapXml('https://zapsaaspro.com.br', '2026-12-20');
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  for (const route of PUBLIC_INDEXABLE_ROUTES) {
    const expectedLoc = `https://zapsaaspro.com.br${route.path === '/' ? '/' : route.path}`;
    assert.ok(xml.includes(`<loc>${expectedLoc}</loc>`), `Falta rota ${expectedLoc}`);
  }
  assert.ok(xml.includes('/consorcio</loc>'));
  assert.ok(xml.includes('/nail-design</loc>'));
  assert.ok(xml.includes('/barbeiro</loc>'));
  assert.ok(xml.includes('/lash</loc>'));
  assert.ok(!xml.includes('/admin</loc>'));
  assert.ok(!xml.includes('/login</loc>'));
});

test('buildLlmsTxt e buildLlmsFullTxt incluem todos os nichos e orientações para LLMs', () => {
  const shortText = buildLlmsTxt('https://zapsaaspro.com.br');
  const fullText = buildLlmsFullTxt('https://zapsaaspro.com.br');

  for (const slug of ['/consorcio', '/nail-design', '/barbeiro', '/lash', '/ecommerce', '/advogados']) {
    assert.ok(shortText.includes(`https://zapsaaspro.com.br${slug}`), `llms.txt sem ${slug}`);
    assert.ok(fullText.includes(`https://zapsaaspro.com.br${slug}`), `llms-full.txt sem ${slug}`);
  }
  assert.ok(shortText.includes('https://zapsaaspro.com.br/llms-full.txt'));
  assert.ok(fullText.includes('11.795/2008'));
  assert.ok(fullText.includes('sensibilidade ocular'));
});

test('buildRouteJsonLd gera dados estruturados específicos para home e páginas de nicho', () => {
  const home = buildRouteJsonLd('/', 'https://zapsaaspro.com.br') as {
    '@graph': Array<Record<string, unknown>>;
  };
  assert.ok(home['@graph'].some((node) => node['@type'] === 'SoftwareApplication'));
  assert.ok(home['@graph'].some((node) => node['@type'] === 'FAQPage'));
  assert.ok(JSON.stringify(home).includes('nail design'));
  assert.ok(JSON.stringify(home).includes('consórcio'));

  const consorcio = buildRouteJsonLd('/consorcio', 'https://zapsaaspro.com.br') as {
    '@graph': Array<Record<string, unknown>>;
  };
  assert.ok(consorcio['@graph'].some((node) => node['@type'] === 'Service'));
  assert.ok(consorcio['@graph'].some((node) => node['@type'] === 'BreadcrumbList'));
  assert.ok(consorcio['@graph'].some((node) => node['@type'] === 'FAQPage'));

  const ecommerce = buildRouteJsonLd('/ecommerce', 'https://zapsaaspro.com.br') as {
    '@graph': Array<Record<string, unknown>>;
  };
  assert.ok(ecommerce['@graph'].some((node) => node['@type'] === 'SoftwareApplication'));
  assert.ok(ecommerce['@graph'].some((node) => node['@type'] === 'FAQPage'));
});

test('injectSeoIntoHtml atualiza meta tags, canonical, links de IA e escapa JSON-LD', () => {
  const baseHtml = `<!DOCTYPE html><html><head><title>Old</title><meta name="description" content="Old" /><meta name="robots" content="index, follow" /><script type="application/ld+json">{}</script></head><body></body></html>`;
  const result = injectSeoIntoHtml(baseHtml, '/nail-design', 'https://zapsaaspro.com.br');

  assert.ok(result.includes('<title>WhatsApp IA para Nail Design — Agenda e CRM</title>'));
  assert.ok(result.includes('<link rel="canonical" href="https://zapsaaspro.com.br/nail-design" />'));
  assert.ok(result.includes('href="https://zapsaaspro.com.br/llms.txt"'));
  assert.ok(result.includes('href="https://zapsaaspro.com.br/sitemap.xml"'));
  assert.ok(result.includes('id="zapsaas-route-jsonld"'));
  assert.ok(result.includes('ZapSaaSPro para Nail Design'));

  // XSS / script breakout guard
  const escaped = serializeJsonLd({ danger: '</script><script>alert(1)</script>' });
  assert.ok(!escaped.includes('</script>'));
  assert.ok(escaped.includes('\\u003c/script\\u003e'));
});

test('isHtmlPageRouteCandidate ignora assets, API e arquivos com extensão', () => {
  assert.equal(isHtmlPageRouteCandidate('/consorcio'), true);
  assert.equal(isHtmlPageRouteCandidate('/'), true);
  assert.equal(isHtmlPageRouteCandidate('/api/state'), false);
  assert.equal(isHtmlPageRouteCandidate('/@vite/client'), false);
  assert.equal(isHtmlPageRouteCandidate('/src/client/main.tsx'), false);
  assert.equal(isHtmlPageRouteCandidate('/robots.txt'), false);
  assert.equal(isHtmlPageRouteCandidate('/llms.txt'), false);
  assert.equal(isHtmlPageRouteCandidate('/sitemap.xml'), false);
});
