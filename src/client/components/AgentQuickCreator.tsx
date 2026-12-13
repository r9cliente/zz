import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Coffee,
  Dumbbell,
  Edit3,
  Globe,
  GraduationCap,
  HeartPulse,
  Home,
  Loader2,
  MessageCircle,
  RotateCcw,
  Scale,
  Scissors,
  Share2,
  ShoppingBag,
  Sparkles,
  Store,
  UtensilsCrossed,
  Wallet,
  Wand2,
} from 'lucide-react';
import {
  CREATOR_NICHE_PRESETS,
  CreatorNichePreset,
  CreatorToolCategoryId,
  detectPromptTools,
  DetectedPromptTool,
  segmentPromptWithToolChips,
  synthesizeAgentFromCreator,
  SynthesizeAgentResult,
} from '../../shared/agentCreator';
import type { TenantPlatformConfig } from '../../shared/agentPlatform';
import {
  getAgentMascotPreset,
  pickNextAvailableMascotPreset,
  resolveAgentMascot,
  type AgentMascotId,
} from '../../shared/agentMascots';
import { QrMatrix } from './QrMatrix';
import { AgentMascot, AgentMascotPicker } from './BrandMascots';

export interface AgentQuickCreatorProps {
  companyName: string;
  nicheId?: string;
  initialWebsiteUrl?: string;
  initialInstagram?: string;
  whatsappConnected?: boolean;
  whatsappQrDataUrl?: string | null;
  platformConfig: TenantPlatformConfig;
  onActivateAgent: (result: SynthesizeAgentResult, meta: { websiteUrl: string; instagramHandle: string }) => Promise<void> | void;
  onOpenLiveTest?: (initialTestMessage?: string) => void;
  onSwitchToCardsView?: () => void;
}

type WizardStep = 'prompt' | 'step1_creating' | 'step2_integrations' | 'step3_connect';

function renderNicheIcon(iconName: string, colorHex: string) {
  const props = { className: 'w-3.5 h-3.5 shrink-0', style: { color: colorHex } };
  switch (iconName) {
    case 'Scissors':
      return <Scissors {...props} />;
    case 'UtensilsCrossed':
      return <UtensilsCrossed {...props} />;
    case 'ShoppingBag':
      return <ShoppingBag {...props} />;
    case 'Store':
      return <Store {...props} />;
    case 'Home':
      return <Home {...props} />;
    case 'HeartPulse':
      return <HeartPulse {...props} />;
    case 'GraduationCap':
      return <GraduationCap {...props} />;
    case 'Scale':
      return <Scale {...props} />;
    case 'Coffee':
      return <Coffee {...props} />;
    case 'Dumbbell':
      return <Dumbbell {...props} />;
    default:
      return <Sparkles {...props} />;
  }
}

