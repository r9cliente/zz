import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Handshake,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import type {
  CommissionRecord,
  CommissionStatus,
  MrrAnalyticsSummary,
  PartnerAffiliateRecord,
  PartnerStatus,
} from '../../shared/billing';
import { safeCopyToClipboard } from '../utils/clipboard';

interface AdminCommissionsPanelProps {
  analytics: MrrAnalyticsSummary;
  partners: PartnerAffiliateRecord[];
  commissions: CommissionRecord[];
  onAddPartner: (payload: {
    name: string;
    email: string;
    referralCode: string;
    commissionRatePercent: number;
    pixKey: string;
  }) => Promise<void>;
  onUpdatePartnerStatus: (partnerId: string, status: PartnerStatus) => Promise<void>;
  onDeletePartner: (partnerId: string) => Promise<void>;
  onUpdateCommissionStatus: (commissionId: string, status: CommissionStatus) => Promise<void>;
}

const COMM_STATUS_LABEL: Record<CommissionStatus, { label: string; color: string }> = {
  pendente: { label: 'Pendente', color: 'text-amber-700 dark:text-amber-400' },
  aprovada: { label: 'Aprovada', color: 'text-sky-700 dark:text-sky-400' },
  paga: { label: 'Paga', color: 'text-emerald-700 dark:text-emerald-400' },
  cancelada: { label: 'Cancelada', color: 'text-slate-400 dark:text-slate-500' },
};

