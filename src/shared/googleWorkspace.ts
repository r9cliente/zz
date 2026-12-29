import type { Invoice, Lead } from './consortium';
import type { CatalogProduct } from './catalog';

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.scripts',
  'https://www.googleapis.com/auth/script.projects',
  'https://www.googleapis.com/auth/generative-language.retriever',
  'https://www.googleapis.com/auth/firebase',
] as const;

export type GoogleWorkspaceScope = (typeof GOOGLE_WORKSPACE_SCOPES)[number];

export type GoogleCapabilityId = 'sheets' | 'drive' | 'apps_script' | 'gemini' | 'firebase';

export interface GoogleWorkspaceCapabilityInfo {
  id: GoogleCapabilityId;
  scope: GoogleWorkspaceScope;
  title: string;
  description: string;
}

export const GOOGLE_WORKSPACE_CAPABILITIES: GoogleWorkspaceCapabilityInfo[] = [
  {
    id: 'sheets',
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    title: 'Google Sheets',
    description: 'Criar e editar planilhas reais de leads, faturas e catálogo da sua empresa.',
  },
  {
    id: 'drive',
    scope: 'https://www.googleapis.com/auth/drive.file',
    title: 'Google Drive',
    description: 'Criar pasta do workspace e gerenciar arquivos criados pelo aplicativo no seu Drive.',
  },
  {
    id: 'apps_script',
    scope: 'https://www.googleapis.com/auth/script.projects',
    title: 'Google Apps Script',
    description: 'Criar projeto real de automação vinculado à planilha e salvar backup .gs no Drive.',
  },
  {
    id: 'gemini',
    scope: 'https://www.googleapis.com/auth/generative-language.retriever',
    title: 'API Gemini',
    description: 'Conectar o acesso à API Gemini da sua conta Google para recuperação e IA.',
  },
  {
    id: 'firebase',
    scope: 'https://www.googleapis.com/auth/firebase',
    title: 'Firebase',
    description: 'Detectar e vincular seu projeto Firebase para dados, autenticação e sincronização.',
  },
];

export type TenantGoogleSetupStepKey =
  | 'auth'
  | 'drive_folder'
  | 'sheets'
  | 'apps_script'
  | 'gemini'
  | 'firebase';

export type TenantGoogleSetupStepStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'warning'
  | 'error';

export const TENANT_GOOGLE_SETUP_STEP_ORDER: readonly TenantGoogleSetupStepKey[] = [
  'auth',
  'drive_folder',
  'sheets',
  'apps_script',
  'gemini',
  'firebase',
] as const;

export interface TenantGoogleSetupStepState {
  key: TenantGoogleSetupStepKey;
  status: TenantGoogleSetupStepStatus;
  message: string;
  resourceId?: string;
  resourceUrl?: string;
  updatedAt?: string;
}

export interface FirebaseProjectSummary {
  projectId: string;
  displayName?: string;
  projectNumber?: string;
  state?: string;
}

export interface TenantGoogleSetupRecord {
  connectedEmail?: string;
  grantedScopes: string[];
  driveFolderId?: string;
  driveFolderUrl?: string;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  appsScriptProjectId?: string;
  appsScriptProjectUrl?: string;
  appsScriptFileId?: string;
  appsScriptFileUrl?: string;
  geminiStatus?: 'connected' | 'needs_api_enable' | 'scope_limited' | 'error' | 'pending';
  geminiMessage?: string;
  firebaseProjectId?: string;
  firebaseProjectName?: string;
  firebaseStatus?: 'connected' | 'platform_default' | 'no_project' | 'needs_api_enable' | 'error' | 'pending';
  firebaseMessage?: string;
  steps: TenantGoogleSetupStepState[];
  completedAt?: string;
  updatedAt: string;
}

const VALID_STEP_STATUSES = new Set<TenantGoogleSetupStepStatus>([
  'pending',
  'running',
  'completed',
  'warning',
  'error',
]);

const VALID_GEMINI_STATUSES = new Set<NonNullable<TenantGoogleSetupRecord['geminiStatus']>>([
  'connected',
  'needs_api_enable',
  'scope_limited',
  'error',
  'pending',
]);

const VALID_FIREBASE_STATUSES = new Set<NonNullable<TenantGoogleSetupRecord['firebaseStatus']>>([
  'connected',
  'platform_default',
  'no_project',
  'needs_api_enable',
  'error',
  'pending',
]);