export const AgentQuickCreator: React.FC<AgentQuickCreatorProps> = ({
  companyName,
  nicheId,
  initialWebsiteUrl = '',
  initialInstagram = '',
  whatsappConnected = false,
  whatsappQrDataUrl = null,
  platformConfig,
  onActivateAgent,
  onOpenLiveTest,
  onSwitchToCardsView,
}) => {
  // Pick initial preset matching tenant niche if available, otherwise Restaurante (Pizzaria demo from video)
  const findInitialPreset = (): CreatorNichePreset => {
    if (nicheId === 'advogado') {
      return CREATOR_NICHE_PRESETS.find((p) => p.id === 'advocacia') || CREATOR_NICHE_PRESETS[0];
    }
    if (nicheId === 'dentista') {
      return CREATOR_NICHE_PRESETS.find((p) => p.id === 'consultorio') || CREATOR_NICHE_PRESETS[0];
    }
    if (nicheId === 'imobiliaria') {
      return CREATOR_NICHE_PRESETS.find((p) => p.id === 'imobiliaria') || CREATOR_NICHE_PRESETS[0];
    }
    return CREATOR_NICHE_PRESETS[0];
  };

  const initialPreset = findInitialPreset();
  const initialMascot = pickNextAvailableMascotPreset(
    platformConfig.agentTeam,
    initialPreset.agentName,
  );

  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id);
  const [selectedMascotId, setSelectedMascotId] = useState<AgentMascotId>(initialMascot.id);
  const [agentName, setAgentName] = useState<string>(initialPreset.agentName);
  const [agentRole, setAgentRole] = useState<string>(initialPreset.role);
  const [promptText, setPromptText] = useState<string>(initialPreset.promptText);
  const [chipOverrides, setChipOverrides] = useState<Partial<Record<CreatorToolCategoryId, string>>>(
    initialPreset.chipOverrides
  );
  const [selectedOptionByCategory, setSelectedOptionByCategory] = useState<
    Partial<Record<CreatorToolCategoryId, string>>
  >({});
  const [activePopoverCategory, setActivePopoverCategory] = useState<CreatorToolCategoryId | null>(null);
  const [isEditingRawText, setIsEditingRawText] = useState<boolean>(false);

  // Company sources state
  const [websiteUrl, setWebsiteUrl] = useState<string>(initialWebsiteUrl);
  const [instagramHandle, setInstagramHandle] = useState<string>(initialInstagram);
  const [sourcesSynced, setSourcesSynced] = useState<boolean>(Boolean(initialWebsiteUrl || initialInstagram));
  const [syncingSources, setSyncingSources] = useState<boolean>(false);

  // 3-Step Activation Wizard state
  const [wizardStep, setWizardStep] = useState<WizardStep>('prompt');
  const [creationProgress, setCreationProgress] = useState<number>(0);

  // Step 2 Integration connection states
  const [mpStatus, setMpStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [gcalStatus, setGcalStatus] = useState<'idle' | 'connecting' | 'connected'>(
    platformConfig.calendar?.connected ? 'connected' : 'idle'
  );
  const [sourcesStatus, setSourcesStatus] = useState<'idle' | 'connecting' | 'connected'>(
    initialWebsiteUrl || initialInstagram ? 'connected' : 'idle'
  );

  // Step 3 Final activation state
  const [isActivating, setIsActivating] = useState<boolean>(false);
  const [activatedResult, setActivatedResult] = useState<SynthesizeAgentResult | null>(null);

  const detectedTools = detectPromptTools(promptText, selectedOptionByCategory, chipOverrides);
  const promptSegments = segmentPromptWithToolChips(promptText, detectedTools);

  // Progress bar animation during Step 1 ("Criando agente")
  useEffect(() => {
    if (wizardStep !== 'step1_creating') return;
    setCreationProgress(12);
    const t1 = setTimeout(() => setCreationProgress(48), 300);
    const t2 = setTimeout(() => setCreationProgress(84), 650);
    const t3 = setTimeout(() => setCreationProgress(100), 1000);
    const t4 = setTimeout(() => {
      setWizardStep('step2_integrations');
    }, 1300);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [wizardStep]);

  const handleSelectPreset = (preset: CreatorNichePreset) => {
    setSelectedPresetId(preset.id);
    setAgentName(preset.agentName);
    setAgentRole(preset.role);
    setPromptText(preset.promptText);
    setChipOverrides(preset.chipOverrides);
    setActivePopoverCategory(null);
    setIsEditingRawText(false);
    setActivatedResult(null);
  };

  const handleSelectToolOption = (categoryId: CreatorToolCategoryId, optionId: string) => {
    setSelectedOptionByCategory((prev) => ({
      ...prev,
      [categoryId]: optionId,
    }));
    setActivePopoverCategory(null);
  };

  const handleSyncCompanySources = () => {
    setSyncingSources(true);
    setTimeout(() => {
      setSyncingSources(false);
      setSourcesSynced(true);
      setSourcesStatus('connected');
    }, 450);
  };

  const handleStartWizard = () => {
    setActivatedResult(null);
    setActivePopoverCategory(null);
    setWizardStep('step1_creating');
  };

  const handleConnectIntegration = (target: 'mp' | 'gcal' | 'sources') => {
    if (target === 'mp') {
      if (mpStatus === 'connected') return;
      setMpStatus('connecting');
      setTimeout(() => setMpStatus('connected'), 450);
    } else if (target === 'gcal') {
      if (gcalStatus === 'connected') return;
      setGcalStatus('connecting');
      setTimeout(() => setGcalStatus('connected'), 450);
    } else {
      if (sourcesStatus === 'connected') return;
      setSourcesStatus('connecting');
      setTimeout(() => {
        setSourcesStatus('connected');
        setSourcesSynced(true);
      }, 450);
    }
  };

  const usedTeamMascotIds = platformConfig.agentTeam.map((ag, idx) =>
    resolveAgentMascot(ag, idx).id,
  );
  const activeMascotPreset =
    getAgentMascotPreset(selectedMascotId) ??
    pickNextAvailableMascotPreset(platformConfig.agentTeam, agentName);

  const handleFinalActivate = async () => {
    setIsActivating(true);
    try {
      const result = synthesizeAgentFromCreator({
        companyName,
        agentName,
        role: agentRole,
        promptText,
        websiteUrl,
        instagramHandle,
        mascotId: selectedMascotId,
        selectedOptionByCategory,
        connectMercadoPago: mpStatus === 'connected',
        connectGoogleCalendar: gcalStatus === 'connected',
        connectCompanySources: sourcesStatus === 'connected' || sourcesSynced,
        existingConfig: platformConfig,
      });
      await onActivateAgent(result, { websiteUrl, instagramHandle });
      setActivatedResult(result);
    } finally {
      setIsActivating(false);
    }
  };

  const activePopoverTool: DetectedPromptTool | undefined = activePopoverCategory
    ? detectedTools.find((d) => d.categoryId === activePopoverCategory)
    : undefined;

  const row1Presets = CREATOR_NICHE_PRESETS.slice(0, 6);
  const row2Presets = CREATOR_NICHE_PRESETS.slice(6);

  return (
    <div
      data-testid="agent-quick-creator"
      className="relative rounded-3xl bg-[#0d1117] text-white border border-slate-800 shadow-2xl overflow-hidden"
    >
      {/* Subtle radial emerald glow */}
      <div
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[680px] h-[340px] rounded-full opacity-20 blur-3xl"
        style={{
          background: 'radial-gradient(circle, rgba(0,188,125,0.45) 0%, rgba(13,17,23,0) 70%)',
        }}
      />

      {/* Top Studio Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/10 bg-[#111722]/90 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#00bc7d] text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-sm font-extrabold tracking-tight text-white">
              ZapSaaS<span className="text-[#00bc7d]">Pro</span>
            </span>
          </div>
          <span className="hidden sm:inline-block text-xs text-white/30">|</span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-white/70">
            <Wand2 className="w-3.5 h-3.5 text-[#00bc7d]" />
            Criação do Agente no Painel • Ative em menos de 2 minutos
          </span>
        </div>

        {/* Interactive Step Switcher so users can jump between Prompt & 3-Step Wizard anytime */}
        <div className="flex items-center gap-2">
          {wizardStep !== 'prompt' && (
            <button
              type="button"
              onClick={() => setWizardStep('prompt')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/15 text-white/90 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Voltar ao Prompt
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-[#00bc7d]/15 text-[#00bc7d] border border-[#00bc7d]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00bc7d] animate-pulse" />
            Pronto em &lt; 2 min
          </span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 px-5 sm:px-10 py-8 sm:py-10">
        {wizardStep === 'prompt' ? (
          <div className="max-w-4xl mx-auto">
            {/* Hero Title from online-demo.mp4 */}
            <div className="text-center mb-7">
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                Crie <span className="text-[#00bc7d]">Agentes Inteligentes</span>
              </h2>
              <p className="text-sm sm:text-base text-white/55 mt-2">
                Defina o papel, conecte as fontes da empresa e ative conversando com IA
              </p>
            </div>

            {/* 1. Role & Company Sources Bar ("Defina o papel e conecte as fontes da empresa") */}
            <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-[#151c28] border border-white/10 rounded-2xl p-3">
              <div className="bg-[#0d1117]/80 border border-white/10 rounded-xl px-3 py-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  1. Nome do Agente
                </label>
                <input
                  type="text"
                  data-testid="creator-agent-name-input"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  placeholder="Ex: Bia Consultora"
                  className="w-full mt-0.5 bg-transparent text-xs sm:text-sm font-semibold text-white focus:outline-none"
                />
              </div>

              <div className="bg-[#0d1117]/80 border border-white/10 rounded-xl px-3 py-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  2. Papel na Empresa
                </label>
                <input
                  type="text"
                  data-testid="creator-agent-role-input"
                  value={agentRole}
                  onChange={(e) => setAgentRole(e.target.value)}
                  placeholder="Ex: Triagem, Catálogo e Agenda"
                  className="w-full mt-0.5 bg-transparent text-xs sm:text-sm font-semibold text-white focus:outline-none"
                />
              </div>

              <div className="bg-[#0d1117]/80 border border-white/10 rounded-xl px-3 py-2">
                <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
                  <Globe className="w-3 h-3 text-[#00bc7d]" />
                  3. Site da Empresa
                </label>
                <input
                  type="text"
                  data-testid="creator-website-input"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://suaempresa.com.br"
                  className="w-full mt-0.5 bg-transparent text-xs sm:text-sm text-white/90 placeholder:text-white/30 focus:outline-none"
                />
              </div>

              <div className="bg-[#0d1117]/80 border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/45">
                    <Share2 className="w-3 h-3 text-pink-400" />
                    4. Instagram / Fonte
                  </label>
                  <input
                    type="text"
                    data-testid="creator-instagram-input"
                    value={instagramHandle}
                    onChange={(e) => setInstagramHandle(e.target.value)}
                    placeholder="@suaempresa"
                    className="w-full mt-0.5 bg-transparent text-xs sm:text-sm text-white/90 placeholder:text-white/30 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSyncCompanySources}
                  title="Conectar fontes da empresa"
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                    sourcesSynced
                      ? 'bg-[#00bc7d]/20 text-[#00bc7d] border border-[#00bc7d]/40'
                      : 'bg-white/10 hover:bg-white/15 text-white'
                  }`}
                >
                  {syncingSources ? '...' : sourcesSynced ? '✓ Fontes' : 'Conectar'}
                </button>
              </div>
            </div>

            {/* 1b. Mascot Identity Picker (Unique color per created agent) */}
            <div
              data-testid="creator-mascot-picker"
              className="mb-4 rounded-2xl bg-[#151c28] border border-white/10 p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center gap-4"
            >
              <div className="flex items-center gap-3 shrink-0">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center border border-white/10"
                  style={{ backgroundColor: `${activeMascotPreset.colorHex}20` }}
                >
                  <AgentMascot
                    mascotId={activeMascotPreset.id}
                    size={50}
                    status="respondendo"
                    showFeet={true}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>Mascote: {activeMascotPreset.name}</span>
                  </div>
                  <p className="text-[11px] text-white/55">
                    {activeMascotPreset.colorLabel} · {activeMascotPreset.personality}
                  </p>
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <AgentMascotPicker
                  selectedMascotId={activeMascotPreset.id}
                  usedMascotIds={usedTeamMascotIds}
                  variant="dark"
                  ariaPrefix="Selecionar mascote"
                  onSelect={(preset) => setSelectedMascotId(preset.id)}
                />
              </div>
            </div>

            {/* 2. Conversational Prompt Box with Inline Highlighted Tool Chips (Exact online-demo.mp4 look) */}
            <div className="relative rounded-2xl bg-[#161c28] border border-white/15 shadow-xl p-4 sm:p-6 transition-all focus-within:border-[#00bc7d]/60">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-medium text-white/45">
                  Descreva como você gostaria de construir seu agente (clique nos destaques verdes para trocar a ferramenta):
                </span>
                <button
                  type="button"
                  data-testid="toggle-edit-prompt-btn"
                  onClick={() => setIsEditingRawText((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 text-white/80 transition"
                >
                  <Edit3 className="w-3 h-3" />
                  {isEditingRawText ? 'Ver Ferramentas Destacadas' : 'Editar Texto'}
                </button>
              </div>

              {isEditingRawText ? (
                <textarea
                  data-testid="creator-prompt-textarea"
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  rows={4}
                  placeholder="Como você gostaria de construir seu agente?"
                  className="w-full bg-[#0d1117]/70 border border-white/10 rounded-xl p-3.5 text-sm sm:text-base text-white placeholder:text-white/35 focus:outline-none focus:border-[#00bc7d] resize-none leading-relaxed"
                />
              ) : (
                <div
                  data-testid="creator-highlighted-prompt"
                  className="min-h-[96px] text-sm sm:text-[17px] leading-relaxed text-white/95 font-normal select-text pr-12"
                >
                  {promptSegments.map((seg, idx) => {
                    if (seg.type === 'chip' && seg.tool) {
                      const tool = seg.tool;
                      const isOpen = activePopoverCategory === tool.categoryId;
                      return (
                        <button
                          key={`${tool.categoryId}_${idx}`}
                          type="button"
                          data-testid={`prompt-tool-chip-${tool.categoryId}`}
                          onClick={() =>
                            setActivePopoverCategory((prev) =>
                              prev === tool.categoryId ? null : tool.categoryId
                            )
                          }
                          className={`inline-flex items-center gap-1.5 mx-1 my-0.5 px-2.5 py-0.5 rounded-md font-semibold text-white transition shadow-sm ${
                            isOpen
                              ? 'bg-[#00a870] ring-2 ring-white/80'
                              : 'bg-[#00bc7d] hover:bg-[#00a870]'
                          }`}
                        >
                          <span>{seg.text}</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-black/25 text-white/95">
                            {tool.selectedOption.name}
                          </span>
                        </button>
                      );
                    }
                    return <span key={idx}>{seg.text}</span>;
                  })}
                </div>
              )}

              {/* Bottom Bar inside Prompt Box: Detected tool pills + Green Submit Arrow */}
              <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-white/40 mr-1">
                    Ferramentas detectadas:
                  </span>
                  {detectedTools.map((tool) => {
                    const isOpen = activePopoverCategory === tool.categoryId;
                    return (
                      <button
                        key={tool.categoryId}
                        type="button"
                        data-testid={`detected-bar-chip-${tool.categoryId}`}
                        onClick={() =>
                          setActivePopoverCategory((prev) =>
                            prev === tool.categoryId ? null : tool.categoryId
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                          isOpen
                            ? 'bg-[#00bc7d] text-white'
                            : 'bg-white/10 hover:bg-white/15 text-white/85'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#00bc7d]" />
                        <span>{tool.categoryTitle}:</span>
                        <span className="font-bold text-[#00bc7d]">{tool.selectedOption.name}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Green Submit Arrow Button from online-demo.mp4 */}
                <button
                  type="button"
                  data-testid="start-agent-creation-btn"
                  onClick={handleStartWizard}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00bc7d] hover:bg-[#00a870] text-white font-bold text-xs sm:text-sm shadow-lg shadow-[#00bc7d]/25 transition cursor-pointer"
                >
                  <span>Criar e Conectar</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Tool Switcher Popover (Exact replica of "Catálogo de Produtos — detectado" / "Coleta de Endereço — detectado" in online-demo.mp4) */}
              {activePopoverTool && (
                <div
                  data-testid="tool-switcher-popover"
                  className="mt-3 sm:absolute sm:left-6 sm:bottom-16 z-30 w-full sm:w-80 rounded-2xl bg-[#1a2232] border border-white/15 shadow-2xl p-3.5 text-left"
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                    <div>
                      <span className="text-xs font-bold text-white">
                        {activePopoverTool.categoryTitle}
                      </span>
                      <span className="ml-1.5 text-[11px] text-white/45">— detectado</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActivePopoverCategory(null)}
                      className="text-xs text-white/50 hover:text-white px-1.5"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {activePopoverTool.allOptions.map((option) => {
                      const isSelected = option.id === activePopoverTool.selectedOption.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          data-testid={`tool-option-${option.id}`}
                          onClick={() =>
                            handleSelectToolOption(activePopoverTool.categoryId, option.id)
                          }
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition ${
                            isSelected
                              ? 'bg-[#00bc7d]/20 border border-[#00bc7d]/50 text-white'
                              : 'bg-white/5 hover:bg-white/10 border border-transparent text-white/80'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                isSelected ? 'bg-[#00bc7d]' : 'bg-white/25'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{option.name}</div>
                              <div className="text-[10px] text-white/50 truncate">
                                {option.description}
                              </div>
                            </div>
                          </div>
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-white/10 text-[10px] text-white/40 text-center">
                    Clique para alternar entre ferramentas
                  </div>
                </div>
              )}
            </div>

            {/* 3. Quick-Start Niche Pills (2 centered rows matching online-demo.mp4) */}
            <div className="mt-6 space-y-2.5">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {row1Presets.map((preset) => {
                  const isSelected = selectedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`creator-niche-pill-${preset.id}`}
                      onClick={() => handleSelectPreset(preset)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                        isSelected
                          ? 'bg-white/15 text-white border-[#00bc7d] shadow-sm'
                          : 'bg-[#161c28]/90 hover:bg-white/10 text-white/75 border-white/10'
                      }`}
                    >
                      {renderNicheIcon(preset.iconName, preset.colorHex)}
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {row2Presets.map((preset) => {
                  const isSelected = selectedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`creator-niche-pill-${preset.id}`}
                      onClick={() => handleSelectPreset(preset)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                        isSelected
                          ? 'bg-white/15 text-white border-[#00bc7d] shadow-sm'
                          : 'bg-[#161c28]/90 hover:bg-white/10 text-white/75 border-white/10'
                      }`}
                    >
                      {renderNicheIcon(preset.iconName, preset.colorHex)}
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* 3-STEP GUIDED ACTIVATION WIZARD (Exact replica of frames 05, 06, 07, 08 from online-demo.mp4) */
          <div className="max-w-4xl mx-auto">
            {/* Horizontal 3-Step Stepper */}
            <div className="flex items-center justify-center gap-2 sm:gap-4 mb-8">
              {/* Step 1 */}
              <button
                type="button"
                onClick={() => setWizardStep('step1_creating')}
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold"
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    wizardStep === 'step1_creating'
                      ? 'bg-[#00bc7d] text-white'
                      : 'bg-[#00bc7d]/25 text-[#00bc7d]'
                  }`}
                >
                  {wizardStep === 'step1_creating' ? '1' : <Check className="w-3.5 h-3.5" />}
                </span>
                <span
                  className={
                    wizardStep === 'step1_creating' ? 'text-[#00bc7d]' : 'text-white/70'
                  }
                >
                  Criando agente
                </span>
              </button>

              <div
                className={`w-8 sm:w-14 h-0.5 rounded ${
                  wizardStep !== 'step1_creating' ? 'bg-[#00bc7d]' : 'bg-white/15'
                }`}
              />

              {/* Step 2 */}
              <button
                type="button"
                onClick={() => setWizardStep('step2_integrations')}
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold"
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    wizardStep === 'step2_integrations'
                      ? 'bg-[#00bc7d] text-white'
                      : wizardStep === 'step3_connect'
                      ? 'bg-[#00bc7d]/25 text-[#00bc7d]'
                      : 'bg-white/10 text-white/45'
                  }`}
                >
                  {wizardStep === 'step3_connect' ? <Check className="w-3.5 h-3.5" /> : '2'}
                </span>
                <span
                  className={
                    wizardStep === 'step2_integrations'
                      ? 'text-[#00bc7d]'
                      : wizardStep === 'step3_connect'
                      ? 'text-white/70'
                      : 'text-white/45'
                  }
                >
                  Conectar integrações
                </span>
              </button>

              <div
                className={`w-8 sm:w-14 h-0.5 rounded ${
                  wizardStep === 'step3_connect' ? 'bg-[#00bc7d]' : 'bg-white/15'
                }`}
              />

              {/* Step 3 */}
              <button
                type="button"
                onClick={() => setWizardStep('step3_connect')}
                className="flex items-center gap-2 text-xs sm:text-sm font-semibold"
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    wizardStep === 'step3_connect'
                      ? 'bg-[#00bc7d] text-white'
                      : 'bg-white/10 text-white/45'
                  }`}
                >
                  3
                </span>
                <span
                  className={
                    wizardStep === 'step3_connect' ? 'text-[#00bc7d]' : 'text-white/45'
                  }
                >
                  Conectar
                </span>
              </button>
            </div>

            {/* STEP 1 CONTENT: Criando agente (Progress bar from frame 05) */}
            {wizardStep === 'step1_creating' && (
              <div
                data-testid="wizard-step-1"
                className="max-w-lg mx-auto text-center py-12 px-6 rounded-2xl bg-[#161c28] border border-white/10"
              >
                <div
                  className="mx-auto mb-5 w-16 h-16 rounded-2xl border border-white/15 flex items-center justify-center"
                  style={{ backgroundColor: `${activeMascotPreset.colorHex}22` }}
                >
                  <AgentMascot mascotId={activeMascotPreset.id} size={50} status="digitando" />
                </div>
                <h3 className="text-lg font-bold text-white">
                  Construindo {agentName}...
                </h3>
                <p className="text-xs sm:text-sm text-white/55 mt-1 mb-6">
                  Estruturando o papel ({agentRole}) e vinculando {detectedTools.length} ferramentas detectadas
                </p>

                <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#00bc7d] transition-all duration-300 rounded-full"
                    style={{ width: `${creationProgress}%` }}
                  />
                </div>

                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    data-testid="skip-to-step2-btn"
                    onClick={() => setWizardStep('step2_integrations')}
                    className="text-xs font-semibold text-[#00bc7d] hover:underline"
                  >
                    Avançar para integrações →
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2 CONTENT: Conectar integrações (Mercado Pago, Google Calendar & Fontes from frames 06-07) */}
            {wizardStep === 'step2_integrations' && (
              <div data-testid="wizard-step-2" className="space-y-6">
                <p className="text-center text-xs sm:text-sm text-white/60">
                  Conecte suas ferramentas e fontes da empresa para ativar todas as funcionalidades do agente
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Card 1: Mercado Pago */}
                  <div className="rounded-2xl bg-[#161c28] border border-white/10 p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400">
                          <Wallet className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white">Mercado Pago</h4>
                          <p className="text-xs text-white/50">Pagamentos e cobranças</p>
                        </div>
                      </div>

                      <ul className="space-y-2 text-xs text-white/75 mb-6">
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Pagamentos PIX instantâneos</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Links de pagamento automáticos</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Confirmação em tempo real</span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      data-testid="connect-mp-btn"
                      onClick={() => handleConnectIntegration('mp')}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer ${
                        mpStatus === 'connected'
                          ? 'bg-[#00bc7d]/20 text-[#00bc7d] border border-[#00bc7d]/40'
                          : 'bg-white/10 hover:bg-white/15 text-white border border-white/10'
                      }`}
                    >
                      {mpStatus === 'connecting' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Conectando...</span>
                        </>
                      ) : mpStatus === 'connected' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Conectado com sucesso</span>
                        </>
                      ) : (
                        <span>Conectar agora</span>
                      )}
                    </button>
                  </div>

                  {/* Card 2: Google Calendar (with signature rainbow glow border from online-demo.mp4) */}
                  <div className="relative rounded-2xl p-[1.5px] bg-gradient-to-r from-[#00bc7d] via-sky-500 to-pink-500 shadow-lg">
                    <div className="h-full rounded-2xl bg-[#161c28] p-5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-400 font-bold text-xs">
                            <Calendar className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-white">Google Calendar</h4>
                            <p className="text-xs text-white/50">Agendamento de compromissos</p>
                          </div>
                        </div>

                        <ul className="space-y-2 text-xs text-white/75 mb-6">
                          <li className="flex items-center gap-2">
                            <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                            <span>Agendamentos automáticos</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                            <span>Lembretes inteligentes</span>
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                            <span>Sincronização em tempo real</span>
                          </li>
                        </ul>
                      </div>

                      <button
                        type="button"
                        data-testid="connect-gcal-btn"
                        onClick={() => handleConnectIntegration('gcal')}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer ${
                          gcalStatus === 'connected'
                            ? 'bg-[#00bc7d]/20 text-[#00bc7d] border border-[#00bc7d]/40'
                            : 'bg-white/10 hover:bg-white/15 text-white border border-white/10'
                        }`}
                      >
                        {gcalStatus === 'connecting' ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Conectando...</span>
                          </>
                        ) : gcalStatus === 'connected' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Conectado com sucesso</span>
                          </>
                        ) : (
                          <span>Conectar agora</span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Card 3: Fontes da Empresa (Site, Instagram & Base de Conhecimento) */}
                  <div className="rounded-2xl bg-[#161c28] border border-white/10 p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-[#00bc7d]">
                          <Globe className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white">Fontes da Empresa</h4>
                          <p className="text-xs text-white/50">Site, Redes Sociais e PDFs</p>
                        </div>
                      </div>

                      <ul className="space-y-2 text-xs text-white/75 mb-6">
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Varredura do site e Instagram</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Catálogo, FAQ e documentos ativos</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-[#00bc7d] shrink-0" />
                          <span>Respostas 100% fiéis à empresa</span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      data-testid="connect-sources-btn"
                      onClick={() => handleConnectIntegration('sources')}
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer ${
                        sourcesStatus === 'connected'
                          ? 'bg-[#00bc7d]/20 text-[#00bc7d] border border-[#00bc7d]/40'
                          : 'bg-white/10 hover:bg-white/15 text-white border border-white/10'
                      }`}
                    >
                      {sourcesStatus === 'connecting' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Sincronizando...</span>
                        </>
                      ) : sourcesStatus === 'connected' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Fontes conectadas</span>
                        </>
                      ) : (
                        <span>Conectar agora</span>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    data-testid="proceed-to-step3-btn"
                    onClick={() => setWizardStep('step3_connect')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#00bc7d] hover:bg-[#00a870] text-white font-bold text-xs sm:text-sm shadow-lg shadow-[#00bc7d]/25 transition cursor-pointer"
                  >
                    <span>Continuar para Conectar WhatsApp</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3 CONTENT: Conectar WhatsApp & Ativar Agente (Frame 08 from online-demo.mp4) */}
            {wizardStep === 'step3_connect' && (
              <div data-testid="wizard-step-3" className="max-w-lg mx-auto">
                <div className="rounded-3xl bg-[#161c28] border border-white/10 p-6 sm:p-8 text-center shadow-2xl">
                  <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-[#00bc7d]/20 border border-[#00bc7d]/40 flex items-center justify-center text-[#00bc7d]">
                    <MessageCircle className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold text-white">Conectar WhatsApp</h3>
                  <p className="text-xs sm:text-sm text-white/55 mt-1">
                    {whatsappConnected
                      ? 'Sessão WhatsApp conectada! Seu agente está pronto para ser ativado.'
                      : 'Escaneie esse QR code para se conectar e ativar seu agente'}
                  </p>

                  {/* QR Code Card matching frame 08 */}
                  <div className="my-6 mx-auto w-48 h-48 rounded-2xl bg-white p-3.5 shadow-lg flex items-center justify-center">
                    {whatsappQrDataUrl ? (
                      <img
                        src={whatsappQrDataUrl}
                        alt="QR Code WhatsApp"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <QrMatrix
                          value={`https://app.zapsaaspro.com.br/connect/${encodeURIComponent(companyName)}`}
                          size={160}
                          label="QR Code de conexão WhatsApp"
                        />
                      </div>
                    )}
                  </div>

                  {/* Summary of role + connected tools */}
                  <div className="mb-6 text-left rounded-2xl bg-[#0d1117]/90 border border-white/10 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-white/50">Agente &amp; Mascote:</span>
                      <span className="inline-flex items-center gap-2 font-bold text-white">
                        <AgentMascot mascotId={activeMascotPreset.id} size={26} status="respondendo" />
                        <span>
                          {agentName} · {activeMascotPreset.name}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white/50">Papel:</span>
                      <span className="font-semibold text-white/90">{agentRole}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white/50">Ferramentas ativas:</span>
                      <span className="font-semibold text-[#00bc7d]">
                        {detectedTools.map((d) => d.selectedOption.name).join(', ')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white/50">Fontes da empresa:</span>
                      <span className="text-white/80">
                        {websiteUrl || instagramHandle
                          ? `${websiteUrl || ''} ${instagramHandle || ''}`.trim()
                          : 'Base de Conhecimento & Catálogo IA'}
                      </span>
                    </div>
                  </div>

                  {!activatedResult ? (
                    <button
                      type="button"
                      data-testid="activate-created-agent-btn"
                      disabled={isActivating}
                      onClick={handleFinalActivate}
                      className="w-full py-3.5 px-6 rounded-xl bg-[#00bc7d] hover:bg-[#00a870] disabled:opacity-50 text-white font-bold text-sm shadow-lg shadow-[#00bc7d]/30 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isActivating ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Ativando Agente...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Ativar Agente Agora (&lt; 2 min)</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div
                      data-testid="agent-activated-banner"
                      className="rounded-2xl bg-[#00bc7d]/15 border border-[#00bc7d]/40 p-4 text-left space-y-3"
                    >
                      <div className="flex items-center gap-2 text-[#00bc7d] font-bold text-sm">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>Agente "{activatedResult.newAgentMember.name}" ativado no painel!</span>
                      </div>
                      <ul className="space-y-1 text-xs text-white/80 pl-1">
                        {activatedResult.summaryBullets.map((b, i) => (
                          <li key={i} className="flex items-center gap-1.5">
                            <Check className="w-3 h-3 text-[#00bc7d] shrink-0" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="pt-2 flex flex-wrap items-center gap-2">
                        {onOpenLiveTest && (
                          <button
                            type="button"
                            data-testid="test-created-agent-btn"
                            onClick={() =>
                              onOpenLiveTest(
                                'Olá! Gostaria de conhecer as opções disponíveis e agendar um horário.'
                              )
                            }
                            className="flex-1 py-2.5 px-4 rounded-xl bg-[#00bc7d] hover:bg-[#00a870] text-white font-bold text-xs text-center transition cursor-pointer"
                          >
                            Testar Agente no Simulador ao Vivo →
                          </button>
                        )}
                        {onSwitchToCardsView && (
                          <button
                            type="button"
                            data-testid="view-agent-cards-btn"
                            onClick={onSwitchToCardsView}
                            className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs transition cursor-pointer"
                          >
                            Ver Meus Agentes
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
