import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Handshake,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import { StepUpConfirmModal } from './StepUpConfirmModal';
import {
  buildCommissionsCsv,
  buildPartnersCsv,
  filterCommissions,
  filterPartners,
  type BulkCommissionAction,
  type CommissionRecord,
  type CommissionStatus,
  type MrrAnalyticsSummary,
  type PartnerAffiliateRecord,
  type PartnerStatus,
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
  onUpdatePartner?: (
    partnerId: string,
    patch: Partial<{
      name: string;
      email: string;
      commissionRatePercent: number;
      pixKey: string;
      status: PartnerStatus;
      stepUpProofToken: string;
    }>,
  ) => Promise<void>;
  onUpdatePartnerStatus: (partnerId: string, status: PartnerStatus) => Promise<void>;
  onDeletePartner: (partnerId: string) => Promise<void>;
  onUpdateCommissionStatus: (commissionId: string, status: CommissionStatus) => Promise<void>;
  onBulkUpdateCommissions?: (payload: {
    commissionIds: string[];
    action: BulkCommissionAction;
    force?: boolean;
  }) => Promise<{ updatedCount: number; skippedCount: number }>;
}

const COMM_STATUS_LABEL: Record<CommissionStatus, { label: string; color: string }> = {
  pendente: { label: 'Pendente', color: 'text-amber-700 dark:text-amber-400' },
  aprovada: { label: 'Aprovada', color: 'text-sky-700 dark:text-sky-400' },
  paga: { label: 'Paga', color: 'text-emerald-700 dark:text-emerald-400' },
  cancelada: { label: 'Cancelada', color: 'text-slate-500 dark:text-slate-400' },
};

const BULK_LABEL: Record<BulkCommissionAction, string> = {
  approve: 'aprovar',
  mark_paid: 'marcar como pagas',
  cancel: 'cancelar',
};

const INITIAL_COMM_LIMIT = 25;

function downloadCsvFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function AdminCommissionsPanel({
  analytics,
  partners,
  commissions,
  onAddPartner,
  onUpdatePartner,
  onUpdatePartnerStatus,
  onDeletePartner,
  onUpdateCommissionStatus,
  onBulkUpdateCommissions,
}: AdminCommissionsPanelProps) {
  const [showNewPartner, setShowNewPartner] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [rate, setRate] = useState('20');
  const [pixKey, setPixKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Partner edit state
  const [editingPartner, setEditingPartner] = useState<PartnerAffiliateRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRate, setEditRate] = useState('20');
  const [editPixKey, setEditPixKey] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Inline confirmations (never window.confirm)
  const [confirmDeletePartner, setConfirmDeletePartner] = useState<PartnerAffiliateRecord | null>(
    null,
  );
  const [confirmCommAction, setConfirmCommAction] = useState<{
    commission: CommissionRecord;
    nextStatus: CommissionStatus;
  } | null>(null);
  const [confirmBulkAction, setConfirmBulkAction] = useState<{
    action: BulkCommissionAction;
    ids: string[];
  } | null>(null);

  // Filters & search
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerStatusFilter, setPartnerStatusFilter] = useState<'todos' | PartnerStatus>('todos');
  const [commSearch, setCommSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todas' | CommissionStatus>('todas');
  const [showAllCommissions, setShowAllCommissions] = useState(false);

  // Bulk selection & copy feedback
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const activePartnersCount = partners.filter((p) => p.status === 'ativo').length;

  const filteredPartners = useMemo(
    () => filterPartners(partners, { search: partnerSearch, status: partnerStatusFilter }),
    [partners, partnerSearch, partnerStatusFilter],
  );

  const filteredCommissions = useMemo(
    () => filterCommissions(commissions, { search: commSearch, status: statusFilter }),
    [commissions, commSearch, statusFilter],
  );

  const visibleCommissions = showAllCommissions
    ? filteredCommissions
    : filteredCommissions.slice(0, INITIAL_COMM_LIMIT);

  const filteredSummary = useMemo(() => {
    let total = 0;
    let paid = 0;
    for (const c of filteredCommissions) {
      if (c.status !== 'cancelada') total += c.commissionAmountBRL;
      if (c.status === 'paga') paid += c.commissionAmountBRL;
    }
    return {
      count: filteredCommissions.length,
      totalBRL: Math.round(total * 100) / 100,
      paidBRL: Math.round(paid * 100) / 100,
    };
  }, [filteredCommissions]);

  const partnerFiltersActive = partnerSearch.trim().length > 0 || partnerStatusFilter !== 'todos';
  const commFiltersActive = commSearch.trim().length > 0 || statusFilter !== 'todas';

  const visibleIds = visibleCommissions.map((c) => c.id);
  const selectedInFiltered = selectedIds.filter((id) =>
    filteredCommissions.some((c) => c.id === id),
  );
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://zapsaaspro.com.br';

  const flashCopy = async (token: string, value: string, errorMsg: string) => {
    const ok = await safeCopyToClipboard(value);
    if (!ok) {
      setFeedback({ kind: 'err', text: errorMsg });
      return;
    }
    setCopiedToken(token);
    window.setTimeout(() => setCopiedToken((prev) => (prev === token ? null : prev)), 1600);
  };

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

  const startEditPartner = (partner: PartnerAffiliateRecord) => {
    setShowNewPartner(false);
    setEditingPartner(partner);
    setEditName(partner.name);
    setEditEmail(partner.email);
    setEditRate(String(partner.commissionRatePercent));
    setEditPixKey(partner.pixKey);
    setFeedback(null);
  };

  const [pendingPartnerStepUp, setPendingPartnerStepUp] = useState<{
    partnerId: string;
    name: string;
    email: string;
    commissionRatePercent: number;
    pixKey: string;
  } | null>(null);

  const commitPartnerEdit = async (
    payload: {
      partnerId: string;
      name: string;
      email: string;
      commissionRatePercent: number;
      pixKey: string;
    },
    proofToken?: string,
  ) => {
    if (!onUpdatePartner) return;
    setPendingPartnerStepUp(null);
    setSavingEdit(true);
    setFeedback(null);
    try {
      await onUpdatePartner(payload.partnerId, {
        name: payload.name,
        email: payload.email,
        commissionRatePercent: payload.commissionRatePercent,
        pixKey: payload.pixKey,
        ...(proofToken ? { stepUpProofToken: proofToken } : {}),
      });
      setFeedback({
        kind: 'ok',
        text: proofToken
          ? `Dados financeiros do parceiro ${payload.name} atualizados com confirmação extra.`
          : `Dados do parceiro ${payload.name} atualizados.`,
      });
      setEditingPartner(null);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível salvar as alterações do parceiro.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSavePartnerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPartner || !onUpdatePartner) return;
    const nextPayload = {
      partnerId: editingPartner.id,
      name: editName.trim(),
      email: editEmail.trim(),
      commissionRatePercent: Number(editRate),
      pixKey: editPixKey.trim(),
    };
    const financialChanged =
      nextPayload.pixKey !== editingPartner.pixKey ||
      nextPayload.commissionRatePercent !== editingPartner.commissionRatePercent;
    if (financialChanged) {
      setPendingPartnerStepUp(nextPayload);
      return;
    }
    await commitPartnerEdit(nextPayload);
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
      if (editingPartner?.id === target.id) setEditingPartner(null);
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
      setConfirmCommAction(null);
      setSelectedIds((prev) => prev.filter((id) => id !== commId));
      setFeedback({
        kind: 'ok',
        text:
          nextStatus === 'aprovada'
            ? 'Comissão aprovada para repasse PIX.'
            : nextStatus === 'paga'
              ? 'Comissão marcada como paga.'
              : nextStatus === 'cancelada'
                ? 'Comissão cancelada.'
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

  const executeBulkAction = async (action: BulkCommissionAction, ids: string[]) => {
    if (!onBulkUpdateCommissions || ids.length === 0) return;
    setBusyId(`bulk:${action}`);
    setFeedback(null);
    try {
      const res = await onBulkUpdateCommissions({ commissionIds: ids, action });
      setConfirmBulkAction(null);
      setSelectedIds([]);
      setFeedback({
        kind: 'ok',
        text: `Ação em lote concluída: ${res.updatedCount} atualizada(s)${
          res.skippedCount > 0 ? `, ${res.skippedCount} ignorada(s) por regra de status` : ''
        }.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Falha ao executar ação em lote nas comissões.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleExportPartnersCsv = () => {
    if (filteredPartners.length === 0) return;
    const csv = buildPartnersCsv(filteredPartners, commissions);
    downloadCsvFile(csv, `parceiros-${new Date().toISOString().slice(0, 10)}.csv`);
    setFeedback({
      kind: 'ok',
      text: `CSV exportado com ${filteredPartners.length} parceiro(s).`,
    });
  };

  const handleExportCommissionsCsv = () => {
    if (filteredCommissions.length === 0) return;
    const csv = buildCommissionsCsv(filteredCommissions);
    downloadCsvFile(csv, `comissoes-${new Date().toISOString().slice(0, 10)}.csv`);
    setFeedback({
      kind: 'ok',
      text: `CSV exportado com ${filteredCommissions.length} comissão(ões).`,
    });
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
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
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
                O código{' '}
                <span className="font-mono font-semibold">{confirmDeletePartner.referralCode}</span>{' '}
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
              Defina a porcentagem recorrente (1% a 60%), edite chaves PIX e compartilhe links de indicação
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportPartnersCsv}
              disabled={filteredPartners.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingPartner(null);
                setShowNewPartner((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Parceiro
            </button>
          </div>
        </div>

        {/* Partner search & filter toolbar */}
        <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={partnerSearch}
              onChange={(e) => setPartnerSearch(e.target.value)}
              placeholder="Buscar parceiro, e-mail, código ou PIX..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-md text-xs">
              {(['todos', 'ativo', 'pausado'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPartnerStatusFilter(st)}
                  className={`px-2.5 py-1 rounded font-medium capitalize cursor-pointer ${
                    partnerStatusFilter === st
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            {partnerFiltersActive && (
              <button
                type="button"
                onClick={() => {
                  setPartnerSearch('');
                  setPartnerStatusFilter('todos');
                }}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
          </div>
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

        {editingPartner && onUpdatePartner && (
          <form
            onSubmit={handleSavePartnerEdit}
            className="p-5 bg-sky-50/70 dark:bg-sky-950/30 border-b border-sky-200 dark:border-sky-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs"
          >
            <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-between">
              <p className="font-semibold text-sky-900 dark:text-sky-200">
                Editando parceiro:{' '}
                <span className="font-mono">{editingPartner.referralCode}</span>
              </p>
              <button
                type="button"
                onClick={() => setEditingPartner(null)}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                aria-label="Cancelar edição"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nome / Agência
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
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
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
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
                value={editRate}
                onChange={(e) => setEditRate(e.target.value)}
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
                value={editPixKey}
                onChange={(e) => setEditPixKey(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPartner(null)}
                className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-md disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Salvando...' : 'Salvar Alterações'}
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
              {filteredPartners.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    {partnerFiltersActive
                      ? 'Nenhum parceiro encontrado para a busca/filtro atual.'
                      : 'Nenhum parceiro cadastrado ainda.'}
                  </td>
                </tr>
              ) : (
                filteredPartners.map((p) => {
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
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {p.referralCode}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void flashCopy(
                                `link:${p.id}`,
                                refUrl,
                                'Não foi possível copiar o link automaticamente.',
                              )
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {copiedToken === `link:${p.id}` ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedToken === `link:${p.id}` ? 'Link copiado' : 'Copiar link'}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {p.commissionRatePercent}%
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 font-mono text-slate-700 dark:text-slate-300">
                          <span className="truncate max-w-[180px]" title={p.pixKey}>
                            {p.pixKey}
                          </span>
                          <button
                            type="button"
                            title="Copiar chave PIX"
                            aria-label={`Copiar chave PIX de ${p.name}`}
                            onClick={() =>
                              void flashCopy(
                                `pix:${p.id}`,
                                p.pixKey,
                                'Não foi possível copiar a chave PIX automaticamente.',
                              )
                            }
                            className="p-1 text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 rounded cursor-pointer shrink-0"
                          >
                            {copiedToken === `pix:${p.id}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatBRL(partnerTotal)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            p.status === 'ativo'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {p.status === 'ativo' ? 'Ativo' : 'Pausado'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {onUpdatePartner && (
                            <button
                              type="button"
                              title="Editar parceiro"
                              aria-label={`Editar parceiro ${p.name}`}
                              onClick={() => startEditPartner(p)}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-sky-700 dark:hover:text-sky-400 rounded cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === `partner:${p.id}`}
                            title={p.status === 'ativo' ? 'Pausar parceiro' : 'Reativar parceiro'}
                            aria-label={p.status === 'ativo' ? `Pausar ${p.name}` : `Reativar ${p.name}`}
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
                            aria-label={`Remover parceiro ${p.name}`}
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
              Aprove, cancele ou marque como pagas (inclusive em lote) as comissões geradas automaticamente
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCommissionsCsv}
              disabled={filteredCommissions.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        {/* Search, status filter & summary */}
        <div className="px-5 py-3 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={commSearch}
                onChange={(e) => setCommSearch(e.target.value)}
                placeholder="Buscar parceiro, código, tenant..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-md text-xs">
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
              {commFiltersActive && (
                <button
                  type="button"
                  onClick={() => {
                    setCommSearch('');
                    setStatusFilter('todas');
                  }}
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span>
              Exibindo <strong className="text-slate-900 dark:text-slate-100">{filteredSummary.count}</strong> registro(s)
            </span>
            <span>
              Ativo no filtro:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatBRL(filteredSummary.totalBRL)}
              </strong>
            </span>
            <span>
              Pago no filtro:{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {formatBRL(filteredSummary.paidBRL)}
              </strong>
            </span>
          </div>
        </div>

        {/* Bulk action bar */}
        {onBulkUpdateCommissions && selectedInFiltered.length > 0 && (
          <div className="px-5 py-2.5 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-900 dark:text-emerald-200">
              {selectedInFiltered.length} comissão(ões) selecionada(s)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyId?.startsWith('bulk:')}
                onClick={() => void executeBulkAction('approve', selectedInFiltered)}
                className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                Aprovar selecionadas
              </button>
              <button
                type="button"
                disabled={busyId?.startsWith('bulk:')}
                onClick={() =>
                  setConfirmBulkAction({ action: 'mark_paid', ids: selectedInFiltered })
                }
                className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                Marcar pagas
              </button>
              <button
                type="button"
                disabled={busyId?.startsWith('bulk:')}
                onClick={() =>
                  setConfirmBulkAction({ action: 'cancel', ids: selectedInFiltered })
                }
                className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-1 text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
              >
                Limpar seleção
              </button>
            </div>
          </div>
        )}

        {/* Inline bulk confirmation */}
        {confirmBulkAction && (
          <div
            role="alertdialog"
            aria-label="Confirmar ação em lote nas comissões"
            className="mx-5 my-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start gap-2 text-amber-950 dark:text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p>
                Confirmar <strong>{BULK_LABEL[confirmBulkAction.action]}</strong> para{' '}
                <strong>{confirmBulkAction.ids.length}</strong> comissão(ões)? Comissões em estado
                incompatível (ex.: já pagas ao cancelar) serão preservadas automaticamente.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmBulkAction(null)}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busyId?.startsWith('bulk:')}
                onClick={() =>
                  void executeBulkAction(confirmBulkAction.action, confirmBulkAction.ids)
                }
                className={`px-3 py-1.5 rounded text-white font-semibold disabled:opacity-50 cursor-pointer ${
                  confirmBulkAction.action === 'cancel'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                Confirmar
              </button>
            </div>
          </div>
        )}

        {/* Inline single commission confirmation */}
        {confirmCommAction && (
          <div
            role="alertdialog"
            aria-label="Confirmar alteração de comissão"
            className="mx-5 my-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start gap-2 text-amber-950 dark:text-amber-100">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p>
                {confirmCommAction.nextStatus === 'paga' ? 'Marcar como paga' : 'Cancelar'} a
                comissão de{' '}
                <strong className="font-mono">
                  {formatBRL(confirmCommAction.commission.commissionAmountBRL)}
                </strong>{' '}
                para <strong>{confirmCommAction.commission.partnerName}</strong>?
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmCommAction(null)}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busyId === `comm:${confirmCommAction.commission.id}`}
                onClick={() =>
                  void handleCommissionStatus(
                    confirmCommAction.commission.id,
                    confirmCommAction.nextStatus,
                  )
                }
                className={`px-3 py-1.5 rounded text-white font-semibold disabled:opacity-50 cursor-pointer ${
                  confirmCommAction.nextStatus === 'cancelada'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {confirmCommAction.nextStatus === 'paga'
                  ? 'Confirmar pagamento'
                  : 'Confirmar cancelamento'}
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 font-medium">
                {onBulkUpdateCommissions && (
                  <th className="py-3 pl-4 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todas as comissões visíveis"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      className="rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
                    />
                  </th>
                )}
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
              {visibleCommissions.length === 0 ? (
                <tr>
                  <td
                    colSpan={onBulkUpdateCommissions ? 8 : 7}
                    className="py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    Nenhuma comissão encontrada neste filtro.
                  </td>
                </tr>
              ) : (
                visibleCommissions.map((comm) => {
                  const st = COMM_STATUS_LABEL[comm.status];
                  const isBusy = busyId === `comm:${comm.id}`;
                  const isSelected = selectedIds.includes(comm.id);
                  return (
                    <tr
                      key={comm.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                        isSelected ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      {onBulkUpdateCommissions && (
                        <td className="py-3 pl-4 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Selecionar comissão de ${comm.partnerName}`}
                            checked={isSelected}
                            onChange={() => toggleSelectRow(comm.id)}
                            className="rounded border-slate-300 dark:border-slate-600 text-emerald-700 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {new Date(comm.createdAt).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {comm.partnerName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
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
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setConfirmCommAction({ commission: comm, nextStatus: 'paga' })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Marcar Paga
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                title="Cancelar comissão"
                                aria-label={`Cancelar comissão de ${comm.partnerName}`}
                                onClick={() =>
                                  setConfirmCommAction({
                                    commission: comm,
                                    nextStatus: 'cancelada',
                                  })
                                }
                                className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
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

        {filteredCommissions.length > INITIAL_COMM_LIMIT && (
          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>
              Mostrando {visibleCommissions.length} de {filteredCommissions.length} comissão(ões)
            </span>
            <button
              type="button"
              onClick={() => setShowAllCommissions((v) => !v)}
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {showAllCommissions
                ? `Mostrar apenas ${INITIAL_COMM_LIMIT}`
                : `Ver todas (${filteredCommissions.length})`}
            </button>
          </div>
        )}
      </section>

      {pendingPartnerStepUp && (
        <StepUpConfirmModal
          action="partner_payout_change"
          title="Confirmar alteração financeira do parceiro"
          description={`Você está alterando a chave PIX ou taxa de comissão de ${pendingPartnerStepUp.name}. Deseja confirmar esta mudança com um código único de 6 dígitos?`}
          confirmLabel="Salvar dados"
          onCancel={() => setPendingPartnerStepUp(null)}
          onProceed={(proofToken) => commitPartnerEdit(pendingPartnerStepUp, proofToken)}
        />
      )}
    </div>
  );
}
