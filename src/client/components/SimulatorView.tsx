import { useEffect, useMemo, useState } from 'react';
import { Check, Image as ImageIcon, Send } from 'lucide-react';
import { calculateConsortiumSimulation, formatBRL, type Lead } from '../../shared/consortium';
import type { NichePreset } from '../../shared/niches';

interface SimulatorViewProps {
  activeNiche: NichePreset;
  leads: Lead[];
  whatsappConnected: boolean;
  onAttachProposal: (leadId: string, creditAmount: number, termMonths: number, summary: string) => Promise<void>;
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
  const [saving, setSaving] = useState(false);
  const [generatingCard, setGeneratingCard] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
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
    setSelectedLeadId(leads[0]?.id ?? '');
    setGeneratedCardUrl(null);
    setSavedMessage(null);
  }, [activeNiche.id]);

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
    setSavedMessage(null);
  };

  const currentCatLabel =
    activeNiche.categories.find((c) => c.id === category)?.label ?? category;

  const handleAttachText = async () => {
    const targetId = selectedLeadId || leads[0]?.id;
    if (!targetId) return;
    setSaving(true);
    setSavedMessage(null);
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
      const lead = leads.find((l) => l.id === targetId);
      setSavedMessage(`Proposta em texto registrada no histórico de ${lead?.name ?? 'lead'}.`);
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePngCard = async () => {
    const targetId = selectedLeadId || leads[0]?.id;
    if (!targetId) return;
    setGeneratingCard(true);
    setSavedMessage(null);
    try {
      const res = await onGenerateCard({
        leadId: targetId,
        category,
        creditAmount,
        termMonths,
        adminFeePercent,
        reserveFundPercent,
        bidPercent,
        embeddedBidPercent,
      });
      setGeneratedCardUrl(res.imageUrl);
      setCardRevealKey((prev) => prev + 1);
      const lead = leads.find((l) => l.id === targetId);
      setSavedMessage(
        res.whatsappDelivered
          ? `Card PNG enviado diretamente no WhatsApp de ${lead?.name ?? 'lead'} via Baileys!`
          : `Card PNG gerado e salvo na conversa de ${lead?.name ?? 'lead'} (conecte o Baileys para entrega automática).`,
      );
    } finally {
      setGeneratingCard(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-6 crm-card-enter crm-enter-delay-0">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900">
              {isConsorcio ? 'Simulador de carta de crédito' : `Gerador de orçamento — ${activeNiche.name}`}
            </h2>
            <p className="text-xs text-slate-500">
              Ajuste os parâmetros comerciais e gere um Card PNG pronto para envio automático no WhatsApp.
            </p>
          </div>

          <div
            className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg w-fit"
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
                  category === cat.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="sim-credit" className="block text-xs font-medium text-slate-700">
                {activeNiche.valueLabel} (R$)
              </label>
              <input
                id="sim-credit"
                type="number"
                min={10}
                step={isConsorcio ? 5000 : 100}
                value={creditAmount}
                onChange={(e) => setCreditAmount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sim-term" className="block text-xs font-medium text-slate-700">
                {activeNiche.termLabel}
              </label>
              <input
                id="sim-term"
                type="number"
                min={1}
                max={240}
                value={termMonths}
                onChange={(e) => setTermMonths(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sim-admin-fee" className="block text-xs font-medium text-slate-700">
                {activeNiche.defaultFeeLabel}
              </label>
              <input
                id="sim-admin-fee"
                type="number"
                min={-50}
                max={50}
                step={0.5}
                value={adminFeePercent}
                onChange={(e) => setAdminFeePercent(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sim-bid" className="block text-xs font-medium text-slate-700">
                {isConsorcio ? 'Lance total ofertado (%)' : 'Sinal / Entrada (%)'}
              </label>
              <input
                id="sim-bid"
                type="number"
                min={0}
                max={80}
                step={1}
                value={bidPercent}
                onChange={(e) => setBidPercent(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {isConsorcio && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="sim-reserve" className="block text-xs font-medium text-slate-700">
                    Fundo de reserva (%)
                  </label>
                  <input
                    id="sim-reserve"
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    value={reserveFundPercent}
                    onChange={(e) => setReserveFundPercent(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="sim-embedded" className="block text-xs font-medium text-slate-700">
                    Lance embutido da carta (máx. 30%)
                  </label>
                  <input
                    id="sim-embedded"
                    type="number"
                    min={0}
                    max={30}
                    step={1}
                    value={embeddedBidPercent}
                    onChange={(e) => setEmbeddedBidPercent(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5 crm-card-enter crm-enter-delay-2">
          <div
            key={category}
            className="space-y-5 proposal-metric-shift"
          >
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-4">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {isConsorcio ? `Parcela integral (${result.termMonths}x)` : `Parcela (${result.termMonths}x)`}
              </p>
              <p className="mt-1 text-3xl font-semibold text-slate-900 font-mono tabular-nums" data-testid="sim-full-installment">
                {formatBRL(result.fullInstallment)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-slate-500">
                {isConsorcio ? 'Meia parcela' : 'À vista PIX (-10%)'}
              </p>
              <p className="mt-1 text-lg font-semibold text-emerald-700 font-mono tabular-nums" data-testid="sim-half-installment">
                {formatBRL(result.halfInstallment)}
              </p>
            </div>
          </div>

          <dl className="divide-y divide-slate-200 text-sm">
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Total com condições ({result.totalRatePercent}%)</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">{formatBRL(result.totalPayable)}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">{isConsorcio ? 'Lance total ofertado' : 'Entrada / Sinal'}</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">{formatBRL(result.totalBidValue)}</dd>
            </div>
            {isConsorcio && (
              <div className="py-2.5 flex justify-between">
                <dt className="text-slate-600">Lance embutido (descontado)</dt>
                <dd className="font-mono tabular-nums text-slate-700">{formatBRL(result.embeddedBidValue)}</dd>
              </div>
            )}
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">
                {isConsorcio ? 'Carta líquida disponível' : 'Saldo restante a parcelar'}
              </dt>
              <dd className="font-mono tabular-nums font-semibold text-emerald-700" data-testid="sim-net-credit">
                {formatBRL(result.netCreditLetter)}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">
                {isConsorcio ? 'Parcela estimada pós-lance' : 'Parcela do saldo após entrada'}
              </dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">{formatBRL(result.postBidInstallment)}</dd>
            </div>
          </dl>
          </div>

          {leads.length > 0 && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="sim-target-lead" className="block text-xs font-medium text-slate-700">
                  Enviar proposta para contato do CRM
                </label>
                <select
                  id="sim-target-lead"
                  value={selectedLeadId || leads[0]?.id}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {leads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.name} ({lead.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={generatingCard}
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
                  disabled={saving}
                  onClick={() => void handleAttachText()}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {saving ? 'Registrando...' : 'Salvar resumo em texto'}
                </button>
              </div>

              {savedMessage && (
                <p className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium crm-jump-enter">
                  <Check className="w-4 h-4 shrink-0" />
                  {savedMessage}
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {generatedCardUrl && (
        <section
          key={cardRevealKey}
          data-testid="generated-proposal-card"
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-3 proposal-card-reveal"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Card PNG da proposta gerado</h3>
            <a
              href={generatedCardUrl}
              download="proposta-comercial.png"
              className="text-xs font-medium text-emerald-700 hover:underline transition-colors"
            >
              Baixar imagem PNG
            </a>
          </div>
          <img
            src={generatedCardUrl}
            alt="Prévia do card PNG da proposta comercial"
            className="w-full max-w-2xl rounded-lg border border-slate-200 transition-transform duration-300 ease-out hover:scale-[1.005]"
          />
        </section>
      )}
    </div>
  );
}
