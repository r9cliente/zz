import type { CatalogProduct } from '../shared/catalog';
import type { Invoice, Lead } from '../shared/consortium';
import {
  buildAppsScriptProjectPayload,
  buildTenantAppsScriptTemplate,
  buildTenantSheetSyncRows,
  buildTenantSpreadsheetSpec,
  createInitialTenantGoogleSetupSteps,
  sanitizeTenantGoogleSetupRecord,
  type DriveFileSummary,
  type FirebaseProjectSummary,
  type TenantGoogleSetupRecord,
  type TenantGoogleSetupStepKey,
  type TenantGoogleSetupStepState,
} from '../shared/googleWorkspace';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4';
const APPS_SCRIPT_API_BASE = 'https://script.googleapis.com/v1';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const FIREBASE_MGMT_API_BASE = 'https://firebase.googleapis.com/v1beta1';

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

export async function createRealAppsScriptProject(
  accessToken: string,
  input: {
    companyName: string;
    tenantId: string;
    agentName: string;
    webhookBaseUrl: string;
    parentSpreadsheetId?: string;
    existingScriptId?: string;
  },
): Promise<{
  scriptId: string;
  scriptUrl: string;
  status: 'completed' | 'warning';
  message: string;
}> {
  const title = `ZapSaaSPro — Automação ${input.companyName.trim() || 'Workspace'}`;
  const contentPayload = buildAppsScriptProjectPayload({
    companyName: input.companyName,
    tenantId: input.tenantId,
    agentName: input.agentName,
    webhookBaseUrl: input.webhookBaseUrl,
  });

  let scriptId = input.existingScriptId;

  if (!scriptId) {
    const createRes = await fetch(`${APPS_SCRIPT_API_BASE}/projects`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title,
        ...(input.parentSpreadsheetId ? { parentId: input.parentSpreadsheetId } : {}),
      }),
    });

    if (createRes.status === 401) {
      throw new GoogleWorkspaceAuthError('Sessão Google expirada ao criar projeto Apps Script.', 401);
    }

    if (!createRes.ok) {
      let msg = `Apps Script API indisponível (HTTP ${createRes.status}).`;
      try {
        const body = (await createRes.json()) as { error?: { message?: string } };
        if (body.error?.message) msg = body.error.message;
      } catch {
        // ignore non-JSON body
      }
      return {
        scriptId: '',
        scriptUrl: 'https://script.google.com/home/usersettings',
        status: 'warning',
        message: `Ative a Google Apps Script API na sua conta Google (${msg}).`,
      };
    }

    const created = (await createRes.json()) as { scriptId: string };
    scriptId = created.scriptId;
  }

  const updateRes = await fetch(
    `${APPS_SCRIPT_API_BASE}/projects/${encodeURIComponent(scriptId)}/content`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(contentPayload),
    },
  );

  if (updateRes.status === 401) {
    throw new GoogleWorkspaceAuthError('Sessão Google expirada ao atualizar código do Apps Script.', 401);
  }

  if (!updateRes.ok) {
    return {
      scriptId,
      scriptUrl: `https://script.google.com/home/projects/${encodeURIComponent(scriptId)}/edit`,
      status: 'warning',
      message: `Projeto Apps Script criado, mas não foi possível enviar o código (HTTP ${updateRes.status}).`,
    };
  }

  return {
    scriptId,
    scriptUrl: `https://script.google.com/home/projects/${encodeURIComponent(scriptId)}/edit`,
    status: 'completed',
    message: 'Projeto Apps Script criado e atualizado com Code.gs.',
  };
}

export async function verifyGeminiApiAccess(accessToken: string): Promise<{
  status: 'connected' | 'needs_api_enable' | 'scope_limited' | 'error';
  message: string;
  resourceUrl?: string;
}> {
  try {
    const res = await fetch(`${GEMINI_API_BASE}/corpora?pageSize=1`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 401) {
      throw new GoogleWorkspaceAuthError('Sessão Google expirada ao validar API Gemini.', 401);
    }

    if (res.ok) {
      return {
        status: 'connected',
        message: 'Acesso à API Gemini validado pela sua conta Google.',
        resourceUrl: 'https://aistudio.google.com/app/apikey',
      };
    }

    if (res.status === 403 || res.status === 404) {
      let detail = '';
      try {
        const body = (await res.json()) as { error?: { message?: string } };
        detail = body.error?.message || '';
      } catch {
        // ignore
      }
      if (detail.toLowerCase().includes('scope') || detail.toLowerCase().includes('insufficient')) {
        return {
          status: 'scope_limited',
          message: 'Reconecte autorizando a permissão da API Gemini na sua conta Google.',
          resourceUrl: 'https://aistudio.google.com/app/apikey',
        };
      }
      return {
        status: 'needs_api_enable',
        message: 'Ative a Generative Language API (Gemini) no seu Google Cloud ou AI Studio.',
        resourceUrl: 'https://aistudio.google.com/app/apikey',
      };
    }

    return {
      status: 'error',
      message: `Não foi possível validar a API Gemini agora (HTTP ${res.status}).`,
      resourceUrl: 'https://aistudio.google.com/app/apikey',
    };
  } catch (err) {
    if (err instanceof GoogleWorkspaceAuthError) throw err;
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Falha de rede ao validar API Gemini.',
      resourceUrl: 'https://aistudio.google.com/app/apikey',
    };
  }
}

