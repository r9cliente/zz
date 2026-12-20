import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Code2,
  ExternalLink,
  FileSpreadsheet,
  Folder,
  FolderPlus,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Table2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { CatalogProduct } from '../../shared/catalog';
import type { Invoice, Lead } from '../../shared/consortium';
import {
  buildWorkspaceConfirmationSummary,
  GOOGLE_WORKSPACE_CAPABILITIES,
  GOOGLE_WORKSPACE_SCOPES,
  type DriveFileSummary,
  type WorkspaceMutationAction,
} from '../../shared/googleWorkspace';
import {
  createTenantDriveFolder,
  createTenantSpreadsheet,
  deleteTenantDriveFile,
  GoogleWorkspaceAuthError,
  listTenantDriveFiles,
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
}

function formatMimeLabel(mimeType: string): string {
  if (mimeType === 'application/vnd.google-apps.folder') return 'Pasta Drive';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheets';
  if (mimeType === 'application/vnd.google-apps.script') return 'Apps Script';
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
  const [executingMutation, setExecutingMutation] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelSuccess, setPanelSuccess] = useState<string | null>(null);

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
    }
  }, [refreshFiles, workspaceAccessToken]);

  const handleConnect = async () => {
    setPanelError(null);
    setPanelSuccess(null);
    const res = await connectGoogleWorkspace(GOOGLE_WORKSPACE_SCOPES);
    if (res?.accessToken) {
      setPanelSuccess(
        'Conta Google conectada com autorização para Google Sheets, Drive e Apps Script.',
      );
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
    }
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
            className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-800 text-xs font-medium flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{panelError || authError}</span>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Conecte sua conta Google Workspace
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Autorize o acesso direto ao seu <strong>Google Sheets</strong>,{' '}
                <strong>Google Drive</strong> e <strong>Google Apps Script</strong> para criar
                planilhas reais do seu negócio, organizar pastas e salvar scripts de automação.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md self-start sm:self-center shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              OAuth 2.0 Oficial
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {GOOGLE_WORKSPACE_CAPABILITIES.map((cap) => (
              <div
                key={cap.id}
                className="rounded-lg bg-white border border-slate-200 p-3.5 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  {cap.id === 'sheets' && (
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  {cap.id === 'drive' && (
                    <Folder className="w-4 h-4 text-blue-600 shrink-0" />
                  )}
                  {cap.id === 'apps_script' && (
                    <Code2 className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <span>{cap.title}</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">{cap.description}</p>
              </div>
            ))}
          </div>

          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500">
              O token OAuth fica somente na memória da sessão atual e toda criação, edição ou
              exclusão exige sua confirmação explícita.
            </p>
            <button
              type="button"
              data-testid="google-workspace-signin-btn"
              disabled={signingIn}
              onClick={() => void handleConnect()}
              className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-white hover:bg-[#f8f9fa] text-[#1f1f1f] border border-[#747775] font-medium text-xs shadow-sm transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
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
                {signingIn ? 'Autorizando no Google...' : 'Entrar com o Google (Sheets, Drive & Apps Script)'}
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
          className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-800 text-xs font-medium flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{panelError}</span>
        </div>
      )}

      {panelSuccess && (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{panelSuccess}</span>
        </div>
      )}

      {/* Connected Account Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
            {(user?.displayName || user?.email || 'G')[0].toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {user?.displayName || 'Conta Google conectada'}
            </p>
            <p className="text-[11px] text-slate-600 truncate">
              {user?.email || 'Sessão Workspace ativa'} · {grantedWorkspaceScopes.length} escopo(s) autorizado(s)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loadingFiles}
            onClick={() => void refreshFiles()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={clearWorkspaceToken}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:text-red-700 hover:border-red-200 rounded-lg cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Desconectar token
          </button>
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
          className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/30 text-left transition cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <FolderPlus className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">Criar pasta no Google Drive</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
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
          className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/30 text-left transition cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Table2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">Criar planilha no Google Sheets</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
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
          className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/30 text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <UploadCloud className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">Sincronizar dados reais no Sheets</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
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
          className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/30 text-left transition cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Code2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">
              {existingAppsScriptFile
                ? 'Atualizar Google Apps Script (.gs)'
                : 'Criar Google Apps Script (.gs)'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Salva o script de automação do agente diretamente no seu Google Drive.
            </p>
          </div>
        </button>
      </div>

      {/* Live Drive Files List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Arquivos no seu Google Drive ({files.length})
          </h4>
          <span className="text-[11px] text-slate-500">Escopo drive.file + spreadsheets + drive.scripts</span>
        </div>

        {loadingFiles ? (
          <div className="p-6 text-center border border-slate-200 rounded-xl text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
            Carregando arquivos reais do Google Drive...
          </div>
        ) : files.length === 0 ? (
          <div className="p-6 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            Nenhum arquivo criado pelo aplicativo no seu Google Drive ainda. Use os botões acima para criar sua pasta, planilha ou Apps Script.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
            {files.map((file) => {
              const isSheet = file.mimeType === 'application/vnd.google-apps.spreadsheet';
              const isSelectedSheet = isSheet && selectedSpreadsheet?.id === file.id;
              return (
                <div
                  key={file.id}
                  className={`px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs ${
                    isSelectedSheet ? 'bg-emerald-50/50' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {file.mimeType === 'application/vnd.google-apps.folder' ? (
                      <Folder className="w-4 h-4 text-blue-600 shrink-0" />
                    ) : isSheet ? (
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Code2 className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{file.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatMimeLabel(file.mimeType)} · Atualizado em {formatModifiedDate(file.modifiedTime)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isSheet && (
                      <button
                        type="button"
                        onClick={() => setSelectedSpreadsheetId(file.id)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          isSelectedSheet
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200"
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
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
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
          role="dialog"
          aria-modal="true"
          data-testid="google-workspace-confirm-modal"
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 app-backdrop-enter"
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
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{confirmationCopy.title}</h3>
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
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="google-workspace-confirm-submit"
                disabled={executingMutation}
                onClick={() => void handleConfirmPendingAction()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-60 ${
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
