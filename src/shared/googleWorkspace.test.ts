import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOOGLE_WORKSPACE_CAPABILITIES,
  GOOGLE_WORKSPACE_SCOPES,
  buildAppsScriptProjectPayload,
  buildTenantAppsScriptTemplate,
  buildTenantSheetSyncRows,
  buildTenantSpreadsheetSpec,
  buildWorkspaceConfirmationSummary,
  evaluateTenantGoogleSetupProgress,
  sanitizeTenantGoogleSetupRecord,
} from './googleWorkspace';
import { createDefaultPlatformConfig } from './agentPlatform';
import { getNichePreset } from './niches';

test('GOOGLE_WORKSPACE_SCOPES includes Sheets, Drive, Apps Script Projects, Gemini API, and Firebase scopes', () => {
  assert.ok(GOOGLE_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/spreadsheets'));
  assert.ok(GOOGLE_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/drive.file'));
  assert.ok(GOOGLE_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/drive.scripts'));
  assert.ok(GOOGLE_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/script.projects'));
  assert.ok(GOOGLE_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/generative-language.retriever'));
  assert.ok(GOOGLE_WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/firebase'));
  assert.equal(GOOGLE_WORKSPACE_CAPABILITIES.length, 5);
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

  const setupConfirm = buildWorkspaceConfirmationSummary({
    type: 'run_initial_setup',
    companyName: 'Studio Alfa',
  });
  assert.equal(setupConfirm.danger, false);
  assert.ok(setupConfirm.description.includes('API Gemini'));
  assert.ok(setupConfirm.description.includes('Firebase'));
});

test('sanitizeTenantGoogleSetupRecord strips unsafe URLs, unknown scopes, and extra token fields', () => {
  const sanitized = sanitizeTenantGoogleSetupRecord({
    connectedEmail: 'tenant@empresa.com',
    accessToken: 'SHOULD_BE_DROPPED',
    grantedScopes: [
      'https://www.googleapis.com/auth/drive.file',
      'https://evil.example/scope',
    ],
    driveFolderUrl: 'https://drive.google.com/drive/folders/abc123',
    spreadsheetUrl: 'javascript:alert(1)',
    appsScriptProjectUrl: 'https://evil.example/phish',
    geminiStatus: 'connected',
    firebaseStatus: 'connected',
    firebaseProjectId: 'meu-projeto-123',
    steps: [
      { key: 'auth', status: 'completed', message: 'Conectado' },
      { key: 'drive_folder', status: 'completed', message: 'Pasta criada', resourceUrl: 'https://drive.google.com/drive/folders/abc123' },
      { key: 'sheets', status: 'completed', message: 'Planilha criada', resourceUrl: 'https://docs.google.com/spreadsheets/d/xyz' },
      { key: 'apps_script', status: 'warning', message: 'Backup .gs salvo' },
      { key: 'gemini', status: 'completed', message: 'API Gemini ativa' },
      { key: 'firebase', status: 'completed', message: 'Projeto vinculado' },
      { key: 'invalid_step', status: 'completed', message: 'Ignorado' },
    ],
  });

  assert.equal('accessToken' in sanitized, false);
  assert.deepEqual(sanitized.grantedScopes, ['https://www.googleapis.com/auth/drive.file']);
  assert.equal(sanitized.driveFolderUrl, 'https://drive.google.com/drive/folders/abc123');
  assert.equal(sanitized.spreadsheetUrl, undefined);
  assert.equal(sanitized.appsScriptProjectUrl, undefined);
  assert.equal(sanitized.steps.length, 6);

  const progress = evaluateTenantGoogleSetupProgress(sanitized);
  assert.equal(progress.completedCount, 5);
  assert.equal(progress.warningCount, 1);
  assert.equal(progress.percent, 100);
  assert.equal(progress.isComplete, false);
});

test('buildAppsScriptProjectPayload returns valid appsscript manifest and Code.gs file', () => {
  const payload = buildAppsScriptProjectPayload({
    companyName: 'Clínica Vida',
    tenantId: 't-vida',
    agentName: 'Clara',
    webhookBaseUrl: 'https://app.zapsaaspro.com.br',
  });
  assert.equal(payload.files.length, 2);
  assert.equal(payload.files[0].name, 'appsscript');
  assert.equal(payload.files[0].type, 'JSON');
  assert.equal(payload.files[1].name, 'Code');
  assert.equal(payload.files[1].type, 'SERVER_JS');
  assert.ok(payload.files[1].source.includes('Clínica Vida'));
});

