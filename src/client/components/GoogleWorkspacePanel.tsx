import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  Code2,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Folder,
  FolderPlus,
  Loader2,
  LogOut,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { CatalogProduct } from '../../shared/catalog';
import type { Invoice, Lead } from '../../shared/consortium';
import {
  buildWorkspaceConfirmationSummary,
  evaluateTenantGoogleSetupProgress,
  GOOGLE_WORKSPACE_CAPABILITIES,
  GOOGLE_WORKSPACE_SCOPES,
  type DriveFileSummary,
  type FirebaseProjectSummary,
  type TenantGoogleSetupRecord,
  type TenantGoogleSetupStepKey,
  type WorkspaceMutationAction,
} from '../../shared/googleWorkspace';
import {
  computeDriveFilesSummary,
  downloadCsvFile,
  exportDriveFilesToCsv,
  filterDriveFiles,
  type DriveFileTypeFilter,
} from '../../shared/integrationsHardening';
import {
  createTenantDriveFolder,
  createTenantSpreadsheet,
  deleteTenantDriveFile,
  GoogleWorkspaceAuthError,
  listTenantDriveFiles,
  listTenantFirebaseProjects,
  runOneClickTenantGoogleSetup,
  saveTenantAppsScriptFile,
  syncTenantDataToSpreadsheet,
} from '../googleWorkspaceApi';
import { useFirebaseAuth } from './FirebaseAuthProvider';

interface GoogleWorkspacePanelProps {
  tenantId: string;
  companyName: string;
  agentName: string;
  agentRole: string;
  leads: Lead[];
  invoices: Invoice[];
  catalogItems: CatalogProduct[];
  initialSetup?: TenantGoogleSetupRecord | null;
  onSaveSetup?: (record: TenantGoogleSetupRecord) => Promise<void>;
}

const SETUP_STEP_LABELS: Record<TenantGoogleSetupStepKey, { title: string; subtitle: string; linkLabel: string }> = {
  auth: {
    title: 'Conta Google & Permissões',
    subtitle: 'Sessão OAuth ativa na memória com Drive, Sheets, Apps Script, Gemini e Firebase.',
    linkLabel: 'Ver conta',
  },
  drive_folder: {
    title: 'Pasta no Google Drive',
    subtitle: 'Cria ou reutiliza a pasta dedicada do seu workspace.',
    linkLabel: 'Abrir Drive',
  },
  sheets: {
    title: 'Planilha no Google Sheets',
    subtitle: 'Abas Leads, Faturas, Catalogo e Config_Agente sincronizadas com dados reais.',
    linkLabel: 'Abrir Sheets',
  },
  apps_script: {
    title: 'Google Apps Script',
    subtitle: 'Projeto real vinculado à planilha e backup .gs salvo no Drive.',
    linkLabel: 'Abrir Script',
  },
  gemini: {
    title: 'API Gemini',
    subtitle: 'Valida o acesso da sua conta Google à API Gemini (Generative Language).',
    linkLabel: 'AI Studio',
  },
  firebase: {
    title: 'Firebase',
    subtitle: 'Detecta e vincula seu projeto Firebase ou mantém o banco padrão da plataforma.',
    linkLabel: 'Abrir Firebase',
  },
};

const FILE_TYPE_FILTERS: Array<{ id: DriveFileTypeFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'pastas', label: 'Pastas' },
  { id: 'planilhas', label: 'Planilhas' },
  { id: 'scripts', label: 'Apps Script' },
];

function formatMimeLabel(mimeType: string, name?: string): string {
  if (mimeType === 'application/vnd.google-apps.folder') return 'Pasta Drive';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheets';
  if (mimeType === 'application/vnd.google-apps.script' || name?.toLowerCase().endsWith('.gs')) {
    return 'Apps Script';
  }
  return 'Arquivo Drive';
}

function formatModifiedDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function GoogleWorkspacePanel({
  tenantId,
  companyName,
  agentName,
  agentRole,
  leads,
  invoices,
  catalogItems,
  initialSetup,
  onSaveSetup,
}: GoogleWorkspacePanelProps) {
  const {
    user,
    signingIn,
    authError,
    workspaceAccessToken,
    grantedWorkspaceScopes,
    hasWorkspaceAuth,
    connectGoogleWorkspace,
    clearWorkspaceToken,
  } = useFirebaseAuth();

  const [files, setFiles] = useState<DriveFileSummary[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [selectedSpreadsheetId, setSelectedSpreadsheetId] = useState<string>('');
  const [pendingAction, setPendingAction] = useState<WorkspaceMutationAction | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [executingMutation, setExecutingMutation] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelSuccess, setPanelSuccess] = useState<string | null>(null);
  const [fileSearch, setFileSearch] = useState('');
  const [fileTypeFilter, setFileTypeFilter] = useState<DriveFileTypeFilter>('todos');
  const [setupState, setSetupState] = useState<TenantGoogleSetupRecord | null>(initialSetup ?? null);
  const [runningInitialSetup, setRunningInitialSetup] = useState(false);
  const [discoveredFirebaseProjects, setDiscoveredFirebaseProjects] = useState<FirebaseProjectSummary[]>([]);
  const [savingFirebaseChoice, setSavingFirebaseChoice] = useState(false);

  useEffect(() => {
    if (initialSetup) {
      setSetupState(initialSetup);
    }
  }, [initialSetup]);

  const setupProgress = useMemo(() => evaluateTenantGoogleSetupProgress(setupState), [setupState]);

  const filesSummary = useMemo(() => computeDriveFilesSummary(files), [files]);

  const filteredFiles = useMemo(
    () => filterDriveFiles(files, { search: fileSearch, type: fileTypeFilter }),
    [files, fileSearch, fileTypeFilter],
  );

  const spreadsheets = useMemo(
    () => files.filter((f) => f.mimeType === 'application/vnd.google-apps.spreadsheet'),
    [files],
  );

  const workspaceFolder = useMemo(
    () =>
      files.find(
        (f) =>
          f.mimeType === 'application/vnd.google-apps.folder' &&
          f.name.toLowerCase().startsWith('zapsaaspro'),
      ),
    [files],
  );

  const existingAppsScriptFile = useMemo(
    () =>
      files.find(
        (f) => f.name.toLowerCase() === 'zapsaaspro-automacao.gs' || f.name.endsWith('.gs'),
      ),
    [files],
  );

  const selectedSpreadsheet = useMemo(
    () => spreadsheets.find((s) => s.id === selectedSpreadsheetId) ?? spreadsheets[0] ?? null,
    [selectedSpreadsheetId, spreadsheets],
  );

  const refreshFiles = useCallback(async () => {
    if (!workspaceAccessToken) return;
    setLoadingFiles(true);
    setPanelError(null);
    try {
      const nextFiles = await listTenantDriveFiles(workspaceAccessToken);
      setFiles(nextFiles);
      const firstSheet = nextFiles.find(
        (f) => f.mimeType === 'application/vnd.google-apps.spreadsheet',
      );
      if (firstSheet) {
        setSelectedSpreadsheetId((prev) => prev || firstSheet.id);
      }
    } catch (err) {
      if (err instanceof GoogleWorkspaceAuthError) {
        clearWorkspaceToken();
        setFiles([]);
      }
      setPanelError(
        err instanceof Error ? err.message : 'Não foi possível listar arquivos do Google Drive.',
      );
    } finally {
      setLoadingFiles(false);
    }
  }, [clearWorkspaceToken, workspaceAccessToken]);

  useEffect(() => {
    if (workspaceAccessToken) {
      void refreshFiles();
    } else {
      setFiles([]);
      setSelectedSpreadsheetId('');
      setConfirmDisconnect(false);
    }
  }, [refreshFiles, workspaceAccessToken]);

  const handleConnect = async () => {
    setPanelError(null);
    setPanelSuccess(null);
    const res = await connectGoogleWorkspace(GOOGLE_WORKSPACE_SCOPES);
    if (res?.accessToken) {
      setPanelSuccess(
        'Conta Google conectada com permissões para Sheets, Drive, Apps Script, API Gemini e Firebase.',
      );
    }
  };

  const handleSelectFirebaseProject = async (projectId: string) => {
    if (!setupState || !onSaveSetup) return;
    const chosen = discoveredFirebaseProjects.find((p) => p.projectId === projectId);
    if (!chosen) return;
    setSavingFirebaseChoice(true);
    setPanelError(null);
    try {
      const next: TenantGoogleSetupRecord = {
        ...setupState,
        firebaseProjectId: chosen.projectId,
        firebaseProjectName: chosen.displayName || chosen.projectId,
        firebaseStatus: 'connected',
        firebaseMessage: `Projeto Firebase selecionado: ${chosen.displayName || chosen.projectId}.`,
        steps: setupState.steps.map((s) =>
          s.key === 'firebase'
            ? {
                ...s,
                status: 'completed',
                message: `Projeto Firebase vinculado: ${chosen.displayName || chosen.projectId} (${chosen.projectId}).`,
                resourceId: chosen.projectId,
                resourceUrl: `https://console.firebase.google.com/project/${encodeURIComponent(chosen.projectId)}/overview`,
                updatedAt: new Date().toISOString(),
              }
            : s,
        ),
        updatedAt: new Date().toISOString(),
      };
      setSetupState(next);
      await onSaveSetup(next);
      setPanelSuccess(`Projeto Firebase "${chosen.displayName || chosen.projectId}" vinculado ao tenant.`);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Não foi possível salvar o projeto Firebase.');
    } finally {
      setSavingFirebaseChoice(false);
    }
  };

  const handleDiscoverFirebaseOnly = async () => {
    if (!workspaceAccessToken) return;
    setPanelError(null);
    try {
      const res = await listTenantFirebaseProjects(workspaceAccessToken);
      setDiscoveredFirebaseProjects(res.projects);
      if (res.projects.length === 0) {
        setPanelSuccess(res.message);
      } else {
        setPanelSuccess(`${res.projects.length} projeto(s) Firebase encontrado(s).`);
      }
    } catch (err) {
      if (err instanceof GoogleWorkspaceAuthError) {
        clearWorkspaceToken();
      }
      setPanelError(err instanceof Error ? err.message : 'Falha ao consultar projetos Firebase.');
    }
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingAction || !workspaceAccessToken) return;
    setExecutingMutation(true);
    setPanelError(null);
    setPanelSuccess(null);
    const action = pendingAction;

    try {
      switch (action.type) {
        case 'run_initial_setup': {
          setPendingAction(null);
          setRunningInitialSetup(true);
          const origin =
            typeof window !== 'undefined' && window.location.origin
              ? window.location.origin
              : 'https://zapsaaspro.app';
          const result = await runOneClickTenantGoogleSetup(
            workspaceAccessToken,
            {
              tenantId,
              companyName,
              agentName,
              agentRole,
              userEmail: user?.email || undefined,
              grantedScopes: grantedWorkspaceScopes,
              leads,
              invoices,
              catalogItems,
              existingFiles: files,
              existingSetup: setupState,
              webhookBaseUrl: origin,
            },
            (progressRecord, fbProjects) => {
              setSetupState(progressRecord);
              if (fbProjects.length > 0) {
                setDiscoveredFirebaseProjects(fbProjects);
              }
            },
          );
          setSetupState(result.record);
          setDiscoveredFirebaseProjects(result.firebaseProjects);
          if (result.record.spreadsheetId) {
            setSelectedSpreadsheetId(result.record.spreadsheetId);
          }
          if (onSaveSetup) {
            await onSaveSetup(result.record);
          }
          const summary = evaluateTenantGoogleSetupProgress(result.record);
          setPanelSuccess(
            `Configuração inicial concluída (${summary.completedCount}/${summary.totalSteps} etapas ativas${
              summary.warningCount > 0 ? `, ${summary.warningCount} com aviso` : ''
            }).`,
          );
          setRunningInitialSetup(false);
          break;
        }
        case 'create_folder': {
          const folder = await createTenantDriveFolder(workspaceAccessToken, companyName);
          setPanelSuccess(`Pasta "${folder.name}" criada no seu Google Drive.`);
          break;
        }
        case 'create_spreadsheet': {
          const sheet = await createTenantSpreadsheet(workspaceAccessToken, {
            companyName,
            parentFolderId: workspaceFolder?.id,
          });
          setSelectedSpreadsheetId(sheet.spreadsheetId);
          setPanelSuccess(
            `Planilha "${sheet.title}" criada no Google Sheets com as abas Leads, Faturas, Catalogo e Config_Agente.`,
          );
          break;
        }
        case 'sync_spreadsheet': {
          const res = await syncTenantDataToSpreadsheet(workspaceAccessToken, {
            spreadsheetId: action.spreadsheetId,
            companyName,
            agentName,
            agentRole,
            leads,
            invoices,
            catalogItems,
          });
          setPanelSuccess(
            `Sincronização concluída em "${action.spreadsheetName}" (${res.updatedRanges} aba(s), ${res.updatedCells} célula(s) atualizadas).`,
          );
          break;
        }
        case 'save_apps_script': {
          const origin =
            typeof window !== 'undefined' && window.location.origin
              ? window.location.origin
              : 'https://zapsaaspro.app';
          const saved = await saveTenantAppsScriptFile(workspaceAccessToken, {
            companyName,
            tenantId,
            agentName,
            webhookBaseUrl: origin,
            existingFileId: existingAppsScriptFile?.id,
            parentFolderId: workspaceFolder?.id,
          });
          setPanelSuccess(
            action.isUpdate
              ? `Script "${saved.name}" atualizado no seu Google Drive.`
              : `Script "${saved.name}" salvo no seu Google Drive.`,
          );
          break;
        }
        case 'delete_file': {
          await deleteTenantDriveFile(workspaceAccessToken, action.fileId);
          if (selectedSpreadsheetId === action.fileId) {
            setSelectedSpreadsheetId('');
          }
          setPanelSuccess(`Arquivo "${action.fileName}" removido do Google Drive.`);
          break;
        }
      }
      setPendingAction(null);
      await refreshFiles();
    } catch (err) {
      if (err instanceof GoogleWorkspaceAuthError) {
        clearWorkspaceToken();
        setFiles([]);
      }
      setPanelError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a operação no Google Workspace.',
      );
      setPendingAction(null);
    } finally {
      setExecutingMutation(false);
      setRunningInitialSetup(false);
    }
  };

  const handleExportDriveCsv = () => {
    if (filteredFiles.length === 0) {
      setPanelError('Nenhum arquivo corresponde aos filtros atuais para exportação.');
      return;
    }
    setPanelError(null);
    downloadCsvFile('google-drive-arquivos.csv', exportDriveFilesToCsv(filteredFiles));
    setPanelSuccess(`Exportados ${filteredFiles.length} arquivo(s) em CSV seguro.`);
  };

  const confirmationCopy = pendingAction
    ? buildWorkspaceConfirmationSummary(pendingAction)
    : null;

  // Signed-out / No Workspace OAuth Token View — NEVER shows fake files or spreadsheets
  if (!hasWorkspaceAuth) {
    return (
      <div
        data-testid="google-workspace-connect-screen"
        className="space-y-5"
      >
        {(panelError || authError) && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200 text-xs font-medium flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{panelError || authError}</span>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Configuração inicial em 1 clique com sua conta Google
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Conecte sua conta Google e autorize o acesso para preparar automaticamente{' '}
                <strong>Google Sheets</strong>, <strong>Google Drive</strong>,{' '}
                <strong>Apps Script</strong>, <strong>API Gemini</strong> e{' '}
                <strong>Firebase</strong> no seu workspace.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-md self-start sm:self-center shrink-0 whitespace-nowrap">
              <ShieldCheck className="w-3.5 h-3.5" />
              OAuth 2.0 Oficial
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {GOOGLE_WORKSPACE_CAPABILITIES.map((cap) => (
              <div
                key={cap.id}
                className="rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {cap.id === 'sheets' && (
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  )}
                  {cap.id === 'drive' && (
                    <Folder className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  )}
                  {cap.id === 'apps_script' && (
                    <Code2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  {cap.id === 'gemini' && (
                    <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                  )}
                  {cap.id === 'firebase' && (
                    <Database className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  )}
                  <span>{cap.title}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {cap.description}
                </p>
              </div>
            ))}
          </div>

          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              O token OAuth fica somente na memória da sessão atual e toda criação, edição ou
              exclusão exige sua confirmação explícita.
            </p>
            <button
              type="button"
              data-testid="google-workspace-signin-btn"
              disabled={signingIn}
              onClick={() => void handleConnect()}
              className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-white dark:bg-slate-100 hover:bg-[#f8f9fa] dark:hover:bg-white text-[#1f1f1f] border border-[#747775] dark:border-slate-300 font-medium text-xs shadow-sm transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {signingIn ? (
                <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
              ) : (
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  className="w-4 h-4 shrink-0"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
              )}
              <span>
                {signingIn
                  ? 'Autorizando no Google...'
                  : 'Conectar Google e configurar tudo'}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="google-workspace-connected-panel" className="space-y-4">
      {panelError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200 text-xs font-medium flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{panelError}</span>
        </div>
      )}

      {panelSuccess && (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-xs font-medium flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{panelSuccess}</span>
        </div>
      )}

      {/* Connected Account Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
            {(user?.displayName || user?.email || 'G')[0].toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {user?.displayName || 'Conta Google conectada'}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate tabular-nums">
              {user?.email || 'Sessão Workspace ativa'} · {grantedWorkspaceScopes.length} escopo(s) autorizado(s)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loadingFiles}
            onClick={() => void refreshFiles()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            data-testid="gw-disconnect-token-btn"
            onClick={() => setConfirmDisconnect(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:text-red-700 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Desconectar token
          </button>
        </div>
      </div>

      {/* Inline confirm before disconnecting session token */}
      {confirmDisconnect && (
        <div
          role="alertdialog"
          aria-modal="false"
          data-testid="gw-disconnect-confirm"
          className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong className="font-semibold">Desconectar token da sessão?</strong> Você precisará autorizar novamente com o Google para listar ou editar arquivos do Drive e Sheets.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDisconnect(false)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md cursor-pointer whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="gw-disconnect-confirm-submit"
              onClick={() => {
                setConfirmDisconnect(false);
                clearWorkspaceToken();
              }}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer whitespace-nowrap"
            >
              Desconectar
            </button>
          </div>
        </div>
      )}

      {/* One-Click Initial Setup Studio (Drive + Sheets + Apps Script + Gemini + Firebase) */}
      <div
        data-testid="gw-oneclick-setup-card"
        className="rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-white dark:bg-slate-900 p-4 space-y-3.5 shadow-sm"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Configuração Inicial 1-Clique (Drive, Sheets, Apps Script, Gemini &amp; Firebase)
            </h4>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
              Prepara toda a estrutura do workspace na sua conta Google em uma única execução, sempre com sua confirmação prévia.
            </p>
          </div>
          <button
            type="button"
            data-testid="gw-run-oneclick-setup-btn"
            disabled={runningInitialSetup || executingMutation}
            onClick={() =>
              setPendingAction({
                type: 'run_initial_setup',
                companyName: companyName.trim() || 'Meu Workspace',
              })
            }
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {runningInitialSetup ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {runningInitialSetup
              ? 'Configurando...'
              : setupProgress.completedCount > 0
                ? 'Reexecutar configuração'
                : 'Configurar tudo agora'}
          </button>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
            <span>
              {setupProgress.completedCount}/{setupProgress.totalSteps} etapa(s) concluída(s)
              {setupProgress.warningCount > 0 ? ` · ${setupProgress.warningCount} com aviso` : ''}
            </span>
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {setupProgress.percent}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${setupProgress.percent}%` }}
            />
          </div>
        </div>

        {/* Step-by-Step Checklist */}
        {setupState && setupState.steps.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {setupState.steps.map((step) => {
              const meta = SETUP_STEP_LABELS[step.key];
              return (
                <div
                  key={step.key}
                  className={`rounded-lg border px-3 py-2 flex items-start justify-between gap-2 text-xs ${
                    step.status === 'completed'
                      ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : step.status === 'warning'
                        ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20'
                        : step.status === 'error'
                          ? 'border-red-200 dark:border-red-800/70 bg-red-50/40 dark:bg-red-950/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {step.status === 'running' ? (
                      <Loader2 className="w-3.5 h-3.5 text-emerald-600 animate-spin shrink-0 mt-0.5" />
                    ) : step.status === 'completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : step.status === 'warning' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    ) : step.status === 'error' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                        {meta.title}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                        {step.message || meta.subtitle}
                      </p>
                    </div>
                  </div>
                  {step.resourceUrl && (
                    <a
                      href={step.resourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                    >
                      {meta.linkLabel}
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Discovered Firebase Project Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
          <div className="flex items-center gap-2 min-w-0 text-slate-600 dark:text-slate-300">
            <Database className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
            {discoveredFirebaseProjects.length > 0 ? (
              <label className="flex items-center gap-2 min-w-0">
                <span className="font-semibold whitespace-nowrap">Projeto Firebase:</span>
                <select
                  aria-label="Selecionar projeto Firebase do tenant"
                  disabled={savingFirebaseChoice}
                  value={setupState?.firebaseProjectId || discoveredFirebaseProjects[0].projectId}
                  onChange={(e) => void handleSelectFirebaseProject(e.target.value)}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-[11px] font-medium"
                >
                  {discoveredFirebaseProjects.map((p) => (
                    <option key={p.projectId} value={p.projectId}>
                      {p.displayName || p.projectId} ({p.projectId})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span className="truncate">
                Firebase: {setupState?.firebaseProjectId ? `${setupState.firebaseProjectName || setupState.firebaseProjectId}` : 'Banco padrão da plataforma ativo'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleDiscoverFirebaseOnly()}
            className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            Detectar meus projetos Firebase
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" data-testid="gw-summary-strip">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total no Drive</p>
          <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
            {filesSummary.total}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Pastas</p>
          <p className="text-base font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400 mt-0.5">
            {filesSummary.folders}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Planilhas Sheets</p>
          <p className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
            {filesSummary.spreadsheets}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Apps Script</p>
          <p className="text-base font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
            {filesSummary.scripts}
          </p>
        </div>
      </div>

      {/* Primary Workspace Actions (Every mutation opens explicit confirmation dialog first) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          data-testid="gw-action-create-folder"
          onClick={() =>
            setPendingAction({
              type: 'create_folder',
              folderName: `ZapSaaSPro — ${companyName.trim() || 'Meu Workspace'}`,
            })
          }
          className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 text-left transition cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <FolderPlus className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Criar pasta no Google Drive
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Organiza planilhas e automações da empresa em uma pasta dedicada.
            </p>
          </div>
        </button>

        <button
          type="button"
          data-testid="gw-action-create-spreadsheet"
          onClick={() =>
            setPendingAction({
              type: 'create_spreadsheet',
              title: `ZapSaaSPro — ${companyName.trim() || 'Meu Workspace'}`,
              folderName: workspaceFolder?.name,
            })
          }
          className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 text-left transition cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Table2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Criar planilha no Google Sheets
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Cria abas reais Leads, Faturas, Catalogo e Config_Agente prontas para edição.
            </p>
          </div>
        </button>

        <button
          type="button"
          data-testid="gw-action-sync-spreadsheet"
          disabled={!selectedSpreadsheet}
          onClick={() => {
            if (!selectedSpreadsheet) return;
            setPendingAction({
              type: 'sync_spreadsheet',
              spreadsheetId: selectedSpreadsheet.id,
              spreadsheetName: selectedSpreadsheet.name,
              leadsCount: leads.length,
              invoicesCount: invoices.length,
              catalogCount: catalogItems.length,
            });
          }}
          className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
            <UploadCloud className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Sincronizar dados reais no Sheets
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {selectedSpreadsheet
                ? `Enviar ${leads.length} lead(s), ${invoices.length} fatura(s) e ${catalogItems.length} item(ns) para "${selectedSpreadsheet.name}".`
                : 'Crie ou selecione uma planilha abaixo para habilitar a sincronização.'}
            </p>
          </div>
        </button>

        <button
          type="button"
          data-testid="gw-action-save-apps-script"
          onClick={() =>
            setPendingAction({
              type: 'save_apps_script',
              fileName: 'ZapSaaSPro-Automacao.gs',
              isUpdate: Boolean(existingAppsScriptFile),
            })
          }
          className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 text-left transition cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Code2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {existingAppsScriptFile
                ? 'Atualizar Google Apps Script (.gs)'
                : 'Criar Google Apps Script (.gs)'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Salva o script de automação do agente diretamente no seu Google Drive.
            </p>
          </div>
        </button>
      </div>

      {/* Live Drive Files List */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 tabular-nums">
            Arquivos no seu Google Drive ({filteredFiles.length}/{files.length})
          </h4>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
              Escopo drive.file + spreadsheets + drive.scripts
            </span>
            <button
              type="button"
              data-testid="gw-export-csv-btn"
              disabled={filteredFiles.length === 0}
              onClick={handleExportDriveCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Download className="w-3 h-3" />
              Exportar CSV
            </button>
          </div>
        </div>

        {/* Search & Quick Filter Tabs */}
        {files.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="gw-file-search-input"
                value={fileSearch}
                onChange={(e) => setFileSearch(e.target.value)}
                placeholder="Buscar arquivo pelo nome..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FILE_TYPE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`gw-filter-${f.id}`}
                  onClick={() => setFileTypeFilter(f.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer whitespace-nowrap shrink-0 ${
                    fileTypeFilter === f.id
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {loadingFiles ? (
          <div className="p-6 text-center border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700 dark:text-emerald-400" />
            Carregando arquivos reais do Google Drive...
          </div>
        ) : files.length === 0 ? (
          <div className="p-6 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/50 dark:bg-slate-950/40 text-xs text-slate-500 dark:text-slate-400">
            Nenhum arquivo criado pelo aplicativo no seu Google Drive ainda. Use os botões acima para criar sua pasta, planilha ou Apps Script.
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="p-6 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/50 dark:bg-slate-950/40 text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <p>Nenhum arquivo encontrado para os filtros aplicados.</p>
            <button
              type="button"
              onClick={() => {
                setFileSearch('');
                setFileTypeFilter('todos');
              }}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
            {filteredFiles.map((file) => {
              const isSheet = file.mimeType === 'application/vnd.google-apps.spreadsheet';
              const isSelectedSheet = isSheet && selectedSpreadsheet?.id === file.id;
              return (
                <div
                  key={file.id}
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs ${
                    isSelectedSheet ? 'bg-emerald-50/50 dark:bg-emerald-950/25' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {file.mimeType === 'application/vnd.google-apps.folder' ? (
                      <Folder className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    ) : isSheet ? (
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <Code2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {file.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatMimeLabel(file.mimeType, file.name)} · Atualizado em{' '}
                        {formatModifiedDate(file.modifiedTime)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isSheet && (
                      <button
                        type="button"
                        onClick={() => setSelectedSpreadsheetId(file.id)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          isSelectedSheet
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {isSelectedSheet ? 'Ativa p/ sync' : 'Selecionar'}
                      </button>
                    )}
                    {file.webViewLink && (
                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                      >
                        Abrir
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label={`Excluir ${file.name}`}
                      onClick={() =>
                        setPendingAction({
                          type: 'delete_file',
                          fileId: file.id,
                          fileName: file.name,
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MANDATORY Explicit Confirmation Modal Dialog for every Google Drive / Sheets / Apps Script write or delete */}
      {pendingAction && confirmationCopy && (
        <div
          role={confirmationCopy.danger ? 'alertdialog' : 'dialog'}
          aria-modal="true"
          data-testid="google-workspace-confirm-modal"
          className="fixed inset-0 z-[70] bg-slate-950/65 flex items-center justify-center p-4 app-backdrop-enter"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4 app-modal-enter">
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  confirmationCopy.danger
                    ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-400'
                    : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {confirmationCopy.danger ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <ShieldCheck className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {confirmationCopy.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {confirmationCopy.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                data-testid="google-workspace-confirm-cancel"
                disabled={executingMutation}
                onClick={() => setPendingAction(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="google-workspace-confirm-submit"
                disabled={executingMutation}
                onClick={() => void handleConfirmPendingAction()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                  confirmationCopy.danger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {executingMutation && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {executingMutation ? 'Executando...' : confirmationCopy.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
