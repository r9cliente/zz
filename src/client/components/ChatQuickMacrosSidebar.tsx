import { useMemo, useState } from 'react';
import {
  Copy,
  Check,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { formatBRL, type Lead } from '../../shared/consortium';
import type { RankedCatalogProduct } from '../../shared/catalog';
import type { NichePreset } from '../../shared/niches';
import { COLLABORATOR_SNIPPETS, interpolateCollaboratorTemplate } from '../../shared/inbox';
import { safeCopyToClipboard } from '../utils/clipboard';

interface ChatQuickMacrosSidebarProps {
  lead: Lead | null;
  activeNiche: NichePreset;
  categoryLabel: string;
  stageLabel: string;
  catalogItems: RankedCatalogProduct[];
  showCatalog: boolean;
  copilotBusy: 'suggest' | 'improve' | null;
  onInsertText: (text: string) => void;
  onSendQuickText: (text: string) => void;
  onRequestCopilotPreset: (mode: 'suggest_reply' | 'improve_draft', draftOverride?: string) => void;
  onRecordCatalogOffer?: (itemId: string) => Promise<void>;
  onClose?: () => void;
}

const AI_PLAYBOOKS = [
  {
    id: 'objecao',
    title: 'Quebrar objeção de preço',
    prompt: 'Cliente achou caro ou pediu desconto. Responda com empatia, destacando valor, garantia e parcela facilitada.',
  },
  {
    id: 'followup',
    title: 'Retomar conversa parada',
    prompt: 'Escreva um follow-up curto e cordial perguntando se ficou alguma dúvida sobre a proposta.',
  },
  {
    id: 'pix',
    title: 'Fechamento rápido no PIX',
    prompt: 'Conduza o cliente para fechar agora via PIX Copia e Cola com segurança e próximo passo claro.',
  },
] as const;

export function ChatQuickMacrosSidebar({
  lead,
  activeNiche,
  categoryLabel,
  stageLabel,
  catalogItems,
  showCatalog,
  copilotBusy,
  onInsertText,
  onSendQuickText,
  onRequestCopilotPreset,
  onRecordCatalogOffer,
  onClose,
}: ChatQuickMacrosSidebarProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'atalhos' | 'catalogo' | 'ia'>('atalhos');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const q = query.trim().toLowerCase();

  const resolvedSnippets = useMemo(() => {
    const base = COLLABORATOR_SNIPPETS.map((s) => ({
      id: s.id,
      shortcut: s.shortcut,
      title: s.title,
      text: lead
        ? interpolateCollaboratorTemplate(s.template, lead, categoryLabel, stageLabel)
        : s.template,
    }));
    const nicheReplies = activeNiche.quickReplies.map((qr, i) => ({
      id: `niche-${i}`,
      shortcut: `/r${i + 1}`,
      title: `Resposta do nicho ${i + 1}`,
      text: qr,
    }));
    const merged = [...base, ...nicheReplies];
    if (!q) return merged;
    return merged.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.shortcut.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q),
    );
  }, [lead, activeNiche.quickReplies, categoryLabel, stageLabel, q]);

  const filteredCatalog = useMemo(() => {
    const eligible = catalogItems.filter((c) => c.isEligibleForSales);
    if (!q) return eligible;
    return eligible.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false),
    );
  }, [catalogItems, q]);

  const handleCopy = async (id: string, text: string) => {
    const ok = await safeCopyToClipboard(text);
    if (!ok) return;
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1400);
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-[#111B21] text-xs">
      <div className="h-12 px-3.5 border-b border-slate-200 dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Zap className="w-4 h-4 text-[#00A884] shrink-0" />
          <h3 className="text-[13px] font-semibold text-slate-900 dark:text-[#E9EDEF] truncate">
            Respostas &amp; Catálogo
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar respostas rápidas"
            className="p-1 rounded-md text-slate-500 dark:text-[#8696A0] hover:bg-slate-200/70 dark:hover:bg-[#2A3942] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="p-2.5 border-b border-slate-100 dark:border-[#222E35] space-y-2 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-[#8696A0] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar atalho ou produto..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-[#F0F2F5] dark:bg-[#202C33] text-slate-900 dark:text-[#E9EDEF] placeholder:text-slate-500 dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
          />
        </div>

        <div
          role="tablist"
          aria-label="Categorias de resposta rápida"
          className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#202C33]"
        >
          {(
            [
              { id: 'atalhos', label: 'Atalhos' },
              { id: 'catalogo', label: 'Catálogo' },
              { id: 'ia', label: 'Copiloto' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`py-1 px-1.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                tab === item.id
                  ? 'bg-white dark:bg-[#2A3942] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-[#8696A0] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
        {tab === 'atalhos' &&
          (resolvedSnippets.length === 0 ? (
            <p className="py-6 text-center text-[11px] text-slate-500 dark:text-[#8696A0]">
              Nenhum atalho encontrado.
            </p>
          ) : (
            resolvedSnippets.map((item) => (
              <div
                key={item.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-[#2A3942] bg-slate-50/70 dark:bg-[#182229] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-[#E9EDEF] truncate">
                    {item.title}
                  </span>
                  <span className="font-mono text-[10px] text-[#008069] dark:text-[#00A884] shrink-0">
                    {item.shortcut}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-[#8696A0] line-clamp-3 leading-snug">
                  {item.text}
                </p>
                <div className="flex items-center gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onInsertText(item.text)}
                    className="flex-1 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-[#374248] bg-white dark:bg-[#111B21] text-slate-800 dark:text-[#E9EDEF] hover:bg-slate-100 dark:hover:bg-[#2A3942] cursor-pointer"
                  >
                    Inserir
                  </button>
                  <button
                    type="button"
                    disabled={!lead}
                    onClick={() => onSendQuickText(item.text)}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-semibold rounded-md bg-[#00A884] hover:bg-[#008F72] text-white disabled:opacity-45 cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                    Enviar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.id, item.text)}
                    title="Copiar texto"
                    aria-label="Copiar texto"
                    className="p-1.5 rounded-md border border-slate-200 dark:border-[#374248] bg-white dark:bg-[#111B21] text-slate-500 dark:text-[#8696A0] hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3 h-3 text-[#00A884]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </div>
              </div>
            ))
          ))}

        {tab === 'catalogo' &&
          (!showCatalog || filteredCatalog.length === 0 ? (
            <div className="py-8 px-3 text-center space-y-1.5">
              <ShoppingBag className="w-7 h-7 mx-auto text-slate-400 dark:text-[#8696A0]" />
              <p className="text-[11.5px] font-medium text-slate-700 dark:text-[#E9EDEF]">
                {filteredCatalog.length === 0
                  ? 'Nenhum produto elegível encontrado.'
                  : 'Ative o Catálogo Business para enviar ofertas com 1 clique.'}
              </p>
            </div>
          ) : (
            filteredCatalog.map((item) => {
              const offerText = `Separei a opção #${item.rank} para você: ${item.name} por ${formatBRL(item.priceBRL)}${item.description ? ` — ${item.description}` : ''}. Posso reservar ou enviar as condições?`;
              return (
                <div
                  key={item.id}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-[#2A3942] bg-slate-50/70 dark:bg-[#182229] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-[#E9EDEF] truncate">
                        #{item.rank} {item.name}
                      </p>
                      <p className="font-mono tabular-nums text-[11px] font-semibold text-[#008069] dark:text-[#00A884]">
                        {formatBRL(item.priceBRL)}
                      </p>
                    </div>
                  </div>
                  {item.description && (
                    <p className="text-[11px] text-slate-600 dark:text-[#8696A0] line-clamp-2">
                      {item.description}
                    </p>
                  )}
                  <div className="flex items-center gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onInsertText(offerText);
                        if (onRecordCatalogOffer) void onRecordCatalogOffer(item.id);
                      }}
                      className="flex-1 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-[#374248] bg-white dark:bg-[#111B21] text-slate-800 dark:text-[#E9EDEF] hover:bg-slate-100 dark:hover:bg-[#2A3942] cursor-pointer"
                    >
                      Inserir
                    </button>
                    <button
                      type="button"
                      disabled={!lead}
                      onClick={() => {
                        onSendQuickText(offerText);
                        if (onRecordCatalogOffer) void onRecordCatalogOffer(item.id);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-semibold rounded-md bg-[#00A884] hover:bg-[#008F72] text-white disabled:opacity-45 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      Ofertar
                    </button>
                  </div>
                </div>
              );
            })
          ))}

        {tab === 'ia' && (
          <div className="space-y-2">
            <button
              type="button"
              disabled={!lead || copilotBusy !== null}
              onClick={() => onRequestCopilotPreset('suggest_reply')}
              className="w-full py-2 px-3 rounded-lg bg-[#00A884] hover:bg-[#008F72] text-white font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{copilotBusy === 'suggest' ? 'Gerando sugestão...' : 'Sugerir próxima resposta'}</span>
            </button>

            <button
              type="button"
              disabled={!lead || copilotBusy !== null}
              onClick={() => onRequestCopilotPreset('improve_draft')}
              className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-[#374248] bg-white dark:bg-[#182229] text-slate-800 dark:text-[#E9EDEF] hover:bg-slate-100 dark:hover:bg-[#2A3942] font-medium flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#00A884]" />
              <span>{copilotBusy === 'improve' ? 'Polindo texto...' : 'Melhorar meu rascunho'}</span>
            </button>

            <div className="pt-2 space-y-1.5">
              <p className="text-[10.5px] font-semibold text-slate-500 dark:text-[#8696A0]">
                Roteiros prontos
              </p>
              {AI_PLAYBOOKS.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  disabled={!lead || copilotBusy !== null}
                  onClick={() => onRequestCopilotPreset('improve_draft', book.prompt)}
                  className="w-full text-left p-2.5 rounded-lg border border-slate-200 dark:border-[#2A3942] bg-slate-50/70 dark:bg-[#182229] hover:border-[#00A884]/60 transition-colors cursor-pointer disabled:opacity-45"
                >
                  <p className="font-semibold text-slate-900 dark:text-[#E9EDEF]">{book.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-[#8696A0] mt-0.5 leading-snug">
                    {book.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
