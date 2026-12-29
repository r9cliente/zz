import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Calculator,
  Eye,
  EyeOff,
  FileText,
  Layers,
  LayoutDashboard,
  Loader2,
  Megaphone,
  MessageSquare,
  RotateCcw,
  Save,
  Settings,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  fetchUiDisplayConfigApi,
  resetUiDisplayConfigApi,
  updateUiDisplayConfigApi,
} from '../api';
import {
  DEFAULT_UI_DISPLAY_CONFIG,
  UI_EFFECT_PRESETS,
  UI_NAV_GROUPS_META,
  UI_NAV_ITEMS_CATALOG,
  applyUiDisplayPreset,
  getActiveBgClasses,
  getActiveIndicatorClasses,
  getActiveShadowClass,
  getButtonAlignClass,
  getButtonDensityClass,
  getButtonRadiusClass,
  getHoverButtonClasses,
  getIconMotionClass,
  getSidebarMotionTransition,
  moveArrayItem,
  resolveEffectiveItemOrder,
  resolveEffectiveNavGroupOrder,
  type UiActiveBgStyle,
  type UiActiveIndicatorStyle,
  type UiBadgePosition,
  type UiButtonAlign,
  type UiButtonRadius,
  type UiDisplayConfig,
  type UiElementSide,
  type UiHoverEffectStyle,
  type UiIconMotionStyle,
  type UiMenuDensity,
  type UiNavGroupKey,
  type UiShadowIntensity,
  type UiSidebarWidth,
  type UiTransitionSpeed,
} from '../../shared/uiDisplayConfig';

interface AdminDisplayEffectsPanelProps {
  onConfigUpdated?: (next: UiDisplayConfig) => void;
}

type EditorTab = 'effects' | 'positions' | 'menus';

const PREVIEW_ICONS: Record<string, typeof LayoutDashboard> = {
  dashboard_ia: LayoutDashboard,
  editor_agente: Bot,
  campanhas: Megaphone,
  configuracoes: Settings,
  conversas: MessageSquare,
  crm: Sparkles,
  simulador: Calculator,
  faturas: FileText,
  nichos: Layers,
};

const PREVIEW_BADGES: Record<string, string> = {
  dashboard_ia: 'NOVO',
  followup: 'Novo',
  conversas: '3',
  marketplace: 'NOVO',
};

