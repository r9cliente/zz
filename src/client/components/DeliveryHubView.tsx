import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bike,
  Bot,
  CheckCircle2,
  Clock3,
  LocateFixed,
  MapPin,
  Navigation,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Route,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  type DeliveryAutomationConfig,
  type DeliveryCourier,
  type DeliveryOrder,
  type DeliveryOrderStatus,
  type DeliveryPreconditionsStatus,
  type DeliveryWorkspaceState,
} from '../../shared/deliveryRouting';
import {
  addDeliveryCourierApi,
  buildDeliveryRoutesApi,
  completeDeliveryRouteApi,
  createDeliveryOrderApi,
  dispatchDeliveryRouteApi,
  fetchDeliveryStateApi,
  pingDeliveryCourierApi,
  resetDeliveryRulesApi,
  sendDeliveryRuleChatApi,
  updateDeliveryConfigApi,
  updateDeliveryCourierApi,
  updateDeliveryOrderStatusApi,
} from '../api';
import { DeliveryRouteMap } from './DeliveryRouteMap';
import { DeliverySquadPanel } from './DeliverySquadPanel';

type DeliveryTabKey = 'routing' | 'squad' | 'orders' | 'map' | 'couriers';

interface DeliveryHubViewProps {
  tenantId: string;
  companyName: string;
}

const RULE_CHAT_CHIPS = [
  'Quero até 5 pedidos por rota',
  'Aumenta o raio para 6 km',
  'Separar pedidos grandes',
  'Espera máxima de 10 minutos no pronto',
  'Voltar para o padrão',
];

const NEIGHBORHOOD_PRESETS = [
  { label: 'Cerqueira César', lat: -23.5592, lng: -46.6632 },
  { label: 'Jardim Paulista', lat: -23.5681, lng: -46.6549 },
  { label: 'Consolação', lat: -23.5521, lng: -46.6531 },
  { label: 'Jardins', lat: -23.5645, lng: -46.6705 },
  { label: 'Bela Vista', lat: -23.5599, lng: -46.6478 },
];

