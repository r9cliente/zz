import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Copy, Download, Plus, Receipt, Search, TrendingUp, X } from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import { PLAN_SPECS, type PlanId, type TenantRecord } from '../../shared/tenants';
import {
  ALL_BILLING_GATEWAY_IDS,
  BILLING_GATEWAY_LABELS,
  BILLING_GATEWAY_OPTION_LABELS,
  calculateCommissionForPayment,
  computeFilteredTransactionsSummary,
  filterBillingTransactions,
  type BillingGatewayId,
  type BillingTransactionRecord,
  type MrrAnalyticsSummary,
  type PartnerAffiliateRecord,
  type TransactionStatus,
} from '../../shared/billing';
import { buildBillingTransactionsCsv } from '../../shared/adminTools';
import { safeCopyToClipboard } from '../utils/clipboard';
import { useTheme } from './ThemeProvider';

interface AdminMrrPanelProps {
  analytics: MrrAnalyticsSummary;
  transactions: BillingTransactionRecord[];
  tenants: TenantRecord[];
  partners: PartnerAffiliateRecord[];
  onRecordPayment: (payload: {
    tenantId: string;
    planId: PlanId;
    gateway: BillingGatewayId;
    grossAmountBRL: number;
    partnerId?: string;
    billingCycleDays?: number;
    note?: string;
  }) => Promise<void>;
}

const GATEWAY_LABEL: Record<BillingGatewayId, string> = BILLING_GATEWAY_LABELS;

const TX_STATUS_STYLE: Record<BillingTransactionRecord['status'], string> = {
  pago: 'text-emerald-700 dark:text-emerald-400',
  pendente: 'text-amber-700 dark:text-amber-400',
  falhou: 'text-red-700 dark:text-red-400',
  estornado: 'text-slate-500 dark:text-slate-400',
};

