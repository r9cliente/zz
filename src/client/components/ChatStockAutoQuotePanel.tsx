import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  PackageCheck,
  PackageSearch,
  PackageX,
  RefreshCw,
  Search,
  Send,
  Server,
  Settings2,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import type { Lead } from '../../shared/consortium';
import {
  createDefaultExternalStockConfig,
  formatBrl,
  type BackorderApprovalRequest,
  type BackorderDecisionAction,
  type ExternalStockConnectorConfig,
  type ExternalStockItemSnapshot,
  type ExternalStockLookupResult,
} from '../../shared/externalStockApi';
import {
  buildSimilarsWhatsAppOffer,
  buildSupplierQuoteMessage,
  buildSupplierWhatsAppUrl,
  createEffectiveSuppliersList,
  extractRequestedProductQuery,
  filterBackordersForLead,
  selectAutoQuoteSuppliers,
} from '../../shared/supplierDirectory';
import {
  buildSupplierWinnerNotification,
  getEffectiveUnitPrice,
  groupAndRankSupplierQuotes,
} from '../../shared/supplierQuotes';
import type { WhatsAppWebContextPayload } from '../../shared/browserExtension';

interface ChatStockAutoQuotePanelProps {
  lead: Lead | null;
  companyName: string;
  catalogCount: number;
  externalStock?: ExternalStockConnectorConfig;
  extensionMode?: boolean;
  whatsappContext?: WhatsAppWebContextPayload | null;
  onInsertText: (text: string) => void;
  onSendToWhatsAppWeb?: (text: string, autoSend?: boolean) => void;
  onDraftAiReply?: () => Promise<string | null>;
  onLookupStock: (payload: {
    query: string;
    quantity?: number;
    mode?: 'auto' | 'live' | 'storefront_axios' | 'catalog_fallback';
  }) => Promise<ExternalStockLookupResult>;
  onCreateBackorder: (payload: {
    sku: string;
    productName: string;
    customerName?: string;
    customerPhone?: string;
    quantity: number;
    estimatedUnitPriceBRL: number;
    supplierId?: string;
    supplierName?: string;
    supplierEtaDays?: number;
  }) => Promise<BackorderApprovalRequest>;
  onDecideBackorder?: (
    backorderId: string,
    payload: {
      action: BackorderDecisionAction;
      supplierQuoteBRL?: number;
      supplierEtaDays?: number;
      managerNote?: string;
    },
  ) => Promise<BackorderApprovalRequest>;
  onOpenFullModal: () => void;
  onClose: () => void;
}

const AUTO_CHECK_STORAGE_KEY = 'vendazap-chat-auto-stock-check';

const SOURCE_LABELS: Record<ExternalStockLookupResult['source'], string> = {
  external_api: 'API / ERP',
  storefront_axios: 'Site',
  catalog_fallback: 'Catálogo',
};

