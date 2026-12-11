import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSiteAnalyticsSummary,
  createSeedSiteAnalyticsData,
  formatDurationCompact,
  inferLocationFromHeadersAndTimezone,
  maskIpAddress,
  parseUserAgentMetadata,
  sanitizeCookieNames,
} from './siteAnalytics.js';

test('parseUserAgentMetadata detects OS, browser, and device category accurately', () => {
  const macChrome = parseUserAgentMetadata(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
  );
  assert.equal(macChrome.os, 'macOS');
  assert.equal(macChrome.browser, 'Google Chrome');
  assert.equal(macChrome.deviceType, 'desktop');

  const iphoneSafari = parseUserAgentMetadata(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  );
  assert.equal(iphoneSafari.os, 'iOS / iPadOS');
  assert.equal(iphoneSafari.browser, 'Safari');
  assert.equal(iphoneSafari.deviceType, 'mobile');

  const winEdge = parseUserAgentMetadata(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  );
  assert.equal(winEdge.os, 'Windows 10/11');
  assert.equal(winEdge.browser, 'Microsoft Edge');
  assert.equal(winEdge.deviceType, 'desktop');
});

test('sanitizeCookieNames redacts sensitive auth/session/token cookies while preserving analytics cookies', () => {
  const safe = sanitizeCookieNames([
    'zsp_vid',
    'zsp_visits',
    'firebase_auth_token',
    '__session',
    'csrf_secret',
    'zsp_consent',
    'zsp_vid',
  ]);
  assert.deepEqual(safe, ['zsp_vid', 'zsp_visits', 'zsp_consent']);
});

test('maskIpAddress and inferLocationFromHeadersAndTimezone safely mask IPs and infer geo', () => {
  assert.equal(maskIpAddress('189.40.118.55, 10.0.0.1'), '189.40.118.xxx');
  assert.equal(maskIpAddress('::ffff:127.0.0.1'), 'Local (127.0.0.x)');

  const loc = inferLocationFromHeadersAndTimezone({
    headers: { 'cf-ipcountry': 'BR', 'x-vercel-ip-city': 'Belo Horizonte', 'x-vercel-ip-country-region': 'MG' },
    remoteIp: '201.17.44.99',
    timezone: 'America/Sao_Paulo',
    language: 'pt-BR',
  });
  assert.equal(loc.country, 'Brasil');
  assert.equal(loc.region, 'MG');
  assert.equal(loc.city, 'Belo Horizonte');
  assert.equal(loc.ipMasked, '201.17.44.xxx');
});

test('computeSiteAnalyticsSummary ranks top sections, top buttons, pages, hardware, and cookies', () => {
  const nowMs = Date.parse('2026-12-11T18:00:00Z');
  const seed = createSeedSiteAnalyticsData(nowMs);
  const summary = computeSiteAnalyticsSummary(seed.visitors, seed.sessions, nowMs);

  assert.equal(summary.uniqueVisitors, 3);
  assert.equal(summary.totalVisits, 4);
  assert.equal(summary.returningVisitors, 3);
  assert.equal(summary.activeNowCount, 1);
  assert.ok(summary.avgVisitDurationSec > 150);
  assert.equal(summary.topSections[0]?.sectionId, 'how-to-connect');
  assert.equal(summary.topButtons[0]?.clicks, 2);
  assert.equal(summary.pages.length, 3);
  assert.equal(summary.cookieInsights.cookiesEnabledPercent, 100);
  assert.ok(summary.hardwareAverages.avgCpuCores >= 6);
  assert.equal(formatDurationCompact(185), '3m 05s');
});
