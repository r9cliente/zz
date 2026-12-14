import type { CatalogProduct } from '../shared/catalog';
import type { Invoice, Lead } from '../shared/consortium';
import {
  buildTenantAppsScriptTemplate,
  buildTenantSheetSyncRows,
  buildTenantSpreadsheetSpec,
  type DriveFileSummary,
} from '../shared/googleWorkspace';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4';

export class GoogleWorkspaceAuthError extends Error {
  readonly status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = 'GoogleWorkspaceAuthError';
    this.status = status;
  }
}

async function googleApiFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    throw new GoogleWorkspaceAuthError(
      'Sua sessão do Google Workspace expirou. Clique em conectar novamente para renovar a autorização.',
      401,
    );
  }

  if (response.status === 403) {
    let detail = 'Permissão insuficiente no Google Workspace. Reconecte autorizando Google Sheets, Drive e Apps Script.';
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      if (body.error?.message) {
        detail = `${detail} (${body.error.message})`;
      }
    } catch {
      // ignore non-JSON body
    }
    throw new GoogleWorkspaceAuthError(detail, 403);
  }

  if (!response.ok) {
    let detail = `Erro HTTP ${response.status} na API do Google Workspace.`;
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      if (body.error?.message) {
        detail = body.error.message;
      }
    } catch {
      // ignore non-JSON body
    }
    throw new Error(detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

export async function listTenantDriveFiles(accessToken: string): Promise<DriveFileSummary[]> {
  const params = new URLSearchParams({
    pageSize: '25',
    orderBy: 'modifiedTime desc',
    q: 'trashed = false',
    fields: 'files(id,name,mimeType,webViewLink,modifiedTime)',
  });

  const data = await googleApiFetch<{ files?: DriveFileSummary[] }>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken,
  );

  return Array.isArray(data?.files) ? data.files : [];
}

export async function createTenantDriveFolder(
  accessToken: string,
  companyName: string,
): Promise<DriveFileSummary> {
  const folderName = `ZapSaaSPro — ${companyName.trim() || 'Meu Workspace'}`;
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,webViewLink,modifiedTime',
  });

  return googleApiFetch<DriveFileSummary>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    },
  );
}

export async function createTenantSpreadsheet(
  accessToken: string,
  input: {
    companyName: string;
    parentFolderId?: string;
  },
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}> {
  const spec = buildTenantSpreadsheetSpec(input.companyName);
  const created = await googleApiFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
  }>(`${SHEETS_API_BASE}/spreadsheets`, accessToken, {
    method: 'POST',
    body: JSON.stringify(spec),
  });

  if (input.parentFolderId && created.spreadsheetId) {
    try {
      const moveParams = new URLSearchParams({
        addParents: input.parentFolderId,
        fields: 'id,parents',
      });
      await googleApiFetch(
        `${DRIVE_API_BASE}/files/${encodeURIComponent(created.spreadsheetId)}?${moveParams.toString()}`,
        accessToken,
        {
          method: 'PATCH',
          body: JSON.stringify({}),
        },
      );
    } catch {
      // Spreadsheet was already created in Drive root; folder move is best-effort.
    }
  }

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title: created.properties?.title || spec.properties.title,
  };
}

export async function syncTenantDataToSpreadsheet(
  accessToken: string,
  input: {
    spreadsheetId: string;
    companyName: string;
    agentName: string;
    agentRole: string;
    leads: Lead[];
    invoices: Invoice[];
    catalogItems: CatalogProduct[];
  },
): Promise<{ updatedRanges: number; updatedCells: number }> {
  // Always fetch actual sheet titles first — never assume "Sheet1" exists.
  const meta = await googleApiFetch<{
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    `${SHEETS_API_BASE}/spreadsheets/${encodeURIComponent(input.spreadsheetId)}?fields=sheets.properties.title`,
    accessToken,
  );

  const availableSheetTitles = (meta.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter((title): title is string => Boolean(title));

  let data = buildTenantSheetSyncRows({
    companyName: input.companyName,
    agentName: input.agentName,
    agentRole: input.agentRole,
    leads: input.leads,
    invoices: input.invoices,
    catalogItems: input.catalogItems,
    availableSheetTitles,
  });

  // If the target spreadsheet is a custom spreadsheet without our 4 default tabs,
  // safely write a clean summary table into its actual first tab.
  if (data.length === 0 && availableSheetTitles.length > 0) {
    const firstTab = availableSheetTitles[0].replace(/'/g, "''");
    data = [
      {
        range: `'${firstTab}'!A1`,
        values: [
          ['Empresa', 'Agente Principal', 'Leads', 'Faturas', 'Catálogo', 'Sincronizado Em'],
          [
            input.companyName,
            input.agentName,
            String(input.leads.length),
            String(input.invoices.length),
            String(input.catalogItems.length),
            new Date().toISOString(),
          ],
        ],
      },
    ];
  }

  if (data.length === 0) {
    throw new Error('A planilha selecionada não possui nenhuma aba gravável.');
  }

  const res = await googleApiFetch<{
    totalUpdatedCells?: number;
    responses?: unknown[];
  }>(
    `${SHEETS_API_BASE}/spreadsheets/${encodeURIComponent(input.spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data,
      }),
    },
  );

  return {
    updatedRanges: Array.isArray(res.responses) ? res.responses.length : data.length,
    updatedCells: res.totalUpdatedCells ?? 0,
  };
}

export async function saveTenantAppsScriptFile(
  accessToken: string,
  input: {
    companyName: string;
    tenantId: string;
    agentName: string;
    webhookBaseUrl: string;
    existingFileId?: string;
    parentFolderId?: string;
  },
): Promise<DriveFileSummary> {
  const scriptContent = buildTenantAppsScriptTemplate({
    companyName: input.companyName,
    tenantId: input.tenantId,
    agentName: input.agentName,
    webhookBaseUrl: input.webhookBaseUrl,
  });

  const fileName = 'ZapSaaSPro-Automacao.gs';
  const boundary = `zapsaas_boundary_${Date.now().toString(36)}`;
  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType: 'text/plain',
    description: `Google Apps Script gerado pelo ZapSaaSPro para ${input.companyName}`,
  };
  if (!input.existingFileId && input.parentFolderId) {
    metadata.parents = [input.parentFolderId];
  }

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    scriptContent,
    `--${boundary}--`,
  ].join('\r\n');

  const params = new URLSearchParams({
    uploadType: 'multipart',
    fields: 'id,name,mimeType,webViewLink,modifiedTime',
  });

  const url = input.existingFileId
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(input.existingFileId)}?${params.toString()}`
    : `${DRIVE_UPLOAD_BASE}/files?${params.toString()}`;

  return googleApiFetch<DriveFileSummary>(url, accessToken, {
    method: input.existingFileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });
}

export async function deleteTenantDriveFile(
  accessToken: string,
  fileId: string,
): Promise<void> {
  await googleApiFetch<void>(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`,
    accessToken,
    {
      method: 'DELETE',
    },
  );
}
