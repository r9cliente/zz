import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Code2,
  Copy,
  KeyRound,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react';
import {
  INTEGRATION_DOC_CATEGORIES,
  buildIntegrationCodeSnippet,
  filterIntegrationDocs,
  formatJsonPretty,
  getIntegrationDocEntries,
  parseAndValidateJsonPayload,
  type IntegrationDocCategory,
  type IntegrationDocMethod,
  type IntegrationSnippetLanguage,
} from '../../shared/integrationsDocs';
import type { ExternalStockLookupResult } from '../../shared/externalStockApi';
import type { Lead } from '../../shared/consortium';
import { safeCopyToClipboard } from '../utils/clipboard';

interface LiveTestResult {
  status: number;
  ok: boolean;
  latencyMs: number;
  executedAt: string;
  bodyText: string;
}

export interface IntegrationsInteractiveDocsProps {
  origin: string;
  companyName?: string;
  leads?: Lead[];
  mcpEnabled: boolean;
  mcpTokenMasked?: string;
  revealedMcpToken?: string | null;
  initialCategory?: 'all' | IntegrationDocCategory;
  initialDocId?: string | null;
  onRotateMcpToken?: () => Promise<{ token: string }>;
  onOpenMcpModal?: () => void;
  onLookupExternalStock?: (payload: {
    query: string;
    quantity?: number;
    mode?: 'auto' | 'live' | 'storefront_axios' | 'catalog_fallback';
    storefrontUrl?: string;
  }) => Promise<ExternalStockLookupResult>;
}

const METHOD_TEXT_CLASS: Record<IntegrationDocMethod, string> = {
  POST: 'text-emerald-700 dark:text-emerald-400',
  PATCH: 'text-amber-700 dark:text-amber-400',
  PUT: 'text-sky-700 dark:text-sky-400',
  WEBHOOK: 'text-violet-700 dark:text-violet-400',
};