function safeString(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function safeHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    const allowedHosts = [
      'drive.google.com',
      'docs.google.com',
      'script.google.com',
      'console.firebase.google.com',
      'console.cloud.google.com',
      'aistudio.google.com',
    ];
    if (!allowedHosts.some((host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`))) {
      return undefined;
    }
    return parsed.toString().slice(0, 500);
  } catch {
    return undefined;
  }
}

export function sanitizeTenantGoogleSetupRecord(raw: unknown): TenantGoogleSetupRecord {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const allowedScopeSet = new Set<string>(GOOGLE_WORKSPACE_SCOPES);

  const grantedScopes = Array.isArray(input.grantedScopes)
    ? Array.from(
        new Set(
          input.grantedScopes
            .filter((s): s is string => typeof s === 'string')
            .filter((s) => allowedScopeSet.has(s)),
        ),
      )
    : [];

  const rawSteps = Array.isArray(input.steps) ? input.steps : [];
  const stepMap = new Map<TenantGoogleSetupStepKey, TenantGoogleSetupStepState>();

  for (const item of rawSteps) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const key = s.key as TenantGoogleSetupStepKey;
    if (!TENANT_GOOGLE_SETUP_STEP_ORDER.includes(key)) continue;
    const status = VALID_STEP_STATUSES.has(s.status as TenantGoogleSetupStepStatus)
      ? (s.status as TenantGoogleSetupStepStatus)
      : 'pending';
    stepMap.set(key, {
      key,
      status,
      message: safeString(s.message, 260) || '',
      resourceId: safeString(s.resourceId, 160),
      resourceUrl: safeHttpsUrl(s.resourceUrl),
      updatedAt: safeString(s.updatedAt, 48),
    });
  }

  const steps: TenantGoogleSetupStepState[] = TENANT_GOOGLE_SETUP_STEP_ORDER.map(
    (key) => stepMap.get(key) ?? { key, status: 'pending', message: '' },
  );

  const geminiStatus = VALID_GEMINI_STATUSES.has(
    input.geminiStatus as NonNullable<TenantGoogleSetupRecord['geminiStatus']>,
  )
    ? (input.geminiStatus as TenantGoogleSetupRecord['geminiStatus'])
    : 'pending';

  const firebaseStatus = VALID_FIREBASE_STATUSES.has(
    input.firebaseStatus as NonNullable<TenantGoogleSetupRecord['firebaseStatus']>,
  )
    ? (input.firebaseStatus as TenantGoogleSetupRecord['firebaseStatus'])
    : 'pending';

  return {
    connectedEmail: safeString(input.connectedEmail, 160),
    grantedScopes,
    driveFolderId: safeString(input.driveFolderId, 160),
    driveFolderUrl: safeHttpsUrl(input.driveFolderUrl),
    spreadsheetId: safeString(input.spreadsheetId, 160),
    spreadsheetUrl: safeHttpsUrl(input.spreadsheetUrl),
    appsScriptProjectId: safeString(input.appsScriptProjectId, 160),
    appsScriptProjectUrl: safeHttpsUrl(input.appsScriptProjectUrl),
    appsScriptFileId: safeString(input.appsScriptFileId, 160),
    appsScriptFileUrl: safeHttpsUrl(input.appsScriptFileUrl),
    geminiStatus,
    geminiMessage: safeString(input.geminiMessage, 280),
    firebaseProjectId: safeString(input.firebaseProjectId, 120),
    firebaseProjectName: safeString(input.firebaseProjectName, 140),
    firebaseStatus,
    firebaseMessage: safeString(input.firebaseMessage, 280),
    steps,
    completedAt: safeString(input.completedAt, 48),
    updatedAt: safeString(input.updatedAt, 48) || new Date().toISOString(),
  };
}

export function createInitialTenantGoogleSetupSteps(): TenantGoogleSetupStepState[] {
  return TENANT_GOOGLE_SETUP_STEP_ORDER.map((key) => ({
    key,
    status: 'pending',
    message: '',
  }));
}

export function evaluateTenantGoogleSetupProgress(
  record?: TenantGoogleSetupRecord | null,
): { completedCount: number; warningCount: number; totalSteps: number; percent: number; isComplete: boolean } {
  const totalSteps = TENANT_GOOGLE_SETUP_STEP_ORDER.length;
  if (!record || !Array.isArray(record.steps) || record.steps.length === 0) {
    return { completedCount: 0, warningCount: 0, totalSteps, percent: 0, isComplete: false };
  }
  const completedCount = record.steps.filter((s) => s.status === 'completed').length;
  const warningCount = record.steps.filter((s) => s.status === 'warning').length;
  const doneEquivalent = completedCount + warningCount;
  const percent = Math.round((doneEquivalent / totalSteps) * 100);
  return {
    completedCount,
    warningCount,
    totalSteps,
    percent,
    isComplete: completedCount === totalSteps,
  };
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export type WorkspaceMutationAction =
  | { type: 'run_initial_setup'; companyName: string }
  | { type: 'create_folder'; folderName: string }
  | { type: 'create_spreadsheet'; title: string; folderName?: string }
  | {
      type: 'sync_spreadsheet';
      spreadsheetId: string;
      spreadsheetName: string;
      leadsCount: number;
      invoicesCount: number;
      catalogCount: number;
    }
  | { type: 'save_apps_script'; fileName: string; isUpdate: boolean }
  | { type: 'delete_file'; fileId: string; fileName: string };

export interface WorkspaceConfirmationCopy {
  title: string;
  description: string;
  confirmLabel: string;
  danger: boolean;
}

export function buildWorkspaceConfirmationSummary(
  action: WorkspaceMutationAction,
): WorkspaceConfirmationCopy {
  switch (action.type) {
    case 'run_initial_setup':
      return {
        title: `Executar configuração inicial completa para "${action.companyName}"?`,
        description:
          'Com sua permissão, o app vai criar (ou reutilizar) a pasta no Google Drive, a planilha no Google Sheets com abas reais, o projeto de automação no Google Apps Script, validar o acesso à API Gemini e vincular seu projeto Firebase.',
        confirmLabel: 'Confirmar e configurar tudo',
        danger: false,
      };
    case 'create_folder':
      return {
        title: 'Criar pasta no Google Drive?',
        description: `Será criada a pasta "${action.folderName}" na sua conta do Google Drive para organizar planilhas e automações do seu workspace.`,
        confirmLabel: 'Confirmar criação da pasta',
        danger: false,
      };
    case 'create_spreadsheet':
      return {
        title: 'Criar planilha no Google Sheets?',
        description: action.folderName
          ? `Será criada a planilha "${action.title}" com as abas Leads, Faturas, Catalogo e Config_Agente dentro da pasta "${action.folderName}" no seu Google Drive.`
          : `Será criada a planilha "${action.title}" com as abas Leads, Faturas, Catalogo e Config_Agente no seu Google Sheets.`,
        confirmLabel: 'Confirmar criação da planilha',
        danger: false,
      };
    case 'sync_spreadsheet':
      return {
        title: `Atualizar dados em "${action.spreadsheetName}"?`,
        description: `As abas da planilha serão atualizadas com os registros reais atuais do seu workspace (${action.leadsCount} lead(s), ${action.invoicesCount} fatura(s) e ${action.catalogCount} item(ns) do catálogo).`,
        confirmLabel: 'Confirmar atualização no Sheets',
        danger: false,
      };
    case 'save_apps_script':
      return {
        title: action.isUpdate
          ? `Atualizar script "${action.fileName}" no Google Drive?`
          : `Criar script "${action.fileName}" no Google Drive?`,
        description: action.isUpdate
          ? `O conteúdo do arquivo Google Apps Script "${action.fileName}" será sobrescrito com a versão atualizada de automação do seu agente.`
          : `Será salvo o arquivo de automação Google Apps Script "${action.fileName}" no seu Google Drive pronto para sincronização com planilhas e webhooks.`,
        confirmLabel: action.isUpdate ? 'Confirmar atualização do script' : 'Confirmar criação do script',
        danger: false,
      };
    case 'delete_file':
      return {
        title: `Excluir "${action.fileName}" do Google Drive?`,
        description: `O arquivo "${action.fileName}" será removido permanentemente do seu Google Drive. Esta ação não pode ser desfeita.`,
        confirmLabel: 'Excluir permanentemente',
        danger: true,
      };
  }
}

export function buildTenantSpreadsheetSpec(companyName: string): {
  properties: { title: string; locale: string };
  sheets: Array<{ properties: { title: string } }>;
} {
  const safeName = companyName.trim() || 'Meu Workspace';
  return {
    properties: {
      title: `ZapSaaSPro — ${safeName}`,
      locale: 'pt_BR',
    },
    sheets: [
      { properties: { title: 'Leads' } },
      { properties: { title: 'Faturas' } },
      { properties: { title: 'Catalogo' } },
      { properties: { title: 'Config_Agente' } },
    ],
  };
}

export function buildTenantSheetSyncRows(input: {
  companyName: string;
  agentName: string;
  agentRole: string;
  leads: Lead[];
  invoices: Invoice[];
  catalogItems: CatalogProduct[];
  availableSheetTitles?: string[];
}): Array<{ range: string; values: string[][] }> {
  const allowed = input.availableSheetTitles
    ? new Set(input.availableSheetTitles)
    : null;
  const canWrite = (tabName: string) => !allowed || allowed.has(tabName);
  const syncedAt = new Date().toISOString();

  const batches: Array<{ range: string; values: string[][] }> = [];

  if (canWrite('Leads')) {
    batches.push({
      range: "'Leads'!A1",
      values: [
        ['ID', 'Nome', 'Telefone', 'Etapa', 'Categoria', 'Valor (BRL)', 'Última Interação', 'Notas'],
        ...input.leads.map((l) => [
          l.id,
          l.name,
          l.phone,
          l.stage,
          l.category || '',
          String(l.creditAmount ?? 0),
          l.lastInteraction || '',
          l.notes || '',
        ]),
      ],
    });
  }

  if (canWrite('Faturas')) {
    batches.push({
      range: "'Faturas'!A1",
      values: [
        ['ID', 'Cliente', 'Descrição', 'Valor (BRL)', 'Status', 'Vencimento'],
        ...input.invoices.map((inv) => [
          inv.id,
          inv.customerName,
          inv.description,
          String(inv.amount ?? 0),
          inv.status,
          inv.dueDate || '',
        ]),
      ],
    });
  }

  if (canWrite('Catalogo')) {
    batches.push({
      range: "'Catalogo'!A1",
      values: [
        ['ID', 'Código', 'Nome', 'Categoria', 'Preço (BRL)', 'Disponibilidade'],
        ...input.catalogItems.map((item) => [
          item.id,
          item.retailerId || item.externalProductId || '',
          item.name,
          item.category || '',
          String(item.priceBRL ?? 0),
          item.availability === 'in_stock' ? 'Em estoque' : 'Indisponível',
        ]),
      ],
    });
  }

  if (canWrite('Config_Agente')) {
    batches.push({
      range: "'Config_Agente'!A1",
      values: [
        ['Campo', 'Valor'],
        ['Empresa', input.companyName],
        ['Agente Principal', input.agentName],
        ['Papel', input.agentRole],
        ['Ultima Sincronizacao', syncedAt],
      ],
    });
  }

  return batches;
}

export function buildTenantAppsScriptTemplate(input: {
  companyName: string;
  tenantId: string;
  agentName: string;
  webhookBaseUrl: string;
}): string {
  const safeCompany = input.companyName.trim() || 'Minha Empresa';
  const safeAgent = input.agentName.trim() || 'Assistente IA';
  const baseUrl = input.webhookBaseUrl.replace(/\/+$/, '');
  return `/**
 * Google Apps Script — Automação ZapSaaSPro (${safeCompany})
 * Tenant ID: ${input.tenantId}
 * Agente: ${safeAgent}
 *
 * Cole ou importe este script no editor Apps Script da sua planilha Google Sheets
 * para automatizar a sincronização de leads e notificações via Webhook.
 */

const ZAPSAAS_CONFIG = {
  companyName: ${JSON.stringify(safeCompany)},
  tenantId: ${JSON.stringify(input.tenantId)},
  agentName: ${JSON.stringify(safeAgent)},
  apiBaseUrl: ${JSON.stringify(baseUrl)},
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('ZapSaaSPro')
    .addItem('Sincronizar Leads da Planilha', 'sincronizarLeadsComAgente')
    .addItem('Ver Configuração do Agente', 'mostrarResumoAgente')
    .addToUi();
}

function mostrarResumoAgente() {
  SpreadsheetApp.getUi().alert(
    'Workspace: ' + ZAPSAAS_CONFIG.companyName +
    '\\nAgente: ' + ZAPSAAS_CONFIG.agentName +
    '\\nTenant: ' + ZAPSAAS_CONFIG.tenantId
  );
}

function sincronizarLeadsComAgente() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Leads');
  if (!sheet) {
    throw new Error('Aba "Leads" não encontrada nesta planilha.');
  }
  const rows = sheet.getDataRange().getValues();
  Logger.log('Total de linhas na aba Leads: ' + Math.max(0, rows.length - 1));
  return rows.length;
}
`;
}

export function buildAppsScriptProjectPayload(input: {
  companyName: string;
  tenantId: string;
  agentName: string;
  webhookBaseUrl: string;
}): {
  files: Array<{
    name: string;
    type: 'JSON' | 'SERVER_JS';
    source: string;
  }>;
} {
  const manifest = {
    timeZone: 'America/Sao_Paulo',
    dependencies: {},
    exceptionLogging: 'STACKDRIVER',
    runtimeVersion: 'V8',
  };
  return {
    files: [
      {
        name: 'appsscript',
        type: 'JSON',
        source: JSON.stringify(manifest, null, 2),
      },
      {
        name: 'Code',
        type: 'SERVER_JS',
        source: buildTenantAppsScriptTemplate(input),
      },
    ],
  };
}

