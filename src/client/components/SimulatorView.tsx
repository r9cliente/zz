import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Image as ImageIcon,
  Search,
  Send,
  X,
} from 'lucide-react';
import { calculateConsortiumSimulation, formatBRL, type Lead } from '../../shared/consortium';
import type { NichePreset } from '../../shared/niches';
import {
  buildSimulationWhatsappText,
  validateSimulationInput,
} from '../../shared/catalogSimHardening';
import { safeCopyToClipboard } from '../utils/clipboard';

interface SimulatorViewProps {
  activeNiche: NichePreset;
  leads: Lead[];
  whatsappConnected: boolean;
  onAttachProposal: (
    leadId: string,
    creditAmount: number,
    termMonths: number,
    summary: string,
  ) => Promise<void>;
  onGenerateCard: (payload: {
    leadId: string;
    category: string;
    creditAmount: number;
    termMonths: number;
    adminFeePercent: number;
    reserveFundPercent: number;
    bidPercent: number;
    embeddedBidPercent: number;
  }) => Promise<{ imageUrl: string; whatsappDelivered: boolean }>;
}

export function SimulatorView({
  activeNiche,
  leads,
  whatsappConnected,
  onAttachProposal,
  onGenerateCard,
}: SimulatorViewProps) {
  const isConsorcio = activeNiche.calculatorMode === 'consorcio';
  const firstCat = activeNiche.categories[0];

  const [category, setCategory] = useState(firstCat?.id ?? 'geral');
  const [creditAmount, setCreditAmount] = useState(firstCat?.defaultValue ?? 10000);
  const [termMonths, setTermMonths] = useState(firstCat?.defaultTerm ?? 12);
  const [adminFeePercent, setAdminFeePercent] = useState(isConsorcio ? 16 : 0);
  const [reserveFundPercent, setReserveFundPercent] = useState(isConsorcio ? 2 : 0);
  const [bidPercent, setBidPercent] = useState(isConsorcio ? 30 : 20);
  const [embeddedBidPercent, setEmbeddedBidPercent] = useState(isConsorcio ? 15 : 0);
  const [selectedLeadId, setSelectedLeadId] = useState(leads[0]?.id ?? '');
  const [leadSearch, setLeadSearch] = useState('');

  const [saving, setSaving] = useState(false);
  const [generatingCard, setGeneratingCard] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [generatedCardUrl, setGeneratedCardUrl] = useState<string | null>(null);
  const [cardRevealKey, setCardRevealKey] = useState(0);

  useEffect(() => {
    const def = activeNiche.categories[0];
    if (def) {
      setCategory(def.id);
      setCreditAmount(def.defaultValue);
      setTermMonths(def.defaultTerm);
    }
    setAdminFeePercent(activeNiche.calculatorMode === 'consorcio' ? 16 : 0);
    setReserveFundPercent(activeNiche.calculatorMode === 'consorcio' ? 2 : 0);
    setBidPercent(activeNiche.calculatorMode === 'consorcio' ? 30 : 20);
    setEmbeddedBidPercent(activeNiche.calculatorMode === 'consorcio' ? 15 : 0);
    setGeneratedCardUrl(null);
    setFeedback(null);
    setLeadSearch('');
  }, [activeNiche.id]);

  // Keep selectedLeadId synchronized whenever the leads list changes
  useEffect(() => {
    if (leads.length === 0) {
      setSelectedLeadId('');
      return;
    }
    if (!leads.some((l) => l.id === selectedLeadId)) {
      setSelectedLeadId(leads[0].id);
    }
  }, [leads, selectedLeadId]);

  const filteredLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (lead) =>
        lead.name.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        (lead.category ?? '').toLowerCase().includes(q),
    );
  }, [leads, leadSearch]);

  const validation = useMemo(
    () =>
      validateSimulationInput(
        {
          category,
          creditAmount,
          termMonths,
          adminFeePercent,
          reserveFundPercent,
          bidPercent,
          embeddedBidPercent,
        },
        {
          mode: activeNiche.calculatorMode,
          defaultCategory: firstCat?.id ?? 'geral',
          defaultCreditAmount: firstCat?.defaultValue ?? 10000,
          defaultTermMonths: firstCat?.defaultTerm ?? 12,
        },
      ),
    [
      activeNiche.calculatorMode,
      firstCat?.id,
      firstCat?.defaultValue,
      firstCat?.defaultTerm,
      category,
      creditAmount,
      termMonths,
      adminFeePercent,
      reserveFundPercent,
      bidPercent,
      embeddedBidPercent,
    ],
  );

  const result = useMemo(
    () =>
      calculateConsortiumSimulation({
        mode: activeNiche.calculatorMode,
        category,
        creditAmount,
        termMonths,
        adminFeePercent,
        reserveFundPercent,
        bidPercent,
        embeddedBidPercent,
      }),
    [
      activeNiche.calculatorMode,
      category,
      creditAmount,
      termMonths,
      adminFeePercent,
      reserveFundPercent,
      bidPercent,
      embeddedBidPercent,
    ],
  );

  const applyPreset = (catId: string) => {
    const found = activeNiche.categories.find((c) => c.id === catId);
    if (!found) return;
    setCategory(found.id);
    setCreditAmount(found.defaultValue);
    setTermMonths(found.defaultTerm);
    setFeedback(null);
  };

  const currentCatLabel =
    activeNiche.categories.find((c) => c.id === category)?.label ?? category;

  const activeLead =
    filteredLeads.find((l) => l.id === selectedLeadId) ??
    leads.find((l) => l.id === selectedLeadId) ??
    filteredLeads[0] ??
    leads[0];

  const handleCopyProposal = async () => {
    if (!validation.ok) {
      setFeedback({ kind: 'error', text: validation.error });
      return;
    }
    const text = buildSimulationWhatsappText({
      nicheName: activeNiche.name,
      categoryLabel: currentCatLabel,
      isConsorcio,
      result,
      leadName: activeLead?.name,
    });
    const ok = await safeCopyToClipboard(text);
    if (!ok) {
      setFeedback({
        kind: 'error',
        text: 'Não foi possível copiar automaticamente. Verifique as permissões do navegador.',
      });
      return;
    }
    setCopied(true);
    setFeedback({ kind: 'success', text: 'Texto da proposta copiado para a área de transferência.' });
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAttachText = async () => {
    if (!validation.ok) {
      setFeedback({ kind: 'error', text: validation.error });
      return;
    }
    const targetId = activeLead?.id;
    if (!targetId) {
      setFeedback({ kind: 'error', text: 'Selecione um contato do CRM antes de salvar a proposta.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const summary = isConsorcio
        ? `Simulação ${currentCatLabel} enviada: Carta ${formatBRL(
            result.creditAmount,
          )} em ${result.termMonths}x · Parcela integral ${formatBRL(
            result.fullInstallment,
          )} (meia parcela ${formatBRL(result.halfInstallment)}) · Lance total ${formatBRL(
            result.totalBidValue,
          )} · Carta líquida ${formatBRL(result.netCreditLetter)}.`
        : `Proposta ${currentCatLabel} (${activeNiche.name}): Valor ${formatBRL(
            result.totalPayable,
          )} em ${result.termMonths}x de ${formatBRL(
            result.fullInstallment,
          )} · À vista no PIX (10% off): ${formatBRL(result.halfInstallment)} · Entrada/Sinal: ${formatBRL(
            result.totalBidValue,
          )}.`;
      await onAttachProposal(targetId, result.creditAmount, result.termMonths, summary);
      setFeedback({
        kind: 'success',
        text: `Proposta em texto registrada no histórico de ${activeLead?.name ?? 'lead'}.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Falha ao salvar resumo da proposta no histórico do lead.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePngCard = async () => {
    if (!validation.ok) {
      setFeedback({ kind: 'error', text: validation.error });
      return;
    }
    const targetId = activeLead?.id;
    if (!targetId) {
      setFeedback({ kind: 'error', text: 'Selecione um contato do CRM antes de gerar o card.' });
      return;
    }
    setGeneratingCard(true);
    setFeedback(null);
    try {
      const res = await onGenerateCard({
        leadId: targetId,
        ...validation.value,
      });
      setGeneratedCardUrl(res.imageUrl);
      setCardRevealKey((prev) => prev + 1);
      setFeedback({
        kind: 'success',
        text: res.whatsappDelivered
          ? `Card PNG enviado diretamente no WhatsApp de ${activeLead?.name ?? 'lead'} via Baileys!`
          : `Card PNG gerado e salvo na conversa de ${activeLead?.name ?? 'lead'} (conecte o Baileys para entrega automática).`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao gerar card PNG da proposta.',
      });
    } finally {
      setGeneratingCard(false);
    }
  };

  const termPresets = isConsorcio ? [60, 120, 180, 200] : [3, 6, 12, 24];
  const bidPresets = isConsorcio ? [20, 30, 40, 50] : [0, 10, 20, 30];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-6 crm-card-enter crm-enter-delay-0">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isConsorcio
                ? 'Simulador de carta de crédito'
                : `Gerador de orçamento — ${activeNiche.name}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ajuste os parâmetros comerciais e gere um Card PNG ou copie o texto pronto para envio
              no WhatsApp.
            </p>
          </div>

          <div
            className="flex flex-wrap gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit max-w-full"
            role="tablist"
            aria-label="Categoria da proposta"
          >
            {activeNiche.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={category === cat.id}
                onClick={() => applyPreset(cat.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  category === cat.id
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="sim-credit"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {activeNiche.valueLabel} (R$)
              </label>
              <input
                id="sim-credit"
                type="number"
                min={isConsorcio ? 10000 : 10}
                max={50000000}
                step={isConsorcio ? 5000 : 100}
                value={Number.isNaN(creditAmount) ? '' : creditAmount}
                onChange={(e) => setCreditAmount(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="sim-term"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {activeNiche.termLabel}
                </label>
                <div className="flex items-center gap-1">
                  {termPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTermMonths(preset)}
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded cursor-pointer transition-colors ${
                        termMonths === preset
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {preset}x
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="sim-term"
                type="number"
                min={isConsorcio ? 12 : 1}
                max={240}
                value={Number.isNaN(termMonths) ? '' : termMonths}
                onChange={(e) => setTermMonths(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sim-admin-fee"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {activeNiche.defaultFeeLabel}
              </label>
              <input
                id="sim-admin-fee"
                type="number"
                min={-50}
                max={50}
                step={0.5}
                value={Number.isNaN(adminFeePercent) ? '' : adminFeePercent}
                onChange={(e) =>
                  setAdminFeePercent(e.target.value === '' ? 0 : Number(e.target.value))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="sim-bid"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {isConsorcio ? 'Lance total ofertado (%)' : 'Sinal / Entrada (%)'}
                </label>
                <div className="flex items-center gap-1">
                  {bidPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBidPercent(preset)}
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded cursor-pointer transition-colors ${
                        bidPercent === preset
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="sim-bid"
                type="number"
                min={0}
                max={80}
                step={1}
                value={Number.isNaN(bidPercent) ? '' : bidPercent}
                onChange={(e) => setBidPercent(e.target.value === '' ? 0 : Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {isConsorcio && (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sim-reserve"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Fundo de reserva (%)
                  </label>
                  <input
                    id="sim-reserve"
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={Number.isNaN(reserveFundPercent) ? '' : reserveFundPercent}
                    onChange={(e) =>
                      setReserveFundPercent(e.target.value === '' ? 0 : Number(e.target.value))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sim-embedded"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Lance embutido da carta (máx. 30%)
                  </label>
                  <input
                    id="sim-embedded"
                    type="number"
                    min={0}
                    max={30}
                    step={1}
                    value={Number.isNaN(embeddedBidPercent) ? '' : embeddedBidPercent}
                    onChange={(e) =>
                      setEmbeddedBidPercent(e.target.value === '' ? 0 : Number(e.target.value))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </>
            )}
          </div>

          {!validation.ok && (
            <p
              role="alert"
              className="flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3.5 py-2.5"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {validation.error}
            </p>
          )}
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-5 crm-card-enter crm-enter-delay-2">
          <div key={category} className="space-y-5 proposal-metric-shift">
            <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isConsorcio
                    ? `Parcela integral (${result.termMonths}x)`
                    : `Parcela (${result.termMonths}x)`}
                </p>
                <p
                  className="mt-1 text-3xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                  data-testid="sim-full-installment"
                >
                  {formatBRL(result.fullInstallment)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {isConsorcio ? 'Meia parcela' : 'À vista PIX (-10%)'}
                </p>
                <p
                  className="mt-1 text-lg font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums"
                  data-testid="sim-half-installment"
                >
                  {formatBRL(result.halfInstallment)}
                </p>
              </div>
            </div>

            <dl className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-600 dark:text-slate-400">
                  Total com condições ({result.totalRatePercent}%)
                </dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {formatBRL(result.totalPayable)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-600 dark:text-slate-400">
                  {isConsorcio ? 'Lance total ofertado' : 'Entrada / Sinal'}
                </dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {formatBRL(result.totalBidValue)}
                </dd>
              </div>
              {isConsorcio && (
                <div className="py-2.5 flex justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-400">Lance embutido (descontado)</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatBRL(result.embeddedBidValue)}
                  </dd>
                </div>
              )}
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-600 dark:text-slate-400">
                  {isConsorcio ? 'Carta líquida disponível' : 'Saldo restante a parcelar'}
                </dt>
                <dd
                  className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400"
                  data-testid="sim-net-credit"
                >
                  {formatBRL(result.netCreditLetter)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <dt className="text-slate-600 dark:text-slate-400">
                  {isConsorcio ? 'Parcela estimada pós-lance' : 'Parcela do saldo após entrada'}
                </dt>
                <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {formatBRL(result.postBidInstallment)}
                </dd>
              </div>
            </dl>
          </div>

          <button
            type="button"
            disabled={!validation.ok}
            onClick={() => void handleCopyProposal()}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Proposta copiada!' : 'Copiar texto pronto para WhatsApp'}
          </button>

          {leads.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="sim-target-lead"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Enviar proposta para contato do CRM
                </label>
                {leads.length > 4 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <label htmlFor="sim-lead-search" className="sr-only">
                      Filtrar contatos do CRM
                    </label>
                    <input
                      id="sim-lead-search"
                      type="text"
                      value={leadSearch}
                      onChange={(e) => setLeadSearch(e.target.value)}
                      placeholder="Filtrar lead por nome ou telefone..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                    />
                  </div>
                )}
                <select
                  id="sim-target-lead"
                  value={activeLead?.id ?? ''}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {filteredLeads.length === 0 ? (
                    <option value="">Nenhum contato encontrado</option>
                  ) : (
                    filteredLeads.map((lead) => (
                      <option key={lead.id} value={lead.id}>
                        {lead.name} ({lead.phone})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={generatingCard || !validation.ok || !activeLead}
                  onClick={() => void handleGeneratePngCard()}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  {generatingCard
                    ? 'Gerando PNG...'
                    : whatsappConnected
                      ? 'Enviar Card PNG no WhatsApp'
                      : 'Gerar Card PNG no Chat'}
                </button>

                <button
                  type="button"
                  disabled={saving || !validation.ok || !activeLead}
                  onClick={() => void handleAttachText()}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {saving ? 'Registrando...' : 'Salvar resumo em texto'}
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              className={`flex items-center justify-between gap-2 text-xs font-medium rounded-lg px-3 py-2 border ${
                feedback.kind === 'error'
                  ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
              }`}
            >
              <span className="flex items-center gap-1.5">
                {feedback.kind === 'error' ? (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                ) : (
                  <Check className="w-4 h-4 shrink-0" />
                )}
                {feedback.text}
              </span>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => setFeedback(null)}
                className="p-0.5 hover:opacity-70 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>
      </div>

      {generatedCardUrl && (
        <section
          key={cardRevealKey}
          data-testid="generated-proposal-card"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-3 proposal-card-reveal"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Card PNG da proposta gerado
            </h3>
            <a
              href={generatedCardUrl}
              download="proposta-comercial.png"
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline transition-colors"
            >
              Baixar imagem PNG
            </a>
          </div>
          <img
            src={generatedCardUrl}
            alt="Prévia do card PNG da proposta comercial"
            className="w-full max-w-2xl rounded-lg border border-slate-200 dark:border-slate-700 transition-transform duration-300 ease-out hover:scale-[1.005]"
          />
        </section>
      )}
    </div>
  );
}