export function AdminCommissionsPanel({
  analytics,
  partners,
  commissions,
  onAddPartner,
  onUpdatePartnerStatus,
  onDeletePartner,
  onUpdateCommissionStatus,
}: AdminCommissionsPanelProps) {
  const [showNewPartner, setShowNewPartner] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [rate, setRate] = useState('20');
  const [pixKey, setPixKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeletePartner, setConfirmDeletePartner] = useState<PartnerAffiliateRecord | null>(
    null,
  );
  const [statusFilter, setStatusFilter] = useState<'todas' | CommissionStatus>('todas');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const activePartnersCount = partners.filter((p) => p.status === 'ativo').length;
  const filteredCommissions =
    statusFilter === 'todas'
      ? commissions
      : commissions.filter((c) => c.status === statusFilter);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://zapsaaspro.com.br';

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await onAddPartner({
        name: name.trim(),
        email: email.trim(),
        referralCode: referralCode.trim().toUpperCase(),
        commissionRatePercent: Number(rate),
        pixKey: pixKey.trim(),
      });
      setName('');
      setEmail('');
      setReferralCode('');
      setRate('20');
      setPixKey('');
      setShowNewPartner(false);
      setFeedback({
        kind: 'ok',
        text: 'Parceiro cadastrado! Todos os pagamentos de tenants indicados passarão a gerar comissão automática.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao cadastrar parceiro.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async (partnerId: string, refUrl: string) => {
    const ok = await safeCopyToClipboard(refUrl);
    if (!ok) {
      setFeedback({
        kind: 'err',
        text: 'Não foi possível copiar o link automaticamente.',
      });
      return;
    }
    setCopiedId(partnerId);
    window.setTimeout(() => setCopiedId((prev) => (prev === partnerId ? null : prev)), 1600);
  };

  const handleTogglePartner = async (partner: PartnerAffiliateRecord) => {
    const nextStatus: PartnerStatus = partner.status === 'ativo' ? 'pausado' : 'ativo';
    setBusyId(`partner:${partner.id}`);
    setFeedback(null);
    try {
      await onUpdatePartnerStatus(partner.id, nextStatus);
      setFeedback({
        kind: 'ok',
        text:
          nextStatus === 'ativo'
            ? `Parceiro ${partner.name} reativado com sucesso.`
            : `Parceiro ${partner.name} pausado.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Falha ao atualizar status do parceiro.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDeletePartner = async () => {
    if (!confirmDeletePartner) return;
    const target = confirmDeletePartner;
    setBusyId(`delete:${target.id}`);
    setFeedback(null);
    try {
      await onDeletePartner(target.id);
      setConfirmDeletePartner(null);
      setFeedback({ kind: 'ok', text: `Parceiro ${target.name} removido.` });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Falha ao remover parceiro.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCommissionStatus = async (commId: string, nextStatus: CommissionStatus) => {
    setBusyId(`comm:${commId}`);
    setFeedback(null);
    try {
      await onUpdateCommissionStatus(commId, nextStatus);
      setFeedback({
        kind: 'ok',
        text:
          nextStatus === 'aprovada'
            ? 'Comissão aprovada para repasse PIX.'
            : nextStatus === 'paga'
              ? 'Comissão marcada como paga.'
              : 'Status da comissão atualizado.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Falha ao atualizar status da comissão.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 4 Commission KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Comissões Pendentes
          </p>
          <p className="mt-2 text-2xl font-semibold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
            {formatBRL(analytics.pendingCommissionsBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Aguardando validação do Super Admin
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Aprovadas p/ Repasse PIX
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {formatBRL(analytics.approvedCommissionsBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Prontas para pagamento mensal
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Já Pago</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {formatBRL(analytics.paidCommissionsBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Repasses liquidados a parceiros
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Parceiros / Afiliados Ativos
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {activePartnersCount}{' '}
            <span className="text-sm font-normal text-slate-400 dark:text-slate-500">
              / {partners.length}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Comissão recorrente sobre MRR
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

      {confirmDeletePartner && (
        <div
          role="alertdialog"
          aria-label="Confirmar remoção de parceiro"
          className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-start gap-2.5 text-red-900 dark:text-red-100">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Remover parceiro {confirmDeletePartner.name}?</p>
              <p className="text-red-800 dark:text-red-200 mt-0.5">
                O código <span className="font-mono font-semibold">{confirmDeletePartner.referralCode}</span>{' '}
                deixará de gerar novas comissões automáticas.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDeletePartner(null)}
              className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busyId === `delete:${confirmDeletePartner.id}`}
              onClick={() => void handleConfirmDeletePartner()}
              className="px-3.5 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {busyId === `delete:${confirmDeletePartner.id}` ? 'Removendo...' : 'Confirmar remoção'}
            </button>
          </div>
        </div>
      )}

      {/* Partners Registry */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Handshake className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Parceiros &amp; Revendedores Comissionados
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Defina a porcentagem recorrente (1% a 60%) e compartilhe o link de indicação de cada parceiro
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewPartner((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Parceiro
          </button>
        </div>

        {showNewPartner && (
          <form
            onSubmit={handleCreatePartner}
            className="p-5 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs"
          >
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nome / Agência
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Agência Escala"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                E-mail
              </label>
              <input
                type="email"
                required
                placeholder="contato@agencia.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Código Indicação
              </label>
              <input
                type="text"
                required
                placeholder="ESCALA20"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Comissão (%)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                step="0.5"
                required
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Chave PIX de Repasse
              </label>
              <input
                type="text"
                required
                placeholder="CNPJ, e-mail ou telefone"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewPartner(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Salvando...' : 'Salvar Parceiro'}
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-3 px-4">Parceiro</th>
                <th className="py-3 px-4">Código &amp; Link</th>
                <th className="py-3 px-4 text-right">Taxa</th>
                <th className="py-3 px-4">Chave PIX</th>
                <th className="py-3 px-4 text-right">Total Gerado</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {partners.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 dark:text-slate-500">
                    Nenhum parceiro cadastrado ainda.
                  </td>
                </tr>
              ) : (
                partners.map((p) => {
                  const partnerTotal = commissions
                    .filter((c) => c.partnerId === p.id && c.status !== 'cancelada')
                    .reduce((sum, c) => sum + c.commissionAmountBRL, 0);
                  const refUrl = `${origin}/?ref=${encodeURIComponent(p.referralCode)}`;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {p.name}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">{p.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {p.referralCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyLink(p.id, refUrl)}
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {copiedId === p.id ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedId === p.id ? 'Link copiado' : 'Copiar link'}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {p.commissionRatePercent}%
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                        {p.pixKey}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatBRL(partnerTotal)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold ${
                            p.status === 'ativo'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {p.status === 'ativo' ? 'Ativo' : 'Pausado'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === `partner:${p.id}`}
                            title={p.status === 'ativo' ? 'Pausar parceiro' : 'Reativar parceiro'}
                            onClick={() => void handleTogglePartner(p)}
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded disabled:opacity-40 cursor-pointer"
                          >
                            {p.status === 'ativo' ? (
                              <PauseCircle className="w-4 h-4" />
                            ) : (
                              <PlayCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `delete:${p.id}`}
                            title="Remover parceiro"
                            onClick={() => setConfirmDeletePartner(p)}
                            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-red-400 rounded disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Commissions Ledger */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              Extrato de Comissões &amp; Repasses
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aprove e marque como pagas as comissões geradas automaticamente em cada renovação
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-md text-xs">
            {(['todas', 'pendente', 'aprovada', 'paga', 'cancelada'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded font-medium capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4">Parceiro</th>
                <th className="py-3 px-4">Tenant Origem</th>
                <th className="py-3 px-4 text-right">Base</th>
                <th className="py-3 px-4 text-right">Comissão</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredCommissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 dark:text-slate-500">
                    Nenhuma comissão encontrada neste filtro.
                  </td>
                </tr>
              ) : (
                filteredCommissions.slice(0, 25).map((comm) => {
                  const st = COMM_STATUS_LABEL[comm.status];
                  const isBusy = busyId === `comm:${comm.id}`;
                  return (
                    <tr key={comm.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {new Date(comm.createdAt).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {comm.partnerName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                          {comm.referralCode} ({comm.ratePercent}%)
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        {comm.companyName}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatBRL(comm.baseAmountBRL)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatBRL(comm.commissionAmountBRL)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`font-semibold ${st.color}`}>{st.label}</span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {comm.status === 'pendente' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCommissionStatus(comm.id, 'aprovada')}
                              className="px-2.5 py-1 text-[11px] font-medium text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded disabled:opacity-50 cursor-pointer"
                            >
                              Aprovar
                            </button>
                          )}
                          {(comm.status === 'pendente' || comm.status === 'aprovada') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleCommissionStatus(comm.id, 'paga')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Marcar Paga
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
