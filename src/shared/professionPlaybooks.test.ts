import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROFESSION_PLAYBOOKS,
  computeProfessionImpact,
} from './professionPlaybooks.js';
import { buildDefaultAgentTeamForNiche, createDefaultPlatformConfig } from './agentPlatform.js';
import { getNichePreset } from './niches.js';

test('PROFESSION_PLAYBOOKS provides complete OAB-aware lawyer and CRO-aware dentist playbooks', () => {
  const adv = PROFESSION_PLAYBOOKS.advogados;
  const dent = PROFESSION_PLAYBOOKS.dentistas;

  assert.equal(adv.nicheId, 'advocacia');
  assert.equal(dent.nicheId, 'clinica');

  assert.match(adv.ethicsNote, /sigilo|resultado/i);
  assert.match(dent.ethicsNote, /CRO|presencial/i);

  assert.equal(adv.pillars.length, 4);
  assert.equal(dent.pillars.length, 4);
  assert.equal(adv.dayInTheLife.length, 4);
  assert.equal(dent.dayInTheLife.length, 4);
  assert.equal(adv.scenarios.length, 3);
  assert.equal(dent.scenarios.length, 3);
  assert.equal(adv.specializedTeam.length, 3);
  assert.equal(dent.specializedTeam.length, 3);

  for (const scenario of [...adv.scenarios, ...dent.scenarios]) {
    assert.ok(scenario.messages.length >= 4, `Scenario ${scenario.id} should show a realistic exchange`);
    assert.ok(scenario.crmOutcome.length > 20);
  }
});

test('computeProfessionImpact calculates realistic hours freed and recovered revenue and clamps extreme inputs', () => {
  const advImpact = computeProfessionImpact({
    leadsPerWeek: 25,
    avgTicket: 3200,
    missedPercent: 35,
  });
  assert.equal(advImpact.hoursFreedPerWeek, 5);
  assert.ok(advImpact.recoveredClientsPerMonth >= 5);
  assert.equal(
    advImpact.estimatedMonthlyRevenueRecovered,
    advImpact.recoveredClientsPerMonth * 3200,
  );
  assert.equal(
    advImpact.estimatedAnnualImpact,
    advImpact.estimatedMonthlyRevenueRecovered * 12,
  );

  // Clamping boundaries
  const boundedLow = computeProfessionImpact({
    leadsPerWeek: -10,
    avgTicket: 0,
    missedPercent: -5,
  });
  assert.ok(boundedLow.hoursFreedPerWeek > 0);
  assert.ok(boundedLow.recoveredClientsPerMonth >= 1);
  assert.ok(boundedLow.estimatedMonthlyRevenueRecovered >= 100);
});

test('buildDefaultAgentTeamForNiche and createDefaultPlatformConfig generate specialized teams and Q&As for advocacia and clinica', () => {
  const advNiche = getNichePreset('advocacia');
  const dentNiche = getNichePreset('clinica');

  const advTeam = buildDefaultAgentTeamForNiche(advNiche, 'Silva & Mendes Advocacia');
  assert.equal(advTeam.length, 3);
  assert.match(advTeam[0].name, /Sofia|Triagem/i);
  assert.match(advTeam[1].prompt, /CNIS|CTPS|documento/i);

  const dentTeam = buildDefaultAgentTeamForNiche(dentNiche, 'Clínica Sorriso Prime');
  assert.equal(dentTeam.length, 3);
  assert.match(dentTeam[0].name, /Ana|Recepção/i);
  assert.match(dentTeam[2].prompt, /lembrete|retorno|falta/i);

  const advCfg = createDefaultPlatformConfig(advNiche, 'Silva & Mendes Advocacia');
  assert.ok(advCfg.trainingItems.some((q) => /sigilo|CNIS|consulta/i.test(q.question + q.suggestedAnswer)));

  const dentCfg = createDefaultPlatformConfig(dentNiche, 'Clínica Sorriso Prime');
  assert.ok(dentCfg.trainingItems.some((q) => /avaliação|implante|alinhador|panorâmica/i.test(q.question + q.suggestedAnswer)));
});

test('PROFESSION_PLAYBOOKS keeps advogados and dentistas strictly separated without cross-domain references', () => {
  const advJson = JSON.stringify(PROFESSION_PLAYBOOKS.advogados);
  const dentJson = JSON.stringify(PROFESSION_PLAYBOOKS.dentistas);

  assert.doesNotMatch(advJson, /\b(dentista|dentistas|odontologia|odontológic|CRO|profilaxia|panorâmica|alinhador)\b/i);
  assert.doesNotMatch(dentJson, /\b(advogado|advogada|advogados|advocacia|OAB|petição|petições|CNIS|TRCT)\b/i);
});

