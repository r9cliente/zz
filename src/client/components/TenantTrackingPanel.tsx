import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Check,
  Code2,
  Copy,
  Loader2,
  Play,
  Radio,
  Save,
  ShieldCheck,
  Tags,
} from 'lucide-react';
import {
  buildTrackingInstallSnippet,
  createDefaultTenantTrackingConfig,
  evaluateTenantTrackingReadiness,
  RETARGETING_LOOKBACK_OPTIONS,
  TRACKING_EVENT_NAMES,
  type RetargetingLookbackDays,
  type TenantTrackingPublicConfig,
  type TenantTrackingUpdateInput,
  type TrackingEventName,
} from '../../shared/tenantTracking';
import {
  dispatchTenantTrackingEvent,
  ensureTenantTrackingLoaded,
  getTrackingRuntimeStatus,
} from '../trackingDispatcher';
import { safeCopyToClipboard } from '../utils/clipboard';

interface TenantTrackingPanelProps {
  companyName: string;
  trackingConfig?: TenantTrackingPublicConfig | null;
  onSaveTracking: (payload: TenantTrackingUpdateInput) => Promise<void>;
  hideTestDispatcher?: boolean;
}

const EVENT_LABELS: Record<TrackingEventName, { label: string; desc: string }> = {
  PageView: { label: 'PageView', desc: 'Visualização de página ou landing' },
  Lead: { label: 'Lead', desc: 'Novo contato capturado no WhatsApp' },
  Contact: { label: 'Contact', desc: 'Início de conversa qualificada' },
  InitiateCheckout: { label: 'InitiateCheckout', desc: 'Envio de proposta ou checkout' },
  Purchase: { label: 'Purchase', desc: 'Fatura PIX/pagamento confirmado' },
  Schedule: { label: 'Schedule', desc: 'Agendamento confirmado na agenda' },
};

