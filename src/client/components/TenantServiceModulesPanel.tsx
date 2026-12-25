import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Handshake,
  X,
} from 'lucide-react';
import {
  SUBSCRIPTION_STATUS_LABELS,
  TAX_REGIME_LABELS,
  type TaxRegimeType,
  type TenantServiceOfferPublic,
} from '../../shared/serviceModuleExperiments';
import {
  fetchTenantServiceOffersApi,
  subscribeTenantServiceModuleApi,
} from '../api';

function formatBRL(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export interface TenantServiceModulesPanelProps {
  onNotify?: (message: string) => void;
}

export const TenantServiceModulesPanel: React.FC<TenantServiceModulesPanelProps> = ({
  onNotify,
}) => {
  const [offers, setOffers] = useState<TenantServiceOfferPublic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedOffer, setSelectedOffer] = useState<TenantServiceOfferPublic | null>(null);
  const [taxRegime, setTaxRegime] = useState<TaxRegimeType>('simples');
  const [cnpj, setCnpj] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [preferredPartnerId, setPreferredPartnerId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTenantServiceOffersApi();
      setOffers(res.offers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar serviços adicionais.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openModal = (offer: TenantServiceOfferPublic) => {
    setSelectedOffer(offer);
    setPreferredPartnerId(offer.partnerOptions[0]?.id ?? '');
    setModalError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOffer) return;
    setSubmitting(true);
    setModalError(null);
    try {
      const res = await subscribeTenantServiceModuleApi(selectedOffer.moduleId, {
        taxRegime,
        cnpj,
        contactWhatsapp: whatsapp,
        preferredPartnerId: preferredPartnerId || undefined,
        notes,
      });
      setOffers((prev) =>
        prev.map((item) => (item.moduleId === res.offer.moduleId ? res.offer : item)),
      );
      setSelectedOffer(null);
      setCnpj('');
      setWhatsapp('');
      setNotes('');
      onNotify?.('Solicitação do módulo registrada com sucesso!');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Erro ao enviar solicitação.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && offers.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
        Carregando módulos de serviço disponíveis para sua empresa...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {offers.length === 0 && !loading && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
          Nenhum módulo de serviço adicional disponível no momento.
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-5">
        {offers.map((offer) => {
          const isInternal = offer.assignedMode === 'in_house';
          const existing = offer.existingSubscription;
          return (
            <div
              key={offer.moduleId}
              className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col lg:flex-row gap-8 items-start justify-between"
            >
              <div className="space-y-4 flex-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {isInternal ? (
                    <Building2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <Handshake className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {offer.categoryLabel} · {offer.fulfillmentBadge}
                  </span>
                </div>

                <div className="space-y-2">
                  <h3 className="text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">
                    {offer.offerTitle}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                    {offer.offerSubtitle}
                  </p>
                </div>

                <ul className="grid sm:grid-cols-2 gap-2.5 pt-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  {offer.includedFeatures.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                {!isInternal && offer.partnerOptions.length > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                    Escritórios disponíveis na rede:{' '}
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {offer.partnerOptions.map((p) => `${p.name} (${p.city})`).join(' · ')}
                    </span>
                  </p>
                )}
              </div>

              <div className="w-full lg:w-72 shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-5 space-y-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Investimento mensal</p>
                  <p className="text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white tabular-nums">
                    {formatBRL(offer.monthlyPriceBRL)}
                    <span className="text-sm font-medium text-slate-500">/mês</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {offer.billingLabel}
                  </p>
                </div>

                {existing ? (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 space-y-1.5 text-xs">
                    <p className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Status: {SUBSCRIPTION_STATUS_LABELS[existing.status]}
                    </p>
                    <p className="text-emerald-900/80 dark:text-emerald-200/80">
                      Regime: {TAX_REGIME_LABELS[existing.taxRegime]}
                    </p>
                    {existing.assignedPartnerName && (
                      <p className="text-emerald-900/80 dark:text-emerald-200/80">
                        Escritório: {existing.assignedPartnerName}
                      </p>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openModal(offer)}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {isInternal ? 'Adicionar ao meu plano' : 'Conectar com escritório'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {selectedOffer &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Solicitar ${selectedOffer.name}`}
              className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {selectedOffer.fulfillmentBadge}
                  </p>
                  <h4 className="text-lg font-extrabold text-slate-950 dark:text-white">
                    {selectedOffer.offerTitle}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOffer(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <label className="space-y-1 block text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Regime tributário atual
                  </span>
                  <select
                    value={taxRegime}
                    onChange={(e) => setTaxRegime(e.target.value as TaxRegimeType)}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    {Object.entries(TAX_REGIME_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      WhatsApp com DDD
                    </span>
                    <input
                      type="tel"
                      required
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="(11) 99999-8888"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </label>
                  <label className="space-y-1 block text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      CNPJ (opcional)
                    </span>
                    <input
                      type="text"
                      value={cnpj}
                      onChange={(e) => setCnpj(e.target.value)}
                      placeholder="00.000.000/0001-00"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </label>
                </div>

                {selectedOffer.assignedMode === 'partner_bridge' &&
                  selectedOffer.partnerOptions.length > 0 && (
                    <label className="space-y-1 block text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Escritório parceiro de preferência
                      </span>
                      <select
                        value={preferredPartnerId}
                        onChange={(e) => setPreferredPartnerId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                      >
                        {selectedOffer.partnerOptions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.city})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                <label className="space-y-1 block text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Observações (opcional)
                  </span>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ex: trocar de contador, abrir empresa, organizar notas..."
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </label>

                {modalError && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {modalError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedOffer(null)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    {submitting ? 'Enviando...' : 'Confirmar solicitação'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