export function AdminDisplayEffectsPanel({ onConfigUpdated }: AdminDisplayEffectsPanelProps) {
  const [config, setConfig] = useState<UiDisplayConfig>(DEFAULT_UI_DISPLAY_CONFIG);
  const [savedSnapshot, setSavedSnapshot] = useState<UiDisplayConfig>(DEFAULT_UI_DISPLAY_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorTab>('effects');
  const [expandedGroup, setExpandedGroup] = useState<UiNavGroupKey | null>('operacao');
  const [previewActiveKey, setPreviewActiveKey] = useState<string>('dashboard_ia');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  };

  useEffect(() => {
    let active = true;
    fetchUiDisplayConfigApi()
      .then((res) => {
        if (!active) return;
        setConfig(res.config);
        setSavedSnapshot(res.config);
      })
      .catch(() => {
        if (active) showToast('err', 'Não foi possível carregar a configuração visual atual.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const hasChanges = useMemo(
    () => JSON.stringify({ ...config, updatedAt: '', updatedBy: '' }) !== JSON.stringify({ ...savedSnapshot, updatedAt: '', updatedBy: '' }),
    [config, savedSnapshot],
  );

  const orderedGroups = useMemo(
    () => resolveEffectiveNavGroupOrder(config.navGroupOrder),
    [config.navGroupOrder],
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await updateUiDisplayConfigApi(config);
      setConfig(res.config);
      setSavedSnapshot(res.config);
      onConfigUpdated?.(res.config);
      showToast('ok', 'Efeitos e layout salvos e aplicados em todo o painel.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao salvar configuração visual.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await resetUiDisplayConfigApi();
      setConfig(res.config);
      setSavedSnapshot(res.config);
      setConfirmReset(false);
      onConfigUpdated?.(res.config);
      showToast('ok', 'Configuração visual restaurada para o padrão original.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Falha ao restaurar padrão.');
    } finally {
      setResetting(false);
    }
  };

  const handleMoveGroup = (index: number, direction: -1 | 1) => {
    setConfig((prev) => ({
      ...prev,
      navGroupOrder: moveArrayItem(resolveEffectiveNavGroupOrder(prev.navGroupOrder), index, direction),
    }));
  };

  const handleMoveItem = (groupKey: UiNavGroupKey, defaultKeys: string[], index: number, direction: -1 | 1) => {
    setConfig((prev) => {
      const currentOrder = resolveEffectiveItemOrder(groupKey, defaultKeys, prev);
      return {
        ...prev,
        itemOrderByGroup: {
          ...prev.itemOrderByGroup,
          [groupKey]: moveArrayItem(currentOrder, index, direction),
        },
      };
    });
  };

  const handleToggleItemVisibility = (itemKey: string, isProtected?: boolean) => {
    if (isProtected) return;
    setConfig((prev) => {
      const hidden = prev.hiddenNavItems.includes(itemKey);
      return {
        ...prev,
        hiddenNavItems: hidden
          ? prev.hiddenNavItems.filter((k) => k !== itemKey)
          : [...prev.hiddenNavItems, itemKey],
      };
    });
  };

  const previewTransition = getSidebarMotionTransition(config, false);
  const previewActiveBg = getActiveBgClasses(config);
  const previewActiveBar = getActiveIndicatorClasses(config);
  const previewRadius = getButtonRadiusClass(config.buttonRadius);
  const previewShadow = getActiveShadowClass(config.shadowIntensity);
  const previewHover = getHoverButtonClasses(config);
  const previewIconMotion = getIconMotionClass(config.iconMotion, config.reduceMotion);
  const previewDensity = getButtonDensityClass(config.menuDensity, false);
  const previewAlign = getButtonAlignClass(config.buttonContentAlign, false);

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 flex flex-col items-center justify-center gap-2 text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
        <p className="text-xs font-medium">Carregando editor de efeitos e posições...</p>
      </div>
    );
  }

  return (
    <div data-testid="admin-display-effects-panel" className="space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Efeitos de Exibição, Botões &amp; Menus
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Personalize padrões visuais, animações do destaque ativo, lado da barra lateral, alinhamento dos ícones e ordem de cada menu do sistema.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleReset()}
                className="inline-flex h-9 items-center gap-1 px-3 rounded-lg text-xs font-bold text-white bg-red-700 hover:bg-red-800 cursor-pointer disabled:opacity-60"
              >
                {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Confirmar restauração
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="inline-flex h-9 items-center px-3 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="display-effects-reset-btn"
              onClick={() => setConfirmReset(true)}
              className="inline-flex h-9 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar padrão
            </button>
          )}
          <button
            type="button"
            data-testid="display-effects-save-btn"
            disabled={saving || !hasChanges}
            onClick={() => void handleSave()}
            className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg text-xs font-semibold text-white bg-[#009966] hover:bg-[#007a55] disabled:opacity-55 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {hasChanges ? 'Salvar e aplicar' : 'Tudo salvo'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-2.5 text-xs font-medium border flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" aria-label="Fechar aviso" onClick={() => setFeedback(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-column Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Controls Column */}
        <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl overflow-hidden">
          <div
            role="tablist"
            aria-label="Seções de configuração visual"
            className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-2"
          >
            {[
              { id: 'effects' as const, label: 'Padrões & Efeitos' },
              { id: 'positions' as const, label: 'Locais & Posições' },
              { id: 'menus' as const, label: 'Ordem dos Menus & Botões' },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={editorTab === tab.id}
                data-testid={`display-tab-${tab.id}`}
                onClick={() => setEditorTab(tab.id)}
                className={`inline-flex h-8.5 items-center px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  editorTab === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-4 sm:p-5 space-y-5">
            {editorTab === 'effects' && (
              <>
                <div className="space-y-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Padrões rápidos (Presets)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {UI_EFFECT_PRESETS.map((preset) => {
                      const active = config.effectPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`display-preset-${preset.id}`}
                          onClick={() => setConfig((prev) => applyUiDisplayPreset(prev, preset.id))}
                          className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                            active
                              ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                              : 'border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700'
                          }`}
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white">{preset.label}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                            {preset.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Fundo do botão ativo (motion.span)
                    </span>
                    <select
                      value={config.activeBgStyle}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, activeBgStyle: e.target.value as UiActiveBgStyle }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="solid_soft">Sólido suave</option>
                      <option value="gradient">Gradiente luminoso</option>
                      <option value="outline">Apenas contorno</option>
                      <option value="none">Sem fundo</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Indicador do botão ativo
                    </span>
                    <select
                      value={config.activeIndicatorStyle}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          activeIndicatorStyle: e.target.value as UiActiveIndicatorStyle,
                          showActiveIndicator: e.target.value !== 'none',
                        }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="left_bar">Barra à esquerda</option>
                      <option value="right_bar">Barra à direita</option>
                      <option value="bottom_bar">Barra inferior</option>
                      <option value="dot">Ponto lateral</option>
                      <option value="none">Oculto</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Efeito ao passar o mouse (Hover)
                    </span>
                    <select
                      value={config.hoverEffect}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, hoverEffect: e.target.value as UiHoverEffectStyle }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="gradient_lift">Gradiente + sombra leve</option>
                      <option value="soft_fill">Preenchimento suave</option>
                      <option value="border_glow">Brilho no contorno</option>
                      <option value="underline">Linha inferior</option>
                      <option value="none">Nenhum</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Animação do ícone no hover
                    </span>
                    <select
                      value={config.iconMotion}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, iconMotion: e.target.value as UiIconMotionStyle }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="scale">Aumentar escala</option>
                      <option value="bounce">Elevação (salto leve)</option>
                      <option value="nudge">Deslizar para o lado</option>
                      <option value="none">Sem animação</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Velocidade das transições
                    </span>
                    <select
                      value={config.transitionSpeed}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, transitionSpeed: e.target.value as UiTransitionSpeed }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="snappy">Rápida (Snappy)</option>
                      <option value="normal">Equilibrada (Padrão)</option>
                      <option value="smooth">Suave (Elástica)</option>
                      <option value="off">Desligada (Instantânea)</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Intensidade da sombra ativa
                    </span>
                    <select
                      value={config.shadowIntensity}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, shadowIntensity: e.target.value as UiShadowIntensity }))
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                    >
                      <option value="none">Sem sombra</option>
                      <option value="subtle">Sutil</option>
                      <option value="medium">Média</option>
                      <option value="strong">Forte</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.showBadges}
                      onChange={(e) => setConfig((prev) => ({ ...prev, showBadges: e.target.checked }))}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span className="text-slate-700 dark:text-slate-200 font-medium">
                      Exibir selos (badges) nos botões
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.reduceMotion}
                      onChange={(e) => setConfig((prev) => ({ ...prev, reduceMotion: e.target.checked }))}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span className="text-slate-700 dark:text-slate-200 font-medium">
                      Reduzir movimento em todo o app
                    </span>
                  </label>
                </div>
              </>
            )}

            {editorTab === 'positions' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Posição da barra lateral (desktop)
                  </span>
                  <select
                    data-testid="display-sidebar-position"
                    value={config.sidebarPosition}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, sidebarPosition: e.target.value as UiElementSide }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="left">Esquerda (Padrão)</option>
                    <option value="right">Direita</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Largura da barra lateral
                  </span>
                  <select
                    value={config.sidebarWidth}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, sidebarWidth: e.target.value as UiSidebarWidth }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="compact">Compacta (224px)</option>
                    <option value="normal">Padrão (256px)</option>
                    <option value="wide">Ampla (288px)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Alinhamento interno do botão
                  </span>
                  <select
                    value={config.buttonContentAlign}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, buttonContentAlign: e.target.value as UiButtonAlign }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="left">Esquerda (Padrão)</option>
                    <option value="center">Centralizado</option>
                    <option value="right">Direita</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Posição do ícone no botão
                  </span>
                  <select
                    value={config.iconPosition}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, iconPosition: e.target.value as UiElementSide }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="left">Antes do texto (Esquerda)</option>
                    <option value="right">Depois do texto (Direita)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Posição do badge / selo
                  </span>
                  <select
                    value={config.badgePosition}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, badgePosition: e.target.value as UiBadgePosition }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="right">Alinhado à borda direita</option>
                    <option value="inline">Logo ao lado do texto</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Densidade vertical dos menus
                  </span>
                  <select
                    value={config.menuDensity}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, menuDensity: e.target.value as UiMenuDensity }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="compact">Compacta</option>
                    <option value="normal">Normal</option>
                    <option value="comfortable">Confortável</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Formato dos botões (raio)
                  </span>
                  <select
                    value={config.buttonRadius}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, buttonRadius: e.target.value as UiButtonRadius }))
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-xs"
                  >
                    <option value="sharp">Reto (8px)</option>
                    <option value="rounded">Arredondado (12px)</option>
                    <option value="pill">Pílula (Full)</option>
                  </select>
                </label>

                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.sidebarDefaultCollapsed}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, sidebarDefaultCollapsed: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span className="text-slate-700 dark:text-slate-200 font-medium">
                      Iniciar barra recolhida por padrão
                    </span>
                  </label>
                </div>
              </div>
            )}

            {editorTab === 'menus' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Reordene a posição dos grupos e dos botões internos ou oculte itens opcionais. <strong>Dashboard</strong> e <strong>WhatsApp e IA</strong> permanecem protegidos.
                </p>
                <div className="space-y-2">
                  {orderedGroups.map((groupKey, gIdx) => {
                    const meta = UI_NAV_GROUPS_META[groupKey];
                    const catalogItems = UI_NAV_ITEMS_CATALOG.filter((i) => i.group === groupKey);
                    const defaultKeys = catalogItems.map((i) => i.key);
                    const orderedKeys = resolveEffectiveItemOrder(groupKey, defaultKeys, config);
                    const isOpen = expandedGroup === groupKey;

                    return (
                      <div
                        key={groupKey}
                        className="rounded-xl border border-slate-200 dark:border-slate-700/80 overflow-hidden"
                      >
                        <div className="bg-slate-50 dark:bg-slate-950/60 px-3 py-2 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedGroup(isOpen ? null : groupKey)}
                            className="text-left text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer flex-1"
                          >
                            {gIdx + 1}. {meta.label}{' '}
                            <span className="font-normal text-slate-400">({orderedKeys.length})</span>
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Mover grupo ${meta.label} para cima`}
                              disabled={gIdx === 0}
                              onClick={() => handleMoveGroup(gIdx, -1)}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Mover grupo ${meta.label} para baixo`}
                              disabled={gIdx === orderedGroups.length - 1}
                              onClick={() => handleMoveGroup(gIdx, 1)}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                            {orderedKeys.map((itemKey, iIdx) => {
                              const item = catalogItems.find((c) => c.key === itemKey);
                              if (!item) return null;
                              const isHidden = config.hiddenNavItems.includes(item.key);
                              return (
                                <div
                                  key={item.key}
                                  className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                                >
                                  <span
                                    className={`truncate ${
                                      isHidden
                                        ? 'text-slate-400 line-through'
                                        : 'text-slate-700 dark:text-slate-200 font-medium'
                                    }`}
                                  >
                                    {item.label}
                                    {item.protected && (
                                      <span className="ml-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-normal">
                                        (fixo)
                                      </span>
                                    )}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      aria-label={`Mover ${item.label} para cima`}
                                      disabled={iIdx === 0}
                                      onClick={() => handleMoveItem(groupKey, defaultKeys, iIdx, -1)}
                                      className="h-6.5 w-6.5 inline-flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Mover ${item.label} para baixo`}
                                      disabled={iIdx === orderedKeys.length - 1}
                                      onClick={() => handleMoveItem(groupKey, defaultKeys, iIdx, 1)}
                                      className="h-6.5 w-6.5 inline-flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={item.protected}
                                      aria-label={isHidden ? `Exibir ${item.label}` : `Ocultar ${item.label}`}
                                      onClick={() => handleToggleItemVisibility(item.key, item.protected)}
                                      className={`h-6.5 w-6.5 inline-flex items-center justify-center rounded border cursor-pointer disabled:opacity-35 ${
                                        isHidden
                                          ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/50 text-amber-700'
                                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                      }`}
                                    >
                                      {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Interactive Preview Column */}
        <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Prévia ao vivo do menu
              </h3>
              <p className="text-[11px] text-slate-500">
                Clique nos botões abaixo para testar o efeito animado (motion.span).
              </p>
            </div>
            <span className="text-[10.5px] font-mono text-emerald-700 dark:text-emerald-400">
              {config.sidebarPosition === 'right' ? 'Lado direito' : 'Lado esquerdo'}
            </span>
          </div>

          <div
            data-testid="display-effects-live-preview"
            className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950/60 p-3 flex gap-3 min-h-[380px] ${
              config.sidebarPosition === 'right' ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            <div className="w-[225px] shrink-0 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0f172a] p-2.5 space-y-2.5 overflow-y-auto max-h-[420px]">
              {orderedGroups.map((groupKey) => {
                const meta = UI_NAV_GROUPS_META[groupKey];
                const items = UI_NAV_ITEMS_CATALOG.filter((i) => i.group === groupKey);
                const orderedKeys = resolveEffectiveItemOrder(
                  groupKey,
                  items.map((i) => i.key),
                  config,
                ).filter((k) => !config.hiddenNavItems.includes(k));
                if (orderedKeys.length === 0) return null;

                return (
                  <div key={groupKey} className="space-y-1">
                    {meta.title && (
                      <p className="px-2.5 pt-1 text-[9.5px] font-bold uppercase tracking-widest text-slate-400">
                        {meta.title}
                      </p>
                    )}
                    {orderedKeys.slice(0, groupKey === 'operacao' ? 3 : 2).map((itemKey) => {
                      const item = items.find((i) => i.key === itemKey);
                      if (!item) return null;
                      const Icon = PREVIEW_ICONS[item.key] ?? Sparkles;
                      const active = previewActiveKey === item.key;
                      const badge = PREVIEW_BADGES[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setPreviewActiveKey(item.key)}
                          className={`group relative flex items-center gap-2 border whitespace-nowrap cursor-pointer transition-colors ${previewDensity} ${previewRadius} ${previewAlign} ${
                            active
                              ? `text-emerald-900 dark:text-emerald-200 font-semibold border-emerald-200/80 dark:border-emerald-500/30 ${previewShadow}`
                              : `text-slate-600 dark:text-slate-300 border-transparent ${previewHover}`
                          }`}
                        >
                          {active && previewActiveBg && (
                            <motion.span
                              layoutId="admin-preview-active-bg"
                              aria-hidden="true"
                              transition={previewTransition}
                              className={previewActiveBg}
                            />
                          )}
                          {active && previewActiveBar && (
                            <motion.span
                              layoutId="admin-preview-active-bar"
                              aria-hidden="true"
                              transition={previewTransition}
                              className={previewActiveBar}
                            />
                          )}
                          <span
                            className={`relative z-10 flex items-center gap-2 min-w-0 ${
                              config.iconPosition === 'right' ? 'flex-row-reverse' : 'flex-row'
                            }`}
                          >
                            <Icon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active
                                  ? 'text-[#009966] dark:text-[#00d492]'
                                  : `text-slate-400 group-hover:text-[#009966] ${previewIconMotion}`
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                            {config.showBadges && badge && config.badgePosition === 'inline' && (
                              <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold bg-[#00bc7d] text-white leading-none">
                                {badge}
                              </span>
                            )}
                          </span>
                          {config.showBadges && badge && config.badgePosition === 'right' && (
                            <span className="relative z-10 shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold bg-[#00bc7d] text-white leading-none">
                              {badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div className="flex-1 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center p-4 text-center">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Área de conteúdo
                </p>
                <p className="text-[11px] text-slate-400">
                  Sidebar à {config.sidebarPosition === 'right' ? 'direita' : 'esquerda'} ·{' '}
                  {config.hiddenNavItems.length} item(ns) oculto(s)
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
