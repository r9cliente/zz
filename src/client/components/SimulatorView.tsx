import { useMemo, useState } from 'react';
import { Check, Send } from 'lucide-react';
import {
  calculateConsortiumSimulation,
  formatBRL,
  type ConsortiumCategory,
  type Lead,
} from '../../shared/consortium';
import { CATEGORY_LABELS } from './LeadsView';

interface SimulatorViewProps {
  leads: Lead[];
  onAttachProposal: (leadId: string, creditAmount: number, termMonths: number, summary: string) => Promise<void>;
}

const CATEGORY_PRESETS: Record<
  ConsortiumCategory,
  { credit: number; term: number; adminFee: number; reserveFund: number }
> = {
  imovel: { credit: 350000, term: 180, adminFee: 16, reserveFund: 2 },
  automovel: { credit: 120000, term: 84, adminFee: 14, reserveFund: 1.5 },
  pesados: { credit: 500000, term: 120, adminFee: 15, reserveFund: 2 },
  servicos: { credit: 50000, term: 48, adminFee: 18, reserveFund: 1 },
};

export function SimulatorView({ leads, onAttachProposal }: SimulatorViewProps) {
  const [category, setCategory] = useState<ConsortiumCategory>('imovel');
  const [creditAmount, setCreditAmount] = useState(350000);
  const [termMonths, setTermMonths] = useState(180);
  const [adminFeePercent, setAdminFeePercent] = useState(16);
  const [reserveFundPercent, setReserveFundPercent] = useState(2);
  const [bidPercent, setBidPercent] = useState(30);
  const [embeddedBidPercent, setEmbeddedBidPercent] = useState(15);
  const [selectedLeadId, setSelectedLeadId] = useState(leads[0]?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const result = useMemo(
    () =>
      calculateConsortiumSimulation({
        category,
        creditAmount,
        termMonths,
        adminFeePercent,
        reserveFundPercent,
        bidPercent,
        embeddedBidPercent,
      }),
    [category, creditAmount, termMonths, adminFeePercent, reserveFundPercent, bidPercent, embeddedBidPercent],
  );

  const applyPreset = (nextCategory: ConsortiumCategory) => {
    const preset = CATEGORY_PRESETS[nextCategory];
    setCategory(nextCategory);
    setCreditAmount(preset.credit);
    setTermMonths(preset.term);
    setAdminFeePercent(preset.adminFee);
    setReserveFundPercent(preset.reserveFund);
    setSavedMessage(null);
  };

  const handleAttach = async () => {
    const targetId = selectedLeadId || leads[0]?.id;
    if (!targetId) return;
    setSaving(true);
    setSavedMessage(null);
    try {
      const summary = `Simulação ${CATEGORY_LABELS[category]} enviada: Carta ${formatBRL(
        result.creditAmount,
      )} em ${result.termMonths}x · Parcela integral ${formatBRL(
        result.fullInstallment,
      )} (meia parcela ${formatBRL(result.halfInstallment)}) · Lance total ${formatBRL(
        result.totalBidValue,
      )} (embutido ${formatBRL(result.embeddedBidValue)} + recurso próprio ${formatBRL(
        result.ownResourceBidValue,
      )}) · Carta líquida ${formatBRL(result.netCreditLetter)}.`;
      await onAttachProposal(targetId, result.creditAmount, result.termMonths, summary);
      const lead = leads.find((l) => l.id === targetId);
      setSavedMessage(`Simulação registrada no histórico de ${lead?.name ?? 'lead'} e estágio atualizado.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">Parâmetros da carta de crédito</h2>
          <p className="text-xs text-slate-500">
            Calcule parcelas integrais, meia parcela e composição de lance livre + lance embutido em tempo real.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg w-fit" role="tablist" aria-label="Segmento do consórcio">
          {(Object.keys(CATEGORY_PRESETS) as ConsortiumCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={category === cat}
              onClick={() => applyPreset(cat)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                category === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="sim-credit" className="block text-xs font-medium text-slate-700">
              Valor do crédito (R$)
            </label>
            <input
              id="sim-credit"
              type="number"
              min={10000}
              step={5000}
              value={creditAmount}
              onChange={(e) => setCreditAmount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sim-term" className="block text-xs font-medium text-slate-700">
              Prazo (meses)
            </label>
            <input
              id="sim-term"
              type="number"
              min={12}
              max={240}
              step={6}
              value={termMonths}
              onChange={(e) => setTermMonths(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sim-admin-fee" className="block text-xs font-medium text-slate-700">
              Taxa de administração total (%)
            </label>
            <input
              id="sim-admin-fee"
              type="number"
              min={0}
              max={40}
              step={0.5}
              value={adminFeePercent}
              onChange={(e) => setAdminFeePercent(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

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
            <label htmlFor="sim-bid" className="block text-xs font-medium text-slate-700">
              Lance total ofertado (%)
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
        </div>
      </section>

      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex items-baseline justify-between border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Parcela integral ({result.termMonths}x)</p>
            <p className="mt-1 text-3xl font-semibold text-slate-900 font-mono tabular-nums" data-testid="sim-full-installment">
              {formatBRL(result.fullInstallment)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium text-slate-500">Meia parcela</p>
            <p className="mt-1 text-lg font-semibold text-emerald-700 font-mono tabular-nums" data-testid="sim-half-installment">
              {formatBRL(result.halfInstallment)}
            </p>
          </div>
        </div>

        <dl className="divide-y divide-slate-200 text-sm">
          <div className="py-2.5 flex justify-between">
            <dt className="text-slate-600">Total com taxas ({result.totalRatePercent}%)</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">{formatBRL(result.totalPayable)}</dd>
          </div>
          <div className="py-2.5 flex justify-between">
            <dt className="text-slate-600">Lance total ofertado</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">{formatBRL(result.totalBidValue)}</dd>
          </div>
          <div className="py-2.5 flex justify-between">
            <dt className="text-slate-600">Lance embutido (descontado da carta)</dt>
            <dd className="font-mono tabular-nums text-slate-700">{formatBRL(result.embeddedBidValue)}</dd>
          </div>
          <div className="py-2.5 flex justify-between">
            <dt className="text-slate-600">Lance com recurso próprio / FGTS</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">{formatBRL(result.ownResourceBidValue)}</dd>
          </div>
          <div className="py-2.5 flex justify-between">
            <dt className="text-slate-600">Carta líquida disponível na contemplação</dt>
            <dd className="font-mono tabular-nums font-semibold text-emerald-700" data-testid="sim-net-credit">
              {formatBRL(result.netCreditLetter)}
            </dd>
          </div>
          <div className="py-2.5 flex justify-between">
            <dt className="text-slate-600">Parcela estimada após abatimento do lance</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">{formatBRL(result.postBidInstallment)}</dd>
          </div>
        </dl>

        {leads.length > 0 && (
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="sim-target-lead" className="block text-xs font-medium text-slate-700">
                Enviar proposta para lead do CRM
              </label>
              <select
                id="sim-target-lead"
                value={selectedLeadId || leads[0]?.id}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {leads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {lead.name} ({CATEGORY_LABELS[lead.category]})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAttach()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {saving ? 'Registrando proposta...' : 'Gerar proposta no CRM'}
            </button>

            {savedMessage && (
              <p className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                <Check className="w-4 h-4 shrink-0" />
                {savedMessage}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
