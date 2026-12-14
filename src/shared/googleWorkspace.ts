import type { Invoice, Lead } from './consortium';
import type { CatalogProduct } from './catalog';

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.scripts',
] as const;

export type GoogleWorkspaceScope = (typeof GOOGLE_WORKSPACE_SCOPES)[number];

export interface GoogleWorkspaceCapabilityInfo {
  id: 'sheets' | 'drive' | 'apps_script';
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
    scope: 'https://www.googleapis.com/auth/drive.scripts',
    title: 'Google Apps Script',
    description: 'Criar e atualizar scripts de automação vinculados às planilhas no seu Google Drive.',
  },
];

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
}

export type WorkspaceMutationAction =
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
