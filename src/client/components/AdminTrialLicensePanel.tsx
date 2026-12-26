import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ban,
  Building2,
  Check,
  Copy,
  Cpu,
  Download,
  Eye,
  Fingerprint,
  KeyRound,
  RefreshCw,
  Radio,
  Save,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  downloadTrialTelemetryCsvApi,
  extendAdminTrialLicenseApi,
  fetchAdminTrialOverviewApi,
  grantAdminTrialPaidKeyApi,
  rejectAdminTrialExtensionApi,
  revokeAdminTrialLicenseApi,
  subscribeTrialEventsStreamApi,
  syncAllTrialInstallationsToCrmApi,
  syncTrialInstallationToCrmApi,
  updateAdminTrialConfigApi,
  updateAdminTrialContactApi,
  type AdminTrialOverviewResponse,
} from '../api';
import {
  formatGeoLabel,
  type InstallationContactInfo,
  type InstallationLiveEvent,
  type TrialLicensePublicRecord,
} from '../../shared/trialLicense';
import { AdminInstallationMap } from './AdminInstallationMap';
import { safeCopyToClipboard } from '../utils/clipboard';

function playPingChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore audio autoplay restrictions
  }
}

function formatDateTimeBr(iso: string): string {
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

const HEALTH_BADGE: Record<
  TrialLicensePublicRecord['healthStatus'],
  { label: string; cls: string }
> = {
  online: {
    label: 'Online',
    cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  },
  idle: {
    label: 'Ociosa',
    cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  },
  offline: {
    label: 'Offline',
    cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  expired: {
    label: 'Expirada',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  },
  revoked: {
    label: 'Revogada',
    cls: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  },
};

export function AdminTrialLicensePanel() {
  const [data, setData] = useState<AdminTrialOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'expired' | 'revoked'>('all');
  const [platformFilter, setPlatformFilter] = useState<'all' | 'windows' | 'linux' | 'macos'>('all');

  // Config draft
  const [enabled, setEnabled] = useState(true);
  const [trialDays, setTrialDays] = useState(7);
  const [enforceHardwareLock, setEnforceHardwareLock] = useState(true);
  const [requireDigitalSignature, setRequireDigitalSignature] = useState(true);
  const [installerPublicUrl, setInstallerPublicUrl] = useState('');
  const [storeCheckoutUrl, setStoreCheckoutUrl] = useState('');
  const [storeSupportWhatsApp, setStoreSupportWhatsApp] = useState('');
  const [storePriceLabel, setStorePriceLabel] = useState('A partir de R$ 97/mês');
  const [allowSelfExtensionRequest, setAllowSelfExtensionRequest] = useState(true);
  const [extensionRequestDefaultDays, setExtensionRequestDefaultDays] = useState(7);

  // Paid key issuance draft
  const [grantPlanId, setGrantPlanId] = useState<'starter' | 'pro' | 'enterprise'>('pro');
  const [grantDays, setGrantDays] = useState(30);
  const [issuedPaidKey, setIssuedPaidKey] = useState<string | null>(null);

  // Detail modal & contact editor
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contactDraft, setContactDraft] = useState<InstallationContactInfo>({
    companyName: '',
    contactName: '',
    email: '',
    phone: '',
    cityState: '',
    segment: '',
    notes: '',
  });
  const [savingContact, setSavingContact] = useState(false);

  // Live map pings & notifications
  const [streamConnected, setStreamConnected] = useState(false);
  const [pingingIds, setPingingIds] = useState<Record<string, number>>({});
  const [recentAlerts, setRecentAlerts] = useState<InstallationLiveEvent[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveToast, setLiveToast] = useState<InstallationLiveEvent | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  const [notificationsPermission, setNotificationsPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'));

  const syncFromResponse = (res: AdminTrialOverviewResponse) => {
    setData(res);
    setEnabled(res.config.enabled);
    setTrialDays(res.config.trialDays);
    setEnforceHardwareLock(res.config.enforceHardwareLock);
    setRequireDigitalSignature(res.config.requireDigitalSignature);
    setInstallerPublicUrl(res.config.installerPublicUrl || '');
    setStoreCheckoutUrl(res.config.storeCheckoutUrl || '');
    setStoreSupportWhatsApp(res.config.storeSupportWhatsApp || '');
    setStorePriceLabel(res.config.storePriceLabel || 'A partir de R$ 97/mês');
    setAllowSelfExtensionRequest(res.config.allowSelfExtensionRequest !== false);
    setExtensionRequestDefaultDays(res.config.extensionRequestDefaultDays ?? 7);
  };

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setFeedback(null);
    }
    try {
      const res = await fetchAdminTrialOverviewApi();
      syncFromResponse(res);
    } catch (err) {
      if (!silent) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao carregar telemetria das instalações.',
        });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  // Real-time SSE stream for instant map pings & install notifications
  useEffect(() => {
    const triggerPingHighlight = (recordId: string, durationMs = 12_000) => {
      const stamp = Date.now();
      setPingingIds((prev) => ({ ...prev, [recordId]: stamp }));
      window.setTimeout(() => {
        setPingingIds((prev) => {
          if (prev[recordId] !== stamp) return prev;
          const next = { ...prev };
          delete next[recordId];
          return next;
        });
      }, durationMs);
    };

    const unsubscribe = subscribeTrialEventsStreamApi({
      onConnected: () => setStreamConnected(true),
      onDisconnect: () => setStreamConnected(false),
      onEvent: (ev) => {
        // Upsert record in local state immediately
        setData((prev) => {
          if (!prev) return prev;
          const idx = prev.records.findIndex((r) => r.id === ev.record.id);
          const nextRecords =
            idx >= 0
              ? prev.records.map((r, i) => (i === idx ? ev.record : r))
              : [ev.record, ...prev.records];
          return {
            ...prev,
            records: nextRecords,
            stats: {
              total: nextRecords.length,
              active: nextRecords.filter((r) => r.status === 'active').length,
              expired: nextRecords.filter((r) => r.status === 'expired').length,
              revoked: nextRecords.filter((r) => r.status === 'revoked').length,
              online: nextRecords.filter((r) => r.healthStatus === 'online').length,
              withContact: nextRecords.filter(
                (r) =>
                  Boolean(
                    r.contact.companyName.trim() ||
                      r.contact.contactName.trim() ||
                      r.contact.email.trim() ||
                      r.contact.phone.trim(),
                  ),
              ).length,
              syncedToCrm: nextRecords.filter((r) => Boolean(r.crmLeadId)).length,
              whatsappConnected: nextRecords.filter((r) => r.telemetry.whatsappConnected).length,
              totalMessages: nextRecords.reduce((acc, r) => acc + (r.telemetry.messagesCount || 0), 0),
              totalLeads: nextRecords.reduce((acc, r) => acc + (r.telemetry.leadsCount || 0), 0),
              located: nextRecords.filter((r) => Boolean(r.geo)).length,
              paid: nextRecords.filter((r) => r.tier === 'paid').length,
              extended: nextRecords.filter((r) => r.tier === 'extended').length,
              pendingExtensions: nextRecords.filter((r) => r.extensionRequest?.status === 'pending').length,
            },
          };
        });

        if (
          ev.type === 'installed' ||
          ev.type === 'online' ||
          ev.type === 'extension_requested' ||
          ev.type === 'paid_activated'
        ) {
          triggerPingHighlight(ev.record.id, ev.type === 'installed' || ev.type === 'extension_requested' ? 16_000 : 10_000);
          setRecentAlerts((prev) => [ev, ...prev].slice(0, 20));
          setUnreadCount((c) => c + 1);
          setLiveToast(ev);
          window.setTimeout(() => {
            setLiveToast((curr) => (curr?.eventId === ev.eventId ? null : curr));
          }, 9_000);
          if (soundEnabledRef.current) playPingChime();
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              const title =
                ev.type === 'installed'
                  ? 'Nova instalação ZapSaaSPro!'
                  : ev.type === 'extension_requested'
                    ? 'Pedido de prorrogação de licença!'
                    : ev.type === 'paid_activated'
                      ? 'Chave paga ativada!'
                      : 'Instalação online!';
              new Notification(title, { body: ev.summary });
            } catch {
              // Ignore notification failures
            }
          }
        }
      },
    });

    // Polling fallback keeps online/green status fresh if SSE disconnects
    const poll = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void load(true);
    }, 15_000);

    return () => {
      unsubscribe();
      window.clearInterval(poll);
    };
  }, [load]);

  const handleRequestNotifications = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    void Notification.requestPermission().then((perm) => {
      setNotificationsPermission(perm);
    });
  };

  const selectedRecord = useMemo(
    () => data?.records.find((r) => r.id === selectedId) ?? null,
    [data, selectedId],
  );

  useEffect(() => {
    if (selectedRecord) {
      setContactDraft({ ...selectedRecord.contact });
    }
  }, [selectedRecord]);

  const filteredRecords = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (platformFilter !== 'all' && r.platform !== platformFilter) return false;
      if (!q) return true;
      return [
        r.licenseKey,
        r.hardwareIdPreview,
        r.machineLabel,
        r.contact.companyName,
        r.contact.contactName,
        r.contact.email,
        r.contact.phone,
        r.contact.cityState,
        r.contact.segment,
        r.telemetry.osVersion,
        r.telemetry.cpuModel,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [data, search, statusFilter, platformFilter]);

  const handleSaveConfig = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await updateAdminTrialConfigApi({
        enabled,
        trialDays,
        enforceHardwareLock,
        requireDigitalSignature,
        installerPublicUrl: installerPublicUrl.trim(),
        storeCheckoutUrl: storeCheckoutUrl.trim(),
        storeSupportWhatsApp: storeSupportWhatsApp.trim(),
        storePriceLabel: storePriceLabel.trim(),
        allowSelfExtensionRequest,
        extensionRequestDefaultDays,
      });
      syncFromResponse(res);
      setFeedback({
        kind: 'ok',
        text: 'Política de loja, licença de teste e trava de hardware atualizadas.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar política de teste.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExtend = async (id: string, days: number) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await extendAdminTrialLicenseApi(id, {
        days,
        clearRevoked: true,
        reason: `Prorrogação rápida +${days}d pelo Super Admin`,
      });
      syncFromResponse(res);
      setFeedback({
        kind: 'ok',
        text: `Licença prorrogada em +${days} dia(s)! Certificado Ed25519 reemitido automaticamente.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao prorrogar licença.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectExtension = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await rejectAdminTrialExtensionApi(id);
      syncFromResponse(res);
      setFeedback({ kind: 'ok', text: 'Pedido de prorrogação marcado como recusado.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao recusar solicitação.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleGrantPaidKey = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    setIssuedPaidKey(null);
    try {
      const res = await grantAdminTrialPaidKeyApi(id, {
        planId: grantPlanId,
        durationDays: grantDays,
      });
      syncFromResponse(res);
      setIssuedPaidKey(res.paidLicenseKey);
      setFeedback({
        kind: 'ok',
        text: `Chave ${res.paidLicenseKey} (${grantPlanId.toUpperCase()} · ${grantDays}d) gerada e vinculada imediatamente à instalação!`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao gerar chave paga.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveContact = async () => {
    if (!selectedRecord) return;
    setSavingContact(true);
    setFeedback(null);
    try {
      const res = await updateAdminTrialContactApi(selectedRecord.id, contactDraft);
      syncFromResponse(res);
      setFeedback({ kind: 'ok', text: 'Dados de contato atualizados na instalação.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar contato.',
      });
    } finally {
      setSavingContact(false);
    }
  };

  const handleSyncOne = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await syncTrialInstallationToCrmApi(id);
      syncFromResponse(res);
      setFeedback({
        kind: 'ok',
        text: res.created
          ? 'Instalação adicionada como novo lead no CRM interno!'
          : 'Lead existente no CRM atualizado com a telemetria mais recente!',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao enviar instalação para o CRM.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    setFeedback(null);
    try {
      const res = await syncAllTrialInstallationsToCrmApi();
      syncFromResponse(res);
      setFeedback({
        kind: 'ok',
        text: `Sincronização concluída: ${res.createdCount} lead(s) novo(s) e ${res.updatedCount} atualizado(s) no CRM interno.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao sincronizar instalações com o CRM.',
      });
    } finally {
      setSyncingAll(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setFeedback(null);
    try {
      await downloadTrialTelemetryCsvApi();
      setFeedback({
        kind: 'ok',
        text: 'Arquivo CSV de telemetria baixado (pronto para Excel e importação no CRM).',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao exportar CSV.',
      });
    } finally {
      setExportingCsv(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await revokeAdminTrialLicenseApi(id, 'Revogada no painel Super Admin');
      syncFromResponse(res);
      setFeedback({ kind: 'ok', text: 'Licença de teste revogada com sucesso.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao revogar licença.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = async (key: string, value: string) => {
    const ok = await safeCopyToClipboard(value);
    if (!ok) return;
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  return (
    <section
      data-testid="admin-trial-license-panel"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-lg p-5 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Fingerprint className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Instalador Universal — Telemetria Completa &amp; CRM
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Acompanhe cada instalação em tempo real (hardware SHA-256, sistema, uso e contato), exporte CSV ou envie direto para o CRM interno.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={syncingAll || !data || data.records.length === 0}
            onClick={() => void handleSyncAll()}
            data-testid="trial-sync-crm-all-btn"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {syncingAll ? 'Sincronizando...' : 'Sincronizar todos p/ CRM'}
          </button>
          <button
            type="button"
            disabled={exportingCsv || !data || data.records.length === 0}
            onClick={() => void handleExportCsv()}
            data-testid="trial-export-csv-btn"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {exportingCsv ? 'Exportando...' : 'Exportar CSV'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSaveConfig()}
            data-testid="trial-config-save-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : 'Salvar política'}
          </button>
        </div>
      </div>

      {liveToast && (
        <div
          role="status"
          data-testid="live-install-toast"
          className="px-4 py-3 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-100 flex items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
            </span>
            <Radio className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">
                {liveToast.type === 'installed'
                  ? 'Nova instalação detectada no mapa!'
                  : liveToast.type === 'extension_requested'
                    ? 'Pedido de prorrogação recebido!'
                    : liveToast.type === 'paid_activated'
                      ? 'Chave paga ativada com sucesso!'
                      : 'Instalação ficou online!'}
              </p>
              <p className="text-[11px] text-emerald-800 dark:text-emerald-200 truncate">
                {liveToast.summary}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedId(liveToast.record.id);
                setLiveToast(null);
              }}
              className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-md cursor-pointer"
            >
              Ver ficha
            </button>
            <button
              type="button"
              aria-label="Dispensar notificação"
              onClick={() => setLiveToast(null)}
              className="p-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.kind === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Interactive Live Installation Map */}
      {data && (
        <AdminInstallationMap
          records={data.records}
          pingingIds={pingingIds}
          recentAlerts={recentAlerts}
          unreadCount={unreadCount}
          streamConnected={streamConnected}
          soundEnabled={soundEnabled}
          notificationsPermission={notificationsPermission}
          onToggleSound={() => setSoundEnabled((prev) => !prev)}
          onRequestNotifications={handleRequestNotifications}
          onClearUnread={() => setUnreadCount(0)}
          onOpenRecord={(id) => setSelectedId(id)}
        />
      )}

      {/* Telemetry KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { label: 'Instalações', value: data.stats.total, cls: 'text-slate-900 dark:text-white' },
            { label: 'Online agora', value: data.stats.online, cls: 'text-emerald-700 dark:text-emerald-400' },
            { label: 'Testes ativos', value: data.stats.active, cls: 'text-sky-700 dark:text-sky-400' },
            { label: 'Com contato', value: data.stats.withContact, cls: 'text-violet-700 dark:text-violet-400' },
            { label: 'No CRM', value: data.stats.syncedToCrm, cls: 'text-emerald-700 dark:text-emerald-400' },
            { label: 'WhatsApp ativo', value: data.stats.whatsappConnected, cls: 'text-amber-700 dark:text-amber-400' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/50 px-3 py-2.5"
            >
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {item.label}
              </p>
              <p className={`text-lg font-bold tabular-nums mt-0.5 ${item.cls}`}>{item.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Policy & Store Publishing Settings */}
      <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Loja Pública (.exe) — Compra, Chave e Prorrogação
            </h4>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Estes dados sincronizam em tempo real com a tela <span className="font-mono">/licenca</span> de todos os instaladores publicados.
            </p>
          </div>
          <a
            href="/licenca"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50"
          >
            Abrir portal /licenca
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            Dias de teste único
            <input
              type="number"
              min={1}
              max={90}
              value={trialDays}
              onChange={(e) => setTrialDays(Number(e.target.value))}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300 md:col-span-2">
            Link direto do instalador (ex: GitHub Releases latest)
            <input
              type="url"
              value={installerPublicUrl}
              onChange={(e) => setInstallerPublicUrl(e.target.value)}
              placeholder="https://github.com/SEU-USUARIO/SEU-REPO/releases/latest/download/ZapSaaSPro-Setup-Windows.exe"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300 md:col-span-2">
            Link de checkout / compra imediata
            <input
              type="url"
              value={storeCheckoutUrl}
              onChange={(e) => setStoreCheckoutUrl(e.target.value)}
              placeholder="https://seu-checkout.com.br/zapsaaspro"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            WhatsApp comercial (DDD + número)
            <input
              type="text"
              value={storeSupportWhatsApp}
              onChange={(e) => setStoreSupportWhatsApp(e.target.value)}
              placeholder="5511999999999"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300 md:col-span-2">
            Etiqueta de preço exibida na loja
            <input
              type="text"
              value={storePriceLabel}
              onChange={(e) => setStorePriceLabel(e.target.value)}
              placeholder="A partir de R$ 97/mês"
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-300">
            Dias padrão de prorrogação
            <input
              type="number"
              min={1}
              max={90}
              value={extensionRequestDefaultDays}
              onChange={(e) => setExtensionRequestDefaultDays(Number(e.target.value))}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-emerald-600 rounded"
            />
            Ativação automática ativa
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={enforceHardwareLock}
              onChange={(e) => setEnforceHardwareLock(e.target.checked)}
              className="h-4 w-4 accent-emerald-600 rounded"
            />
            Bloquear reutilização por hardware (SHA-256)
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={requireDigitalSignature}
              onChange={(e) => setRequireDigitalSignature(e.target.checked)}
              className="h-4 w-4 accent-emerald-600 rounded"
            />
            Exigir assinatura digital Ed25519
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowSelfExtensionRequest}
              onChange={(e) => setAllowSelfExtensionRequest(e.target.checked)}
              className="h-4 w-4 accent-emerald-600 rounded"
            />
            Permitir pedido de prorrogação no app
          </label>
        </div>
      </div>

      {/* Store Publish Readiness Checklist */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
          {[
            {
              label: 'Chave Ed25519 persistente',
              ok: data.persistentKeyConfigured,
              hint: data.persistentKeyConfigured ? 'Pronta' : 'Configurar no .env',
            },
            {
              label: 'Link público do .exe',
              ok: Boolean(installerPublicUrl.trim()),
              hint: installerPublicUrl.trim() ? 'Configurado' : 'Cole o link da release',
            },
            {
              label: 'Compra / WhatsApp da loja',
              ok: Boolean(storeCheckoutUrl.trim() || storeSupportWhatsApp.trim()),
              hint: storeCheckoutUrl.trim() || storeSupportWhatsApp.trim() ? 'Pronto' : 'Adicione checkout ou WhatsApp',
            },
            {
              label: 'Pedidos de prorrogação',
              ok: (data.stats.pendingExtensions ?? 0) === 0,
              hint:
                (data.stats.pendingExtensions ?? 0) > 0
                  ? `${data.stats.pendingExtensions} pendente(s)`
                  : 'Nenhum pendente',
            },
          ].map((chk) => (
            <div
              key={chk.label}
              className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${
                chk.ok
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
              }`}
            >
              <span className="font-semibold truncate">{chk.label}</span>
              <span className="shrink-0 font-medium">{chk.hint}</span>
            </div>
          ))}
        </div>
      )}

      {/* Digital Signature Status & Public Key */}
      {data && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Assinatura Digital Ed25519 · <span className="font-mono">{data.keyId}</span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopy('pub-key', data.publicKeyPem)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {copiedKey === 'pub-key' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copiedKey === 'pub-key' ? 'Chave copiada' : 'Copiar chave pública'}
            </button>
          </div>
          {!data.persistentKeyConfigured && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              Usando chave Ed25519 temporária nesta sessão. Defina <span className="font-mono">TRIAL_SIGNING_PRIVATE_KEY_PEM</span> e <span className="font-mono">TRIAL_HMAC_PEPPER</span> nas variáveis de ambiente para manter as assinaturas entre reinicializações.
            </p>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar empresa, responsável, e-mail, WhatsApp, licença ou hardware..."
            className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          aria-label="Filtrar por status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
        >
          <option value="all">Todos status</option>
          <option value="active">Ativas</option>
          <option value="expired">Expiradas</option>
          <option value="revoked">Revogadas</option>
        </select>
        <select
          aria-label="Filtrar por plataforma"
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value as typeof platformFilter)}
          className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
        >
          <option value="all">Todas plataformas</option>
          <option value="windows">Windows</option>
          <option value="linux">Linux</option>
          <option value="macos">macOS</option>
        </select>
      </div>

      {/* Installations Table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-emerald-600" />
            Equipamentos registrados ({filteredRecords.length} de {data?.records.length ?? 0})
          </span>
          {data && (
            <span className="tabular-nums">
              {data.stats.totalMessages} msg(s) · {data.stats.totalLeads} lead(s) nas instalações
            </span>
          )}
        </div>
        {filteredRecords.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            Nenhuma instalação encontrada com os filtros atuais. Assim que um cliente executar o instalador, os dados completos de contato, hardware e uso aparecerão aqui.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-700/80 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3 py-2 font-semibold">Empresa / Contato</th>
                  <th className="px-3 py-2 font-semibold">Licença &amp; Hardware</th>
                  <th className="px-3 py-2 font-semibold">Sistema / Specs</th>
                  <th className="px-3 py-2 font-semibold">Uso</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {filteredRecords.map((rec) => {
                  const health = HEALTH_BADGE[rec.healthStatus];
                  return (
                    <tr key={rec.id} className="bg-white dark:bg-slate-900 align-top">
                      <td className="px-3 py-2.5 min-w-[160px]">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {rec.contact.companyName || rec.machineLabel}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {rec.contact.contactName || 'Sem contato'}
                          {rec.contact.cityState ? ` · ${rec.contact.cityState}` : ''}
                        </p>
                        {(rec.contact.phone || rec.contact.email) && (
                          <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 mt-0.5">
                            {rec.contact.phone || rec.contact.email}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1">
                          <KeyRound className="w-3 h-3 text-emerald-600" />
                          {rec.licenseKey}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          {rec.hardwareIdPreview}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 min-w-[160px]">
                        <p className="text-slate-800 dark:text-slate-200 font-medium capitalize">
                          {rec.platform}
                          {rec.telemetry.osVersion ? ` · ${rec.telemetry.osVersion}` : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {rec.telemetry.ramTotalGb ? `${rec.telemetry.ramTotalGb} GB RAM` : 'RAM n/d'}
                          {rec.telemetry.cpuCores ? ` · ${rec.telemetry.cpuCores} cores` : ''}
                          {rec.telemetry.diskFreeGb ? ` · ${rec.telemetry.diskFreeGb} GB livre` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        <p>
                          WA: {rec.telemetry.whatsappConnected ? 'Online' : 'Aguard.'} · {rec.telemetry.messagesCount} msg
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                          {rec.telemetry.leadsCount} lead · {rec.heartbeatCount} sinal(is)
                        </p>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap space-y-1">
                        <span className={`inline-flex rounded px-2 py-0.5 text-[11px] font-semibold ${health.cls}`}>
                          {health.label}
                          {rec.status === 'active' ? ` (${rec.daysRemaining}d)` : ''}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          {rec.tier === 'paid' && (
                            <span className="inline-flex rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Paga {rec.paidPlanId?.toUpperCase() || ''}
                            </span>
                          )}
                          {rec.tier === 'extended' && (
                            <span className="inline-flex rounded bg-sky-100 dark:bg-sky-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:text-sky-300">
                              +{rec.totalExtendedDays || 0}d extra
                            </span>
                          )}
                          {rec.extensionRequest?.status === 'pending' && (
                            <span className="inline-flex rounded bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:text-amber-200">
                              Pede +{rec.extensionRequest.requestedDays}d
                            </span>
                          )}
                          {rec.crmLeadId ? (
                            <span className="inline-flex rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                              No CRM
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400">Pendente CRM</span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyId === rec.id}
                            onClick={() => void handleExtend(rec.id, 7)}
                            title="Prorrogar +7 dias imediatamente"
                            className="inline-flex items-center px-1.5 py-1 text-[11px] font-semibold text-sky-800 dark:text-sky-200 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded cursor-pointer disabled:opacity-50"
                          >
                            +7d
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIssuedPaidKey(null);
                              setSelectedId(rec.id);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            Ficha
                          </button>
                          <button
                            type="button"
                            disabled={busyId === rec.id}
                            onClick={() => void handleSyncOne(rec.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" />
                            CRM
                          </button>
                          {rec.status !== 'revoked' && (
                            <button
                              type="button"
                              disabled={busyId === rec.id}
                              onClick={() => void handleRevoke(rec.id)}
                              aria-label={`Revogar ${rec.licenseKey}`}
                              className="inline-flex items-center p-1 text-red-700 bg-red-50 hover:bg-red-100 rounded cursor-pointer dark:text-red-300 dark:bg-red-950/50 dark:hover:bg-red-900/60"
                            >
                              <Ban className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Full Telemetry & CRM Detail Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ficha completa de telemetria"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {selectedRecord.contact.companyName || selectedRecord.machineLabel} ·{' '}
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    {selectedRecord.licenseKey}
                  </span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedRecord.hardwareIdPreview} · Assinatura {selectedRecord.signatureKeyId}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar ficha"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {/* Instant License Extension & Paid Key Activation Controls */}
              <div className="rounded-lg border border-sky-200 dark:border-sky-900 bg-sky-50/60 dark:bg-sky-950/30 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h5 className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                      Liberar, Prorrogar ou Gerar Chave Paga (sincroniza na hora)
                    </h5>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Qualquer ajuste reemite o certificado Ed25519 e atualiza o app do cliente no próximo sinal (ou clique em &quot;Verificar liberação agora&quot;).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[7, 14, 30].map((d) => (
                      <button
                        key={d}
                        type="button"
                        disabled={busyId === selectedRecord.id}
                        onClick={() => void handleExtend(selectedRecord.id, d)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-sky-700 hover:bg-sky-800 text-white rounded-md cursor-pointer disabled:opacity-50"
                      >
                        +{d} dias
                      </button>
                    ))}
                  </div>
                </div>

                {selectedRecord.extensionRequest?.status === 'pending' && (
                  <div className="rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-950 dark:text-amber-100">
                    <span>
                      <strong>Pedido pendente:</strong> +{selectedRecord.extensionRequest.requestedDays}d
                      {selectedRecord.extensionRequest.reason ? ` — "${selectedRecord.extensionRequest.reason}"` : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === selectedRecord.id}
                        onClick={() =>
                          void handleExtend(
                            selectedRecord.id,
                            selectedRecord.extensionRequest?.requestedDays || 7,
                          )
                        }
                        className="px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Aprovar agora
                      </button>
                      <button
                        type="button"
                        disabled={busyId === selectedRecord.id}
                        onClick={() => void handleRejectExtension(selectedRecord.id)}
                        className="px-2 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Recusar
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-end gap-2 pt-1 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">Plano da chave</span>
                    <select
                      value={grantPlanId}
                      onChange={(e) => setGrantPlanId(e.target.value as 'starter' | 'pro' | 'enterprise')}
                      className="block rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="starter">Starter</option>
                      <option value="pro">Pro</option>
                      <option value="enterprise">Enterprise</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">Validade (dias)</span>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={grantDays}
                      onChange={(e) => setGrantDays(Number(e.target.value))}
                      className="block w-24 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busyId === selectedRecord.id}
                    onClick={() => void handleGrantPaidKey(selectedRecord.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Gerar &amp; ativar chave paga
                  </button>
                  {(issuedPaidKey || selectedRecord.paidLicenseKey) && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy('paid-key', issuedPaidKey || selectedRecord.paidLicenseKey || '')
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono font-semibold text-emerald-800 dark:text-emerald-200 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-md cursor-pointer"
                    >
                      {copiedKey === 'paid-key' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {issuedPaidKey || selectedRecord.paidLicenseKey}
                    </button>
                  )}
                </div>
              </div>

              {/* Contact / CRM Enrichment Form */}
              <div className="space-y-3 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-950/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                    Dados de Contato para o CRM
                  </h5>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingContact}
                      onClick={() => void handleSaveContact()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-slate-900 dark:bg-emerald-700 hover:bg-slate-800 dark:hover:bg-emerald-600 rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3 h-3" />
                      {savingContact ? 'Salvando...' : 'Salvar contato'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === selectedRecord.id}
                      onClick={() => void handleSyncOne(selectedRecord.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3 h-3" />
                      {selectedRecord.crmLeadId ? 'Atualizar no CRM' : 'Enviar p/ CRM'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    value={contactDraft.companyName}
                    onChange={(e) => setContactDraft((p) => ({ ...p, companyName: e.target.value }))}
                    placeholder="Nome da empresa"
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={contactDraft.contactName}
                    onChange={(e) => setContactDraft((p) => ({ ...p, contactName: e.target.value }))}
                    placeholder="Responsável"
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="email"
                    value={contactDraft.email}
                    onChange={(e) => setContactDraft((p) => ({ ...p, email: e.target.value }))}
                    placeholder="E-mail comercial"
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={contactDraft.phone}
                    onChange={(e) => setContactDraft((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="WhatsApp / Telefone"
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={contactDraft.cityState}
                    onChange={(e) => setContactDraft((p) => ({ ...p, cityState: e.target.value }))}
                    placeholder="Cidade/UF"
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={contactDraft.segment}
                    onChange={(e) => setContactDraft((p) => ({ ...p, segment: e.target.value }))}
                    placeholder="Segmento / Nicho"
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                  />
                  <textarea
                    rows={2}
                    value={contactDraft.notes}
                    onChange={(e) => setContactDraft((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Observações comerciais para a equipe..."
                    className="sm:col-span-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Hardware & Environment Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                {[
                  ['Sistema', `${selectedRecord.platform} ${selectedRecord.telemetry.osVersion}`.trim()],
                  ['Arquitetura', selectedRecord.telemetry.arch || '—'],
                  ['Máquina', selectedRecord.machineLabel],
                  ['CPU', selectedRecord.telemetry.cpuModel || '—'],
                  ['Núcleos CPU', String(selectedRecord.telemetry.cpuCores || 0)],
                  ['RAM Total', `${selectedRecord.telemetry.ramTotalGb || 0} GB`],
                  ['Disco Livre', `${selectedRecord.telemetry.diskFreeGb || 0} GB`],
                  ['Node.js', selectedRecord.telemetry.nodeVersion || '—'],
                  ['Fuso / Idioma', `${selectedRecord.telemetry.timezone || '—'} · ${selectedRecord.telemetry.locale || '—'}`],
                  [
                    'Localização no Mapa',
                    selectedRecord.geo
                      ? `${formatGeoLabel(selectedRecord.geo, selectedRecord.contact.cityState)} (${selectedRecord.geo.lat}, ${selectedRecord.geo.lng})`
                      : selectedRecord.contact.cityState || '—',
                  ],
                  ['IP Mascarado', selectedRecord.telemetry.ipMasked || '—'],
                  ['Origem', selectedRecord.telemetry.installSource || 'direct'],
                  ['Instalador', `v${selectedRecord.installerVersion}`],
                  ['WhatsApp', selectedRecord.telemetry.whatsappConnected ? 'Conectado' : 'Aguardando'],
                  ['Mensagens / Leads', `${selectedRecord.telemetry.messagesCount} / ${selectedRecord.telemetry.leadsCount}`],
                  ['Uptime', `${selectedRecord.telemetry.uptimeMinutes} min`],
                  ['Ativado em', formatDateTimeBr(selectedRecord.issuedAt)],
                  ['Expira em', formatDateTimeBr(selectedRecord.expiresAt)],
                  ['Último sinal', formatDateTimeBr(selectedRecord.lastVerifiedAt)],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 px-3 py-2"
                  >
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {label}
                    </p>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                      {val}
                    </p>
                  </div>
                ))}
              </div>

              {/* Event Timeline */}
              <div className="space-y-2">
                <h5 className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-emerald-600" />
                  Linha do tempo de eventos ({selectedRecord.recentEvents.length})
                </h5>
                {selectedRecord.recentEvents.length === 0 ? (
                  <p className="text-xs text-slate-400">Sem eventos registrados ainda.</p>
                ) : (
                  <ul className="space-y-1.5 max-h-48 overflow-y-auto">
                    {selectedRecord.recentEvents.map((ev, i) => (
                      <li
                        key={`${ev.at}-${i}`}
                        className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-3 py-2 flex items-start justify-between gap-3 text-[11px]"
                      >
                        <span className="text-slate-800 dark:text-slate-200">{ev.summary}</span>
                        <span className="text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                          {formatDateTimeBr(ev.at)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
