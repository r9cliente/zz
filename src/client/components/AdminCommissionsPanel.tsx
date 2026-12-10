import { useState } from 'react';
import {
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
  pendente: { label: 'Pendente', color: 'text-amber-700' },
  aprovada: { label: 'Aprovada', color: 'text-sky-700' },
  paga: { label: 'Paga', color: 'text-emerald-700' },
  cancelada: { label: 'Cancelada', color: 'text-slate-400' },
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
  const [statusFilter, setStatusFilter] = useState<'todas' | CommissionStatus>('todas');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const activePartnersCount = partners.filter((p) => p.status === 'ativo').length;
  const filteredCommissions =
    statusFilter === 'todas'
      ? commissions
      : commissions.filter((c) => c.status === statusFilter);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://zapsaaspro.com.br';

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await onAddPartner({
        name,
        email,
        referralCode,
        commissionRatePercent: Number(rate),
        pixKey,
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

  return (
    <div className="space-y-6">
      {/* 4 Commission KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Comissões Pendentes</p>
          <p className="mt-2 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
            {formatBRL(analytics.pendingCommissionsBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Aguardando validação do Super Admin</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Aprovadas p/ Repasse PIX</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatBRL(analytics.approvedCommissionsBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Prontas para pagamento mensal</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Total Já Pago</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {formatBRL(analytics.paidCommissionsBRL)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Repasses liquidados a parceiros</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <p className="text-xs font-medium text-slate-500">Parceiros / Afiliados Ativos</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {activePartnersCount}{' '}
            <span className="text-sm font-normal text-slate-400">/ {partners.length}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">Comissão recorrente sobre MRR</p>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Partners Registry */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Handshake className="w-4 h-4 text-emerald-700" />
              Parceiros &amp; Revendedores Comissionados
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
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
            className="p-5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs"
          >
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nome / Agência</label>
              <input
                type="text"
                required
                placeholder="Ex: Agência Escala"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">E-mail</label>
              <input
                type="email"
                required
                placeholder="contato@agencia.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Código Indicação</label>
              <input
                type="text"
                required
                placeholder="ESCALA20"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Comissão (%)</label>
              <input
                type="number"
                min={1}
                max={60}
                step="0.5"
                required
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Chave PIX de Repasse</label>
              <input
                type="text"
                required
                placeholder="CNPJ, e-mail ou telefone"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-xs"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewPartner(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 cursor-pointer"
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
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-3 px-4">Parceiro</th>
                <th className="py-3 px-4">Código &amp; Link</th>
                <th className="py-3 px-4 text-right">Taxa</th>
                <th className="py-3 px-4">Chave PIX</th>
                <th className="py-3 px-4 text-right">Total Gerado</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {partners.map((p) => {
                const partnerTotal = commissions
                  .filter((c) => c.partnerId === p.id && c.status !== 'cancelada')
                  .reduce((sum, c) => sum + c.commissionAmountBRL, 0);
                const refUrl = `${origin}/?ref=${encodeURIComponent(p.referralCode)}`;

                return (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-slate-500">{p.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-800">
                          {p.referralCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(refUrl);
                            setCopiedId(p.id);
                            setTimeout(() => setCopiedId(null), 1600);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline cursor-pointer"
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
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {p.commissionRatePercent}%
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{p.pixKey}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatBRL(partnerTotal)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
                          p.status === 'ativo' ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {p.status === 'ativo' ? 'Ativo' : 'Pausado'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          title={p.status === 'ativo' ? 'Pausar parceiro' : 'Reativar parceiro'}
                          onClick={() =>
                            void onUpdatePartnerStatus(
                              p.id,
                              p.status === 'ativo' ? 'pausado' : 'ativo',
                            )
                          }
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                        >
                          {p.status === 'ativo' ? (
                            <PauseCircle className="w-4 h-4" />
                          ) : (
                            <PlayCircle className="w-4 h-4 text-emerald-700" />
                          )}
                        </button>
                        <button
                          type="button"
                          title="Remover parceiro"
                          onClick={() => void onDeletePartner(p.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Commissions Ledger */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-slate-500" />
              Extrato de Comissões &amp; Repasses
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Aprove e marque como pagas as comissões geradas automaticamente em cada renovação
            </p>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md text-xs">
            {(['todas', 'pendente', 'aprovada', 'paga'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded font-medium capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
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
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4">Parceiro</th>
                <th className="py-3 px-4">Tenant Origem</th>
                <th className="py-3 px-4 text-right">Base</th>
                <th className="py-3 px-4 text-right">Comissão</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCommissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    Nenhuma comissão encontrada neste filtro.
                  </td>
                </tr>
              ) : (
                filteredCommissions.slice(0, 25).map((comm) => {
                  const st = COMM_STATUS_LABEL[comm.status];
                  return (
                    <tr key={comm.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {new Date(comm.createdAt).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{comm.partnerName}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {comm.referralCode} ({comm.ratePercent}%)
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{comm.companyName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatBRL(comm.baseAmountBRL)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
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
                              onClick={() => void onUpdateCommissionStatus(comm.id, 'aprovada')}
                              className="px-2.5 py-1 text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded cursor-pointer"
                            >
                              Aprovar
                            </button>
                          )}
                          {(comm.status === 'pendente' || comm.status === 'aprovada') && (
                            <button
                              type="button"
                              onClick={() => void onUpdateCommissionStatus(comm.id, 'paga')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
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