function formatBRL(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function minutesSince(iso?: string): number {
  if (!iso) return 0;
  return Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
}

export function DeliveryHubView({ tenantId, companyName }: DeliveryHubViewProps) {
  const [tab, setTab] = useState<DeliveryTabKey>('routing');
  const [state, setState] = useState<DeliveryWorkspaceState | null>(null);
  const [preconditions, setPreconditions] = useState<DeliveryPreconditionsStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // Rule chat state
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // New order modal state
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderForm, setOrderForm] = useState({
    customerName: '',
    customerPhone: '',
    address: '',
    neighborhood: NEIGHBORHOOD_PRESETS[0].label,
    lat: String(NEIGHBORHOOD_PRESETS[0].lat),
    lng: String(NEIGHBORHOOD_PRESETS[0].lng),
    totalBRL: '85',
    size: 'normal' as 'normal' | 'grande',
    status: 'pronto' as 'preparando' | 'pronto',
  });

  // New courier inline form
  const [courierName, setCourierName] = useState('');
  const [courierPhone, setCourierPhone] = useState('');
  const [courierVehicle, setCourierVehicle] = useState('');

  const showNotice = useCallback((tone: 'ok' | 'error', text: string) => {
    setNotice({ tone, text });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const applySnapshot = useCallback(
    (payload: { state: DeliveryWorkspaceState; preconditions: DeliveryPreconditionsStatus }) => {
      setState(payload.state);
      setPreconditions(payload.preconditions);
    },
    [],
  );

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await fetchDeliveryStateApi();
      applySnapshot(snap);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Falha ao carregar ambiente de Delivery.');
    } finally {
      setLoading(false);
    }
  }, [applySnapshot, showNotice]);

  useEffect(() => {
    void loadState();
  }, [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tab === 'routing') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [state?.ruleChat.length, tab]);

  const handlePatchConfig = async (patch: Partial<DeliveryAutomationConfig>, label?: string) => {
    setBusy('config');
    try {
      const res = await updateDeliveryConfigApi(patch);
      applySnapshot(res);
      const extra =
        res.autoSummary && (res.autoSummary.built > 0 || res.autoSummary.dispatched > 0)
          ? ` (${res.autoSummary.built} rota(s) montada(s), ${res.autoSummary.dispatched} despachada(s))`
          : '';
      showNotice('ok', `${label || 'Configuração atualizada'}${extra}`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Pré-requisito pendente.');
    } finally {
      setBusy(null);
    }
  };

  const handleSendChat = async (textOverride?: string) => {
    const message = (textOverride ?? chatInput).trim();
    if (!message) return;
    setBusy('chat');
    try {
      const res = await sendDeliveryRuleChatApi(message);
      applySnapshot(res);
      if (!textOverride) setChatInput('');
      showNotice(
        'ok',
        res.changes.length > 0
          ? `Regra atualizada: ${res.changes[0]}`
          : 'Diretriz registrada nas regras de roteirização.',
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Falha ao enviar regra.');
    } finally {
      setBusy(null);
    }
  };

  const handleResetRules = async () => {
    setBusy('reset');
    try {
      const snap = await resetDeliveryRulesApi();
      applySnapshot(snap);
      showNotice('ok', 'Regras restauradas para o padrão (até 4 paradas por rota).');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao restaurar regras.');
    } finally {
      setBusy(null);
    }
  };

  const handleMoveOrderStatus = async (order: DeliveryOrder, status: DeliveryOrderStatus) => {
    setBusy(order.id);
    try {
      const res = await updateDeliveryOrderStatusApi(order.id, status);
      applySnapshot(res);
      if (res.autoDispatched > 0) {
        showNotice('ok', `${order.code} movido p/ Pronto → rota montada e despachada automaticamente!`);
      } else if (res.autoBuilt > 0) {
        showNotice('ok', `${order.code} movido p/ Pronto → ${res.autoBuilt} rota(s) montada(s) automaticamente!`);
      } else {
        showNotice('ok', `Pedido ${order.code} atualizado para "${status}".`);
      }
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao atualizar pedido.');
    } finally {
      setBusy(null);
    }
  };

  const handleBuildRoutesNow = async () => {
    setBusy('build');
    try {
      const res = await buildDeliveryRoutesApi();
      applySnapshot(res);
      showNotice(
        'ok',
        `${res.createdRoutes.length} rota(s) montada(s) respeitando o limite de ${res.state.rules.maxStopsPerRoute} paradas/rota.`,
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Não foi possível montar rotas.');
    } finally {
      setBusy(null);
    }
  };

  const handleDispatchRoute = async (routeId: string, courierId?: string) => {
    setBusy(routeId);
    try {
      const res = await dispatchDeliveryRouteApi(routeId, courierId);
      applySnapshot(res);
      showNotice('ok', `Rota ${res.route.code} despachada para ${res.courier.name}!`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao despachar rota.');
    } finally {
      setBusy(null);
    }
  };

  const handleCompleteRoute = async (routeId: string) => {
    setBusy(routeId);
    try {
      const res = await completeDeliveryRouteApi(routeId);
      applySnapshot(res);
      showNotice('ok', `Rota ${res.route.code} concluída! Motoboy retornou ao fim da fila.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao concluir rota.');
    } finally {
      setBusy(null);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('order_create');
    try {
      const lat = orderForm.lat.trim() ? Number(orderForm.lat) : null;
      const lng = orderForm.lng.trim() ? Number(orderForm.lng) : null;
      const res = await createDeliveryOrderApi({
        customerName: orderForm.customerName,
        customerPhone: orderForm.customerPhone,
        address: orderForm.address,
        neighborhood: orderForm.neighborhood,
        lat,
        lng,
        totalBRL: Number(orderForm.totalBRL || 0),
        size: orderForm.size,
        status: orderForm.status,
      });
      applySnapshot(res);
      setOrderModalOpen(false);
      setOrderForm((prev) => ({ ...prev, customerName: '', customerPhone: '', address: '' }));
      showNotice('ok', `Pedido ${res.order.code} criado!`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao criar pedido.');
    } finally {
      setBusy(null);
    }
  };

  const handleAddCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courierName.trim()) return;
    setBusy('courier_add');
    try {
      const res = await addDeliveryCourierApi({
        name: courierName.trim(),
        phone: courierPhone.trim(),
        vehicleLabel: courierVehicle.trim() || 'Moto Delivery',
        appConnected: true,
        trackingActive: true,
      });
      applySnapshot(res);
      setCourierName('');
      setCourierPhone('');
      setCourierVehicle('');
      showNotice('ok', `${res.courier.name} adicionado na posição #${res.courier.queuePosition} da fila.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao cadastrar motoboy.');
    } finally {
      setBusy(null);
    }
  };

  const handleToggleCourier = async (
    courier: DeliveryCourier,
    patch: Partial<{ appConnected: boolean; trackingActive: boolean }>,
  ) => {
    setBusy(courier.id);
    try {
      const res = await updateDeliveryCourierApi(courier.id, patch);
      applySnapshot(res);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Erro ao atualizar motoboy.');
    } finally {
      setBusy(null);
    }
  };

  const handleSimulatePing = async (courier: DeliveryCourier) => {
    if (!state) return;
    setBusy(courier.id);
    try {
      const nextLat = courier.lat + (Math.random() - 0.5) * 0.004;
      const nextLng = courier.lng + (Math.random() - 0.5) * 0.004;
      const res = await pingDeliveryCourierApi(courier.id, nextLat, nextLng);
      applySnapshot(res);
      showNotice('ok', `GPS de ${courier.name} atualizado ao vivo.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Falha no ping GPS.');
    } finally {
      setBusy(null);
    }
  };

  const counts = useMemo(() => {
    const orders = state?.orders || [];
    const routes = state?.routes || [];
    const couriers = state?.couriers || [];
    return {
      preparando: orders.filter((o) => o.status === 'preparando').length,
      pronto: orders.filter((o) => o.status === 'pronto').length,
      emRota: orders.filter((o) => o.status === 'em_rota').length,
      entregue: orders.filter((o) => o.status === 'entregue').length,
      activeRoutes: routes.filter((r) => r.status !== 'concluida').length,
      availableCouriers: couriers.filter((c) => c.appConnected && c.trackingActive && c.status === 'disponivel').length,
    };
  }, [state]);

  if (loading && !state) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 text-center text-sm text-slate-500">
        Carregando ambiente de Delivery & Roteirização...
      </div>
    );
  }

  if (!state || !preconditions) return null;

  const { config, rules, orders, couriers, routes, ruleChat } = state;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6" data-testid="delivery-view">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <Bike className="w-4 h-4" />
              <span>Operação de Delivery • {companyName}</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Delivery & Roteirização Automática
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Agrupe pedidos da coluna <strong>Pronto</strong> em rotas inteligentes e despache automaticamente para a fila de motoboys com rastreio ao vivo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadState()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={() => void handleBuildRoutesNow()}
              disabled={busy === 'build'}
              data-testid="delivery-build-routes-btn"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 dark:text-emerald-300 cursor-pointer"
            >
              <Route className="w-3.5 h-3.5" />
              Montar rotas agora
            </button>
            <button
              type="button"
              onClick={() => setOrderModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Novo Pedido
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Seções de Delivery"
          className="flex items-center gap-1.5 mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 overflow-x-auto"
        >
          {(
            [
              { key: 'routing', label: 'Roteirização Automática', icon: Route },
              { key: 'squad', label: 'Esquadrão 11 IA', icon: Sparkles },
              { key: 'orders', label: 'Pedidos & Pronto', icon: PackageCheck, count: counts.pronto },
              { key: 'map', label: 'Mapa & Rotas', icon: MapPin, count: counts.activeRoutes },
              { key: 'couriers', label: 'Fila de Motoboys', icon: Users, count: counts.availableCouriers },
            ] as Array<{ key: DeliveryTabKey; label: string; icon: typeof Route; count?: number }>
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`delivery-tab-${item.key}`}
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Toast */}
      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer opacity-70 hover:opacity-100" aria-label="Fechar aviso">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB: ESQUADRÃO 11 AGENTES IA */}
      {tab === 'squad' && (
        <DeliverySquadPanel deliveryState={state} companyName={companyName} />
      )}

      {/* TAB 1: ROTEIRIZAÇÃO AUTOMÁTICA */}
      {tab === 'routing' && (
        <div className="space-y-6">
          {/* Dual Independent Switches */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Switch 1: Auto Build Routes */}
            <div className={`rounded-2xl border p-5 transition-colors ${
              config.autoBuildRoutes
                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/25'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
            }`}>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Route className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Montar rotas automaticamente
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Assim que os pedidos entram na coluna <strong>Pronto</strong>, o algoritmo agrupa automaticamente em rotas (ex.: até <strong>{rules.maxStopsPerRoute} paradas</strong>) e você pode despachar manualmente se preferir.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.autoBuildRoutes}
                  data-testid="toggle-auto-build"
                  disabled={busy === 'config'}
                  onClick={() =>
                    void handlePatchConfig(
                      { autoBuildRoutes: !config.autoBuildRoutes },
                      !config.autoBuildRoutes
                        ? 'Montagem automática ativada!'
                        : 'Montagem automática pausada.',
                    )
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                    config.autoBuildRoutes ? 'bg-[#009966]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      config.autoBuildRoutes ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              {!preconditions.canAutoBuild && (
                <p className="mt-3 text-[11px] font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Falta: {preconditions.buildBlockers.join(', ')}
                </p>
              )}
            </div>

            {/* Switch 2: Auto Dispatch Routes */}
            <div className={`rounded-2xl border p-5 transition-colors ${
              config.autoDispatchRoutes
                ? 'border-sky-300 dark:border-sky-700 bg-sky-50/50 dark:bg-sky-950/25'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
            }`}>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Navigation className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Despachar automaticamente
                    </h2>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Envia cada rota montada direto para o próximo motoboy disponível na <strong>fila com rastreio GPS ativo</strong>. Ative junto com a montagem para automação completa.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={config.autoDispatchRoutes}
                  data-testid="toggle-auto-dispatch"
                  disabled={busy === 'config'}
                  onClick={() =>
                    void handlePatchConfig(
                      { autoDispatchRoutes: !config.autoDispatchRoutes },
                      !config.autoDispatchRoutes
                        ? 'Despacho automático ativado!'
                        : 'Despacho automático pausado.',
                    )
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                    config.autoDispatchRoutes ? 'bg-sky-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      config.autoDispatchRoutes ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              {!preconditions.canAutoDispatch && (
                <p className="mt-3 text-[11px] font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Falta: {preconditions.dispatchBlockers.join(', ')}
                </p>
              )}
            </div>
          </div>

          {/* Preconditions + Active Rules Chat Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Preconditions + Current Rule Values */}
            <div className="lg:col-span-5 space-y-5">
              {/* 4 Mandatory Conditions */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Condições para ativar
                    </h3>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    preconditions.canAutoDispatch
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}>
                    {preconditions.items.filter((i) => i.ok).length}/{preconditions.items.length} OK
                  </span>
                </div>

                <div className="space-y-2.5">
                  {preconditions.items.map((item) => {
                    const togglePatch =
                      item.key === 'coordinates'
                        ? { requireOrderCoordinates: !config.requireOrderCoordinates }
                        : item.key === 'readyColumn'
                          ? { readyColumnEnabled: !config.readyColumnEnabled }
                          : item.key === 'courierApp'
                            ? { courierAppEnabled: !config.courierAppEnabled }
                            : {
                                courierQueueEnabled: !(config.courierQueueEnabled && config.courierTrackingEnabled),
                                courierTrackingEnabled: !(config.courierQueueEnabled && config.courierTrackingEnabled),
                              };

                    return (
                      <div
                        key={item.key}
                        className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${
                          item.ok
                            ? 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                            {item.ok ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span>{item.label}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 pl-5">
                            {item.detail}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handlePatchConfig(togglePatch)}
                          className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                        >
                          {item.ok ? 'Desativar' : 'Ativar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Routing Rules Summary */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Regras atuais do algoritmo
                  </h3>
                  <button
                    type="button"
                    onClick={() => void handleResetRules()}
                    disabled={busy === 'reset'}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-emerald-600 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Padrão
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 p-3">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Paradas / rota</p>
                    <p className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400" data-testid="rule-max-stops">
                      {rules.maxStopsPerRoute}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 p-3">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Raio máx.</p>
                    <p className="text-xl font-bold font-mono text-slate-900 dark:text-white">
                      {rules.maxDetourKm} km
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 p-3">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Distância total</p>
                    <p className="text-xl font-bold font-mono text-slate-900 dark:text-white">
                      {rules.maxTotalDistanceKm} km
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 p-3">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">Espera no Pronto</p>
                    <p className="text-xl font-bold font-mono text-slate-900 dark:text-white">
                      {rules.maxReadyWaitMinutes} min
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className={`px-2 py-1 rounded text-[11px] font-semibold ${
                    rules.prioritizeOldestFirst ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {rules.prioritizeOldestFirst ? '✓ Mais antigos primeiro' : 'Mais próximos primeiro'}
                  </span>
                  <span className={`px-2 py-1 rounded text-[11px] font-semibold ${
                    rules.groupSameNeighborhood ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {rules.groupSameNeighborhood ? '✓ Agrupar mesmo bairro' : 'Bairro livre'}
                  </span>
                  <span className={`px-2 py-1 rounded text-[11px] font-semibold ${
                    rules.keepLargeOrdersSolo ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  }`}>
                    {rules.keepLargeOrdersSolo ? '✓ Pedidos grandes separados' : 'Pedidos grandes agrupáveis'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Conversational Rules Agent */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden min-h-[460px]">
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 shrink-0 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 flex items-center justify-center text-emerald-700 dark:text-emerald-300">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      Agente de Regras de Roteirização
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Converse em português para ajustar paradas, raio, espera e prioridades na hora.
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold tracking-wide">
                  <Sparkles className="w-3 h-3 shrink-0" /> AO VIVO
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[340px]">
                {ruleChat.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                        msg.role === 'user'
                          ? 'bg-[#009966] text-white rounded-br-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-sm'
                      }`}
                    >
                      {msg.text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, idx) => {
                        if (part.startsWith('**') && part.endsWith('**')) {
                          return <strong key={idx} className="font-semibold">{part.slice(2, -2)}</strong>;
                        }
                        if (part.startsWith('*') && part.endsWith('*')) {
                          return <em key={idx} className="italic">{part.slice(1, -1)}</em>;
                        }
                        return <span key={idx}>{part}</span>;
                      })}
                      {msg.changesSummary && msg.changesSummary.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-700">
                          {msg.changesSummary.map((chg, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold"
                            >
                              {chg}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {/* Quick Chips */}
              <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5 bg-slate-50/70 dark:bg-slate-900">
                {RULE_CHAT_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={busy === 'chat'}
                    onClick={() => void handleSendChat(chip)}
                    className="px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-emerald-500 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              {/* Chat Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendChat();
                }}
                className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  data-testid="rule-chat-input"
                  placeholder='Ex.: "quero que a rota possa ter até 5 pedidos por viagem"...'
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                <button
                  type="submit"
                  disabled={busy === 'chat' || !chatInput.trim()}
                  data-testid="rule-chat-send-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Aplicar</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PEDIDOS & COLUNA PRONTO */}
      {tab === 'orders' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {(
            [
              { status: 'preparando', title: 'Preparando', accent: 'border-t-slate-400' },
              { status: 'pronto', title: 'Pronto p/ Rota', accent: 'border-t-amber-500' },
              { status: 'em_rota', title: 'Em Rota', accent: 'border-t-sky-500' },
              { status: 'entregue', title: 'Entregues', accent: 'border-t-emerald-500' },
            ] as Array<{ status: DeliveryOrderStatus; title: string; accent: string }>
          ).map((col) => {
            const items = orders.filter((o) => o.status === col.status);
            return (
              <div
                key={col.status}
                className={`rounded-2xl border border-slate-200 dark:border-slate-800 border-t-4 ${col.accent} bg-slate-50/60 dark:bg-slate-900/60 p-3.5 space-y-3 min-h-[340px]`}
              >
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {col.title}
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold font-mono">
                    {items.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {items.map((ord) => {
                    const hasCoords = typeof ord.lat === 'number' && typeof ord.lng === 'number';
                    return (
                      <div
                        key={ord.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold font-mono text-slate-900 dark:text-white">
                                {ord.code}
                              </span>
                              {ord.size === 'grande' && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                                  GRANDE
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              {ord.customerName}
                            </p>
                          </div>
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            {formatBRL(ord.totalBRL)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {ord.address} · {ord.neighborhood}
                        </p>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className={`w-3 h-3 ${hasCoords ? 'text-emerald-500' : 'text-rose-500'}`} />
                            {hasCoords ? 'GPS OK' : 'Sem pino'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock3 className="w-3 h-3" />
                            {minutesSince(ord.readyAt || ord.createdAt)} min
                          </span>
                        </div>
                        {ord.status === 'preparando' && (
                          <button
                            type="button"
                            disabled={busy === ord.id}
                            onClick={() => void handleMoveOrderStatus(ord, 'pronto')}
                            className="w-full py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Mover para Pronto →
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {items.length === 0 && (
                    <p className="text-[11px] text-slate-400 text-center py-8">Nenhum pedido nesta coluna.</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: MAPA & ROTAS */}
      {tab === 'map' && (
        <div className="space-y-5">
          <DeliveryRouteMap
            storeName={config.storeName}
            storeLocation={config.storeLocation}
            orders={orders}
            routes={routes}
            couriers={couriers}
            maxDetourKm={rules.maxDetourKm}
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Rotas geradas ({routes.length})
              </h3>
              <button
                type="button"
                onClick={() => void handleBuildRoutesNow()}
                className="px-3 py-1.5 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer"
              >
                Montar novas rotas ({rules.maxStopsPerRoute} máx.)
              </button>
            </div>

            {routes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                Nenhuma rota montada ainda. Clique em <strong>Montar rotas agora</strong> ou ative a montagem automática na aba <strong>Roteirização Automática</strong>.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {routes.map((rt) => (
                  <div
                    key={rt.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">
                            {rt.code}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            rt.status === 'despachada'
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                              : rt.status === 'concluida'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}>
                            {rt.status}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {rt.builtBy === 'auto' ? 'Auto' : 'Manual'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {rt.stops.length} parada(s) · {rt.totalDistanceKm} km · ~{rt.estimatedMinutes} min
                          {rt.courierName ? ` · Motoboy: ${rt.courierName}` : ''}
                        </p>
                      </div>
                      {rt.status === 'montada' && (
                        <button
                          type="button"
                          disabled={busy === rt.id}
                          onClick={() => void handleDispatchRoute(rt.id)}
                          className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Despachar fila
                        </button>
                      )}
                      {rt.status === 'despachada' && (
                        <button
                          type="button"
                          disabled={busy === rt.id}
                          onClick={() => void handleCompleteRoute(rt.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Concluir entrega
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {rt.stops.map((stop) => (
                        <div key={stop.orderId} className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 dark:text-slate-200">
                            <strong className="font-mono text-emerald-600 dark:text-emerald-400 mr-1.5">
                              {stop.sequence}.
                            </strong>
                            {stop.orderCode} {stop.customerName} ({stop.neighborhood})
                          </span>
                          <span className="text-[11px] font-mono text-slate-400">
                            +{stop.legDistanceKm} km
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: FILA DE MOTOBOYS */}
      {tab === 'couriers' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => void handleAddCourier(e)}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={courierName}
              onChange={(e) => setCourierName(e.target.value)}
              placeholder="Nome do motoboy"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <input
              type="text"
              value={courierPhone}
              onChange={(e) => setCourierPhone(e.target.value)}
              placeholder="WhatsApp"
              className="sm:w-40 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <input
              type="text"
              value={courierVehicle}
              onChange={(e) => setCourierVehicle(e.target.value)}
              placeholder="Moto / Placa"
              className="sm:w-48 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <button
              type="submit"
              disabled={busy === 'courier_add' || !courierName.trim()}
              className="px-4 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              + Entrar na fila
            </button>
          </form>

          <div className="space-y-2.5">
            {[...couriers]
              .sort((a, b) => a.queuePosition - b.queuePosition)
              .map((courier) => (
                <div
                  key={courier.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-mono font-bold text-sm text-slate-800 dark:text-white shrink-0">
                      #{courier.queuePosition}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {courier.name}
                        </h3>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          courier.status === 'disponivel'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : courier.status === 'em_rota'
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}>
                          {courier.status === 'disponivel' ? 'Disponível' : courier.status === 'em_rota' ? 'Em rota' : 'Offline'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {courier.vehicleLabel} · {courier.phone} · {courier.completedToday} entregas hoje
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy === courier.id}
                      onClick={() => void handleToggleCourier(courier, { appConnected: !courier.appConnected })}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        courier.appConnected
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      {courier.appConnected ? 'App ativo' : 'Sem app'}
                    </button>
                    <button
                      type="button"
                      disabled={busy === courier.id || !courier.appConnected}
                      onClick={() => void handleToggleCourier(courier, { trackingActive: !courier.trackingActive })}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-50 ${
                        courier.trackingActive
                          ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      <LocateFixed className="w-3.5 h-3.5" />
                      {courier.trackingActive ? 'GPS ativo' : 'GPS off'}
                    </button>
                    <button
                      type="button"
                      disabled={busy === courier.id}
                      onClick={() => void handleSimulatePing(courier)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      Ping GPS
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* MODAL: NOVO PEDIDO */}
      {orderModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Novo pedido de delivery">
          <form
            onSubmit={(e) => void handleCreateOrder(e)}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Novo Pedido de Delivery</h2>
              <button type="button" onClick={() => setOrderModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Cliente *</span>
                  <input required type="text" value={orderForm.customerName} onChange={(e) => setOrderForm((p) => ({ ...p, customerName: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs" />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">WhatsApp</span>
                  <input type="text" value={orderForm.customerPhone} onChange={(e) => setOrderForm((p) => ({ ...p, customerPhone: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Endereço *</span>
                <input required type="text" value={orderForm.address} onChange={(e) => setOrderForm((p) => ({ ...p, address: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs" />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Bairro (pino rápido)</span>
                  <select
                    value={orderForm.neighborhood}
                    onChange={(e) => {
                      const preset = NEIGHBORHOOD_PRESETS.find((n) => n.label === e.target.value);
                      setOrderForm((p) => ({
                        ...p,
                        neighborhood: e.target.value,
                        lat: preset ? String(preset.lat) : p.lat,
                        lng: preset ? String(preset.lng) : p.lng,
                      }));
                    }}
                    className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    {NEIGHBORHOOD_PRESETS.map((n) => (
                      <option key={n.label} value={n.label}>{n.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Latitude</span>
                  <input type="text" value={orderForm.lat} onChange={(e) => setOrderForm((p) => ({ ...p, lat: e.target.value }))} className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono" />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Longitude</span>
                  <input type="text" value={orderForm.lng} onChange={(e) => setOrderForm((p) => ({ ...p, lng: e.target.value }))} className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Valor (R$)</span>
                  <input type="number" step="0.01" value={orderForm.totalBRL} onChange={(e) => setOrderForm((p) => ({ ...p, totalBRL: e.target.value }))} className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs" />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Tamanho</span>
                  <select value={orderForm.size} onChange={(e) => setOrderForm((p) => ({ ...p, size: e.target.value as 'normal' | 'grande' }))} className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs">
                    <option value="normal">Normal</option>
                    <option value="grande">Grande</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold">Coluna inicial</span>
                  <select value={orderForm.status} onChange={(e) => setOrderForm((p) => ({ ...p, status: e.target.value as 'preparando' | 'pronto' }))} className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs">
                    <option value="preparando">Preparando</option>
                    <option value="pronto">Pronto</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 bg-slate-50/70 dark:bg-slate-900">
              <button type="button" onClick={() => setOrderModalOpen(false)} className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={busy === 'order_create'} className="px-5 py-2 rounded-lg bg-[#009966] hover:bg-[#007a52] text-white text-xs font-semibold cursor-pointer">
                {busy === 'order_create' ? 'Criando...' : 'Criar Pedido'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