const BACKORDER_BADGE: Record<BackorderApprovalRequest['status'], { label: string; cls: string }> = {
  aguardando_fornecedor: {
    label: 'Fornecedor',
    cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  aguardando_gerente: {
    label: 'Gerente',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
  },
  aprovado: {
    label: 'Aprovado',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  },
  cliente_notificado: {
    label: 'Notificado',
    cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  recusado: {
    label: 'Recusado',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  },
};

export function ChatStockAutoQuotePanel({
  lead,
  companyName,
  catalogCount,
  externalStock,
  extensionMode = false,
  whatsappContext = null,
  onInsertText,
  onSendToWhatsAppWeb,
  onDraftAiReply,
  onLookupStock,
  onCreateBackorder,
  onDecideBackorder,
  onOpenFullModal,
  onClose,
}: ChatStockAutoQuotePanelProps) {
  const prefersReducedMotion = useReducedMotion();
  const effectiveConfig = useMemo(
    () => externalStock ?? createDefaultExternalStockConfig(companyName),
    [externalStock, companyName],
  );

  const suppliersList = useMemo(
    () =>
      createEffectiveSuppliersList({
        suppliers: effectiveConfig.suppliers,
        fallbackSupplierName: effectiveConfig.supplierName,
        fallbackWebhookUrl: effectiveConfig.supplierWebhookUrl,
      }),
    [effectiveConfig],
  );

  const [autoCheck, setAutoCheck] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem(AUTO_CHECK_STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [query, setQuery] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [searching, setSearching] = useState(false);
  const [autoQuoting, setAutoQuoting] = useState(false);
  const [draftingAi, setDraftingAi] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [quotePriceInput, setQuotePriceInput] = useState('');
  const [quoteEtaInput, setQuoteEtaInput] = useState('3');
  const [result, setResult] = useState<ExternalStockLookupResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const lastAutoLeadRef = useRef<string | null>(null);
  const lastWppIncomingRef = useRef<string>('');

  const deliverText = useCallback(
    (text: string, label = 'Texto inserido no chat.') => {
      onInsertText(text);
      if (extensionMode && onSendToWhatsAppWeb) {
        onSendToWhatsAppWeb(text, false);
        setNoticeMsg('Enviado para o campo do WhatsApp Web.');
      } else {
        setNoticeMsg(label);
      }
    },
    [extensionMode, onInsertText, onSendToWhatsAppWeb],
  );

  const leadQuotes = useMemo(
    () =>
      lead
        ? filterBackordersForLead(effectiveConfig.backorderRequests ?? [], {
            phone: lead.phone,
            name: lead.name,
          })
        : [],
    [effectiveConfig.backorderRequests, lead],
  );

  const comparisonGroups = useMemo(
    () => groupAndRankSupplierQuotes(leadQuotes),
    [leadQuotes],
  );

  const currentSku =
    result?.matchedItem?.sku ||
    `CONS-${query.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ITEM'}`;

  const existingSuppliersForCurrentSku = useMemo(
    () =>
      new Set(
        leadQuotes
          .filter((r) => r.sku.toLowerCase() === currentSku.toLowerCase())
          .map((r) => r.supplierName),
      ),
    [leadQuotes, currentSku],
  );

  const autoQuoteBatch = useMemo(
    () =>
      selectAutoQuoteSuppliers({
        suppliers: suppliersList,
        category: result?.matchedItem?.category || lead?.category,
        query: result?.matchedItem?.name || query,
        existingSupplierNamesForSku: existingSuppliersForCurrentSku,
        maxBatch: 4,
      }),
    [suppliersList, result, lead, query, existingSuppliersForCurrentSku],
  );

  const runLookup = useCallback(
    async (rawQuery: string, qty: number) => {
      const clean = rawQuery.trim();
      if (clean.length < 2) return;
      setSearching(true);
      setErrorMsg(null);
      setNoticeMsg(null);
      try {
        const res = await onLookupStock({
          query: clean,
          quantity: Math.max(1, qty),
          mode: 'auto',
        });
        setResult(res);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erro ao verificar estoque.');
      } finally {
        setSearching(false);
      }
    },
    [onLookupStock],
  );

  const runLookupRef = useRef(runLookup);
  runLookupRef.current = runLookup;
  const autoCheckRef = useRef(autoCheck);
  autoCheckRef.current = autoCheck;

  useEffect(() => {
    if (!lead) {
      lastAutoLeadRef.current = null;
      setQuery('');
      setResult(null);
      setErrorMsg(null);
      setNoticeMsg(null);
      return;
    }
    if (lastAutoLeadRef.current === lead.id) {
      return;
    }
    lastAutoLeadRef.current = lead.id;
    const suggested = extractRequestedProductQuery(lead);
    setQuery(suggested);
    setErrorMsg(null);
    setNoticeMsg(null);
    if (autoCheckRef.current && suggested.length >= 2) {
      void runLookupRef.current(suggested, 1);
    } else {
      setResult(null);
    }
  }, [lead]);

  // Auto-verify stock when a new incoming message arrives from WhatsApp Web Extension Bridge
  useEffect(() => {
    const incoming = whatsappContext?.active ? whatsappContext.lastIncomingMessage?.trim() || '' : '';
    if (!incoming || incoming.length < 3 || incoming === lastWppIncomingRef.current) return;
    lastWppIncomingRef.current = incoming;
    setQuery(incoming);
    if (autoCheckRef.current) {
      void runLookupRef.current(incoming, 1);
    }
  }, [whatsappContext?.active, whatsappContext?.lastIncomingMessage]);

  const toggleAutoCheck = () => {
    setAutoCheck((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(AUTO_CHECK_STORAGE_KEY, next ? '1' : '0');
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const handleDraftAi = async () => {
    if (!onDraftAiReply || !lead) return;
    setDraftingAi(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const reply = await onDraftAiReply();
      if (reply && reply.trim()) {
        deliverText(reply.trim(), 'Sugestão da IA inserida no chat.');
      } else {
        setErrorMsg('A IA não retornou uma sugestão agora. Tente novamente.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gerar sugestão com IA.');
    } finally {
      setDraftingAi(false);
    }
  };

  const handleAutoQuoteAll = async () => {
    if (!lead) return;
    const productName = result?.matchedItem?.name || query.trim();
    if (!productName) {
      setErrorMsg('Informe ou verifique um item antes de cotar automaticamente.');
      return;
    }
    if (autoQuoteBatch.length === 0) {
      setNoticeMsg('Todos os fornecedores compatíveis já foram cotados para este SKU.');
      return;
    }
    const unitPrice = result?.matchedItem?.priceBRL || 199.9;
    setAutoQuoting(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    let sentCount = 0;
    try {
      for (const sup of autoQuoteBatch) {
        await onCreateBackorder({
          sku: currentSku,
          productName,
          customerName: lead.name,
          customerPhone: lead.phone,
          quantity: Math.max(1, quantity),
          estimatedUnitPriceBRL: unitPrice,
          supplierId: sup.id,
          supplierName: sup.name,
          supplierEtaDays: sup.etaDays,
        });
        sentCount += 1;
      }
      setNoticeMsg(
        sentCount === 1
          ? `Cotação enviada para ${autoQuoteBatch[0].name}.`
          : `${sentCount} cotações enviadas automaticamente aos fornecedores.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Falha parcial ao enviar cotações automáticas.',
      );
    } finally {
      setAutoQuoting(false);
    }
  };

  const handleOpenResponseForm = (req: BackorderApprovalRequest) => {
    setEditingQuoteId(req.id);
    setQuotePriceInput(String(getEffectiveUnitPrice(req) || ''));
    setQuoteEtaInput(String(Math.max(1, req.supplierEtaDays || 3)));
    setErrorMsg(null);
  };

  const handleDecide = async (
    req: BackorderApprovalRequest,
    action: BackorderDecisionAction,
    extra?: { supplierQuoteBRL?: number; supplierEtaDays?: number; managerNote?: string },
  ) => {
    if (!onDecideBackorder) return;
    setDecidingId(req.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const updated = await onDecideBackorder(req.id, { action, ...extra });
      if (action === 'approve_supplier') {
        setEditingQuoteId(null);
        setNoticeMsg(`Resposta de ${req.supplierName} registrada (${formatBrl(updated.supplierQuoteBRL ?? updated.estimatedUnitPriceBRL)} · ${updated.supplierEtaDays}d).`);
      } else if (action === 'approve_manager') {
        setNoticeMsg(`Cotação de ${req.supplierName} aprovada pelo gerente.`);
      } else if (action === 'reject') {
        setNoticeMsg(`Cotação de ${req.supplierName} recusada.`);
      } else if (action === 'mark_notified') {
        const msg = buildSupplierWinnerNotification(updated);
        deliverText(msg, `Cliente avisado sobre a cotação de ${req.supplierName}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar cotação.');
    } finally {
      setDecidingId(null);
    }
  };

  const handleOfferSimilar = (sim: ExternalStockItemSnapshot) => {
    if (!lead) return;
    const first = lead.name.trim().split(/\s+/)[0] || '';
    deliverText(
      `${first ? `Oi ${first}! ` : 'Oi! '}Temos o similar *${sim.name}* (${sim.availableQty} un.) por ${formatBrl(sim.priceBRL)} a pronta entrega. Quer reservar?`,
      'Similar inserido no chat.',
    );
  };

  const activeSuppliersCount = suppliersList.filter((s) => s.active).length;

  return (
    <div
      data-testid="chat-stock-auto-panel"
      className="flex flex-col h-full min-h-0 bg-white dark:bg-[#111B21]"
    >
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <PackageSearch className="w-4 h-4 text-[#008069] dark:text-[#00A884] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
              Estoque &amp; Cotação Auto
            </h3>
            <p className="text-[10px] text-slate-500 dark:text-[#8696A0] truncate">
              {lead ? lead.name : 'Selecione um atendimento'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Gerenciar fornecedores e ver detalhes"
            aria-label="Gerenciar fornecedores"
            onClick={onOpenFullModal}
            className="w-8 h-8 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:text-[#AEBAC1] dark:hover:bg-[#2A3942] cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Fechar painel de estoque"
            onClick={onClose}
            className="w-8 h-8 rounded-md inline-flex items-center justify-center text-slate-500 hover:bg-slate-200/70 dark:text-[#AEBAC1] dark:hover:bg-[#2A3942] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      {!lead ? (
        <div className="p-4 text-center text-xs text-slate-500 dark:text-[#8696A0]">
          Abra uma conversa com um cliente para verificar estoque e comparar cotações de fornecedores automaticamente.
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Auto-verify toggle + Source chips + 1-click AI draft */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-600 dark:text-[#AEBAC1] font-medium inline-flex items-center gap-1">
                <Zap className="w-3 h-3 text-[#00A884]" />
                Auto-verificar ao abrir
              </span>
              <button
                type="button"
                role="switch"
                aria-label="Auto-verificar ao abrir"
                aria-checked={autoCheck}
                onClick={toggleAutoCheck}
                className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center cursor-pointer ${
                  autoCheck ? 'bg-[#00A884] justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1 text-[10px] font-medium">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                <PackageCheck className="w-2.5 h-2.5" />
                {catalogCount}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${
                  effectiveConfig.storefrontUrl
                    ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
                    : 'bg-slate-50 text-slate-400 border-slate-200 dark:bg-slate-800 dark:border-slate-700'
                }`}
              >
                <Globe className="w-2.5 h-2.5" />
                Site
              </span>
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${
                  effectiveConfig.apiUrl
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800'
                    : 'bg-slate-50 text-slate-400 border-slate-200 dark:bg-slate-800 dark:border-slate-700'
                }`}
              >
                <Server className="w-2.5 h-2.5" />
                API
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                <Truck className="w-2.5 h-2.5" />
                {activeSuppliersCount}
              </span>
            </div>

            {onDraftAiReply && (
              <button
                type="button"
                disabled={draftingAi}
                data-testid="chat-stock-ai-reply-btn"
                onClick={() => void handleDraftAi()}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[34px] px-2.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg cursor-pointer disabled:opacity-60"
              >
                {draftingAi ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {draftingAi
                  ? 'Gerando resposta...'
                  : extensionMode
                    ? 'Sugerir resposta IA no WhatsApp Web'
                    : 'Sugerir resposta com IA'}
              </button>
            )}
          </div>

          {/* Live Lookup Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runLookup(query, quantity);
            }}
            className="space-y-1.5"
          >
            <input
              type="text"
              aria-label="Item ou SKU para consultar"
              data-testid="chat-stock-panel-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="SKU ou nome do item..."
              className="w-full min-h-[36px] px-2.5 text-xs rounded-lg border border-slate-200 dark:border-[#374248] bg-slate-50 dark:bg-[#202C33] text-slate-900 dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]/35"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={999}
                aria-label="Quantidade"
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="w-14 min-h-[34px] px-1.5 text-xs font-mono text-center rounded-lg border border-slate-200 dark:border-[#374248] bg-slate-50 dark:bg-[#202C33] text-slate-900 dark:text-[#E9EDEF]"
              />
              <button
                type="submit"
                disabled={searching}
                data-testid="chat-stock-panel-search-btn"
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[34px] px-2.5 text-xs font-semibold text-white bg-[#008069] hover:bg-[#006B58] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {searching ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                {searching ? 'Consultando...' : 'Verificar agora'}
              </button>
            </div>
          </form>

          {/* Status Feedback */}
          {errorMsg && (
            <div role="alert" className="px-2.5 py-1.5 text-[11px] rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}
          {noticeMsg && (
            <div className="px-2.5 py-1.5 text-[11px] rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 inline-flex items-start gap-1.5 w-full">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{noticeMsg}</span>
            </div>
          )}

          {/* Lookup Result */}
          {result && (
            <div
              data-testid="chat-stock-panel-result"
              className={`rounded-xl border p-2.5 space-y-2 ${
                result.status === 'out_of_stock'
                  ? 'border-rose-200 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20'
                  : 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                    {result.matchedItem?.name || result.query}
                  </p>
                  <p className="text-[10px] font-mono text-slate-500 dark:text-[#8696A0]">
                    {result.matchedItem?.sku} · {SOURCE_LABELS[result.source]} ({result.latencyMs}ms)
                  </p>
                </div>
                {result.status === 'out_of_stock' ? (
                  <PackageX className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <PackageCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className={result.status === 'out_of_stock' ? 'text-rose-700 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                  {result.status === 'out_of_stock'
                    ? 'Zerado'
                    : `${result.matchedItem?.availableQty ?? 0} un. disponíveis`}
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {formatBrl(result.matchedItem?.priceBRL ?? 0)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => deliverText(result.whatsappSuggestedReply, 'Resposta inserida no chat.')}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[34px] px-2.5 text-[11px] font-semibold text-white bg-[#008069] hover:bg-[#006B58] rounded-lg cursor-pointer"
              >
                <Send className="w-3 h-3" />
                {extensionMode ? 'Enviar no WhatsApp Web' : 'Inserir resposta no chat'}
              </button>
            </div>
          )}

          {/* Available Similars */}
          {result && result.similars.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  Similares ({result.similars.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    deliverText(
                      buildSimilarsWhatsAppOffer({
                        customerName: lead.name,
                        requestedQuery: query,
                        matchedItem: result.matchedItem,
                        similars: result.similars,
                      }),
                      'Oferta de similares inserida no chat.',
                    )
                  }
                  className="text-[#008069] dark:text-[#00A884] font-semibold hover:underline cursor-pointer"
                >
                  Oferecer todos
                </button>
              </div>
              <ul className="space-y-1.5">
                {result.similars.map((sim) => (
                  <li
                    key={sim.sku}
                    className="rounded-lg border border-slate-200 dark:border-[#2A3942] bg-slate-50/60 dark:bg-[#182229] p-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sim.name}
                      </p>
                      <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-[#8696A0]">
                        {formatBrl(sim.priceBRL)} · {sim.availableQty} un.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOfferSimilar(sim)}
                      className="shrink-0 px-2.5 min-h-[32px] text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-md cursor-pointer"
                    >
                      Enviar
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Auto-Quote Registered Suppliers */}
          <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-[#2A3942]">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-800 dark:text-slate-100">
                Cotação automática
              </span>
              <button
                type="button"
                onClick={onOpenFullModal}
                className="text-[#008069] dark:text-[#00A884] font-semibold hover:underline cursor-pointer"
              >
                Fornecedores
              </button>
            </div>

            <button
              type="button"
              disabled={autoQuoting || autoQuoteBatch.length === 0 || !query.trim()}
              data-testid="chat-auto-quote-all-btn"
              onClick={() => void handleAutoQuoteAll()}
              className="w-full inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5" />
              {autoQuoting
                ? 'Enviando cotações...'
                : autoQuoteBatch.length > 0
                  ? `Cotar em ${autoQuoteBatch.length} ${autoQuoteBatch.length === 1 ? 'fornecedor' : 'fornecedores'}`
                  : 'Fornecedores já cotados'}
            </button>

            {autoQuoteBatch.length > 0 && (
              <ul className="space-y-1">
                {autoQuoteBatch.slice(0, 3).map((sup) => {
                  const rfqText = buildSupplierQuoteMessage({
                    supplierName: sup.name,
                    companyName,
                    productName: result?.matchedItem?.name || query,
                    sku: currentSku,
                    quantity,
                    customerName: lead.name,
                  });
                  const waUrl = buildSupplierWhatsAppUrl(sup.whatsappPhone, rfqText);
                  return (
                    <li
                      key={sup.id}
                      className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-[#AEBAC1]"
                    >
                      <span className="truncate">
                        {sup.name} <span className="opacity-70">(~{sup.etaDays}d)</span>
                      </span>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#008069] dark:text-[#00A884] hover:underline"
                        >
                          WA
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Ranked Supplier Quote Comparison & Manager Quick Approval */}
          {comparisonGroups.length > 0 && (
            <div
              data-testid="chat-supplier-comparison"
              className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-[#2A3942]"
            >
              <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
                Comparativo de fornecedores ({leadQuotes.length})
              </p>

              {comparisonGroups.map((group) => (
                <div key={group.sku} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500 dark:text-[#8696A0]">
                    <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                      {group.sku}
                    </span>
                    {group.savingsBRL > 0 && (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
                        Economia {formatBrl(group.savingsBRL)}
                      </span>
                    )}
                  </div>

                  <ul className="space-y-1.5">
                    {group.quotes.map((ranked, idx) => {
                      const req = ranked.request;
                      const badge = BACKORDER_BADGE[req.status];
                      const isEditing = editingQuoteId === req.id;
                      const isBusy = decidingId === req.id;
                      return (
                        <motion.li
                          key={req.id}
                          data-testid={`quote-card-${req.id}`}
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                          transition={{
                            duration: 0.28,
                            delay: prefersReducedMotion ? 0 : Math.min(idx * 0.06, 0.24),
                            ease: [0.22, 1, 0.36, 1],
                            y: { duration: 0.18, ease: 'easeOut' },
                          }}
                          className={`rounded-lg border p-2 space-y-1.5 transition-[box-shadow,border-color] duration-200 ease-out hover:shadow-md dark:hover:shadow-black/40 motion-reduce:transition-none ${
                            ranked.isRecommended
                              ? 'border-emerald-300 hover:border-emerald-400 dark:border-emerald-700 dark:hover:border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/25'
                              : 'border-slate-200 hover:border-slate-300 dark:border-[#2A3942] dark:hover:border-[#3d505c] bg-slate-50/70 dark:bg-[#182229]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                              {req.supplierName}
                            </span>
                            <span className={`shrink-0 px-1.5 py-0.5 text-[9px] font-semibold rounded border ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-600 dark:text-[#AEBAC1]">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {formatBrl(ranked.effectiveUnitPriceBRL)}/un.
                            </span>
                            <span>
                              {req.quantity}x · ~{req.supplierEtaDays}d úteis
                            </span>
                          </div>

                          {(ranked.isRecommended || ranked.isBestPrice || ranked.isFastest) &&
                            group.quotes.length > 1 && (
                              <div className="flex flex-wrap gap-1 text-[9px] font-semibold">
                                {ranked.isRecommended && (
                                  <span className="text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-900/50 px-1.5 py-0.5 rounded">
                                    Melhor opção
                                  </span>
                                )}
                                {ranked.isBestPrice && (
                                  <span className="text-sky-800 dark:text-sky-300 bg-sky-100/80 dark:bg-sky-900/50 px-1.5 py-0.5 rounded">
                                    Menor preço
                                  </span>
                                )}
                                {ranked.isFastest && (
                                  <span className="text-amber-800 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-900/50 px-1.5 py-0.5 rounded">
                                    Mais rápido
                                  </span>
                                )}
                              </div>
                            )}

                          {/* Inline Supplier Quote Response Editor */}
                          {isEditing && onDecideBackorder && (
                            <div className="pt-1 space-y-1.5 border-t border-slate-200/80 dark:border-[#2A3942]">
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  type="number"
                                  min={0.01}
                                  step={0.01}
                                  aria-label="Valor unitário cotado"
                                  placeholder="R$ unit."
                                  value={quotePriceInput}
                                  onChange={(e) => setQuotePriceInput(e.target.value)}
                                  className="min-h-[30px] px-2 text-[11px] font-mono rounded border border-slate-300 dark:border-[#374248] bg-white dark:bg-[#202C33] text-slate-900 dark:text-white"
                                />
                                <input
                                  type="number"
                                  min={1}
                                  max={90}
                                  aria-label="Prazo em dias úteis"
                                  placeholder="Dias"
                                  value={quoteEtaInput}
                                  onChange={(e) => setQuoteEtaInput(e.target.value)}
                                  className="min-h-[30px] px-2 text-[11px] font-mono rounded border border-slate-300 dark:border-[#374248] bg-white dark:bg-[#202C33] text-slate-900 dark:text-white"
                                />
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  data-testid="quote-save-response-btn"
                                  onClick={() => {
                                    const parsedPrice = Number(quotePriceInput);
                                    const parsedEta = Math.max(1, Math.round(Number(quoteEtaInput) || 1));
                                    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
                                      setErrorMsg('Informe um valor unitário válido.');
                                      return;
                                    }
                                    void handleDecide(req, 'approve_supplier', {
                                      supplierQuoteBRL: parsedPrice,
                                      supplierEtaDays: parsedEta,
                                    });
                                  }}
                                  className="flex-1 min-h-[28px] px-2 text-[10px] font-semibold text-white bg-[#008069] hover:bg-[#006B58] rounded cursor-pointer disabled:opacity-60"
                                >
                                  Salvar resposta
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingQuoteId(null)}
                                  className="min-h-[28px] px-2 text-[10px] font-medium text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-[#2A3942] rounded cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Quick Decision & Customer Notification Row */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {onDecideBackorder &&
                              req.status === 'aguardando_fornecedor' &&
                              !isEditing && (
                                <button
                                  type="button"
                                  data-testid={`quote-respond-btn-${req.id}`}
                                  onClick={() => handleOpenResponseForm(req)}
                                  className="text-[10px] font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 px-1.5 py-0.5 rounded cursor-pointer"
                                >
                                  Responder valor
                                </button>
                              )}

                            {onDecideBackorder &&
                              (req.status === 'aguardando_gerente' ||
                                req.status === 'aguardando_fornecedor') && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    data-testid={`quote-approve-btn-${req.id}`}
                                    onClick={() => void handleDecide(req, 'approve_manager')}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 rounded cursor-pointer disabled:opacity-50"
                                  >
                                    <ThumbsUp className="w-2.5 h-2.5" />
                                    Aprovar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleDecide(req, 'reject')}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-1.5 py-0.5 rounded cursor-pointer disabled:opacity-50"
                                  >
                                    <ThumbsDown className="w-2.5 h-2.5" />
                                    Recusar
                                  </button>
                                </>
                              )}

                            {req.status === 'aprovado' && onDecideBackorder ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                data-testid={`quote-notify-btn-${req.id}`}
                                onClick={() => void handleDecide(req, 'mark_notified')}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-white bg-[#008069] hover:bg-[#006B58] px-2 py-0.5 rounded cursor-pointer disabled:opacity-50"
                              >
                                <Send className="w-2.5 h-2.5" />
                                Avisar cliente
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  deliverText(
                                    req.whatsappReplyPreview || buildSupplierWinnerNotification(req),
                                    'Status da cotação inserido no chat.',
                                  )
                                }
                                className="text-[10px] font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                              >
                                {extensionMode ? 'Enviar no WPP Web →' : 'Inserir status →'}
                              </button>
                            )}
                          </div>
                        </motion.li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