export function AdminMrrPanel({
  analytics,
  transactions,
  tenants,
  partners,
  onRecordPayment,
}: AdminMrrPanelProps) {
  const { isDark } = useTheme();
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? '');
  const [planId, setPlanId] = useState<PlanId>('pro');
  const [gateway, setGateway] = useState<BillingGatewayId>('stripe');
  const [amountBRL, setAmountBRL] = useState<string>(String(PLAN_SPECS.pro.monthlyPriceBRL));
  const [partnerId, setPartnerId] = useState<string>('');
  const [cycleDays, setCycleDays] = useState<number>(30);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [txSearch, setTxSearch] = useState('');
  const [txStatusFilter, setTxStatusFilter] = useState<'todos' | TransactionStatus>('todos');
  const [txGatewayFilter, setTxGatewayFilter] = useState<'todos' | BillingGatewayId>('todos');
  const [showAllTx, setShowAllTx] = useState(false);
  const [copiedTxRef, setCopiedTxRef] = useState<string | null>(null);

  const filteredTransactions = useMemo(
    () =>
      filterBillingTransactions(transactions, {
        search: txSearch,
        status: txStatusFilter,
        gateway: txGatewayFilter,
      }),
    [transactions, txSearch, txStatusFilter, txGatewayFilter],
  );
  const filteredSummary = useMemo(
    () => computeFilteredTransactionsSummary(filteredTransactions),
    [filteredTransactions],
  );
  const hasActiveTxFilters =
    txSearch.trim().length > 0 || txStatusFilter !== 'todos' || txGatewayFilter !== 'todos';

  const selectedTenantObj = useMemo(
    () => tenants.find((t) => t.id === tenantId) ?? null,
    [tenants, tenantId],
  );
  const effectivePreviewPartner = useMemo(() => {
    if (partnerId) return partners.find((p) => p.id === partnerId) ?? null;
    if (selectedTenantObj?.partnerCode) {
      return (
        partners.find(
          (p) => p.referralCode.toUpperCase() === selectedTenantObj.partnerCode?.toUpperCase(),
        ) ?? null
      );
    }
    return null;
  }, [partnerId, partners, selectedTenantObj]);
  const livePaymentBreakdown = useMemo(
    () =>
      calculateCommissionForPayment({
        grossAmountBRL: Number.isFinite(Number(amountBRL)) ? Math.max(0, Number(amountBRL)) : 0,
        gateway,
        partner: effectivePreviewPartner,
      }),
    [amountBRL, gateway, effectivePreviewPartner],
  );

  const handleExportCsv = () => {
    try {
      const csv = buildBillingTransactionsCsv(filteredTransactions);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `faturamento-mrr-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setFeedback({
        kind: 'ok',
        text: `CSV exportado com segurança (${filteredTransactions.length} transação(ões)).`,
      });
    } catch {
      setFeedback({ kind: 'err', text: 'Não foi possível exportar o CSV neste navegador.' });
    }
  };

  const handleCopyRef = async (txId: string, ref: string) => {
    const ok = await safeCopyToClipboard(ref);
    if (!ok) {
      setFeedback({ kind: 'err', text: 'Não foi possível copiar a referência automaticamente.' });
      return;
    }
    setCopiedTxRef(txId);
    window.setTimeout(() => setCopiedTxRef((curr) => (curr === txId ? null : curr)), 1600);
  };

  useEffect(() => {
    if (tenants.length === 0) {
      setTenantId('');
      return;
    }
    if (!tenants.some((t) => t.id === tenantId)) {
      setTenantId(tenants[0].id);
    }
  }, [tenants, tenantId]);

  const handleSelectPlan = (nextPlan: PlanId) => {
    setPlanId(nextPlan);
    setAmountBRL(String(PLAN_SPECS[nextPlan].monthlyPriceBRL));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) {
      setFeedback({ kind: 'err', text: 'Selecione um tenant antes de registrar o pagamento.' });
      return;
    }
    const parsedAmount = Number(amountBRL);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFeedback({ kind: 'err', text: 'Informe um valor bruto maior que R$ 0,00.' });
      return;
    }
    if (!Number.isInteger(cycleDays) || cycleDays < 1 || cycleDays > 365) {
      setFeedback({ kind: 'err', text: 'O ciclo de renovação deve ser um inteiro entre 1 e 365 dias.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await onRecordPayment({
        tenantId,
        planId,
        gateway,
        grossAmountBRL: parsedAmount,
        partnerId: partnerId || undefined,
        billingCycleDays: cycleDays,
        note: note.trim() || undefined,
      });
      setFeedback({
        kind: 'ok',
        text: 'Cobrança registrada, licença renovada automaticamente e comissão apurada.',
      });
      setShowRecordForm(false);
      setNote('');
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Falha ao registrar pagamento.',
      });
    } finally {
      setSaving(false);
    }
  };

  const gridStroke = isDark ? '#334155' : '#e2e8f0';
  const axisTick = isDark ? '#94a3b8' : '#64748b';
  const yCategoryTick = isDark ? '#cbd5e1' : '#334155';
  const tooltipStyle = {
    borderRadius: '8px',
    borderColor: isDark ? '#475569' : '#cbd5e1',
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    color: isDark ? '#f1f5f9' : '#0f172a',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      {/* Top 4 Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            MRR Recorrente Bruto
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {formatBRL(analytics.mrrBrutoBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            ARR projetado: {formatBRL(analytics.arrBRL)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Receita Líquida (30d)
          </p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {formatBRL(analytics.netRevenue30dBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Taxas {formatBRL(analytics.gatewayFees30dBRL)} · Comissões{' '}
            {formatBRL(analytics.commissionsAccrued30dBRL)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Ticket Médio (ARPA)
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {formatBRL(analytics.arpaBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {analytics.payingTenantsCount} pagantes · {analytics.trialTenantsCount} em trial
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Churn / Bloqueados
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {analytics.churnRatePercent.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {analytics.churnedOrBlockedCount} suspensos/expirados · {formatBRL(analytics.pendingCommissionsBRL)} comissões pendentes
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-lg border text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Evolução de Faturamento Bruto vs. Receita Líquida (6 meses)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Descontando taxas dos gateways (Stripe / Mercado Pago) e comissões de parceiros
              </p>
            </div>
          </div>

          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart
                data={analytics.monthlySeries}
                margin={{ top: 10, right: 24, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: axisTick }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: axisTick }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val: number) => `R$${val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}`}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatBRL(Number(value ?? 0)),
                    name === 'mrrBrutoBRL'
                      ? 'Faturamento Bruto'
                      : name === 'receitaLiquidaBRL'
                        ? 'Receita Líquida'
                        : 'Comissões',
                  ]}
                  contentStyle={tooltipStyle}
                />
                <Bar
                  dataKey="mrrBrutoBRL"
                  name="mrrBrutoBRL"
                  fill={isDark ? '#38bdf8' : '#0f172a'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="comissoesBRL"
                  name="comissoesBRL"
                  fill="#d97706"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={20}
                />
                <Line
                  type="monotone"
                  dataKey="receitaLiquidaBRL"
                  name="receitaLiquidaBRL"
                  stroke={isDark ? '#10b981' : '#047857'}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: isDark ? '#10b981' : '#047857' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 space-y-4 min-w-0">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              MRR por Plano &amp; Nicho
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Distribuição da receita mensal recorrente ativa
            </p>
          </div>

          <div className="h-44 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={analytics.byPlan}
                layout="vertical"
                margin={{ top: 4, right: 32, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: axisTick }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `R$${v}`}
                />
                <YAxis
                  type="category"
                  dataKey="planName"
                  width={76}
                  tick={{ fontSize: 11, fill: yCategoryTick }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v: unknown) => [formatBRL(Number(v ?? 0)), 'MRR Ativo']}
                  contentStyle={tooltipStyle}
                />
                <Bar
                  dataKey="mrrBRL"
                  fill={isDark ? '#10b981' : '#047857'}
                  radius={[0, 4, 4, 0]}
                  barSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Top nichos por MRR
            </p>
            {analytics.byNiche.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Nenhum tenant pagante ativo.
              </p>
            ) : (
              analytics.byNiche.slice(0, 4).map((item) => (
                <div
                  key={item.nicheId}
                  className="flex items-center justify-between text-xs py-0.5"
                >
                  <span className="text-slate-700 dark:text-slate-300 truncate">
                    {item.nicheName}{' '}
                    <span className="text-slate-400 dark:text-slate-500">
                      ({item.tenantsCount})
                    </span>
                  </span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {formatBRL(item.mrrBRL)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Recurring Transactions Ledger */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              Extrato de Assinaturas &amp; Cobranças Recorrentes
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pagamentos confirmados via webhook Stripe/Mercado Pago ou lançamento manual PIX
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredTransactions.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => setShowRecordForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Registrar Pagamento / Renovação
            </button>
          </div>
        </div>

        {showRecordForm && (
          <form
            onSubmit={handleSubmit}
            className="p-5 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs"
          >
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tenant
              </label>
              <select
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                required
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.companyName} ({PLAN_SPECS[t.planId].name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Plano Contratado
              </label>
              <select
                value={planId}
                onChange={(e) => handleSelectPlan(e.target.value as PlanId)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="starter">Starter — R$ 197/mês</option>
                <option value="pro">Pro — R$ 497/mês</option>
                <option value="enterprise">Enterprise — R$ 1.290/mês</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Gateway
              </label>
              <select
                value={gateway}
                onChange={(e) => setGateway(e.target.value as BillingGatewayId)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
              >
                {ALL_BILLING_GATEWAY_IDS.map((gwId) => (
                  <option key={gwId} value={gwId}>
                    {BILLING_GATEWAY_OPTION_LABELS[gwId]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Valor Bruto (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amountBRL}
                onChange={(e) => setAmountBRL(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Parceiro / Afiliado (Opcional)
              </label>
              <select
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="">Usar código do tenant (se houver)</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.referralCode} ({p.commissionRatePercent}%)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Renovar Licença (dias)
              </label>
              <input
                type="number"
                min={1}
                max={365}
                step={1}
                value={cycleDays}
                onChange={(e) => setCycleDays(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3 rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-600 dark:text-slate-300">
                Prévia de liquidação ({GATEWAY_LABEL[gateway]}): taxa{' '}
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  -{formatBRL(livePaymentBreakdown.gatewayFeeBRL)}
                </strong>
                {' · '}comissão{' '}
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  -{formatBRL(livePaymentBreakdown.commissionAmountBRL)}
                </strong>
                {effectivePreviewPartner
                  ? ` (${effectivePreviewPartner.referralCode}${effectivePreviewPartner.status !== 'ativo' ? ' · pausado' : ` · ${effectivePreviewPartner.commissionRatePercent}%`})`
                  : ''}
              </span>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                Líquido estimado: {formatBRL(livePaymentBreakdown.netAmountBRL)}
              </span>
            </div>

            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
              <input
                type="text"
                placeholder="Observação ou comprovante (opcional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="flex-1 min-w-[220px] px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRecordForm(false)}
                  className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || !tenantId}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Registrando...' : 'Confirmar Pagamento & Renovar'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter & Search Toolbar */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Buscar empresa, referência ou parceiro..."
                aria-label="Buscar transações de faturamento"
                className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>

            <select
              value={txStatusFilter}
              onChange={(e) => setTxStatusFilter(e.target.value as 'todos' | TransactionStatus)}
              aria-label="Filtrar por status da transação"
              className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="todos">Todos status</option>
              <option value="pago">Pago</option>
              <option value="pendente">Pendente</option>
              <option value="falhou">Falhou</option>
              <option value="estornado">Estornado</option>
            </select>

            <select
              value={txGatewayFilter}
              onChange={(e) => setTxGatewayFilter(e.target.value as 'todos' | BillingGatewayId)}
              aria-label="Filtrar por gateway"
              className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="todos">Todos gateways</option>
              {ALL_BILLING_GATEWAY_IDS.map((gwId) => (
                <option key={gwId} value={gwId}>
                  {BILLING_GATEWAY_LABELS[gwId]}
                </option>
              ))}
            </select>

            {hasActiveTxFilters && (
              <button
                type="button"
                onClick={() => {
                  setTxSearch('');
                  setTxStatusFilter('todos');
                  setTxGatewayFilter('todos');
                }}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
                Limpar filtros
              </button>
            )}
          </div>

          <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {filteredSummary.count} reg. · Bruto {formatBRL(filteredSummary.grossBRL)} · Líquido{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {formatBRL(filteredSummary.netBRL)}
            </strong>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-3 px-4">Data / Ref</th>
                <th className="py-3 px-4">Tenant / Plano</th>
                <th className="py-3 px-4">Gateway</th>
                <th className="py-3 px-4 text-right">Bruto</th>
                <th className="py-3 px-4 text-right">Taxa + Comissão</th>
                <th className="py-3 px-4 text-right">Líquido</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 dark:text-slate-500">
                    {transactions.length === 0
                      ? 'Nenhuma cobrança recorrente registrada ainda.'
                      : 'Nenhuma transação encontrada para os filtros aplicados.'}
                  </td>
                </tr>
              ) : (
                (showAllTx ? filteredTransactions : filteredTransactions.slice(0, 20)).map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <div>{new Date(tx.occurredAt).toLocaleDateString('pt-BR')}</div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                        <span className="truncate max-w-[130px]">{tx.externalRef}</span>
                        {tx.externalRef && (
                          <button
                            type="button"
                            title="Copiar referência"
                            aria-label={`Copiar referência ${tx.externalRef}`}
                            onClick={() => void handleCopyRef(tx.id, tx.externalRef)}
                            className="hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer shrink-0"
                          >
                            {copiedTxRef === tx.id ? (
                              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {tx.companyName}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {PLAN_SPECS[tx.planId].name}
                        {tx.partnerName ? ` · Indicação: ${tx.partnerName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {GATEWAY_LABEL[tx.gateway]}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatBRL(tx.grossAmountBRL)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      -{formatBRL(tx.gatewayFeeBRL + tx.commissionAmountBRL)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatBRL(tx.netAmountBRL)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`font-semibold capitalize ${TX_STATUS_STYLE[tx.status]}`}>
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {filteredTransactions.length > 20 && (
          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-center">
            <button
              type="button"
              onClick={() => setShowAllTx((v) => !v)}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {showAllTx
                ? 'Mostrar apenas as 20 mais recentes'
                : `Mostrar todas as ${filteredTransactions.length} transações`}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