export async function listTenantFirebaseProjects(accessToken: string): Promise<{
  status: 'connected' | 'no_project' | 'needs_api_enable' | 'error';
  projects: FirebaseProjectSummary[];
  message: string;
  resourceUrl?: string;
}> {
  try {
    const res = await fetch(`${FIREBASE_MGMT_API_BASE}/projects?pageSize=20`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 401) {
      throw new GoogleWorkspaceAuthError('Sessão Google expirada ao consultar Firebase.', 401);
    }

    if (res.ok) {
      const body = (await res.json()) as { results?: Array<{ projectId?: string; displayName?: string; projectNumber?: string; state?: string }> };
      const projects: FirebaseProjectSummary[] = (body.results ?? [])
        .filter((p): p is { projectId: string; displayName?: string; projectNumber?: string; state?: string } => Boolean(p.projectId))
        .map((p) => ({
          projectId: p.projectId,
          displayName: p.displayName || p.projectId,
          projectNumber: p.projectNumber,
          state: p.state || 'ACTIVE',
        }));

      if (projects.length === 0) {
        return {
          status: 'no_project',
          projects: [],
          message: 'Nenhum projeto Firebase próprio encontrado; usando o banco padrão da plataforma.',
          resourceUrl: 'https://console.firebase.google.com/',
        };
      }

      return {
        status: 'connected',
        projects,
        message: `${projects.length} projeto(s) Firebase detectado(s) na sua conta Google.`,
        resourceUrl: `https://console.firebase.google.com/project/${encodeURIComponent(projects[0].projectId)}/overview`,
      };
    }

    if (res.status === 403 || res.status === 404) {
      return {
        status: 'needs_api_enable',
        projects: [],
        message: 'Ative a Firebase Management API na conta Google ou utilize o Firebase padrão da plataforma.',
        resourceUrl: 'https://console.firebase.google.com/',
      };
    }

    return {
      status: 'error',
      projects: [],
      message: `Não foi possível consultar projetos Firebase (HTTP ${res.status}).`,
      resourceUrl: 'https://console.firebase.google.com/',
    };
  } catch (err) {
    if (err instanceof GoogleWorkspaceAuthError) throw err;
    return {
      status: 'error',
      projects: [],
      message: err instanceof Error ? err.message : 'Falha de rede ao consultar Firebase.',
      resourceUrl: 'https://console.firebase.google.com/',
    };
  }
}

