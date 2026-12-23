import { useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Loader2,
  MessageCircle,
  Send,
  ShieldAlert,
  Trash2,
  Volume2,
  Webhook,
} from 'lucide-react';
import {
  TENANT_ALERT_COOLDOWN_OPTIONS,
  countActiveAlertChannels,
  countActiveAlertRules,
  sanitizeAlertPhone,
  validateTenantAlertWebhookUrl,
  type TenantAlertCooldownMinutes,
  type TenantAlertHistoryEntry,
  type TenantUrgentAlertConfig,
} from '../../shared/tenantAlerts';
import {
  getBrowserPushPermission,
  requestBrowserPushPermission,
  showBrowserUrgentNotification,
} from '../utils/urgentAlerts';

interface TenantAlertsConfigPanelProps {
  tenantId: string;
  tenantName: string;
  config: TenantUrgentAlertConfig;
  onChangeConfig: (next: TenantUrgentAlertConfig) => void;
  alertHistory: TenantAlertHistoryEntry[];
  onClearHistory: () => void;
  onTestWebhook: (url: string) => Promise<{
    ok: boolean;
    status: number | null;
    latencyMs: number;
    error?: string;
  }>;
  onPreviewSound: () => void;
}

const PUSH_STATUS_LABEL: Record<ReturnType<typeof getBrowserPushPermission>, string> = {
  granted: 'Permitido',
  denied: 'Bloqueado no navegador',
  default: 'Aguardando permissão',
  unsupported: 'Indisponível neste navegador',
};

function formatAlertTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TenantAlertsConfigPanel({
  tenantId,
  tenantName,
  config,
  onChangeConfig,
  alertHistory,
  onClearHistory,
  onTestWebhook,
  onPreviewSound,
}: TenantAlertsConfigPanelProps) {
  const [pushPermission, setPushPermission] = useState(getBrowserPushPermission);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const activeChannels = countActiveAlertChannels(config);
  const activeRules = countActiveAlertRules(config);
  const webhookCheck = config.webhookUrl
    ? validateTenantAlertWebhookUrl(config.webhookUrl)
    : null;

  const updateChannel = <K extends keyof TenantUrgentAlertConfig['channels']>(
    key: K,
    value: TenantUrgentAlertConfig['channels'][K],
  ) => {
    onChangeConfig({
      ...config,
      channels: {
        ...config.channels,
        [key]: value,
      },
    });
  };

  const updateRule = <K extends keyof TenantUrgentAlertConfig['rules']>(
    key: K,
    value: TenantUrgentAlertConfig['rules'][K],
  ) => {
    onChangeConfig({
      ...config,
      rules: {
        ...config.rules,
        [key]: value,
      },
    });
  };

  const handleToggleBrowserPush = async (enabled: boolean) => {
    setPushFeedback(null);
    if (!enabled) {
      updateChannel('browserPush', false);
      return;
    }
    const perm = await requestBrowserPushPermission();
    setPushPermission(perm);
    if (perm === 'granted') {
      updateChannel('browserPush', true);
      setPushFeedback('Notificações do navegador ativadas.');
    } else if (perm === 'denied') {
      updateChannel('browserPush', false);
      setPushFeedback('Permissão bloqueada. Libere as notificações nas configurações do navegador.');
    } else if (perm === 'unsupported') {
      updateChannel('browserPush', false);
      setPushFeedback('Este navegador não oferece suporte a notificações push.');
    } else {
      updateChannel('browserPush', false);
      setPushFeedback('Permissão não concedida.');
    }
  };

  const handleTestPush = () => {
    const shown = showBrowserUrgentNotification({
      title: `Teste de alerta · ${tenantName}`,
      body: 'Notificações urgentes do navegador estão funcionando.',
      tag: `tenant-alert-test-${tenantId}`,
    });
    setPushFeedback(
      shown
        ? 'Notificação de teste enviada.'
        : 'Não foi possível exibir. Verifique se a permissão está liberada.',
    );
  };

  const handleTestWebhook = async () => {
    const check = validateTenantAlertWebhookUrl(config.webhookUrl);
    if (!check.valid || !check.normalizedUrl) {
      setWebhookStatus({ ok: false, text: check.error ?? 'Informe uma URL HTTPS válida.' });
      return;
    }
    setTestingWebhook(true);
    setWebhookStatus(null);
    try {
      const res = await onTestWebhook(check.normalizedUrl);
      if (res.ok) {
        setWebhookStatus({
          ok: true,
          text: `Entregue (HTTP ${res.status ?? 200} · ${res.latencyMs}ms).`,
        });
      } else {
        setWebhookStatus({
          ok: false,
          text: res.error ?? `Falha no envio (HTTP ${res.status ?? '—'}).`,
        });
      }
    } catch (err) {
      setWebhookStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Erro ao testar webhook.',
      });
    } finally {
      setTestingWebhook(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="tenant-alerts-config-panel">
      {/* Compact Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BellRing className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            Alertas urgentes de {tenantName}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Configuração exclusiva deste tenant. Salva automaticamente neste dispositivo.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
            {activeChannels}/5 canais
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span>{activeRules}/5 regras</span>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Channels Card */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Canais de aviso
            </h4>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">Por tenant</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {/* Visual Banner */}
            <label className="py-2.5 flex items-start justify-between gap-3 cursor-pointer min-h-[44px]">
              <div className="flex items-start gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    Banner visual discreto no app
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Mostra faixa removível no topo com atalho de 1 clique.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                data-testid="alert-channel-visual"
                checked={config.channels.visualBanner}
                onChange={(e) => updateChannel('visualBanner', e.target.checked)}
                className="w-4.5 h-4.5 mt-0.5 accent-emerald-700 rounded cursor-pointer shrink-0"
              />
            </label>

            {/* Sound Chime */}
            <div className="py-2.5 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-3 min-h-[40px]">
                <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                  <Volume2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      Som sutil (Web Audio)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Toque suave respeitando o volume configurado no app.
                    </p>
                  </div>
                </label>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="alert-sound-preview"
                    onClick={onPreviewSound}
                    className="px-2.5 min-h-[36px] text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer"
                  >
                    Ouvir
                  </button>
                  <input
                    type="checkbox"
                    data-testid="alert-channel-sound"
                    checked={config.channels.soundChime}
                    onChange={(e) => updateChannel('soundChime', e.target.checked)}
                    aria-label="Ativar alerta sonoro sutil"
                    className="w-4.5 h-4.5 accent-emerald-700 rounded cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Browser Push */}
            <div className="py-2.5 space-y-2">
              <div className="flex items-start justify-between gap-3 min-h-[40px]">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <BellRing className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      Push do navegador
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Status: <span className="font-medium">{PUSH_STATUS_LABEL[pushPermission]}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {pushPermission === 'granted' ? (
                    <button
                      type="button"
                      onClick={handleTestPush}
                      className="px-2.5 min-h-[36px] text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md cursor-pointer"
                    >
                      Testar push
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={pushPermission === 'unsupported'}
                      onClick={() => void handleToggleBrowserPush(true)}
                      className="px-2.5 min-h-[36px] text-[11px] font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-md disabled:opacity-50 cursor-pointer"
                    >
                      Permitir
                    </button>
                  )}
                  <input
                    type="checkbox"
                    data-testid="alert-channel-push"
                    checked={config.channels.browserPush}
                    onChange={(e) => void handleToggleBrowserPush(e.target.checked)}
                    aria-label="Ativar notificações push do navegador"
                    className="w-4.5 h-4.5 accent-emerald-700 rounded cursor-pointer"
                  />
                </div>
              </div>
              {pushFeedback && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300 pl-6">{pushFeedback}</p>
              )}
            </div>

            {/* External Webhook */}
            <div className="py-2.5 space-y-2.5">
              <label className="flex items-start justify-between gap-3 cursor-pointer min-h-[40px]">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Webhook className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      Webhook externo (HTTPS)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Envia JSON seguro para Slack, n8n, Make ou API própria.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  data-testid="alert-channel-webhook"
                  checked={config.channels.webhookEnabled}
                  onChange={(e) => updateChannel('webhookEnabled', e.target.checked)}
                  className="w-4.5 h-4.5 mt-0.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>

              <div className="flex flex-col sm:flex-row gap-2 pl-0 sm:pl-6">
                <input
                  type="url"
                  data-testid="alert-webhook-url"
                  value={config.webhookUrl}
                  onChange={(e) => {
                    setWebhookStatus(null);
                    onChangeConfig({ ...config, webhookUrl: e.target.value });
                  }}
                  placeholder="https://hooks.slack.com/services/..."
                  className="flex-1 min-h-[40px] px-3 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  data-testid="alert-webhook-test"
                  disabled={testingWebhook || !config.webhookUrl.trim()}
                  onClick={() => void handleTestWebhook()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[40px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {testingWebhook ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Testar envio
                </button>
              </div>
              {config.webhookUrl.trim() && webhookCheck && !webhookCheck.valid && (
                <p className="text-[11px] text-red-700 dark:text-red-400 sm:pl-6">
                  {webhookCheck.error}
                </p>
              )}
              {webhookStatus && (
                <p
                  role="status"
                  className={`text-[11px] sm:pl-6 flex items-center gap-1 ${
                    webhookStatus.ok
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {webhookStatus.ok && <Check className="w-3.5 h-3.5 shrink-0" />}
                  {webhookStatus.text}
                </p>
              )}
            </div>

            {/* Manager WhatsApp Payload */}
            <div className="py-2.5 space-y-2.5">
              <label className="flex items-start justify-between gap-3 cursor-pointer min-h-[40px]">
                <div className="flex items-start gap-2.5 min-w-0">
                  <MessageCircle className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      WhatsApp do gestor no payload
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Inclui o telefone do responsável no webhook para automações n8n/Z-API.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  data-testid="alert-channel-whatsapp"
                  checked={config.channels.whatsappAlertEnabled}
                  onChange={(e) => updateChannel('whatsappAlertEnabled', e.target.checked)}
                  className="w-4.5 h-4.5 mt-0.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>

              {config.channels.whatsappAlertEnabled && (
                <div className="sm:pl-6">
                  <input
                    type="tel"
                    data-testid="alert-whatsapp-phone"
                    value={config.alertWhatsappPhone}
                    onChange={(e) =>
                      onChangeConfig({
                        ...config,
                        alertWhatsappPhone: sanitizeAlertPhone(e.target.value),
                      })
                    }
                    placeholder="5511999998888 (DDI+DDD+Número)"
                    className="w-full min-h-[40px] px-3 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Rules & Frequency Card */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Regras automáticas
            </h4>
            <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  WhatsApp desconectado
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Alerta imediato se uma sessão ativa perder a conexão.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.rules.onWhatsappDisconnected}
                onChange={(e) => updateRule('onWhatsappDisconnected', e.target.checked)}
                className="w-4.5 h-4.5 accent-emerald-700 rounded cursor-pointer shrink-0"
              />
            </label>

            <div className="py-2.5 space-y-2">
              <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    QR Code aguardando leitura
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Avisa se o pareamento ficar parado tempo demais.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.rules.onQrWaitingTimeout}
                  onChange={(e) => updateRule('onQrWaitingTimeout', e.target.checked)}
                  className="w-4.5 h-4.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span>Tempo máximo aguardando QR</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={config.rules.qrTimeoutMinutes}
                    onChange={(e) =>
                      updateRule(
                        'qrTimeoutMinutes',
                        Math.min(30, Math.max(1, Number(e.target.value) || 3)),
                      )
                    }
                    className="w-16 min-h-[36px] px-2 text-xs font-mono tabular-nums text-center bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <span>min</span>
                </div>
              </div>
            </div>

            <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  SLA de atendimento atrasado
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Notifica quando um lead ultrapassa o prazo crítico sem resposta.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.rules.onSlaBreached}
                onChange={(e) => updateRule('onSlaBreached', e.target.checked)}
                className="w-4.5 h-4.5 accent-emerald-700 rounded cursor-pointer shrink-0"
              />
            </label>

            <label className="py-2.5 flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  Falha em webhook
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Dispara alerta quando novas entregas de webhook falham.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.rules.onWebhookFailed}
                onChange={(e) => updateRule('onWebhookFailed', e.target.checked)}
                className="w-4.5 h-4.5 accent-emerald-700 rounded cursor-pointer shrink-0"
              />
            </label>

            <div className="py-2.5 space-y-2">
              <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    Licença próxima do vencimento
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Aviso preventivo antes do bloqueio do tenant.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={config.rules.onLicenseExpiring}
                  onChange={(e) => updateRule('onLicenseExpiring', e.target.checked)}
                  className="w-4.5 h-4.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </label>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <span>Avisar com antecedência de</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={config.rules.licenseWarningDays}
                    onChange={(e) =>
                      updateRule(
                        'licenseWarningDays',
                        Math.min(30, Math.max(1, Number(e.target.value) || 7)),
                      )
                    }
                    className="w-16 min-h-[36px] px-2 text-xs font-mono tabular-nums text-center bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                  />
                  <span>dias</span>
                </div>
              </div>
            </div>
          </div>

          {/* Cooldown & Quiet mode */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Intervalo mínimo (cooldown)
              </span>
              <div className="grid grid-cols-4 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {TENANT_ALERT_COOLDOWN_OPTIONS.map((mins: TenantAlertCooldownMinutes) => (
                  <button
                    key={mins}
                    type="button"
                    data-testid={`alert-cooldown-${mins}`}
                    aria-pressed={config.cooldownMinutes === mins}
                    onClick={() => onChangeConfig({ ...config, cooldownMinutes: mins })}
                    className={`min-h-[36px] px-2.5 text-xs font-mono tabular-nums font-medium rounded-md transition-colors cursor-pointer ${
                      config.cooldownMinutes === mins
                        ? 'bg-white dark:bg-slate-950 text-emerald-700 dark:text-emerald-400 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[40px]">
              <div className="flex items-center gap-2 min-w-0">
                <EyeOff className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                <span className="text-xs text-slate-700 dark:text-slate-200">
                  Tocar som / push apenas com a aba em segundo plano
                </span>
              </div>
              <input
                type="checkbox"
                checked={config.quietOnlyWhenTabHidden}
                onChange={(e) =>
                  onChangeConfig({ ...config, quietOnlyWhenTabHidden: e.target.checked })
                }
                className="w-4.5 h-4.5 accent-emerald-700 rounded cursor-pointer shrink-0"
              />
            </label>
          </div>
        </section>
      </div>

      {/* Collapsible History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setHistoryOpen((prev) => !prev)}
          aria-expanded={historyOpen}
          className="w-full px-4 sm:px-5 min-h-[48px] flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Histórico recente de alertas ({alertHistory.length})
          </span>
          {historyOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {historyOpen && (
          <div className="border-t border-slate-100 dark:border-slate-800 p-4 sm:p-5 space-y-3">
            {alertHistory.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nenhum alerta urgente disparado nesta sessão.
              </p>
            ) : (
              <>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[36px] text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Limpar histórico
                  </button>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {alertHistory.map((item) => (
                    <li key={item.id} className="py-2.5 space-y-0.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-semibold ${
                            item.severity === 'critical'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {item.title}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                          {formatAlertTime(item.occurredAt)}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{item.message}</p>
                      {item.channelsUsed.length > 0 && (
                        <p className="text-[11px] text-slate-400">
                          Canais: {item.channelsUsed.join(' · ')}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
