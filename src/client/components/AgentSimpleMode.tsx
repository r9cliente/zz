import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Calendar,
  Check,
  CheckCircle2,
  Coffee,
  CreditCard,
  Dumbbell,
  Edit3,
  Globe,
  GraduationCap,
  HeartPulse,
  Home,
  List,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Plus,
  RotateCcw,
  Scale,
  Scissors,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import {
  CREATOR_NICHE_PRESETS,
  deriveSimpleModeAgentMeta,
  detectPromptTools,
  formatCatalogChipItems,
  parseCatalogChipItems,
  replaceChipLabelInPrompt,
  segmentPromptWithToolChips,
  synthesizeAgentFromCreator,
  type CreatorNichePreset,
  type CreatorToolCategoryId,
  type DetectedPromptTool,
  type SimpleCatalogItem,
  type SynthesizeAgentResult,
} from '../../shared/agentCreator';
import type { TenantPlatformConfig } from '../../shared/agentPlatform';
import { pickNextAvailableMascotPreset } from '../../shared/agentMascots';
import type { QuickCreateAgentPayload } from '../api';
import { QrMatrix } from './QrMatrix';

export interface AgentSimpleModeProps {
  companyName: string;
  nicheId?: string;
  whatsappConnected?: boolean;
  whatsappQrDataUrl?: string | null;
  platformConfig: TenantPlatformConfig;
  onActivateAgent: (result: SynthesizeAgentResult) => Promise<void> | void;
  onQuickCreateAgent?: (payload: QuickCreateAgentPayload) => Promise<SynthesizeAgentResult>;
  onSwitchToAdvanced?: () => void;
  onSwitchToCardsView?: () => void;
  onOpenLiveTest?: (initialTestMessage?: string) => void;
}

type SimpleStep = 'prompt' | 'creating' | 'integrations' | 'connect';

const SHORTCUT_ORDER = [
  'barbearia',
  'restaurante',
  'loja',
  'ecommerce',
  'imobiliaria',
  'consultorio',
  'escola',
  'advocacia',
  'cafeteria',
  'academia',
  'design',
];

function renderPresetBadgeIcon(preset: CreatorNichePreset) {
  const cls = 'w-3.5 h-3.5 text-white';
  switch (preset.iconName) {
    case 'Scissors':
      return <Scissors className={cls} />;
    case 'UtensilsCrossed':
      return <UtensilsCrossed className={cls} />;
    case 'ShoppingBag':
      return <ShoppingBag className={cls} />;
    case 'Store':
      return <Store className={cls} />;
    case 'Home':
      return <Home className={cls} />;
    case 'HeartPulse':
      return <HeartPulse className={cls} />;
    case 'GraduationCap':
      return <GraduationCap className={cls} />;
    case 'Scale':
      return <Scale className={cls} />;
    case 'Coffee':
      return <Coffee className={cls} />;
    case 'Dumbbell':
      return <Dumbbell className={cls} />;
    default:
      return <Sparkles className={cls} />;
  }
}

function renderChipIcon(categoryId: CreatorToolCategoryId, className = 'w-3.5 h-3.5 shrink-0') {
  switch (categoryId) {
    case 'catalog':
      return <Box className={className} />;
    case 'address':
      return <MapPin className={className} />;
    case 'payment':
      return <Wallet className={className} />;
    case 'calendar':
      return <Calendar className={className} />;
    case 'sources':
      return <Globe className={className} />;
  }
}

function renderOptionIcon(optionId: string) {
  const cls = 'w-4 h-4 shrink-0';
  switch (optionId) {
    case 'native_catalog':
      return <Box className={`${cls} text-emerald-500 dark:text-emerald-400`} />;
    case 'whatsapp_catalog':
      return <ShoppingBag className={`${cls} text-emerald-500 dark:text-emerald-400`} />;
    case 'shopify':
      return <Store className={`${cls} text-lime-500`} />;
    case 'woocommerce':
      return <ShoppingBag className={`${cls} text-purple-500`} />;
    case 'whatsapp_location':
      return <MapPin className={`${cls} text-emerald-500 dark:text-emerald-400`} />;
    case 'correios_api':
      return <Mail className={`${cls} text-amber-500`} />;
    case 'manual_address':
      return <Edit3 className={`${cls} text-slate-400`} />;
    case 'mercado_pago':
      return <Wallet className={`${cls} text-sky-500`} />;
    case 'native_pix':
      return <CreditCard className={`${cls} text-emerald-500 dark:text-emerald-400`} />;
    case 'stripe':
      return <CreditCard className={`${cls} text-indigo-400`} />;
    case 'google_calendar':
      return <Calendar className={`${cls} text-amber-500`} />;
    case 'crm_schedule':
      return <Calendar className={`${cls} text-emerald-500 dark:text-emerald-400`} />;
    default:
      return <Globe className={`${cls} text-emerald-500 dark:text-emerald-400`} />;
  }
}

