import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sanitizeSignupDraftInput } from './siteAnalytics.js';
import {
  deleteSiteAnalyticsVisitors,
  subscribeSiteVisitorEvents,
  upsertVisitorSignupDraft,
} from '../server/siteAnalyticsStore.js';

describe('siteAnalytics signup draft & live events', () => {
  it('sanitizes signup draft and strips secret password fields', () => {
    const clean = sanitizeSignupDraftInput({
      name: '  Maria Silva  ',
      companyName: 'Clínica Sorriso',
      phone: '(11) 98765-4321<script>',
      email: ' MARIA@CLINICA.COM.BR ',
      nicheId: 'dentistas',
      mode: 'cadastro',
      password: 'super-secret-password',
      confirmPassword: 'super-secret-password',
    });

    assert.ok(clean);
    assert.equal(clean.name, 'Maria Silva');
    assert.equal(clean.companyName, 'Clínica Sorriso');
    assert.equal(clean.email, 'maria@clinica.com.br');
    assert.equal(clean.phone, '(11) 98765-4321');
    assert.equal(clean.nicheId, 'dentistas');
    assert.equal(clean.progressPercent, 95);
    assert.equal(clean.completed, false);
    assert.equal('password' in clean, false);
    assert.equal('confirmPassword' in clean, false);
  });

  it('returns null when draft has no non-secret fields and is not completed', () => {
    assert.equal(sanitizeSignupDraftInput({ password: 'only-secret' }), null);
    assert.equal(sanitizeSignupDraftInput(null), null);
  });

  it('marks completed draft at 100%', () => {
    const done = sanitizeSignupDraftInput({
      name: 'João',
      email: 'joao@empresa.com',
      completed: true,
    });
    assert.ok(done);
    assert.equal(done.progressPercent, 100);
    assert.equal(done.completed, true);
  });

  it('upserts visitor draft and emits signup_progress live event', () => {
    const testVisitorId = `vis-unit-${Date.now()}`;
    const received: Array<{ type: string; summary: string; visitorId: string; progress?: number }> = [];
    const unsubscribe = subscribeSiteVisitorEvents((ev) => {
      if (ev.visitor.visitorId === testVisitorId) {
        received.push({
          type: ev.type,
          summary: ev.summary,
          visitorId: ev.visitor.visitorId,
          progress: ev.visitor.signupDraft?.progressPercent,
        });
      }
    });

    try {
      const res = upsertVisitorSignupDraft({
        visitorId: testVisitorId,
        crmLeadId: 'lead-unit-1',
        headers: {},
        timezone: 'America/Sao_Paulo',
        language: 'pt-BR',
        draft: {
          name: 'Ana Costa',
          companyName: 'Ana Store',
          email: 'ana@anastore.com.br',
          phone: '11999887766',
          nicheId: 'ecommerce',
          password: 'must-not-be-stored',
        },
        resolvedGeo: {
          country: 'Brasil',
          countryCode: 'BR',
          region: 'SP',
          city: 'São Paulo',
          lat: -23.5505,
          lng: -46.6333,
          source: 'geo_header',
          updatedAt: new Date().toISOString(),
        },
      });

      assert.equal(res.ok, true);
      if (res.ok) {
        assert.equal(res.visitor.location.city, 'São Paulo');
        assert.equal(res.visitor.location.lat, -23.5505);
        assert.equal(res.visitor.signupDraft?.crmLeadId, 'lead-unit-1');
        assert.equal(res.visitor.signupDraft?.progressPercent, 95);
        assert.equal(JSON.stringify(res.visitor).includes('must-not-be-stored'), false);
      }

      assert.equal(received.length, 1);
      assert.equal(received[0].type, 'signup_progress');
      assert.equal(received[0].progress, 95);
      assert.ok(received[0].summary.includes('Ana Store'));
    } finally {
      unsubscribe();
      deleteSiteAnalyticsVisitors([testVisitorId]);
    }
  });
});
