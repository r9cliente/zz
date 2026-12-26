import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Fingerprint,
  KeyRound,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  activateTrialPaidKeyApi,
  fetchTrialSelfStatusApi,
  requestTrialExtensionApi,
  type TrialSelfStatusResponse,
} from '../api';
import { buildStoreWhatsAppLink } from '../../shared/trialLicense';

interface PublicLicensePortalPageProps {
  onNavigateHome: () => void;
  onOpenWorkspace: () => void;
}

function formatDateBr(iso: string | undefined): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PublicLicensePortalPage({
  onNavigateHome,
  onOpenWorkspace,
}: PublicLicensePortalPageProps) {
  const [state, setState] = useState<TrialSelfStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [lookupKey, setLookupKey] = useState('');
  const [paidKeyInput, setPaidKeyInput] = useState('');
  const [activatingKey, setActivatingKey] = useState(false);

  const [extDays, setExtDays] = useState(7);
  const [extName, setExtName] = useState('');
  const [extPhone, setExtPhone] = useState('');
  const [extEmail, setExtEmail] = useState('');
  const [extReason, setExtReason] = useState('');
  const [requestingExt, setRequestingExt] = useState(false);

  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadStatus = useCallback(async (explicitKey?: string) => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetchTrialSelfStatusApi(explicitKey);
      setState(res);
      if (res.record) {
        setExtName((prev) => prev || res.record?.contact?.contactName || '');
        setExtPhone((prev) => prev || res.record?.contact?.phone || '');
        setExtEmail((prev) => prev || res.record?.contact?.email || '');
      }
      if (res.store?.extensionRequestDefaultDays) {
        setExtDays(res.store.extensionRequestDefaultDays);
      }
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível consultar o status da licença.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const record = state?.record ?? null;
  const store = state?.store ?? {
    trialDays: 7,
    storeCheckoutUrl: '',
    storeSupportWhatsApp: '',
    storePriceLabel: 'A partir de R$ 97/mês',
    allowSelfExtensionRequest: true,
    extensionRequestDefaultDays: 7,
    installerPublicUrl: '',
  };

  const whatsappBuyUrl = useMemo(() => {
    const keyPart = record?.licenseKey ? `Minha licença atual: ${record.licenseKey}. ` : '';
    const hwPart = record?.hardwareIdPreview ? `Hardware: ${record.hardwareIdPreview}. ` : '';
    return buildStoreWhatsAppLink(
      store.storeSupportWhatsApp,
      `Olá! Quero adquirir uma chave definitiva do ZapSaaSPro. ${keyPart}${hwPart}`,
    );
  }, [store.storeSupportWhatsApp, record?.licenseKey, record?.hardwareIdPreview]);

  const statusMeta = useMemo(() => {
    if (!record) {
      return {
        label: 'Aguardando consulta',
        subtitle: 'Informe sua chave de teste ou abra esta página pelo ícone na bandeja do Windows.',
        badgeCls: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    }
    if (record.status === 'revoked') {
      return {
        label: 'Licença bloqueada / revogada',
        subtitle: 'Adquira uma chave ativa ou solicite reativação para continuar usando imediatamente.',
        badgeCls: 'bg-red-100 text-red-800 border-red-200',
      };
    }
    if (record.status === 'expired') {
      return {
        label: 'Período de teste encerrado',
        subtitle: 'Ative uma chave definitiva ou peça uma prorrogação imediata — tudo sincronizado sem reinstalar.',
        badgeCls: 'bg-amber-100 text-amber-800 border-amber-200',
      };
    }
    if (record.tier === 'paid') {
      return {
        label: `Licença ${record.paidPlanId?.toUpperCase() || 'ATIVA'} liberada`,
        subtitle: 'Sua instalação está autenticada e sincronizada com o servidor central.',
        badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      };
    }
    if (record.tier === 'extended') {
      return {
        label: 'Licença prorrogada ativa',
        subtitle: 'Você recebeu dias extras autorizados pelo administrador.',
        badgeCls: 'bg-sky-100 text-sky-800 border-sky-200',
      };
    }
    return {
      label: 'Licença de teste ativa',
      subtitle: 'Aproveite o período de avaliação ou garanta sua chave definitiva a qualquer momento.',
      badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    };
  }, [record]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!lookupKey.trim()) return;
    await loadStatus(lookupKey.trim());
  };

  const handleActivatePaidKey = async (e: FormEvent) => {
    e.preventDefault();
    if (!paidKeyInput.trim()) {
      setFeedback({ kind: 'err', text: 'Digite a chave recebida após a compra.' });
      return;
    }
    setActivatingKey(true);
    setFeedback(null);
    try {
      const res = await activateTrialPaidKeyApi({
        paidLicenseKey: paidKeyInput.trim(),
        currentLicenseKey: record?.licenseKey || lookupKey.trim() || undefined,
      });
      setState((prev) => ({
        ok: true,
        installedLocally: prev?.installedLocally ?? false,
        syncedOnline: true,
        record: res.record,
        store: res.store,
      }));
      setPaidKeyInput('');
      setFeedback({
        kind: 'ok',
        text: 'Chave validada e ativada imediatamente! Seu acesso já está sincronizado.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível ativar a chave informada.',
      });
    } finally {
      setActivatingKey(false);
    }
  };

  const handleRequestExtension = async (e: FormEvent) => {
    e.preventDefault();
    const effectiveKey = record?.licenseKey || lookupKey.trim();
    if (!state?.installedLocally && !effectiveKey) {
      setFeedback({
        kind: 'err',
        text: 'Informe sua chave TRIAL no topo da página antes de solicitar prorrogação.',
      });
      return;
    }
    setRequestingExt(true);
    setFeedback(null);
    try {
      const res = await requestTrialExtensionApi({
        licenseKey: effectiveKey || undefined,
        requestedDays: extDays,
        reason: extReason.trim(),
        contactName: extName.trim(),
        contactPhone: extPhone.trim(),
        contactEmail: extEmail.trim(),
      });
      setState((prev) =>
        prev
          ? { ...prev, record: res.record, syncedOnline: true }
          : {
              ok: true,
              installedLocally: false,
              syncedOnline: true,
              record: res.record,
              store,
            },
      );
      setExtReason('');
      setFeedback({
        kind: 'ok',
        text: `Solicitação de +${extDays} dia(s) enviada em tempo real! Assim que for aprovada, seu app atualiza sozinho.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível enviar o pedido de prorrogação.',
      });
    } finally {
      setRequestingExt(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">Central de Licença ZapSaaSPro</p>
              <p className="text-[11px] text-slate-500 truncate">
                Ativação imediata, compra de chave e prorrogação sincronizada
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {store.installerPublicUrl && (
              <a
                href={store.installerPublicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar .exe ({store.trialDays}d grátis)
              </a>
            )}
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
            >
              Abrir Painel
            </button>
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Início
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {feedback && (
          <div
            role={feedback.kind === 'err' ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-3 text-sm flex items-start gap-2.5 ${
              feedback.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Current License Status Hero */}
        <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold ${statusMeta.badgeCls}`}>
                <Sparkles className="w-3.5 h-3.5" />
                {statusMeta.label}
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {record
                  ? record.status === 'active'
                    ? `${record.daysRemaining} dia(s) restante(s)`
                    : record.status === 'expired'
                      ? 'Renove agora para voltar a atender'
                      : 'Regularize sua licença'
                  : `Teste grátis por ${store.trialDays} dias e ative quando quiser`}
              </h1>
              <p className="text-sm text-slate-600 max-w-2xl">{statusMeta.subtitle}</p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadStatus(lookupKey.trim() || undefined)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Verificar liberação agora
            </button>
          </div>

          {record ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-slate-500">Chave atual</p>
                <p className="font-mono font-bold text-slate-900 mt-1 truncate">
                  {record.paidLicenseKey || record.licenseKey}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-slate-500 inline-flex items-center gap-1">
                  <Fingerprint className="w-3 h-3" /> Hardware vinculado
                </p>
                <p className="font-mono font-semibold text-slate-900 mt-1">{record.hardwareIdPreview}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-slate-500 inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Válida até
                </p>
                <p className="font-semibold text-slate-900 mt-1">{formatDateBr(record.expiresAt)}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-slate-500">Sincronização</p>
                <p className={`font-semibold mt-1 ${state?.syncedOnline ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {state?.syncedOnline ? 'Online com servidor central' : 'Modo offline (cache local)'}
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleLookup(e)} className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <label className="sr-only" htmlFor="lookup-trial-key">
                Sua chave de teste atual
              </label>
              <input
                id="lookup-trial-key"
                type="text"
                value={lookupKey}
                onChange={(e) => setLookupKey(e.target.value)}
                placeholder="Cole sua chave atual (ex: TRIAL-XXXX-XXXX-XXXX-XXXX) para consultar"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900"
              />
              <button
                type="submit"
                disabled={loading || !lookupKey.trim()}
                className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                Consultar licença
              </button>
            </form>
          )}

          {record?.extensionRequest?.status === 'pending' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-3">
              <span>
                <strong>Pedido de prorrogação em análise:</strong> +{record.extensionRequest.requestedDays} dia(s) solicitado em{' '}
                {formatDateBr(record.extensionRequest.requestedAt)}. Assim que aprovado, esta tela atualiza automaticamente.
              </span>
            </div>
          )}

          {store.installerPublicUrl && !state?.installedLocally && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3">
              <div className="text-xs text-emerald-950">
                <p className="font-semibold">Ainda não instalou no seu computador?</p>
                <p className="text-emerald-800">Baixe o instalador oficial com interface visual e ícone na bandeja do Windows.</p>
              </div>
              <a
                href={store.installerPublicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar Instalador (.exe)
              </a>
            </div>
          )}
        </section>

        {/* Action Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* 1. Buy Key */}
          <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <ExternalLink className="w-5 h-5 text-emerald-700" />
              </div>
              <h2 className="text-base font-bold text-slate-900">1. Adquirir Chave Agora</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Garanta acesso completo sem interrupções e com liberação imediata no mesmo computador.
              </p>
              <p className="text-lg font-extrabold text-emerald-700">{store.storePriceLabel}</p>
            </div>
            <div className="space-y-2">
              {store.storeCheckoutUrl ? (
                <a
                  href={store.storeCheckoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
                >
                  Comprar chave online
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : null}
              {whatsappBuyUrl ? (
                <a
                  href={whatsappBuyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold ${
                    store.storeCheckoutUrl
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  }`}
                >
                  <MessageCircle className="w-4 h-4" />
                  Comprar pelo WhatsApp
                </a>
              ) : null}
              {!store.storeCheckoutUrl && !whatsappBuyUrl && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Solicite uma prorrogação ao lado ou aguarde o administrador configurar o link de compra na loja.
                </p>
              )}
            </div>
          </section>

          {/* 2. Activate Purchased Key */}
          <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 flex flex-col justify-between gap-4">
            <form onSubmit={(e) => void handleActivatePaidKey(e)} className="flex flex-col h-full justify-between gap-4">
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-sky-700" />
                </div>
                <h2 className="text-base font-bold text-slate-900">2. Já Tenho uma Chave</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Cole a chave enviada após o pagamento para desbloquear e atualizar seu certificado automaticamente.
                </p>
                <div className="space-y-1.5 pt-1">
                  <label htmlFor="paid-key-input" className="text-xs font-medium text-slate-700 block">
                    Chave de ativação
                  </label>
                  <input
                    id="paid-key-input"
                    type="text"
                    value={paidKeyInput}
                    onChange={(e) => setPaidKeyInput(e.target.value)}
                    placeholder="ZAP-PRO-XXXX-XXXX-XXXX"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-mono text-slate-900 uppercase"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={activatingKey || !paidKeyInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4" />
                {activatingKey ? 'Validando chave...' : 'Ativar imediatamente'}
              </button>
            </form>
          </section>

          {/* 3. Request Immediate Extension */}
          <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 flex flex-col justify-between gap-4">
            <form onSubmit={(e) => void handleRequestExtension(e)} className="flex flex-col h-full justify-between gap-3">
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center">
                  <Clock className="w-5 h-5 text-amber-700" />
                </div>
                <h2 className="text-base font-bold text-slate-900">3. Prolongar Licença</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Precisa de mais tempo para testar? Peça dias extras direto ao suporte em 1 clique.
                </p>
                {store.allowSelfExtensionRequest ? (
                  <div className="space-y-2 pt-1 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="font-medium text-slate-700">Dias extras</span>
                        <select
                          value={extDays}
                          onChange={(e) => setExtDays(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                        >
                          <option value={3}>+3 dias</option>
                          <option value={7}>+7 dias</option>
                          <option value={14}>+14 dias</option>
                          <option value={30}>+30 dias</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-slate-700">WhatsApp</span>
                        <input
                          type="text"
                          value={extPhone}
                          onChange={(e) => setExtPhone(e.target.value)}
                          placeholder="(11) 99999-9999"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                        />
                      </label>
                    </div>
                    <input
                      type="text"
                      value={extName}
                      onChange={(e) => setExtName(e.target.value)}
                      placeholder="Seu nome ou empresa"
                      aria-label="Seu nome ou empresa"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                    />
                    <input
                      type="email"
                      value={extEmail}
                      onChange={(e) => setExtEmail(e.target.value)}
                      placeholder="Seu e-mail (opcional)"
                      aria-label="Seu e-mail"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                    />
                    <input
                      type="text"
                      value={extReason}
                      onChange={(e) => setExtReason(e.target.value)}
                      placeholder="Motivo rápido (opcional)"
                      aria-label="Motivo da prorrogação"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    Prorrogações automáticas estão pausadas no momento. Utilize a opção de compra ao lado.
                  </p>
                )}
              </div>
              {store.allowSelfExtensionRequest && (
                <button
                  type="submit"
                  disabled={requestingExt}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Clock className="w-4 h-4" />
                  {requestingExt ? 'Enviando pedido...' : `Solicitar +${extDays} dia(s)`}
                </button>
              )}
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