export const AgentSimpleMode: React.FC<AgentSimpleModeProps> = ({
  companyName,
  whatsappConnected = false,
  whatsappQrDataUrl = null,
  platformConfig,
  onActivateAgent,
  onQuickCreateAgent,
  onSwitchToAdvanced,
  onSwitchToCardsView,
  onOpenLiveTest,
}) => {
  const orderedPresets = useMemo(() => {
    const map = new Map(CREATOR_NICHE_PRESETS.map((p) => [p.id, p]));
    return SHORTCUT_ORDER.map((id) => map.get(id)).filter((p): p is CreatorNichePreset => Boolean(p));
  }, []);

  // Prompt & chip state
  const [promptText, setPromptText] = useState<string>('');
  const [isEditingText, setIsEditingText] = useState<boolean>(true);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [chipOverrides, setChipOverrides] = useState<Partial<Record<CreatorToolCategoryId, string>>>({});
  const [selectedOptions, setSelectedOptions] = useState<Partial<Record<CreatorToolCategoryId, string>>>({});
  const [activePopover, setActivePopover] = useState<CreatorToolCategoryId | null>(null);
  const [catalogEditMode, setCatalogEditMode] = useState<boolean>(false);
  const [catalogItems, setCatalogItems] = useState<SimpleCatalogItem[]>([]);

  // Wizard step state (matches online-demo.mp4 Frames 1–21)
  const [step, setStep] = useState<SimpleStep>('prompt');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [progressPct, setProgressPct] = useState<number>(18);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdAgent, setCreatedAgent] = useState<SynthesizeAgentResult | null>(null);

  // Step 2 integration cards connection states
  const [mpStatus, setMpStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [gcalStatus, setGcalStatus] = useState<'idle' | 'connecting' | 'connected'>(
    platformConfig.calendar.connected ? 'connected' : 'idle',
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const popoverContainerRef = useRef<HTMLDivElement | null>(null);

  const selectedPreset = useMemo(
    () => orderedPresets.find((p) => p.id === selectedPresetId) ?? null,
    [orderedPresets, selectedPresetId],
  );

  const detectedTools = useMemo(
    () => detectPromptTools(promptText, selectedOptions, chipOverrides),
    [promptText, selectedOptions, chipOverrides],
  );

  const promptSegments = useMemo(
    () => segmentPromptWithToolChips(promptText, detectedTools),
    [promptText, detectedTools],
  );

  const hasPayment = detectedTools.some((d) => d.categoryId === 'payment');
  const hasCalendar = detectedTools.some((d) => d.categoryId === 'calendar');
  const canSubmit = promptText.trim().length >= 15 && !submitting;

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!activePopover) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        popoverContainerRef.current &&
        !popoverContainerRef.current.contains(e.target as Node)
      ) {
        setActivePopover(null);
        setCatalogEditMode(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePopover(null);
        setCatalogEditMode(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [activePopover]);

  const handleApplyPreset = (preset: CreatorNichePreset) => {
    setErrorMsg(null);
    setSelectedPresetId(preset.id);
    setPromptText(preset.promptText);
    setChipOverrides({ ...preset.chipOverrides });
    setSelectedOptions({});
    setActivePopover(null);
    setCatalogEditMode(false);
    setIsEditingText(false);
  };

  const handleOpenChipPopover = (tool: DetectedPromptTool) => {
    if (activePopover === tool.categoryId) {
      setActivePopover(null);
      setCatalogEditMode(false);
      return;
    }
    setActivePopover(tool.categoryId);
    setCatalogEditMode(false);
    if (tool.categoryId === 'catalog') {
      setCatalogItems(parseCatalogChipItems(tool.chipLabel));
    }
  };

  const handleSelectToolOption = (categoryId: CreatorToolCategoryId, optionId: string) => {
    setSelectedOptions((prev) => ({ ...prev, [categoryId]: optionId }));
    setActivePopover(null);
    setCatalogEditMode(false);
  };

  const handleSaveCatalogItems = () => {
    const formatted = formatCatalogChipItems(catalogItems);
    if (!formatted) {
      setCatalogEditMode(false);
      setActivePopover(null);
      return;
    }
    const currentCatalogTool = detectedTools.find((d) => d.categoryId === 'catalog');
    const oldLabel = chipOverrides.catalog || currentCatalogTool?.chipLabel || '';
    if (oldLabel) {
      setPromptText((prev) => replaceChipLabelInPrompt(prev, oldLabel, formatted));
    }
    setChipOverrides((prev) => ({ ...prev, catalog: formatted }));
    setCatalogEditMode(false);
    setActivePopover(null);
  };

  const handleSubmitPrompt = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanPrompt = promptText.trim();
    if (cleanPrompt.length < 15) {
      setErrorMsg('Descreva o seu agente em pelo menos 15 caracteres ou escolha um nicho abaixo.');
      setIsEditingText(true);
      textareaRef.current?.focus();
      return;
    }

    setErrorMsg(null);
    setActivePopover(null);
    setCatalogEditMode(false);
    setSubmitting(true);
    setStep('creating');
    setProgressPct(28);

    const progressTimer = window.setInterval(() => {
      setProgressPct((prev) => (prev < 86 ? prev + 16 : prev));
    }, 320);

    try {
      const meta = deriveSimpleModeAgentMeta(cleanPrompt, companyName, selectedPreset);
      const chosenMascot = pickNextAvailableMascotPreset(platformConfig.agentTeam, meta.agentName);
      let synthesized: SynthesizeAgentResult;

      if (onQuickCreateAgent) {
        synthesized = await onQuickCreateAgent({
          agentName: meta.agentName,
          role: meta.role,
          promptText: cleanPrompt,
          mascotId: chosenMascot.id,
          chipOverrides,
          selectedOptionByCategory: selectedOptions,
          connectMercadoPago: hasPayment,
          connectGoogleCalendar: hasCalendar,
          connectCompanySources: true,
          activationMode: 'replace_entry',
        });
      } else {
        synthesized = synthesizeAgentFromCreator({
          companyName,
          agentName: meta.agentName,
          role: meta.role,
          promptText: cleanPrompt,
          mascotId: chosenMascot.id,
          chipOverrides,
          selectedOptionByCategory: selectedOptions,
          connectMercadoPago: hasPayment,
          connectGoogleCalendar: hasCalendar,
          connectCompanySources: true,
          activationMode: 'replace_entry',
          existingConfig: platformConfig,
        });
        await onActivateAgent(synthesized);
      }

      setCreatedAgent(synthesized);
      setProgressPct(100);
      await new Promise((resolve) => setTimeout(resolve, 650));

      // Move to Step 2 (Integrations) if payment/calendar detected, else Step 3 (WhatsApp QR)
      if (hasPayment || hasCalendar) {
        setStep('integrations');
      } else {
        setStep('connect');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível criar o agente agora. Tente novamente.',
      );
      setStep('prompt');
    } finally {
      window.clearInterval(progressTimer);
      setSubmitting(false);
    }
  };

  const handleConnectIntegration = (target: 'mp' | 'gcal') => {
    if (target === 'mp') {
      if (mpStatus !== 'idle') return;
      setMpStatus('connecting');
      window.setTimeout(() => setMpStatus('connected'), 950);
    } else {
      if (gcalStatus !== 'idle') return;
      setGcalStatus('connecting');
      window.setTimeout(() => setGcalStatus('connected'), 950);
    }
  };

  const handleReset = () => {
    setStep('prompt');
    setPromptText('');
    setSelectedPresetId(null);
    setChipOverrides({});
    setSelectedOptions({});
    setActivePopover(null);
    setCatalogEditMode(false);
    setIsEditingText(true);
    setErrorMsg(null);
    setCreatedAgent(null);
    setMpStatus('idle');
    setGcalStatus(platformConfig.calendar.connected ? 'connected' : 'idle');
    setProgressPct(18);
  };

  const stepNumber = step === 'creating' ? 1 : step === 'integrations' ? 2 : 3;

  return (
    <section
      data-testid="agent-simple-mode"
      className="relative z-30 min-h-[580px] rounded-3xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#060b18] overflow-visible shadow-xl shadow-slate-900/5 dark:shadow-black/40 flex flex-col justify-center px-4 sm:px-8 py-12 sm:py-16 transition-colors"
    >
      {/* Subtle Ambient Emerald Glow matching online-demo.mp4 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-3xl overflow-hidden"
      >
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[280px] rounded-full bg-emerald-500/8 dark:bg-emerald-500/12 blur-[90px]" />
      </div>

      {/* Top Subtle Actions */}
      <div className="absolute top-4 right-5 z-10 flex items-center gap-2">
        {step !== 'prompt' && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Recomeçar
          </button>
        )}
        {onSwitchToAdvanced && (
          <button
            type="button"
            onClick={onSwitchToAdvanced}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            Modo completo
          </button>
        )}
      </div>

      {/* STEP 0: Conversational Prompt Canvas (Frames 1–14) */}
      {step === 'prompt' && (
        <div className="relative z-10 w-full max-w-3xl mx-auto flex flex-col items-center space-y-7">
          {/* Headline */}
          <div className="text-center space-y-2.5">
            <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-950 dark:text-white leading-tight">
              Crie{' '}
              <span className="text-emerald-600 dark:text-emerald-400">
                Agentes Inteligentes
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400">
              Crie agentes e assistentes conversando com IA
            </p>
          </div>

          {/* Prompt Box with Inline Clickable Emerald Tool Chips */}
          <form onSubmit={(e) => void handleSubmitPrompt(e)} className="w-full relative">
            <div className="relative w-full rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-[#0f1729] focus-within:border-emerald-500/70 focus-within:ring-2 focus-within:ring-emerald-500/15 transition-all px-5 py-4 min-h-[108px] flex items-center gap-4 shadow-sm dark:shadow-[0_12px_40px_-16px_rgba(0,0,0,0.6)]">
              <div className="flex-1 min-w-0">
                {isEditingText || !promptText ? (
                  <textarea
                    ref={textareaRef}
                    rows={3}
                    value={promptText}
                    data-testid="simple-mode-prompt-input"
                    onChange={(e) => {
                      setPromptText(e.target.value);
                      setErrorMsg(null);
                      if (selectedPresetId) setSelectedPresetId(null);
                    }}
                    onBlur={() => {
                      if (promptText.trim() && detectedTools.length > 0 && !activePopover) {
                        setIsEditingText(false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSubmitPrompt();
                      }
                    }}
                    placeholder="Como você gostaria de construir seu agente?"
                    className="w-full resize-none bg-transparent text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 leading-relaxed focus:outline-none"
                  />
                ) : (
                  <div
                    data-testid="simple-mode-chip-sentence"
                    className="text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 leading-[2.1] flex flex-wrap items-center gap-x-1 gap-y-1.5"
                    onClick={(e) => {
                      // Clicking blank text enters editing mode; chips stop propagation
                      if ((e.target as HTMLElement).closest('button')) return;
                      setActivePopover(null);
                      setCatalogEditMode(false);
                      setIsEditingText(true);
                      window.setTimeout(() => textareaRef.current?.focus(), 20);
                    }}
                  >
                    {promptSegments.map((seg, idx) => {
                      if (seg.type === 'chip' && seg.tool) {
                        const tool = seg.tool;
                        const isOpen = activePopover === tool.categoryId;
                        return (
                          <span key={`${tool.categoryId}-${idx}`} className="relative inline-flex">
                            <button
                              type="button"
                              data-testid={`simple-chip-${tool.categoryId}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenChipPopover(tool);
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md font-semibold text-xs sm:text-[13px] transition-all cursor-pointer shadow-xs ${
                                isOpen
                                  ? 'bg-emerald-400 text-slate-950 ring-2 ring-emerald-300/60'
                                  : 'bg-emerald-500 hover:bg-emerald-400 text-white'
                              }`}
                            >
                              {renderChipIcon(tool.categoryId)}
                              <span>{seg.text}</span>
                            </button>

                            {/* Interactive Tool Popover (Frames 7–12) */}
                            {isOpen && (
                              <div
                                ref={popoverContainerRef}
                                data-testid={`simple-popover-${tool.categoryId}`}
                                className="absolute left-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-2.5 z-50 w-72 sm:w-80 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111a2c] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden"
                              >
                                {/* Popover Header */}
                                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                      {renderChipIcon(tool.categoryId, 'w-4 h-4')}
                                    </span>
                                    <div className="min-w-0 leading-tight">
                                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                        {tool.categoryTitle}
                                      </p>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        detectado
                                      </p>
                                    </div>
                                  </div>

                                  {tool.categoryId === 'catalog' && (
                                    <button
                                      type="button"
                                      data-testid="simple-catalog-edit-toggle"
                                      title={catalogEditMode ? 'Escolher integração' : 'Editar itens e preços'}
                                      onClick={() => setCatalogEditMode((prev) => !prev)}
                                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                        catalogEditMode
                                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                                          : 'text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                                      }`}
                                    >
                                      <List className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>

                                {/* Frame 8: Inline Editable Catalog Items */}
                                {tool.categoryId === 'catalog' && catalogEditMode ? (
                                  <div className="p-3.5 space-y-2.5 max-h-72 overflow-y-auto">
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                      Edite os produtos e valores abaixo:
                                    </p>
                                    {catalogItems.map((item, rowIdx) => (
                                      <div key={item.id} className="grid grid-cols-[1fr_76px_26px] gap-1.5 items-center">
                                        <input
                                          type="text"
                                          aria-label={`Nome do item ${rowIdx + 1}`}
                                          value={item.name}
                                          placeholder="Nome"
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setCatalogItems((prev) =>
                                              prev.map((row) =>
                                                row.id === item.id ? { ...row, name: val } : row,
                                              ),
                                            );
                                          }}
                                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                        />
                                        <input
                                          type="text"
                                          aria-label={`Preço do item ${rowIdx + 1}`}
                                          value={item.price}
                                          placeholder="R$"
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setCatalogItems((prev) =>
                                              prev.map((row) =>
                                                row.id === item.id ? { ...row, price: val } : row,
                                              ),
                                            );
                                          }}
                                          className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                        />
                                        <button
                                          type="button"
                                          aria-label={`Remover item ${rowIdx + 1}`}
                                          onClick={() =>
                                            setCatalogItems((prev) =>
                                              prev.length > 1 ? prev.filter((r) => r.id !== item.id) : prev,
                                            )
                                          }
                                          className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ))}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCatalogItems((prev) => [
                                          ...prev,
                                          { id: `item-${Date.now()}`, name: '', price: '' },
                                        ])
                                      }
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" />
                                      Adicionar item
                                    </button>
                                    <button
                                      type="button"
                                      data-testid="simple-catalog-save-btn"
                                      onClick={handleSaveCatalogItems}
                                      className="w-full mt-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                                    >
                                      Salvar Alterações
                                    </button>
                                  </div>
                                ) : (
                                  /* Frames 7, 10, 11, 12: Tool Provider Options */
                                  <div className="p-2 space-y-1 max-h-56 overflow-y-auto">
                                    {tool.allOptions.map((opt) => {
                                      const isSelected = tool.selectedOption.id === opt.id;
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          onClick={() => handleSelectToolOption(tool.categoryId, opt.id)}
                                          className={`w-full text-left px-3 py-2 rounded-xl flex items-start gap-2.5 transition-colors cursor-pointer ${
                                            isSelected
                                              ? 'bg-emerald-500/12 dark:bg-emerald-500/15 border border-emerald-500/40'
                                              : 'border border-transparent hover:bg-slate-100 dark:hover:bg-white/5'
                                          }`}
                                        >
                                          <span className="mt-0.5">{renderOptionIcon(opt.id)}</span>
                                          <span className="flex-1 min-w-0">
                                            <span
                                              className={`block text-xs font-semibold ${
                                                isSelected
                                                  ? 'text-emerald-700 dark:text-emerald-400'
                                                  : 'text-slate-900 dark:text-white'
                                              }`}
                                            >
                                              {opt.name}
                                            </span>
                                            <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                              {opt.description}
                                            </span>
                                          </span>
                                          {isSelected && (
                                            <Check className="w-4 h-4 text-emerald-500 dark:text-emerald-400 shrink-0 mt-0.5" />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}

                                {!catalogEditMode && (
                                  <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 text-center text-[10px] text-slate-500 dark:text-slate-400">
                                    Clique para alternar entre ferramentas
                                  </div>
                                )}
                              </div>
                            )}
                          </span>
                        );
                      }
                      return <span key={idx}>{seg.text}</span>;
                    })}
                  </div>
                )}

                {/* Subtle edit trigger when in chip preview mode */}
                {!isEditingText && promptText && (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePopover(null);
                      setCatalogEditMode(false);
                      setIsEditingText(true);
                      window.setTimeout(() => textareaRef.current?.focus(), 20);
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    Editar texto
                  </button>
                )}
              </div>

              {/* Submit Arrow Button (Frames 1, 4, 13, 14) */}
              <button
                type="submit"
                disabled={!canSubmit}
                data-testid="simple-mode-submit-btn"
                aria-label="Criar agente"
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                  canSubmit
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-lg shadow-emerald-500/25'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <ArrowRight className="w-5 h-5" />
                )}
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mt-3 px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </form>

          {/* 2-Row Niche Shortcut Chips (Frames 1, 4, 9, 13) */}
          <div className="w-full flex flex-wrap justify-center gap-2 pt-1 max-w-3xl">
            {orderedPresets.map((preset) => {
              const active = selectedPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`simple-preset-${preset.id}`}
                  onClick={() => handleApplyPreset(preset)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? 'border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1729] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-[#152038]'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-md flex items-center justify-center shrink-0"
                    style={{ backgroundColor: preset.colorHex }}
                  >
                    {renderPresetBadgeIcon(preset)}
                  </span>
                  <span>{preset.id === 'design' ? 'Design' : preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3-Step Horizontal Stepper (Frames 15–21) */}
      {step !== 'prompt' && (
        <div className="relative z-10 w-full max-w-3xl mx-auto flex flex-col items-center space-y-8">
          <ol className="flex items-center justify-center gap-2 sm:gap-4 text-xs">
            {[
              { num: 1, label: 'Criando agente' },
              { num: 2, label: 'Conectar integrações' },
              { num: 3, label: 'Conectar' },
            ].map((item, idx) => {
              const done = stepNumber > item.num;
              const current = stepNumber === item.num;
              return (
                <React.Fragment key={item.num}>
                  {idx > 0 && (
                    <span
                      aria-hidden="true"
                      className={`w-6 sm:w-12 h-px transition-colors ${
                        stepNumber >= item.num
                          ? 'bg-emerald-500'
                          : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                  )}
                  <li className="inline-flex items-center gap-2">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                        done || current
                          ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/35'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {done ? <Check className="w-4 h-4 stroke-[2.5]" /> : item.num}
                    </span>
                    <span
                      className={`hidden sm:inline font-medium ${
                        current || done
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {item.label}
                    </span>
                  </li>
                </React.Fragment>
              );
            })}
          </ol>

          {/* STEP 1: Preparing Integrations (Frame 15) */}
          {step === 'creating' && (
            <div
              data-testid="simple-step-creating"
              className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1729] px-8 py-12 text-center space-y-5 shadow-lg"
            >
              <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                Preparando integrações...
              </p>
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-300 ease-out"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configurando prompt, ferramentas detectadas e estrutura do atendimento
              </p>
            </div>
          )}

          {/* STEP 2: Conectar Integrações (Frames 16–19) */}
          {step === 'integrations' && (
            <div
              data-testid="simple-step-integrations"
              className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1729] p-6 sm:p-8 space-y-6 shadow-xl"
            >
              <div className="text-center space-y-1">
                <h3 className="text-xl font-bold text-slate-950 dark:text-white">
                  Conectar Integrações
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                  <Lock className="w-3 h-3" />
                  Conexão segura e criptografada
                </p>
              </div>

              <div className={`grid grid-cols-1 ${hasPayment && hasCalendar ? 'sm:grid-cols-2' : ''} gap-4`}>
                {hasPayment && (
                  <div className="rounded-2xl border border-sky-500/40 bg-white dark:bg-[#111c33] p-5 flex flex-col justify-between gap-5 shadow-[0_0_28px_-10px_rgba(14,165,233,0.45)]">
                    <div className="space-y-3">
                      <span className="w-11 h-11 rounded-xl bg-sky-500/90 text-white flex items-center justify-center shadow-md">
                        <Wallet className="w-5 h-5" />
                      </span>
                      <div>
                        <h4 className="text-base font-bold text-slate-950 dark:text-white">
                          Mercado Pago
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                          Processe pagamentos e gerencie vendas automaticamente
                        </p>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                          Pagamentos PIX instantâneos
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                          Links de pagamento automáticos
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                          Confirmação em tempo real
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={mpStatus !== 'idle'}
                      data-testid="simple-connect-mp-btn"
                      onClick={() => handleConnectIntegration('mp')}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                        mpStatus === 'connected'
                          ? 'bg-emerald-500/15 border border-emerald-500/50 text-emerald-700 dark:text-emerald-300 cursor-default'
                          : 'bg-sky-600 hover:bg-sky-500 text-white'
                      }`}
                    >
                      {mpStatus === 'connecting' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {mpStatus === 'connected' && <Check className="w-3.5 h-3.5" />}
                      {mpStatus === 'idle'
                        ? 'Conectar agora'
                        : mpStatus === 'connecting'
                          ? 'Conectando...'
                          : 'Conectado com sucesso!'}
                    </button>
                  </div>
                )}

                {hasCalendar && (
                  <div className="rounded-2xl border border-emerald-500/40 bg-white dark:bg-[#111c33] p-5 flex flex-col justify-between gap-5 shadow-[0_0_28px_-10px_rgba(16,185,129,0.4)]">
                    <div className="space-y-3">
                      <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 via-emerald-500 to-sky-500 text-white flex items-center justify-center shadow-md">
                        <Calendar className="w-5 h-5" />
                      </span>
                      <div>
                        <h4 className="text-base font-bold text-slate-950 dark:text-white">
                          Google Calendar
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                          Agende compromissos e gerencie sua agenda
                        </p>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Agendamentos automáticos
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Lembretes inteligentes
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Sincronização em tempo real
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={gcalStatus !== 'idle'}
                      data-testid="simple-connect-gcal-btn"
                      onClick={() => handleConnectIntegration('gcal')}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                        gcalStatus === 'connected'
                          ? 'bg-emerald-500/15 border border-emerald-500/50 text-emerald-700 dark:text-emerald-300 cursor-default'
                          : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                      }`}
                    >
                      {gcalStatus === 'connecting' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {gcalStatus === 'connected' && <Check className="w-3.5 h-3.5" />}
                      {gcalStatus === 'idle'
                        ? 'Conectar agora'
                        : gcalStatus === 'connecting'
                          ? 'Conectando...'
                          : 'Conectado com sucesso!'}
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  data-testid="simple-continue-to-qr-btn"
                  onClick={() => setStep('connect')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>Continuar para Conectar WhatsApp</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Conectar WhatsApp QR Code (Frames 20–21) */}
          {step === 'connect' && (
            <div
              data-testid="simple-step-connect"
              className="relative w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1729] px-6 sm:px-10 py-10 text-center space-y-5 shadow-xl overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-60 h-60 rounded-full bg-emerald-500/20 blur-3xl"
              />
              <div className="relative space-y-1">
                <h3 className="text-xl font-bold text-slate-950 dark:text-white">
                  Conectar WhatsApp
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Escaneie esse QR code para se conectar
                </p>
              </div>

              {whatsappConnected ? (
                <div className="relative mx-auto max-w-xs rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                  <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                    WhatsApp conectado!
                  </p>
                  <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80">
                    Seu novo agente{' '}
                    <strong>{createdAgent?.newAgentMember.name ?? 'IA'}</strong> já está pronto para atender.
                  </p>
                </div>
              ) : (
                <div className="relative mx-auto w-fit p-3.5 rounded-2xl bg-white shadow-2xl shadow-emerald-500/25">
                  {whatsappQrDataUrl ? (
                    <img
                      src={whatsappQrDataUrl}
                      alt="QR Code para conectar WhatsApp"
                      className="w-48 h-48 object-contain"
                    />
                  ) : (
                    <QrMatrix
                      value={`zapsaaspro-agent-${createdAgent?.newAgentMember.id ?? companyName}`}
                      size={192}
                      label="QR Code de conexão WhatsApp do agente"
                    />
                  )}
                </div>
              )}

              {createdAgent && (
                <p className="relative text-xs text-slate-500 dark:text-slate-400">
                  Agente ativo:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {createdAgent.newAgentMember.name}
                  </strong>
                </p>
              )}

              <div className="relative flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {onOpenLiveTest && (
                  <button
                    type="button"
                    onClick={() => onOpenLiveTest('Olá! Gostaria de conhecer os produtos e valores.')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Testar Agente Agora
                  </button>
                )}
                {onSwitchToCardsView && (
                  <button
                    type="button"
                    onClick={onSwitchToCardsView}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Ver Meus Agentes
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Criar outro
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
