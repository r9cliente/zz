import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOOGLE_WORKSPACE_SCOPES,
  buildTenantAppsScriptTemplate,
  buildTenantSheetSyncRows,
  buildTenantSpreadsheetSpec,
  buildWorkspaceConfirmationSummary,
} from './googleWorkspace';
import { createDefaultPlatformConfig } from './agentPlatform';
import { getNichePreset } from './niches';

test('GOOGLE_WORKSPACE_SCOPES includes Sheets, Drive file, and Drive Apps Script scopes', () => {
  assert.ok(GOOGLE_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/spreadsheets'));
  assert.ok(GOOGLE_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/drive.file'));
  assert.ok(GOOGLE_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/drive.scripts'));
});

test('createDefaultPlatformConfig with emptyData: true starts completely clean with zero fictional items', () => {
  const niche = getNichePreset('ecommerce');
  const clean = createDefaultPlatformConfig(niche, 'Loja Real Ltda', { emptyData: true });

  assert.equal(clean.trainingItems.length, 0);
  assert.equal(clean.calendar.connected, false);
  assert.equal(clean.calendar.events.length, 0);
  assert.equal(clean.externalTools.length, 0);
  assert.equal(clean.groups.scheduledPosts.length, 0);
  assert.equal((clean.broadcastCampaigns ?? []).length, 0);
  assert.equal(clean.followUp.history.length, 0);
  assert.equal(clean.agentTeam.length, 1);
  assert.equal(clean.agentTeam[0].name, 'Assistente Loja Real Ltda');
});

test('buildTenantSpreadsheetSpec and buildTenantSheetSyncRows produce clean real-only tabs', () => {
  const spec = buildTenantSpreadsheetSpec('Clínica Nova');
  assert.equal(spec.properties.title, 'ZapSaaSPro — Clínica Nova');
  assert.deepEqual(
    spec.sheets.map((s) => s.properties.title),
    ['Leads', 'Faturas', 'Catalogo', 'Config_Agente'],
  );

  // With empty tenant data, only header rows are generated (never fictional rows)
  const emptyBatches = buildTenantSheetSyncRows({
    companyName: 'Clínica Nova',
    agentName: 'Ana Recepção',
    agentRole: 'Agendamento',
    leads: [],
    invoices: [],
    catalogItems: [],
    availableSheetTitles: ['Leads', 'Faturas', 'Catalogo', 'Config_Agente'],
  });
  assert.equal(emptyBatches.length, 4);
  assert.equal(emptyBatches[0].values.length, 1); // header only, 0 fake leads
  assert.equal(emptyBatches[1].values.length, 1); // header only, 0 fake invoices
  assert.equal(emptyBatches[2].values.length, 1); // header only, 0 fake catalog items
});

test('buildTenantAppsScriptTemplate and buildWorkspaceConfirmationSummary build accurate artifacts', () => {
  const script = buildTenantAppsScriptTemplate({
    companyName: 'Studio Alfa',
    tenantId: 'tenant-alfa-123',
    agentName: 'Bia',
    webhookBaseUrl: 'https://example.com/',
  });
  assert.ok(script.includes('Studio Alfa'));
  assert.ok(script.includes('tenant-alfa-123'));
  assert.ok(script.includes('sincronizarLeadsComAgente'));

  const deleteConfirm = buildWorkspaceConfirmationSummary({
    type: 'delete_file',
    fileId: 'file-1',
    fileName: 'Planilha Antiga',
  });
  assert.equal(deleteConfirm.danger, true);
  assert.ok(deleteConfirm.title.includes('Planilha Antiga'));
});
