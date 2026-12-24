import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FolderPlus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ADDON_CODE_LANGUAGES,
  ADDON_CODE_TEMPLATES,
  MAX_ADDON_SOURCE_FILES,
  MAX_ADDON_TOTAL_BYTES,
  buildSandboxedWidgetPreviewHtml,
  detectLanguageFromPath,
  sanitizeAddonFilePath,
  scanAddonSourceSecurity,
  type AddonCodeLanguage,
  type AddonSourceFile,
} from '../../shared/addonCodeStudio';
import { safeCopyToClipboard } from '../utils/clipboard';

function getLanguageMeta(language: AddonCodeLanguage) {
  return ADDON_CODE_LANGUAGES.find((l) => l.id === language) || ADDON_CODE_LANGUAGES[0];
}

function getTotalBytes(files: readonly AddonSourceFile[]): number {
  const enc = new TextEncoder();
  return files.reduce((acc, f) => acc + enc.encode(f.content).length, 0);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

interface AddonCodeStudioEditorProps {
  addonSlug: string;
  files: AddonSourceFile[];
  onChange: (nextFiles: AddonSourceFile[]) => void;
}

export function AddonCodeStudioEditor({
  addonSlug,
  files,
  onChange,
}: AddonCodeStudioEditorProps) {
  const [selectedId, setSelectedId] = useState<string>(() => files[0]?.id || '');
  const [newPath, setNewPath] = useState('');
  const [newFileError, setNewFileError] = useState<string | null>(null);
  const [rightPanel, setRightPanel] = useState<'none' | 'preview' | 'security'>('security');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const lineGutterRef = useRef<HTMLDivElement>(null);

  const activeFile = useMemo(
    () => files.find((f) => f.id === selectedId) || files[0] || null,
    [files, selectedId],
  );

  const scan = useMemo(() => scanAddonSourceSecurity(files), [files]);
  const totalBytes = useMemo(() => getTotalBytes(files), [files]);
  const previewHtml = useMemo(
    () => (rightPanel === 'preview' ? buildSandboxedWidgetPreviewHtml(files) : ''),
    [files, rightPanel],
  );

  const lineCount = useMemo(() => {
    if (!activeFile) return 1;
    return Math.max(1, activeFile.content.split(/\r?\n/).length);
  }, [activeFile]);

  const handleAddBlankFile = () => {
    setNewFileError(null);
    if (files.length >= MAX_ADDON_SOURCE_FILES) {
      setNewFileError(`Limite máximo de ${MAX_ADDON_SOURCE_FILES} arquivos atingido.`);
      return;
    }
    const clean = sanitizeAddonFilePath(newPath);
    if (!clean) {
      setNewFileError('Nome inválido. Ex.: src/service.ts, java/App.java ou ui/styles.css');
      return;
    }
    if (files.some((f) => f.path.toLowerCase() === clean.toLowerCase())) {
      setNewFileError(`Já existe um arquivo "${clean}".`);
      return;
    }
    const nowIso = new Date().toISOString();
    const id = `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nextFile: AddonSourceFile = {
      id,
      path: clean,
      language: detectLanguageFromPath(clean),
      content: '',
      updatedAt: nowIso,
    };
    onChange([...files, nextFile]);
    setSelectedId(id);
    setNewPath('');
  };

  const handleAddTemplate = (templateId: string) => {
    const tpl = ADDON_CODE_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setNewFileError(null);

    const existing = files.find((f) => f.path.toLowerCase() === tpl.path.toLowerCase());
    if (existing) {
      setSelectedId(existing.id);
      return;
    }
    if (files.length >= MAX_ADDON_SOURCE_FILES) {
      setNewFileError(`Limite máximo de ${MAX_ADDON_SOURCE_FILES} arquivos atingido.`);
      return;
    }
    const nowIso = new Date().toISOString();
    const id = `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nextFile: AddonSourceFile = {
      id,
      path: tpl.path,
      language: tpl.language,
      content: tpl.content,
      updatedAt: nowIso,
    };
    onChange([...files, nextFile]);
    setSelectedId(id);
    if (tpl.language === 'css' || tpl.language === 'html') {
      setRightPanel('preview');
    }
  };

  const handleUpdateContent = (content: string) => {
    if (!activeFile) return;
    const nowIso = new Date().toISOString();
    onChange(
      files.map((f) => (f.id === activeFile.id ? { ...f, content, updatedAt: nowIso } : f)),
    );
  };

  const handleUpdateLanguage = (language: AddonCodeLanguage) => {
    if (!activeFile) return;
    const nowIso = new Date().toISOString();
    onChange(
      files.map((f) => (f.id === activeFile.id ? { ...f, language, updatedAt: nowIso } : f)),
    );
  };

  const handleDeleteFile = (id: string) => {
    const next = files.filter((f) => f.id !== id);
    onChange(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id || '');
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const value = target.value;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      handleUpdateContent(next);
      window.requestAnimationFrame(() => {
        target.selectionStart = start + 2;
        target.selectionEnd = start + 2;
      });
    }
  };

  const handleCopyActive = async () => {
    if (!activeFile) return;
    await safeCopyToClipboard(activeFile.content);
    setCopiedId(activeFile.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleExportBundle = () => {
    const payload = {
      addonSlug: addonSlug || 'meu-addon',
      exportedAt: new Date().toISOString(),
      files,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${addonSlug || 'addon'}-source-bundle.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3" data-testid="addon-code-studio">
      {/* Starter Templates Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 mr-1">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Templates prontos:
          </span>
          {ADDON_CODE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleAddTemplate(tpl.id)}
              data-testid={`studio-template-${tpl.id}`}
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
              title={tpl.description}
            >
              + {tpl.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>
            {files.length}/{MAX_ADDON_SOURCE_FILES} arq · {formatBytes(totalBytes)}/{formatBytes(MAX_ADDON_TOTAL_BYTES)}
          </span>
          {files.length > 0 && (
            <button
              type="button"
              onClick={handleExportBundle}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-sans font-semibold cursor-pointer"
            >
              <Download className="w-3 h-3" />
              Exportar
            </button>
          )}
        </div>
      </div>

      {/* Main Dark IDE Surface */}
      <div className="rounded-xl border border-slate-700/80 bg-[#0d1117] text-slate-100 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[380px]">
        {/* File Explorer */}
        <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0a0e14] flex flex-col">
          <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Arquivos do Add-on
            </span>
            <FileCode2 className="w-3.5 h-3.5 text-slate-500" />
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-[240px] lg:max-h-[320px]">
            {files.length === 0 ? (
              <p className="text-[11px] text-slate-500 px-2 py-4 leading-relaxed">
                Nenhum arquivo ainda. Clique em um template acima ou adicione um arquivo <code className="text-slate-300">.ts</code>, <code className="text-slate-300">.java</code>, <code className="text-slate-300">.css</code>, <code className="text-slate-300">.sql</code> ou <code className="text-slate-300">.py</code> abaixo.
              </p>
            ) : (
              files.map((file) => {
                const meta = getLanguageMeta(file.language);
                const isSelected = activeFile?.id === file.id;
                const fileAlerts = scan.findings.filter((f) => f.filePath === file.path).length;
                return (
                  <div
                    key={file.id}
                    className={`group flex items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                      isSelected
                        ? 'bg-emerald-950/60 text-white border border-emerald-700/60'
                        : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(file.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className={`px-1 py-0.5 rounded border text-[9px] font-bold font-mono shrink-0 ${meta.accentClass}`}
                      >
                        {meta.shortTag}
                      </span>
                      <span className="truncate font-mono text-[11px]">{file.path}</span>
                    </button>
                    {fileAlerts > 0 && (
                      <span
                        className="text-[10px] font-bold text-amber-400 shrink-0"
                        title={`${fileAlerts} alerta(s) de revisão`}
                      >
                        {fileAlerts}!
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteFile(file.id)}
                      className="opacity-60 hover:opacity-100 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                      aria-label={`Remover ${file.path}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="p-2.5 border-t border-slate-800 space-y-1.5">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddBlankFile();
                  }
                }}
                placeholder="ex.: java/Pix.java"
                data-testid="studio-new-file-input"
                className="min-w-0 flex-1 px-2 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={handleAddBlankFile}
                data-testid="studio-add-file-btn"
                className="px-2 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shrink-0"
                aria-label="Criar arquivo"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            </div>
            {newFileError && <p className="text-[10px] text-rose-400 leading-tight">{newFileError}</p>}
          </div>
        </div>

        {/* Code Editor Area */}
        <div
          className={`${
            rightPanel === 'none' ? 'lg:col-span-9' : 'lg:col-span-6'
          } flex flex-col min-w-0`}
        >
          {/* Editor Toolbar */}
          <div className="px-3 py-2 border-b border-slate-800 bg-[#111822] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Code2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-xs font-mono text-slate-200 truncate">
                {activeFile ? activeFile.path : 'Selecione ou crie um arquivo'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {activeFile && (
                <>
                  <select
                    aria-label="Linguagem do arquivo"
                    value={activeFile.language}
                    onChange={(e) => handleUpdateLanguage(e.target.value as AddonCodeLanguage)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200 font-semibold"
                  >
                    {ADDON_CODE_LANGUAGES.map((lang) => (
                      <option key={lang.id} value={lang.id}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleCopyActive()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
                  >
                    {copiedId === activeFile.id ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === activeFile.id ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setRightPanel((p) => (p === 'preview' ? 'none' : 'preview'))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  rightPanel === 'preview'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Prévia UI</span>
              </button>
              <button
                type="button"
                onClick={() => setRightPanel((p) => (p === 'security' ? 'none' : 'security'))}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  rightPanel === 'security'
                    ? scan.highCount > 0
                      ? 'bg-rose-600 text-white'
                      : scan.warningCount > 0
                        ? 'bg-amber-600 text-white'
                        : 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {scan.highCount > 0 ? (
                  <ShieldAlert className="w-3 h-3" />
                ) : (
                  <ShieldCheck className="w-3 h-3" />
                )}
                <span>Auditoria ({scan.findings.length})</span>
              </button>
            </div>
          </div>

          {/* Code Textarea with Line Gutter */}
          {activeFile ? (
            <div className="flex-1 flex min-h-[300px] max-h-[360px] overflow-hidden relative bg-[#0d1117]">
              <div
                ref={lineGutterRef}
                aria-hidden="true"
                className="w-11 py-3 px-2 bg-[#090d13] border-r border-slate-800/80 text-right font-mono text-[11px] leading-[1.6] text-slate-600 select-none overflow-hidden shrink-0"
              >
                {Array.from({ length: lineCount }, (_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>
              <textarea
                value={activeFile.content}
                onChange={(e) => handleUpdateContent(e.target.value)}
                onKeyDown={handleEditorKeyDown}
                onScroll={(e) => {
                  if (lineGutterRef.current) {
                    lineGutterRef.current.scrollTop = e.currentTarget.scrollTop;
                  }
                }}
                spellCheck={false}
                data-testid="studio-code-textarea"
                placeholder="// Cole ou escreva seu código TypeScript, Java, CSS, HTML, JSON, SQL ou Python aqui..."
                className="flex-1 w-full p-3 bg-transparent text-emerald-100 font-mono text-[12px] leading-[1.6] resize-none focus:outline-none overflow-auto whitespace-pre"
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 gap-2">
              <Code2 className="w-9 h-9 text-slate-600" />
              <p className="text-sm font-semibold text-slate-200">
                Cole código Java, TypeScript, CSS, SQL ou Python
              </p>
              <p className="text-xs text-slate-500 max-w-sm">
                Use os templates prontos acima para começar rápido ou digite o caminho do arquivo no explorador à esquerda.
              </p>
            </div>
          )}
        </div>

        {/* Side Panel: Sandboxed UI Preview or Static Security Scanner */}
        {rightPanel !== 'none' && (
          <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#0a0e14] flex flex-col">
            <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {rightPanel === 'preview' ? 'Prévia Isolada (CSS/HTML)' : 'Scanner de Segurança'}
              </span>
            </div>

            {rightPanel === 'preview' ? (
              <div className="flex-1 flex flex-col p-2.5 gap-2">
                <iframe
                  title="Prévia isolada do widget do add-on"
                  sandbox=""
                  srcDoc={previewHtml}
                  className="w-full flex-1 min-h-[260px] rounded-lg border border-slate-700 bg-white"
                />
                <p className="text-[10px] text-slate-500 leading-tight">
                  Sandbox restrito sem scripts nem acesso ao painel — apenas HTML e CSS são renderizados com segurança.
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[320px]">
                {scan.findings.length === 0 ? (
                  <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/30 p-3 text-xs text-emerald-300 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Nenhum alerta detectado</span>
                    </div>
                    <p className="text-[11px] text-emerald-200/80 leading-relaxed">
                      O código está pronto para auditoria manual do Super Admin antes de ir para a loja.
                    </p>
                  </div>
                ) : (
                  scan.findings.map((finding, i) => (
                    <div
                      key={`${finding.filePath}-${finding.line}-${finding.rule}-${i}`}
                      className={`rounded-lg border p-2.5 text-[11px] space-y-1 ${
                        finding.severity === 'high'
                          ? 'border-rose-800/80 bg-rose-950/40 text-rose-200'
                          : finding.severity === 'warning'
                            ? 'border-amber-800/70 bg-amber-950/35 text-amber-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-mono font-bold text-[10px]">
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          {finding.severity === 'high' ? 'CRÍTICO' : finding.severity === 'warning' ? 'ATENÇÃO' : 'INFO'}
                        </span>
                        <span className="truncate">
                          {finding.filePath}:{finding.line}
                        </span>
                      </div>
                      <p className="leading-snug">{finding.message}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Honest Runtime Note */}
      <div className="flex items-start gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <span>
          <strong>Execução isolada:</strong> o código Java, TypeScript, CSS, SQL e Python salvo aqui é auditado pelo Super Admin antes da publicação e nunca executa diretamente no servidor principal — o atendimento aos tenants acontece pelo endpoint HTTPS declarado do add-on.
        </span>
      </div>
    </div>
  );
}

/**
 * Read-only code & static security inspector used in the Super Admin moderation queue.
 */
export function AddonCodeInspector({ files }: { files: readonly AddonSourceFile[] }) {
  const [selectedId, setSelectedId] = useState<string>(() => files[0]?.id || '');
  const scan = useMemo(() => scanAddonSourceSecurity(files), [files]);
  const active = files.find((f) => f.id === selectedId) || files[0];

  if (!files || files.length === 0) {
    return (
      <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
        Nenhum arquivo de código anexado — apenas endpoint HTTPS configurado.
      </p>
    );
  }

  return (
    <div className="rounded-xl border border-slate-700 bg-[#0d1117] text-slate-100 overflow-hidden space-y-0">
      <div className="px-3 py-2 border-b border-slate-800 bg-[#111822] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {files.map((file) => {
            const meta = getLanguageMeta(file.language);
            const isActive = active?.id === file.id;
            return (
              <button
                key={file.id}
                type="button"
                onClick={() => setSelectedId(file.id)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                  isActive
                    ? 'bg-emerald-900/70 text-white border border-emerald-600/70'
                    : 'bg-slate-800/80 text-slate-300 border border-slate-700 hover:bg-slate-700'
                }`}
              >
                <span className={`px-1 rounded text-[9px] font-bold border ${meta.accentClass}`}>
                  {meta.shortTag}
                </span>
                <span>{file.path}</span>
              </button>
            );
          })}
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
            scan.highCount > 0
              ? 'bg-rose-900/80 text-rose-200'
              : scan.warningCount > 0
                ? 'bg-amber-900/80 text-amber-200'
                : 'bg-emerald-900/80 text-emerald-200'
          }`}
        >
          {scan.highCount > 0 ? <ShieldAlert className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
          {scan.highCount > 0
            ? `${scan.highCount} alerta(s) crítico(s)`
            : scan.warningCount > 0
              ? `${scan.warningCount} atenção`
              : 'Código sem alertas críticos'}
        </span>
      </div>

      {active && (
        <pre className="p-3 text-[11px] font-mono text-emerald-100 leading-[1.55] overflow-auto max-h-[220px] whitespace-pre">
          {active.content || '(arquivo vazio)'}
        </pre>
      )}

      {scan.findings.length > 0 && (
        <div className="px-3 py-2 border-t border-slate-800 bg-[#090d13] space-y-1">
          {scan.findings.slice(0, 5).map((f, i) => (
            <p key={i} className="text-[10px] font-mono text-amber-300">
              [{f.severity.toUpperCase()}] {f.filePath}:{f.line} — {f.message}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