export function IntegrationsInteractiveDocs({
  origin,
  companyName,
  leads = [],
  mcpEnabled,
  mcpTokenMasked,
  revealedMcpToken,
  initialCategory = 'all',
  initialDocId = null,
  onRotateMcpToken,
  onOpenMcpModal,
  onLookupExternalStock,
}: IntegrationsInteractiveDocsProps) {
  const firstLead = leads[0];

  const entries = useMemo(
    () =>
      getIntegrationDocEntries({
        origin,
        companyName,
        sampleLeadId: firstLead?.id,
        sampleLeadName: firstLead?.name,
        sampleLeadPhone: firstLead?.phone,
        mcpToken: revealedMcpToken ?? undefined,
      }),
    [origin, companyName, firstLead?.id, firstLead?.name, firstLead?.phone, revealedMcpToken],
  );

  const [category, setCategory] = useState<'all' | IntegrationDocCategory>(initialCategory);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(initialDocId || entries[0]?.id || '');
  const [payloadDraft, setPayloadDraft] = useState<string>(() =>
    entries[0] ? formatJsonPretty(entries[0].requestPayload) : '{}',
  );
  const [snippetLang, setSnippetLang] = useState<IntegrationSnippetLanguage>('curl');
  const [selectedResponseIdx, setSelectedResponseIdx] = useState(0);
  const [mcpTokenInput, setMcpTokenInput] = useState<string>(revealedMcpToken ?? '');
  const [rotatingToken, setRotatingToken] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LiveTestResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  useEffect(() => {
    if (revealedMcpToken) {
      setMcpTokenInput(revealedMcpToken);
    }
  }, [revealedMcpToken]);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    if (initialDocId && entries.some((item) => item.id === initialDocId)) {
      setSelectedId(initialDocId);
    }
  }, [initialDocId, entries]);

  const filteredEntries = useMemo(
    () => filterIntegrationDocs(entries, category, searchQuery),
    [entries, category, searchQuery],
  );

  const activeEntry = useMemo(() => {
    const foundInFiltered = filteredEntries.find((item) => item.id === selectedId);
    if (foundInFiltered) return foundInFiltered;
    return filteredEntries[0] ?? entries[0];
  }, [filteredEntries, entries, selectedId]);

  useEffect(() => {
    if (!activeEntry) return;
    setPayloadDraft(formatJsonPretty(activeEntry.requestPayload));
    setSelectedResponseIdx(0);
    setTestResult(null);
    setTestError(null);
  }, [activeEntry?.id]);

  const payloadValidation = useMemo(
    () => parseAndValidateJsonPayload(payloadDraft),
    [payloadDraft],
  );

  const fullEndpointUrl = useMemo(() => {
    if (!activeEntry) return '';
    return activeEntry.path.startsWith('http')
      ? activeEntry.path
      : `${origin.replace(/\/+$/, '')}${activeEntry.path}`;
  }, [activeEntry, origin]);

  const effectiveTokenForSnippet = useMemo(() => {
    if (mcpTokenInput.trim()) return mcpTokenInput.trim();
    if (activeEntry?.authType === 'mcp_bearer') {
      return mcpTokenMasked || 'SEU_TOKEN_MCP_AQUI';
    }
    return 'SEU_TOKEN_SESSAO';
  }, [mcpTokenInput, activeEntry?.authType, mcpTokenMasked]);

  const generatedSnippet = useMemo(() => {
    if (!activeEntry) return '';
    return buildIntegrationCodeSnippet(activeEntry, snippetLang, {
      origin,
      payloadJson: payloadValidation.valid ? payloadValidation.formatted : payloadDraft,
      token: effectiveTokenForSnippet,
    });
  }, [activeEntry, snippetLang, origin, payloadValidation, payloadDraft, effectiveTokenForSnippet]);

  const activeResponseExample =
    activeEntry?.responseExamples[selectedResponseIdx] ?? activeEntry?.responseExamples[0];

  const handleCopy = (key: string, text: string) => {
    void (async () => {
      const ok = await safeCopyToClipboard(text);
      if (!ok) {
        setTestError('Não foi possível copiar automaticamente. Selecione o texto e use Ctrl+C.');
        return;
      }
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    })();
  };

  const handleFormatJson = () => {
    const res = parseAndValidateJsonPayload(payloadDraft);
    if (res.valid) {
      setPayloadDraft(res.formatted);
      setTestError(null);
    } else {
      setTestError(res.error);
    }
  };

  const handleResetPayload = () => {
    if (!activeEntry) return;
    setPayloadDraft(formatJsonPretty(activeEntry.requestPayload));
    setTestError(null);
    setTestResult(null);
  };

  const handleGenerateInlineToken = async () => {
    if (!onRotateMcpToken) return;
    setRotatingToken(true);
    setTestError(null);
    try {
      const res = await onRotateMcpToken();
      setMcpTokenInput(res.token);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Não foi possível gerar o token MCP.');
    } finally {
      setRotatingToken(false);
    }
  };

  const handleRunLiveTest = async () => {
    if (!activeEntry) return;
    setTestError(null);
    setTestResult(null);

    const parsed = parseAndValidateJsonPayload(payloadDraft);
    if (!parsed.valid) {
      setTestError(parsed.error);
      return;
    }

    setTesting(true);
    const startedAt = performance.now();

    try {
      if (activeEntry.category === 'mcp') {
        const tokenToSend = mcpTokenInput.trim();
        const res = await fetch('/api/mcp/rpc', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(tokenToSend ? { Authorization: `Bearer ${tokenToSend}` } : {}),
          },
          body: parsed.formatted,
        });
        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        const rawText = await res.text();
        let formattedBody = rawText;
        try {
          formattedBody = formatJsonPretty(JSON.parse(rawText));
        } catch {
          // keep raw response text
        }
        setTestResult({
          status: res.status,
          ok: res.ok,
          latencyMs,
          executedAt: new Date().toLocaleTimeString('pt-BR'),
          bodyText: formattedBody,
        });
        return;
      }

      if (activeEntry.id === 'stock-lookup' && onLookupExternalStock) {
        const query = String(parsed.parsed.query ?? '').trim();
        const quantity =
          typeof parsed.parsed.quantity === 'number' ? parsed.parsed.quantity : undefined;
        const rawMode = parsed.parsed.mode;
        const mode =
          rawMode === 'auto' ||
          rawMode === 'live' ||
          rawMode === 'storefront_axios' ||
          rawMode === 'catalog_fallback'
            ? rawMode
            : 'auto';
        const storefrontUrl =
          typeof parsed.parsed.storefrontUrl === 'string'
            ? parsed.parsed.storefrontUrl
            : undefined;

        const lookupResult = await onLookupExternalStock({
          query,
          quantity,
          mode,
          storefrontUrl,
        });
        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        setTestResult({
          status: 200,
          ok: true,
          latencyMs,
          executedAt: new Date().toLocaleTimeString('pt-BR'),
          bodyText: formatJsonPretty({ result: lookupResult }),
        });
        return;
      }

      setTestError('Este endpoint é documentado apenas para referência e geração de código.');
    } catch (err) {
      const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
      setTestResult({
        status: 400,
        ok: false,
        latencyMs,
        executedAt: new Date().toLocaleTimeString('pt-BR'),
        bodyText: formatJsonPretty({
          error: err instanceof Error ? err.message : 'Falha na execução do teste.',
        }),
      });
    } finally {
      setTesting(false);
    }
  };

  if (!activeEntry) return null;

  return (
    <section
      data-testid="integrations-interactive-docs"
      aria-label="Documentação interativa e exemplos de payload"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      {/* Top Toolbar */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <BookOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                Referência técnica &amp; playground
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                {entries.length} operações documentadas
              </span>
            </div>
            <h2 className="mt-1 text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Documentação Interativa de Integrações &amp; MCP
            </h2>
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              data-testid="docs-search-input"
              aria-label="Buscar endpoint, ferramenta MCP ou campo"
              placeholder="Buscar endpoint, tool ou campo..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>
        </div>

        {/* Category Segmented Filter */}
        <div
          role="tablist"
          aria-label="Filtrar documentação por categoria"
          className="flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {INTEGRATION_DOC_CATEGORIES.map((cat) => {
            const isActive = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`docs-cat-${cat.id}`}
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Documentation Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        {/* Left Navigation Index */}
        <aside
          aria-label="Lista de endpoints e ferramentas"
          className="lg:col-span-4 bg-slate-50/60 dark:bg-slate-950/40"
        >
          {filteredEntries.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Nenhuma operação encontrada para &ldquo;{searchQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCategory('all');
                  setSearchQuery('');
                }}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {filteredEntries.map((item) => {
                const isSelected = item.id === activeEntry.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-testid={`docs-item-${item.id}`}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => setSelectedId(item.id)}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer block ${
                        isSelected
                          ? 'bg-white dark:bg-slate-900'
                          : 'hover:bg-white/70 dark:hover:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`font-mono font-semibold tracking-tight ${METHOD_TEXT_CLASS[item.method]}`}
                        >
                          {item.method}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {item.categoryLabel}
                        </span>
                      </div>
                      <p
                        className={`mt-1 text-xs font-semibold leading-snug ${
                          isSelected
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {item.mcpToolName ? `${item.path} · ${item.mcpToolName}` : item.path}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Right Interactive Inspector */}
        <div className="lg:col-span-8 p-5 space-y-6 min-w-0">
          {/* Endpoint Header & Summary */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className={`font-mono font-semibold ${METHOD_TEXT_CLASS[activeEntry.method]}`}>
                  {activeEntry.method}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeEntry.categoryLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px]">{activeEntry.authLabel}</span>
              </div>
              {activeEntry.category === 'mcp' && onOpenMcpModal && (
                <button
                  type="button"
                  onClick={onOpenMcpModal}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  Abrir assistente MCP
                </button>
              )}
            </div>

            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {activeEntry.title}
              </h3>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeEntry.summary}
              </p>
            </div>

            {/* Endpoint URL Row */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <code className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate">
                {fullEndpointUrl}
              </code>
              <button
                type="button"
                onClick={() => handleCopy('url', fullEndpointUrl)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedKey === 'url' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'url' ? 'Copiado' : 'Copiar URL'}
              </button>
            </div>
          </div>

          {/* Parameter Schema Table */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Campos do Payload
            </h4>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-2 px-3 font-medium">Campo</th>
                    <th className="py-2 px-3 font-medium">Tipo</th>
                    <th className="py-2 px-3 font-medium">Regra</th>
                    <th className="py-2 px-3 font-medium">Descrição</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                  {activeEntry.parameters.map((param) => (
                    <tr key={param.name} className="align-top">
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {param.name}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-400 break-words max-w-[160px]">
                        {param.type}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={
                            param.required
                              ? 'text-[11px] font-semibold text-emerald-700 dark:text-emerald-400'
                              : 'text-[11px] text-slate-500 dark:text-slate-400'
                          }
                        >
                          {param.required ? 'Obrigatório' : 'Opcional'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 leading-relaxed">
                        {param.description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Interactive Payload Editor & Live Runner */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Payload JSON Interativo
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Edite os valores abaixo — os exemplos de código e o teste ao vivo atualizam em tempo real.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleFormatJson}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3" />
                  Formatar
                </button>
                <button
                  type="button"
                  onClick={handleResetPayload}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restaurar
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('payload', payloadDraft)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === 'payload' ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedKey === 'payload' ? 'Copiado' : 'Copiar JSON'}
                </button>
              </div>
            </div>

            <textarea
              data-testid="docs-payload-editor"
              aria-label="Editor de payload JSON"
              rows={7}
              spellCheck={false}
              value={payloadDraft}
              onChange={(e) => setPayloadDraft(e.target.value)}
              className={`w-full p-3.5 text-xs font-mono leading-relaxed rounded-lg border bg-slate-950 text-emerald-300 focus:outline-none focus:ring-2 ${
                payloadValidation.valid
                  ? 'border-slate-800 focus:ring-emerald-500/40'
                  : 'border-red-500 focus:ring-red-500/40'
              }`}
            />

            {!payloadValidation.valid && (
              <p
                role="alert"
                data-testid="docs-payload-error"
                className="text-xs text-red-700 dark:text-red-400 flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{payloadValidation.error}</span>
              </p>
            )}

            {/* MCP Bearer Token Field (for live MCP execution) */}
            {activeEntry.category === 'mcp' && (
              <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 pt-1">
                <div className="flex-1 min-w-0">
                  <label
                    htmlFor="docs-mcp-token"
                    className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Token MCP para teste ao vivo{' '}
                    <span className="text-slate-400 dark:text-slate-500 font-normal">
                      ({mcpEnabled ? 'Servidor MCP ativo' : 'Servidor MCP pausado'})
                    </span>
                  </label>
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="docs-mcp-token"
                      data-testid="docs-mcp-token-input"
                      type="password"
                      placeholder={mcpTokenMasked || 'Cole seu Token MCP aqui'}
                      value={mcpTokenInput}
                      onChange={(e) => setMcpTokenInput(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                </div>
                {onRotateMcpToken && (
                  <button
                    type="button"
                    disabled={rotatingToken}
                    onClick={() => void handleGenerateInlineToken()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${rotatingToken ? 'animate-spin' : ''}`} />
                    {rotatingToken ? 'Gerando...' : 'Gerar token MCP'}
                  </button>
                )}
              </div>
            )}

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {activeEntry.liveTestHint}
              </p>
              {activeEntry.canLiveTest && (
                <button
                  type="button"
                  data-testid="docs-run-live-test"
                  disabled={testing || !payloadValidation.valid}
                  onClick={() => void handleRunLiveTest()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  {testing ? 'Executando...' : 'Executar teste real'}
                </button>
              )}
            </div>

            {testError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{testError}</span>
              </div>
            )}

            {testResult && (
              <div
                role="status"
                data-testid="docs-live-test-result"
                className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
              >
                <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span
                      className={`font-semibold ${
                        testResult.ok
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      HTTP {testResult.status}
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {testResult.latencyMs} ms
                    </span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {testResult.executedAt}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('live-result', testResult.bodyText)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    {copiedKey === 'live-result' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === 'live-result' ? 'Copiado' : 'Copiar resposta'}
                  </button>
                </div>
                <pre className="p-3.5 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-64 leading-relaxed">
                  {testResult.bodyText}
                </pre>
              </div>
            )}
          </div>

          {/* Code Examples (cURL / JavaScript / Python) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {activeEntry.authType === 'outbound_webhook'
                    ? 'Exemplo de Receptor & Simulação'
                    : 'Exemplo de Requisição'}
                </h4>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                  {(
                    [
                      ['curl', 'cURL'],
                      ['javascript', 'JavaScript'],
                      ['python', 'Python'],
                    ] as const
                  ).map(([lang, label]) => (
                    <button
                      key={lang}
                      type="button"
                      data-testid={`docs-lang-${lang}`}
                      onClick={() => setSnippetLang(lang)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        snippetLang === lang
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('snippet', generatedSnippet)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === 'snippet' ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedKey === 'snippet' ? 'Copiado' : 'Copiar código'}
                </button>
              </div>
            </div>

            <pre
              data-testid="docs-code-snippet"
              className="p-4 bg-slate-950 text-slate-100 text-xs font-mono rounded-lg overflow-x-auto leading-relaxed whitespace-pre-wrap break-all"
            >
              {generatedSnippet}
            </pre>
          </div>

          {/* Expected Response Examples */}
          {activeResponseExample && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Exemplos de Resposta
                </h4>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeEntry.responseExamples.map((resp, idx) => {
                    const isSelected = idx === selectedResponseIdx;
                    const isSuccess = resp.status >= 200 && resp.status < 300;
                    return (
                      <button
                        key={`${resp.status}-${resp.label}`}
                        type="button"
                        data-testid={`docs-resp-${resp.status}`}
                        onClick={() => setSelectedResponseIdx(idx)}
                        className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? isSuccess
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-900 text-white dark:bg-slate-700'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {resp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeResponseExample.description}
              </p>

              <pre
                data-testid="docs-response-example"
                className="p-4 bg-slate-950 text-sky-200 text-xs font-mono rounded-lg overflow-x-auto leading-relaxed"
              >
                {formatJsonPretty(activeResponseExample.body)}
              </pre>
            </div>
          )}

          {/* Implementation Notes */}
          {activeEntry.notes.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Observações técnicas
              </h4>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc list-inside">
                {activeEntry.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
