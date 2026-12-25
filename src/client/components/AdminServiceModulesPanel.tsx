import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Handshake,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
  Users,
} from 'lucide-react';
import {
  SUBSCRIPTION_STATUS_LABELS,
  TAX_REGIME_LABELS,
  type ServiceExperimentMode,
  type ServiceFulfillmentMode,
  type ServiceSubscriptionStatus,
} from '../../shared/serviceModuleExperiments';
import {
  addAdminServicePartnerApi,
  deleteAdminServicePartnerApi,
  fetchAdminServiceModulesApi,
  setAdminTenantServiceOverrideApi,
  toggleAdminServicePartnerApi,
  updateAdminServiceModuleConfigApi,
  updateAdminServiceSubscriptionApi,
  type AdminServiceModulesPayload,
} from '../api';

function formatBRL(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export interface AdminServiceModulesPanelProps {
  tenants?: Array<{ id: string; companyName: string }>;
}

export const AdminServiceModulesPanel: React.FC<AdminServiceModulesPanelProps> = ({
  tenants = [],
}) => {
  const [data, setData] = useState<AdminServiceModulesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Editable config draft
  const [experimentMode, setExperimentMode] = useState<ServiceExperimentMode>('ab_test');
  const [splitPct, setSplitPct] = useState(50);
  const [ihPrice, setIhPrice] = useState(297);
  const [ihFixedCost, setIhFixedCost] = useState(3500);
  const [ihVarCost, setIhVarCost] = useState(65);
  const [ihLeadName, setIhLeadName] = useState('');
  const [ihLeadCrc, setIhLeadCrc] = useState('');
  const [pbPrice, setPbPrice] = useState(249);
  const [pbCommissionPct, setPbCommissionPct] = useState(20);
  const [pbPayoutDays, setPbPayoutDays] = useState(7);

  // Add partner form
  const [partnerName, setPartnerName] = useState('');
  const [partnerCrc, setPartnerCrc] = useState('');
  const [partnerCity, setPartnerCity] = useState('');
  const [partnerWhatsapp, setPartnerWhatsapp] = useState('');
  const [partnerSpecialties, setPartnerSpecialties] = useState('');

  // Quick tenant override test selector
  const [overrideTenantId, setOverrideTenantId] = useState('');

  const hydrateDraft = (payload: AdminServiceModulesPayload) => {
    const mod = payload.modules[0];
    if (!mod) return;
    setExperimentMode(mod.experimentMode);
    setSplitPct(mod.inHouseSplitPercent);
    setIhPrice(mod.inHouse.monthlyPriceBRL);
    setIhFixedCost(mod.inHouse.fixedMonthlyCostBRL);
    setIhVarCost(mod.inHouse.variableCostPerTenantBRL);
    setIhLeadName(mod.inHouse.leadAccountantName);
    setIhLeadCrc(mod.inHouse.leadAccountantCrc);
    setPbPrice(mod.partnerBridge.partnerMonthlyPriceBRL);
    setPbCommissionPct(mod.partnerBridge.platformCommissionPercent);
    setPbPayoutDays(mod.partnerBridge.payoutReleaseDays);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchAdminServiceModulesApi();
      setData(payload);
      hydrateDraft(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar módulos e teste A/B.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!overrideTenantId && tenants.length > 0) {
      setOverrideTenantId(tenants[0].id);
    }
  }, [overrideTenantId, tenants]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3200);
  };

  const activeModule = data?.modules[0];
  const scorecard = data?.scorecards[0];

  const handleSaveConfig = async (modeOverride?: ServiceExperimentMode) => {
    if (!activeModule) return;
    setSaving(true);
    setError(null);
    try {
      const nextMode = modeOverride ?? experimentMode;
      const updated = await updateAdminServiceModuleConfigApi(activeModule.id, {
        experimentMode: nextMode,
        inHouseSplitPercent: splitPct,
        inHouse: {
          monthlyPriceBRL: ihPrice,
          fixedMonthlyCostBRL: ihFixedCost,
          variableCostPerTenantBRL: ihVarCost,
          leadAccountantName: ihLeadName,
          leadAccountantCrc: ihLeadCrc,
        },
        partnerBridge: {
          partnerMonthlyPriceBRL: pbPrice,
          platformCommissionPercent: pbCommissionPct,
          payoutReleaseDays: pbPayoutDays,
        },
      });
      setData(updated);
      hydrateDraft(updated);
      showNotice('Configuração da modalidade salva e ativa em produção.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configuração.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModule) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await addAdminServicePartnerApi(activeModule.id, {
        name: partnerName,
        crcOrLicense: partnerCrc,
        city: partnerCity,
        whatsapp: partnerWhatsapp,
        specialties: partnerSpecialties,
      });
      setData(updated);
      setPartnerName('');
      setPartnerCrc('');
      setPartnerCity('');
      setPartnerWhatsapp('');
      setPartnerSpecialties('');
      showNotice('Escritório parceiro adicionado à rede.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar parceiro.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePartner = async (partnerId: string, active: boolean) => {
    if (!activeModule) return;
    try {
      const updated = await toggleAdminServicePartnerApi(activeModule.id, partnerId, active);
      setData(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar parceiro.');
    }
  };

  const handleDeletePartner = async (partnerId: string) => {
    if (!activeModule) return;
    try {
      const updated = await deleteAdminServicePartnerApi(activeModule.id, partnerId);
      setData(updated);
      showNotice('Escritório parceiro removido.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover parceiro.');
    }
  };

  const handleUpdateSubStatus = async (subId: string, status: ServiceSubscriptionStatus) => {
    try {
      const updated = await updateAdminServiceSubscriptionApi(subId, { status });
      setData(updated);
      showNotice('Status da contratação atualizado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    }
  };

  const handleSetOverride = async (mode: ServiceFulfillmentMode | 'auto') => {
    if (!activeModule || !overrideTenantId) return;
    try {
      const updated = await setAdminTenantServiceOverrideApi(activeModule.id, overrideTenantId, mode);
      setData(updated);
      showNotice(
        mode === 'auto'
          ? 'Tenant voltou ao sorteio automático do teste A/B.'
          : `Tenant fixado em ${mode === 'in_house' ? 'Operação Própria' : 'Ponte / Comissão'} para teste.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao definir teste manual.');
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
        Carregando experimento das modalidades de serviço...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Experiment Mode Switch */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold tracking-tight text-slate-950 dark:text-white flex items-center gap-2">
              <Scale className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Módulo Contador · Operação Própria vs Ponte / Comissão
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Alterne em produção entre contratar contador interno, atuar apenas como ponte por
              comissão ou rodar um teste A/B simultâneo medindo margem líquida real.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Atualizar dados
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-2.5">
          {(
            [
              {
                key: 'ab_test',
                title: 'Teste A/B em Produção',
                desc: 'Divide os tenants entre Própria e Ponte para comparar margem real.',
              },
              {
                key: 'partner_bridge_only',
                title: 'Somente Ponte (Comissão)',
                desc: 'Zero contratação fixa. Conecta tenants a escritórios parceiros.',
              },
              {
                key: 'in_house_only',
                title: 'Somente Operação Própria',
                desc: 'Contabilidade integrada ao plano com contador interno.',
              },
            ] as Array<{ key: ServiceExperimentMode; title: string; desc: string }>
          ).map((item) => {
            const active = experimentMode === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setExperimentMode(item.key);
                  void handleSaveConfig(item.key);
                }}
                className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-950 dark:text-white">
                    {item.title}
                  </span>
                  {active && <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>

        {experimentMode === 'ab_test' && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
              <span>Divisão automática do tráfego</span>
              <span>
                {splitPct}% Operação Própria · {100 - splitPct}% Ponte / Comissão
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={splitPct}
              onChange={(e) => setSplitPct(Number(e.target.value))}
              className="w-full h-2 rounded-lg bg-slate-200 dark:bg-slate-800 appearance-none cursor-pointer accent-emerald-600"
            />
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}
      </div>

      {/* Live Side-by-Side Comparison Scorecard */}
      {scorecard && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-emerald-400">
                Leitura financeira atual do experimento
              </p>
              <h4 className="text-xl font-extrabold tracking-tight tabular-nums">
                {scorecard.recommendationHeadline}
              </h4>
              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                {scorecard.recommendationDetail}
              </p>
              <p className="text-xs text-slate-400 pt-1">{scorecard.sampleConfidenceNote}</p>
            </div>
            <div className="shrink-0 rounded-xl border border-slate-800 bg-slate-900 px-5 py-4 text-right">
              <p className="text-xs text-slate-400">Ponto de equilíbrio (Própria)</p>
              <p className="text-3xl font-extrabold tracking-tight text-white tabular-nums mt-0.5">
                {scorecard.breakevenTenants !== null ? `${scorecard.breakevenTenants} tenants` : 'Inviável'}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">para superar a comissão da Ponte</p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {[scorecard.inHouse, scorecard.partnerBridge].map((cohort) => {
              const isWinner = scorecard.currentWinningMode === cohort.mode;
              const isPositive = cohort.netMonthlyProfitBRL >= 0;
              return (
                <div
                  key={cohort.mode}
                  className={`rounded-xl border p-5 sm:p-6 bg-white dark:bg-slate-900 space-y-4 ${
                    isWinner
                      ? 'border-emerald-600 dark:border-emerald-500'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {cohort.mode === 'in_house' ? (
                        <Building2 className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                      ) : (
                        <Handshake className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <div>
                        <h4 className="text-base font-bold text-slate-950 dark:text-white">
                          {cohort.label}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {cohort.impressionsCount} visualizações · {cohort.leadsCount} solicitações ·{' '}
                          {cohort.conversionRatePercent}% conversão
                        </p>
                      </div>
                    </div>
                    {isWinner && (
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        Líder atual
                      </span>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Lucro líquido mensal estimado
                    </p>
                    <p
                      className={`text-3xl font-extrabold tracking-tight tabular-nums ${
                        isPositive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatBRL(cohort.netMonthlyProfitBRL)}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs sm:text-sm pt-2 border-t border-slate-100 dark:border-slate-800 tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">Tenants ativos</span>
                    <span className="text-right font-semibold text-slate-900 dark:text-slate-100">
                      {cohort.activeCount}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">Receita da plataforma</span>
                    <span className="text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatBRL(cohort.platformGrossRevenueBRL)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">Custo fixo (equipe)</span>
                    <span className="text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatBRL(cohort.fixedCostAllocatedBRL)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">Custo variável total</span>
                    <span className="text-right font-semibold text-slate-900 dark:text-slate-100">
                      {formatBRL(cohort.variableCostTotalBRL)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">Margem líquida</span>
                    <span className="text-right font-semibold text-slate-900 dark:text-slate-100">
                      {cohort.netMarginPercent}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Economics Config Forms */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <h4 className="text-sm font-bold text-slate-950 dark:text-white">
            Parâmetros · Operação Própria (com contador contratado)
          </h4>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Preço mensal ao tenant (R$)</span>
              <input
                type="number"
                value={ihPrice}
                onChange={(e) => setIhPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Custo fixo mensal contador (R$)</span>
              <input
                type="number"
                value={ihFixedCost}
                onChange={(e) => setIhFixedCost(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Custo variável / tenant (R$)</span>
              <input
                type="number"
                value={ihVarCost}
                onChange={(e) => setIhVarCost(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Registro CRC</span>
              <input
                type="text"
                value={ihLeadCrc}
                onChange={(e) => setIhLeadCrc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>
            <label className="space-y-1 block sm:col-span-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Contador responsável interno</span>
              <input
                type="text"
                value={ihLeadName}
                onChange={(e) => setIhLeadName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <h4 className="text-sm font-bold text-slate-950 dark:text-white">
            Parâmetros · Ponte / Comissão (sem contratar ninguém)
          </h4>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Mensalidade referência parceiro (R$)</span>
              <input
                type="number"
                value={pbPrice}
                onChange={(e) => setPbPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Comissão recorrente (%)</span>
              <input
                type="number"
                min={1}
                max={60}
                value={pbCommissionPct}
                onChange={(e) => setPbCommissionPct(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Prazo liberação repasse (dias)</span>
              <input
                type="number"
                min={0}
                max={60}
                value={pbPayoutDays}
                onChange={(e) => setPbPayoutDays(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </label>
            <div className="flex items-end">
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums pb-2">
                Receita por tenant ativo:{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {formatBRL((pbPrice * pbCommissionPct) / 100)}/mês
                </strong>
              </p>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveConfig()}
              className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Salvando...' : 'Salvar parâmetros e divisão A/B'}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Per-Tenant Override for Testing Both Flows */}
      {tenants.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Testar modalidade em um tenant específico
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Force manualmente qual oferta um tenant verá na aba Marketplace → Serviços.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={overrideTenantId}
              onChange={(e) => setOverrideTenantId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.companyName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleSetOverride('in_house')}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Forçar Própria
            </button>
            <button
              type="button"
              onClick={() => void handleSetOverride('partner_bridge')}
              className="px-3 py-2 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
            >
              Forçar Ponte
            </button>
            <button
              type="button"
              onClick={() => void handleSetOverride('auto')}
              className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Automático
            </button>
          </div>
        </div>
      )}

      {/* Partner Accounting Firms CRUD */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h4 className="text-base font-bold text-slate-950 dark:text-white">
            Escritórios Contábeis Parceiros (Modalidade Ponte)
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cadastre os escritórios homologados que recebem tenants quando o modo Ponte ou Teste A/B está ativo.
          </p>
        </div>

        <form onSubmit={handleAddPartner} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            required
            placeholder="Nome do escritório"
            value={partnerName}
            onChange={(e) => setPartnerName(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <input
            type="text"
            placeholder="CRC (opcional)"
            value={partnerCrc}
            onChange={(e) => setPartnerCrc(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <input
            type="text"
            placeholder="Cidade - UF"
            value={partnerCity}
            onChange={(e) => setPartnerCity(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <input
            type="tel"
            required
            placeholder="WhatsApp com DDD"
            value={partnerWhatsapp}
            onChange={(e) => setPartnerWhatsapp(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-950 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar parceiro
          </button>
        </form>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
          {(data?.partners ?? []).map((p) => (
            <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
              <div>
                <p className="font-semibold text-slate-950 dark:text-white">
                  {p.name}{' '}
                  <span className="font-normal text-slate-500">· {p.crcOrLicense} · {p.city}</span>
                </p>
                {p.specialties.length > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {p.specialties.join(' · ')}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleTogglePartner(p.id, !p.active)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                    p.active
                      ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {p.active ? 'Ativo' : 'Pausado'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeletePartner(p.id)}
                  aria-label={`Remover ${p.name}`}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Subscriptions & Leads Queue */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800">
          <h4 className="text-base font-bold text-slate-950 dark:text-white">
            Tenants Contratantes &amp; Solicitações ({data?.subscriptions.length ?? 0})
          </h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 text-xs">
              <tr>
                <th className="py-3 px-4 font-semibold">Empresa</th>
                <th className="py-3 px-4 font-semibold">Modalidade</th>
                <th className="py-3 px-4 font-semibold">Regime</th>
                <th className="py-3 px-4 font-semibold">Responsável</th>
                <th className="py-3 px-4 font-semibold text-right">Receita plataforma</th>
                <th className="py-3 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(data?.subscriptions ?? []).map((sub) => (
                <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-950 dark:text-white">{sub.companyName}</p>
                    <p className="text-xs text-slate-500 tabular-nums">{sub.cnpjMasked}</p>
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {sub.assignedMode === 'in_house' ? 'Operação Própria' : 'Ponte / Comissão'}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                    {TAX_REGIME_LABELS[sub.taxRegime]}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                    {sub.assignedMode === 'in_house'
                      ? sub.assignedInternalLead || 'Equipe interna'
                      : sub.assignedPartnerName || 'A atribuir'}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatBRL(sub.platformGrossRevenueBRL)}/mês
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={sub.status}
                      onChange={(e) =>
                        void handleUpdateSubStatus(sub.id, e.target.value as ServiceSubscriptionStatus)
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
                    >
                      {Object.entries(SUBSCRIPTION_STATUS_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