export async function runOneClickTenantGoogleSetup(
  accessToken: string,
  input: {
    tenantId: string;
    companyName: string;
    agentName: string;
    agentRole: string;
    userEmail?: string;
    grantedScopes: string[];
    leads: Lead[];
    invoices: Invoice[];
    catalogItems: CatalogProduct[];
    existingFiles: DriveFileSummary[];
    existingSetup?: TenantGoogleSetupRecord | null;
    webhookBaseUrl: string;
  },
  onProgress?: (record: TenantGoogleSetupRecord, discoveredFirebaseProjects: FirebaseProjectSummary[]) => void,
): Promise<{
  record: TenantGoogleSetupRecord;
  firebaseProjects: FirebaseProjectSummary[];
}> {
  let steps: TenantGoogleSetupStepState[] = createInitialTenantGoogleSetupSteps();
  let discoveredProjects: FirebaseProjectSummary[] = [];

  const record: TenantGoogleSetupRecord = {
    ...(input.existingSetup ? sanitizeTenantGoogleSetupRecord(input.existingSetup) : {}),
    connectedEmail: input.userEmail || input.existingSetup?.connectedEmail,
    grantedScopes: input.grantedScopes,
    steps,
    updatedAt: new Date().toISOString(),
  };

  const setStep = (
    key: TenantGoogleSetupStepKey,
    patch: Partial<Omit<TenantGoogleSetupStepState, 'key'>>,
  ) => {
    const now = new Date().toISOString();
    steps = steps.map((s) => (s.key === key ? { ...s, ...patch, updatedAt: now } : s));
    record.steps = steps;
    record.updatedAt = now;
    onProgress?.({ ...record, steps: [...steps] }, discoveredProjects);
  };

  // Step 1: Google Auth & Permissions
  setStep('auth', {
    status: 'completed',
    message: `Conta ${input.userEmail || 'Google'} conectada com ${input.grantedScopes.length} permissão(ões).`,
  });

  // Step 2: Drive Folder
  setStep('drive_folder', { status: 'running', message: 'Criando ou localizando pasta no Google Drive...' });
  let folderId = input.existingSetup?.driveFolderId;
  let folderUrl = input.existingSetup?.driveFolderUrl;

  const existingFolder = input.existingFiles.find(
    (f) =>
      f.mimeType === 'application/vnd.google-apps.folder' &&
      (f.id === folderId || f.name.toLowerCase().startsWith('zapsaaspro')),
  );

  if (existingFolder) {
    folderId = existingFolder.id;
    folderUrl = existingFolder.webViewLink || `https://drive.google.com/drive/folders/${encodeURIComponent(existingFolder.id)}`;
    setStep('drive_folder', {
      status: 'completed',
      message: `Pasta existente reutilizada: ${existingFolder.name}.`,
      resourceId: folderId,
      resourceUrl: folderUrl,
    });
  } else {
    try {
      const folder = await createTenantDriveFolder(accessToken, input.companyName);
      folderId = folder.id;
      folderUrl = folder.webViewLink || `https://drive.google.com/drive/folders/${encodeURIComponent(folder.id)}`;
      setStep('drive_folder', {
        status: 'completed',
        message: `Pasta "${folder.name}" criada no Google Drive.`,
        resourceId: folderId,
        resourceUrl: folderUrl,
      });
    } catch (err) {
      if (err instanceof GoogleWorkspaceAuthError) throw err;
      setStep('drive_folder', {
        status: 'error',
        message: err instanceof Error ? err.message : 'Falha ao criar pasta no Drive.',
      });
    }
  }
  record.driveFolderId = folderId;
  record.driveFolderUrl = folderUrl;

  // Step 3: Google Sheets + Sync real data
  setStep('sheets', { status: 'running', message: 'Criando planilha e sincronizando dados reais...' });
  let spreadsheetId = input.existingSetup?.spreadsheetId;
  let spreadsheetUrl = input.existingSetup?.spreadsheetUrl;

  const existingSheet = input.existingFiles.find(
    (f) =>
      f.mimeType === 'application/vnd.google-apps.spreadsheet' &&
      (f.id === spreadsheetId || f.name.toLowerCase().startsWith('zapsaaspro')),
  );

  try {
    if (existingSheet) {
      spreadsheetId = existingSheet.id;
      spreadsheetUrl =
        existingSheet.webViewLink ||
        `https://docs.google.com/spreadsheets/d/${encodeURIComponent(existingSheet.id)}`;
    } else {
      const created = await createTenantSpreadsheet(accessToken, {
        companyName: input.companyName,
        parentFolderId: folderId,
      });
      spreadsheetId = created.spreadsheetId;
      spreadsheetUrl = created.spreadsheetUrl;
    }

    if (spreadsheetId) {
      const syncRes = await syncTenantDataToSpreadsheet(accessToken, {
        spreadsheetId,
        companyName: input.companyName,
        agentName: input.agentName,
        agentRole: input.agentRole,
        leads: input.leads,
        invoices: input.invoices,
        catalogItems: input.catalogItems,
      });
      setStep('sheets', {
        status: 'completed',
        message: existingSheet
          ? `Planilha sincronizada (${syncRes.updatedRanges} aba(s), ${syncRes.updatedCells} célula(s)).`
          : `Planilha criada e sincronizada (${syncRes.updatedRanges} aba(s), ${syncRes.updatedCells} célula(s)).`,
        resourceId: spreadsheetId,
        resourceUrl: spreadsheetUrl,
      });
    }
  } catch (err) {
    if (err instanceof GoogleWorkspaceAuthError) throw err;
    setStep('sheets', {
      status: 'error',
      message: err instanceof Error ? err.message : 'Falha ao configurar planilha no Sheets.',
    });
  }
  record.spreadsheetId = spreadsheetId;
  record.spreadsheetUrl = spreadsheetUrl;

  // Step 4: Apps Script (real project via Apps Script API + .gs backup in Drive)
  setStep('apps_script', { status: 'running', message: 'Configurando projeto no Google Apps Script...' });
  try {
    const existingScriptFile = input.existingFiles.find(
      (f) => f.name.toLowerCase() === 'zapsaaspro-automacao.gs' || f.name.endsWith('.gs'),
    );
    const savedDriveScript = await saveTenantAppsScriptFile(accessToken, {
      companyName: input.companyName,
      tenantId: input.tenantId,
      agentName: input.agentName,
      webhookBaseUrl: input.webhookBaseUrl,
      existingFileId: existingScriptFile?.id,
      parentFolderId: folderId,
    });
    record.appsScriptFileId = savedDriveScript.id;
    record.appsScriptFileUrl = savedDriveScript.webViewLink;

    const projectRes = await createRealAppsScriptProject(accessToken, {
      companyName: input.companyName,
      tenantId: input.tenantId,
      agentName: input.agentName,
      webhookBaseUrl: input.webhookBaseUrl,
      parentSpreadsheetId: spreadsheetId,
      existingScriptId: input.existingSetup?.appsScriptProjectId,
    });

    if (projectRes.scriptId) {
      record.appsScriptProjectId = projectRes.scriptId;
      record.appsScriptProjectUrl = projectRes.scriptUrl;
    }

    setStep('apps_script', {
      status: projectRes.status,
      message:
        projectRes.status === 'completed'
          ? 'Projeto Apps Script criado e backup .gs salvo no Drive.'
          : `${projectRes.message} Backup .gs salvo no Drive.`,
      resourceId: projectRes.scriptId || savedDriveScript.id,
      resourceUrl: projectRes.scriptId ? projectRes.scriptUrl : savedDriveScript.webViewLink,
    });
  } catch (err) {
    if (err instanceof GoogleWorkspaceAuthError) throw err;
    setStep('apps_script', {
      status: 'error',
      message: err instanceof Error ? err.message : 'Falha ao configurar Apps Script.',
    });
  }

  // Step 5: Gemini API verification
  setStep('gemini', { status: 'running', message: 'Verificando acesso à API Gemini...' });
  const geminiRes = await verifyGeminiApiAccess(accessToken);
  record.geminiStatus = geminiRes.status;
  record.geminiMessage = geminiRes.message;
  setStep('gemini', {
    status: geminiRes.status === 'connected' ? 'completed' : geminiRes.status === 'error' ? 'error' : 'warning',
    message: geminiRes.message,
    resourceUrl: geminiRes.resourceUrl,
  });

  // Step 6: Firebase project discovery / linking
  setStep('firebase', { status: 'running', message: 'Consultando projetos Firebase da sua conta...' });
  const fbRes = await listTenantFirebaseProjects(accessToken);
  discoveredProjects = fbRes.projects;

  const preferredProject =
    fbRes.projects.find((p) => p.projectId === input.existingSetup?.firebaseProjectId) ??
    fbRes.projects[0];

  if (fbRes.status === 'connected' && preferredProject) {
    record.firebaseStatus = 'connected';
    record.firebaseProjectId = preferredProject.projectId;
    record.firebaseProjectName = preferredProject.displayName || preferredProject.projectId;
    record.firebaseMessage = fbRes.message;
    setStep('firebase', {
      status: 'completed',
      message: `Projeto Firebase vinculado: ${record.firebaseProjectName} (${preferredProject.projectId}).`,
      resourceId: preferredProject.projectId,
      resourceUrl: `https://console.firebase.google.com/project/${encodeURIComponent(preferredProject.projectId)}/overview`,
    });
  } else {
    record.firebaseStatus = fbRes.status === 'no_project' ? 'platform_default' : fbRes.status;
    record.firebaseMessage = fbRes.message;
    setStep('firebase', {
      status: fbRes.status === 'error' ? 'error' : 'warning',
      message: fbRes.message,
      resourceUrl: fbRes.resourceUrl,
    });
  }

  const sanitizedFinal = sanitizeTenantGoogleSetupRecord({
    ...record,
    completedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  onProgress?.(sanitizedFinal, discoveredProjects);
  return {
    record: sanitizedFinal,
    firebaseProjects: discoveredProjects,
  };
}