export function TenantTrackingPanel({
  companyName,
  trackingConfig,
  onSaveTracking,
  hideTestDispatcher = false,
}: TenantTrackingPanelProps) {
  const base = useMemo(
    () => trackingConfig ?? createDefaultTenantTrackingConfig(),
    [trackingConfig],
  );
  const baseRetargeting = useMemo(
    () =>
      base.retargeting ?? {
        lookbackDays: 30 as RetargetingLookbackDays,
        highIntentEvents: ['Lead', 'InitiateCheckout', 'Purchase'] as TrackingEventName[],
        excludeConverters: true,
      },
    [base.retargeting],
  );

  // GA4
  const [ga4Enabled, setGa4Enabled] = useState(base.ga4.enabled);
  const [ga4MeasurementId, setGa4MeasurementId] = useState(base.ga4.measurementId);
  const [ga4PropertyId, setGa4PropertyId] = useState(base.ga4.propertyId || '');
  const [ga4StreamId, setGa4StreamId] = useState(base.ga4.streamId || '');
  const [ga4AudienceId, setGa4AudienceId] = useState(base.ga4.audienceId || '');
  const [ga4ApiSecret, setGa4ApiSecret] = useState('');
  const [clearGa4Secret, setClearGa4Secret] = useState(false);

  // GTM
  const [gtmEnabled, setGtmEnabled] = useState(base.gtm.enabled);
  const [gtmContainerId, setGtmContainerId] = useState(base.gtm.containerId);
  const [gtmWorkspaceName, setGtmWorkspaceName] = useState(base.gtm.workspaceName || '');
  const [gtmEnvironmentName, setGtmEnvironmentName] = useState(base.gtm.environmentName || '');
  const [gtmServerContainerUrl, setGtmServerContainerUrl] = useState(base.gtm.serverContainerUrl || '');
  const [gtmDataLayer, setGtmDataLayer] = useState(base.gtm.dataLayerEventsEnabled);

  // Meta Pixel
  const [pxEnabled, setPxEnabled] = useState(base.metaPixel.enabled);
  const [pixelId, setPixelId] = useState(base.metaPixel.pixelId);
  const [adAccountId, setAdAccountId] = useState(base.metaPixel.adAccountId || '');
  const [customAudienceId, setCustomAudienceId] = useState(base.metaPixel.customAudienceId || '');
  const [catalogId, setCatalogId] = useState(base.metaPixel.catalogId || '');
  const [testEventCode, setTestEventCode] = useState(base.metaPixel.testEventCode || '');
  const [advancedMatching, setAdvancedMatching] = useState(
    base.metaPixel.advancedMatchingEnabled ?? true,
  );
  const [capiToken, setCapiToken] = useState('');
  const [clearCapiToken, setClearCapiToken] = useState(false);

  // Retargeting Audience Settings
  const [lookbackDays, setLookbackDays] = useState<RetargetingLookbackDays>(
    baseRetargeting.lookbackDays,
  );
  const [highIntentEvents, setHighIntentEvents] = useState<TrackingEventName[]>(
    baseRetargeting.highIntentEvents,
  );
  const [excludeConverters, setExcludeConverters] = useState(baseRetargeting.excludeConverters);
  const [audienceTagPrefix, setAudienceTagPrefix] = useState(
    baseRetargeting.audienceTagPrefix || '',
  );

  // Events
  const [events, setEvents] = useState<TrackingEventName[]>(base.events);

  const [saving, setSaving] = useState(false);
  const [testingEvent, setTestingEvent] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [liveCounts, setLiveCounts] = useState<Partial<Record<TrackingEventName, number>>>(
    base.eventCounts ?? {},
  );

  const savedConfigKey = `${base.ga4.enabled}|${base.ga4.measurementId}|${base.ga4.propertyId || ''}|${base.ga4.streamId || ''}|${base.ga4.audienceId || ''}|${base.gtm.enabled}|${base.gtm.containerId}|${base.gtm.workspaceName || ''}|${base.gtm.environmentName || ''}|${base.gtm.serverContainerUrl || ''}|${base.gtm.dataLayerEventsEnabled}|${base.metaPixel.enabled}|${base.metaPixel.pixelId}|${base.metaPixel.adAccountId || ''}|${base.metaPixel.customAudienceId || ''}|${base.metaPixel.catalogId || ''}|${base.metaPixel.testEventCode || ''}|${base.metaPixel.advancedMatchingEnabled ?? true}|${baseRetargeting.lookbackDays}|${baseRetargeting.highIntentEvents.join(',')}|${baseRetargeting.excludeConverters}|${baseRetargeting.audienceTagPrefix || ''}|${base.events.join(',')}`;

  useEffect(() => {
    setGa4Enabled(base.ga4.enabled);
    setGa4MeasurementId(base.ga4.measurementId);
    setGa4PropertyId(base.ga4.propertyId || '');
    setGa4StreamId(base.ga4.streamId || '');
    setGa4AudienceId(base.ga4.audienceId || '');
    setGtmEnabled(base.gtm.enabled);
    setGtmContainerId(base.gtm.containerId);
    setGtmWorkspaceName(base.gtm.workspaceName || '');
    setGtmEnvironmentName(base.gtm.environmentName || '');
    setGtmServerContainerUrl(base.gtm.serverContainerUrl || '');
    setGtmDataLayer(base.gtm.dataLayerEventsEnabled);
    setPxEnabled(base.metaPixel.enabled);
    setPixelId(base.metaPixel.pixelId);
    setAdAccountId(base.metaPixel.adAccountId || '');
    setCustomAudienceId(base.metaPixel.customAudienceId || '');
    setCatalogId(base.metaPixel.catalogId || '');
    setTestEventCode(base.metaPixel.testEventCode || '');
    setAdvancedMatching(base.metaPixel.advancedMatchingEnabled ?? true);
    setLookbackDays(baseRetargeting.lookbackDays);
    setHighIntentEvents(baseRetargeting.highIntentEvents);
    setExcludeConverters(baseRetargeting.excludeConverters);
    setAudienceTagPrefix(baseRetargeting.audienceTagPrefix || '');
    setEvents(base.events);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedConfigKey]);

  useEffect(() => {
    setLiveCounts(base.eventCounts ?? {});
  }, [base.eventCounts]);

  const previewConfig: TenantTrackingPublicConfig = useMemo(
    () => ({
      ga4: {
        enabled: ga4Enabled,
        measurementId: ga4MeasurementId.trim().toUpperCase(),
        propertyId: ga4PropertyId.trim() || undefined,
        streamId: ga4StreamId.trim() || undefined,
        audienceId: ga4AudienceId.trim() || undefined,
        hasApiSecret: clearGa4Secret ? false : Boolean(ga4ApiSecret.trim() || base.ga4.hasApiSecret),
        apiSecretMask: base.ga4.apiSecretMask,
      },
      gtm: {
        enabled: gtmEnabled,
        containerId: gtmContainerId.trim().toUpperCase(),
        workspaceName: gtmWorkspaceName.trim() || undefined,
        environmentName: gtmEnvironmentName.trim() || undefined,
        serverContainerUrl: gtmServerContainerUrl.trim() || undefined,
        dataLayerEventsEnabled: gtmDataLayer,
      },
      metaPixel: {
        enabled: pxEnabled,
        pixelId: pixelId.trim(),
        adAccountId: adAccountId.trim() || undefined,
        customAudienceId: customAudienceId.trim() || undefined,
        catalogId: catalogId.trim() || undefined,
        testEventCode: testEventCode.trim() || undefined,
        advancedMatchingEnabled: advancedMatching,
        hasCapiToken: clearCapiToken ? false : Boolean(capiToken.trim() || base.metaPixel.hasCapiToken),
        capiTokenMask: base.metaPixel.capiTokenMask,
      },
      retargeting: {
        lookbackDays,
        highIntentEvents,
        excludeConverters,
        audienceTagPrefix: audienceTagPrefix.trim() || undefined,
      },
      events,
      eventCounts: liveCounts,
      updatedAt: base.updatedAt,
    }),
    [
      adAccountId,
      advancedMatching,
      audienceTagPrefix,
      base,
      capiToken,
      catalogId,
      clearCapiToken,
      clearGa4Secret,
      customAudienceId,
      events,
      excludeConverters,
      ga4ApiSecret,
      ga4AudienceId,
      ga4Enabled,
      ga4MeasurementId,
      ga4PropertyId,
      ga4StreamId,
      gtmContainerId,
      gtmDataLayer,
      gtmEnabled,
      gtmEnvironmentName,
      gtmServerContainerUrl,
      gtmWorkspaceName,
      highIntentEvents,
      liveCounts,
      lookbackDays,
      pixelId,
      pxEnabled,
      testEventCode,
    ],
  );

  const readiness = useMemo(() => evaluateTenantTrackingReadiness(previewConfig), [previewConfig]);
  const snippet = useMemo(() => buildTrackingInstallSnippet(previewConfig), [previewConfig]);
  const runtimeStatus = getTrackingRuntimeStatus();

  const handleDispatchTestEvent = async (eventName: TrackingEventName) => {
    setTestingEvent(true);
    setTestResult(null);
    setError(null);
    try {
      ensureTenantTrackingLoaded(previewConfig, runtimeStatus.activeTenantId);
      const res = await dispatchTenantTrackingEvent(eventName, {
        pagePath: typeof window !== 'undefined' ? window.location.pathname : '/integracoes',
        source: 'tracking_test_btn',
        force: true,
        ...(eventName === 'Purchase' ? { value: 199.9, currency: 'BRL' } : {}),
        onTrackingUpdated: (updated) => setLiveCounts(updated.eventCounts ?? {}),
      });
      const channels = [
        res.dispatchedToGtag ? 'gtag.js' : null,
        res.dispatchedToDataLayer ? 'dataLayer' : null,
        res.dispatchedToServer ? 'Super CRM' : null,
        res.ga4MpDelivered ? 'GA4 Server MP' : null,
      ].filter(Boolean);
      setTestResult(
        channels.length > 0
          ? `Evento "${eventName}" disparado para: ${channels.join(' · ')}.`
          : `Evento "${eventName}" processado. Ative o GA4 para envio ao Google Analytics.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao disparar evento de teste.');
    } finally {
      setTestingEvent(false);
    }
  };

  const toggleEvent = (ev: TrackingEventName) => {
    setEvents((prev) => (prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev]));
  };

  const toggleHighIntentEvent = (ev: TrackingEventName) => {
    setHighIntentEvents((prev) =>
      prev.includes(ev) ? prev.filter((item) => item !== ev) : [...prev, ev],
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await onSaveTracking({
        ga4: {
          enabled: ga4Enabled,
          measurementId: ga4MeasurementId.trim(),
          propertyId: ga4PropertyId.trim(),
          streamId: ga4StreamId.trim(),
          audienceId: ga4AudienceId.trim(),
          ...(ga4ApiSecret.trim() ? { apiSecret: ga4ApiSecret.trim() } : {}),
          ...(clearGa4Secret ? { clearApiSecret: true } : {}),
        },
        gtm: {
          enabled: gtmEnabled,
          containerId: gtmContainerId.trim(),
          workspaceName: gtmWorkspaceName.trim(),
          environmentName: gtmEnvironmentName.trim(),
          serverContainerUrl: gtmServerContainerUrl.trim(),
          dataLayerEventsEnabled: gtmDataLayer,
        },
        metaPixel: {
          enabled: pxEnabled,
          pixelId: pixelId.trim(),
          adAccountId: adAccountId.trim(),
          customAudienceId: customAudienceId.trim(),
          catalogId: catalogId.trim(),
          testEventCode: testEventCode.trim(),
          advancedMatchingEnabled: advancedMatching,
          ...(capiToken.trim() ? { capiToken: capiToken.trim() } : {}),
          ...(clearCapiToken ? { clearCapiToken: true } : {}),
        },
        retargeting: {
          lookbackDays,
          highIntentEvents,
          excludeConverters,
          audienceTagPrefix: audienceTagPrefix.trim(),
        },
        events,
      });
      setGa4ApiSecret('');
      setClearGa4Secret(false);
      setCapiToken('');
      setClearCapiToken(false);
      setSuccess('Configuração de GA4, Tag Manager e Meta Pixel salva e sincronizada com o Super CRM.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar as tags de rastreamento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="tenant-tracking-panel">
      {error && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200 text-xs font-medium flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-xs font-medium flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Readiness Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Rastreamento &amp; Audiências — {companyName}
            </h3>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            Os IDs públicos ficam disponíveis no Super CRM para criação de públicos e campanhas Ads. Tokens server-side ficam protegidos apenas no servidor.
          </p>
        </div>
        <div className="shrink-0 flex items-center gap-3">
          <div className="text-right">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Prontidão</p>
            <p className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {readiness.activeCount}/{readiness.totalCount} ({readiness.percent}%)
            </p>
          </div>
          <button
            type="button"
            data-testid="tenant-tracking-save-btn"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Salvando...' : 'Salvar tracking'}
          </button>
        </div>
      </div>

      {/* 3-Column Configuration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        {/* GA4 Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">Google Analytics 4</h4>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={ga4Enabled}
                onChange={(e) => setGa4Enabled(e.target.checked)}
                className="accent-emerald-700"
              />
              Ativo
            </label>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Measurement ID (G-XXXX)
              </span>
              <input
                type="text"
                data-testid="tracking-ga4-id-input"
                value={ga4MeasurementId}
                onChange={(e) => setGa4MeasurementId(e.target.value)}
                placeholder="G-ABCD123456"
                className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Property ID
                </span>
                <input
                  type="text"
                  value={ga4PropertyId}
                  onChange={(e) => setGa4PropertyId(e.target.value)}
                  placeholder="123456789"
                  className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Stream ID
                </span>
                <input
                  type="text"
                  value={ga4StreamId}
                  onChange={(e) => setGa4StreamId(e.target.value)}
                  placeholder="987654321"
                  className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Audience ID (retargeting GA4)
              </span>
              <input
                type="text"
                data-testid="tracking-ga4-audience-id-input"
                value={ga4AudienceId}
                onChange={(e) => setGa4AudienceId(e.target.value)}
                placeholder="aud_visitantes_30d"
                className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Measurement Protocol Secret
                </span>
                {base.ga4.hasApiSecret && !clearGa4Secret && (
                  <button
                    type="button"
                    onClick={() => setClearGa4Secret(true)}
                    className="text-[10px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Remover
                  </button>
                )}
              </div>
              <input
                type="password"
                value={ga4ApiSecret}
                onChange={(e) => {
                  setGa4ApiSecret(e.target.value);
                  setClearGa4Secret(false);
                }}
                placeholder={
                  base.ga4.hasApiSecret && !clearGa4Secret
                    ? `Salvo (${base.ga4.apiSecretMask || '••••'})`
                    : 'Opcional (server-side)'
                }
                className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
        </div>

        {/* GTM Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Tags className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">Tag Manager</h4>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={gtmEnabled}
                onChange={(e) => setGtmEnabled(e.target.checked)}
                className="accent-emerald-700"
              />
              Ativo
            </label>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Container ID (GTM-XXXX)
              </span>
              <input
                type="text"
                data-testid="tracking-gtm-id-input"
                value={gtmContainerId}
                onChange={(e) => setGtmContainerId(e.target.value)}
                placeholder="GTM-AB12CD3"
                className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Workspace
                </span>
                <input
                  type="text"
                  value={gtmWorkspaceName}
                  onChange={(e) => setGtmWorkspaceName(e.target.value)}
                  placeholder="Produção Web"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Ambiente
                </span>
                <input
                  type="text"
                  value={gtmEnvironmentName}
                  onChange={(e) => setGtmEnvironmentName(e.target.value)}
                  placeholder="Live"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Server Container URL (HTTPS)
              </span>
              <input
                type="url"
                data-testid="tracking-gtm-server-url-input"
                value={gtmServerContainerUrl}
                onChange={(e) => setGtmServerContainerUrl(e.target.value)}
                placeholder="https://ss.suaempresa.com.br"
                className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="flex items-start gap-2 pt-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={gtmDataLayer}
                onChange={(e) => setGtmDataLayer(e.target.checked)}
                className="accent-emerald-700 mt-0.5"
              />
              <span>
                Enviar eventos estruturados ao <code className="font-mono">dataLayer</code> (Lead, Contact, Purchase).
              </span>
            </label>
          </div>
        </div>

        {/* Meta Pixel Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">Meta Pixel &amp; CAPI</h4>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={pxEnabled}
                onChange={(e) => setPxEnabled(e.target.checked)}
                className="accent-emerald-700"
              />
              Ativo
            </label>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Pixel ID (Dataset ID)
              </span>
              <input
                type="text"
                data-testid="tracking-pixel-id-input"
                value={pixelId}
                onChange={(e) => setPixelId(e.target.value)}
                placeholder="123456789012345"
                className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Conta Ads
                </span>
                <input
                  type="text"
                  value={adAccountId}
                  onChange={(e) => setAdAccountId(e.target.value)}
                  placeholder="act_123456"
                  className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Test Code
                </span>
                <input
                  type="text"
                  value={testEventCode}
                  onChange={(e) => setTestEventCode(e.target.value)}
                  placeholder="TEST12345"
                  className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Custom Audience ID
                </span>
                <input
                  type="text"
                  data-testid="tracking-meta-audience-id-input"
                  value={customAudienceId}
                  onChange={(e) => setCustomAudienceId(e.target.value)}
                  placeholder="123456789012"
                  className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Catalog ID (DPA)
                </span>
                <input
                  type="text"
                  data-testid="tracking-meta-catalog-id-input"
                  value={catalogId}
                  onChange={(e) => setCatalogId(e.target.value)}
                  placeholder="987654321098"
                  className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Token API de Conversões (CAPI)
                </span>
                {base.metaPixel.hasCapiToken && !clearCapiToken && (
                  <button
                    type="button"
                    onClick={() => setClearCapiToken(true)}
                    className="text-[10px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Remover
                  </button>
                )}
              </div>
              <input
                type="password"
                value={capiToken}
                onChange={(e) => {
                  setCapiToken(e.target.value);
                  setClearCapiToken(false);
                }}
                placeholder={
                  base.metaPixel.hasCapiToken && !clearCapiToken
                    ? `Salvo (${base.metaPixel.capiTokenMask || '••••'})`
                    : 'Opcional (server-side)'
                }
                className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="flex items-center gap-2 pt-0.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={advancedMatching}
                onChange={(e) => setAdvancedMatching(e.target.checked)}
                className="accent-emerald-700"
              />
              <span>Correspondência avançada (Advanced Matching)</span>
            </label>
          </div>
        </div>
      </div>

      {/* Custom Retargeting Audiences Settings */}
      <div
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
        data-testid="tracking-retargeting-section"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Audiências personalizadas de retargeting
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Define janela, eventos de alta intenção e exclusão de compradores usados pelo Super Admin ao criar públicos Meta &amp; Google Ads.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={excludeConverters}
              onChange={(e) => setExcludeConverters(e.target.checked)}
              className="accent-emerald-700"
            />
            Excluir compradores (Purchase)
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
              Janela de retargeting (lookback)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {RETARGETING_LOOKBACK_OPTIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  data-testid={`tracking-lookback-${days}`}
                  onClick={() => setLookbackDays(days)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold border cursor-pointer ${
                    lookbackDays === days
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Prefixo do público (Meta / GA4)
            </span>
            <input
              type="text"
              data-testid="tracking-audience-prefix-input"
              value={audienceTagPrefix}
              onChange={(e) => setAudienceTagPrefix(e.target.value)}
              placeholder="retarg_minha_empresa"
              className="w-full px-2.5 py-1.5 font-mono text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
            Eventos de alta intenção (público quente)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {TRACKING_EVENT_NAMES.map((ev) => {
              const selected = highIntentEvents.includes(ev);
              return (
                <button
                  key={ev}
                  type="button"
                  onClick={() => toggleHighIntentEvent(ev)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                    selected
                      ? 'border-indigo-400 dark:border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {ev}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Events Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Eventos de conversão sincronizados com o Super CRM
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                runtimeStatus.ga4Loaded
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
              }`}
            >
              {runtimeStatus.ga4Loaded
                ? `gtag.js ativo (${runtimeStatus.activeGa4Id})`
                : 'gtag.js aguardando ID'}
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {readiness.totalEventsTracked} evento(s) registrado(s)
            </span>
          </div>
        </div>

        {!hideTestDispatcher && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2">
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Dispare um evento real pelo <code className="font-mono">trackingDispatcher</code> para validar o envio ao GA4 e ao monitor do Super Admin.
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="tracking-test-pageview-btn"
                disabled={testingEvent}
                onClick={() => void handleDispatchTestEvent('PageView')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                {testingEvent ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                Testar PageView
              </button>
              <button
                type="button"
                data-testid="tracking-test-lead-btn"
                disabled={testingEvent}
                onClick={() => void handleDispatchTestEvent('Lead')}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer disabled:opacity-60"
              >
                {testingEvent ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                Testar Lead
              </button>
            </div>
          </div>
        )}

        {testResult && (
          <div
            role="status"
            data-testid="tracking-test-result"
            className="px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[11px] font-medium flex items-center gap-2"
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{testResult}</span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {TRACKING_EVENT_NAMES.map((ev) => {
            const active = events.includes(ev);
            const count = liveCounts?.[ev] ?? 0;
            return (
              <button
                key={ev}
                type="button"
                onClick={() => toggleEvent(ev)}
                className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                  active
                    ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100 truncate">
                    {EVENT_LABELS[ev].label}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {count}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {EVENT_LABELS[ev].desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Safe Copyable Install Snippet */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Snippet de instalação (cole no &lt;head&gt; do seu site ou landing page)
            </h4>
          </div>
          <button
            type="button"
            onClick={() => {
              void safeCopyToClipboard(snippet).then((ok) => {
                if (!ok) return;
                setCopiedSnippet(true);
                window.setTimeout(() => setCopiedSnippet(false), 1800);
              });
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer whitespace-nowrap"
          >
            {copiedSnippet ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            {copiedSnippet ? 'Copiado' : 'Copiar snippet'}
          </button>
        </div>
        <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-48">
          <code>{snippet}</code>
        </pre>
      </div>
    </div>
  );
}
