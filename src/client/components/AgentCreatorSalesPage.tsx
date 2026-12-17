import React, { useCallback, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  Dumbbell,
  Edit3,
  Globe,
  GraduationCap,
  HeartPulse,
  Home,
  Loader2,
  Lock,
  Mail,
  Phone,
  RotateCcw,
  Scale,
  Scissors,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  UtensilsCrossed,
  Wand2,
} from 'lucide-react';
import {
  CREATOR_NICHE_PRESETS,
  type CreatorNichePreset,
  type CreatorToolCategoryId,
  detectPromptTools,
  type DetectedPromptTool,
  segmentPromptWithToolChips,
} from '../../shared/agentCreator';
import {
  getAgentMascotPreset,
  type AgentMascotId,
} from '../../shared/agentMascots';
import {
  deriveCompanyNameForAgentSales,
  resolveNicheIdFromCreatorPreset,
  type AgentCreatorProvisionMeta,
} from '../../shared/adminNotifications';
import {
  GOOGLE_WORKSPACE_CAPABILITIES,
  GOOGLE_WORKSPACE_SCOPES,
  type GoogleWorkspaceScope,
} from '../../shared/googleWorkspace';
import type { PlanId } from '../../shared/tenants';
import type { TenantKnowledgeInput } from '../../shared/tenantKnowledge';
import type { WhatsAppBotModeUpdateInput } from '../../shared/whatsappBotMode';
import { AgentMascot, AgentMascotPicker } from './BrandMascots';
import { useFirebaseAuth } from './FirebaseAuthProvider';
import { ThemeToggleButton, useTheme } from './ThemeProvider';

export interface AgentSalesProvisionPayload {
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  nicheId: string;
  planId: PlanId;
  partnerCode?: string;
  companyProfile?: TenantKnowledgeInput;
  runInitialScan?: boolean;
  whatsappBotMode?: WhatsAppBotModeUpdateInput;
  agentCreator: AgentCreatorProvisionMeta;
}

interface AgentCreatorSalesPageProps {
  initialPartnerCode?: string;
  onProvisionTenant: (payload: AgentSalesProvisionPayload) => Promise<void>;
  onBackToLanding: () => void;
  onEnterExistingWorkspace: () => void;
}

type SalesStep = 'design' | 'connect_google';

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

export const AgentCreatorSalesPage: React.FC<AgentCreatorSalesPageProps> = ({
  initialPartnerCode,
  onProvisionTenant,
  onBackToLanding,
  onEnterExistingWorkspace,
}) => {
  const { theme, isDark } = useTheme();
  const {
    user,
    signingIn,
    authError,
    hasWorkspaceAuth,
    grantedWorkspaceScopes,
    signInWithGoogle,
  } = useFirebaseAuth();

  const initialPreset = CREATOR_NICHE_PRESETS[0];
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id);
  const [selectedMascotId, setSelectedMascotId] = useState<AgentMascotId>('emerald');
  const [agentName, setAgentName] = useState<string>(initialPreset.agentName);
  const [agentRole, setAgentRole] = useState<string>(initialPreset.role);
  const [promptText, setPromptText] = useState<string>(initialPreset.promptText);
  const [chipOverrides, setChipOverrides] = useState<Partial<Record<CreatorToolCategoryId, string>>>(
    initialPreset.chipOverrides,
  );
  const [selectedOptionByCategory, setSelectedOptionByCategory] = useState<
    Partial<Record<CreatorToolCategoryId, string>>
  >({});
  const [activePopoverCategory, setActivePopoverCategory] = useState<CreatorToolCategoryId | null>(null);
  const [isEditingRawText, setIsEditingRawText] = useState<boolean>(false);

  // Company sources state
  const [websiteUrl, setWebsiteUrl] = useState<string>('');
  const [instagramHandle, setInstagramHandle] = useState<string>('');
  const [sourcesSynced, setSourcesSynced] = useState<boolean>(false);
  const [syncingSources, setSyncingSources] = useState<boolean>(false);

  // Step 2: Google Login & Activation state
  const [step, setStep] = useState<SalesStep>('design');
  const [companyName, setCompanyName] = useState<string>('');
  const [ownerPhone, setOwnerPhone] = useState<string>('');
  const [selectedWorkspaceScopes, setSelectedWorkspaceScopes] = useState<GoogleWorkspaceScope[]>([
    ...GOOGLE_WORKSPACE_SCOPES,
  ]);
  const [showEmailFallback, setShowEmailFallback] = useState<boolean>(false);
  const [fallbackOwnerName, setFallbackOwnerName] = useState<string>('');
  const [fallbackOwnerEmail, setFallbackOwnerEmail] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toggleWorkspaceScope = (scope: GoogleWorkspaceScope) => {
    setSelectedWorkspaceScopes((prev) =>
      prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope],
    );
  };

  const detectedTools = detectPromptTools(promptText, selectedOptionByCategory, chipOverrides);
  const promptSegments = segmentPromptWithToolChips(promptText, detectedTools);
  const activeMascotPreset = getAgentMascotPreset(selectedMascotId) ?? getAgentMascotPreset('emerald')!;
  const activePopoverTool: DetectedPromptTool | undefined = activePopoverCategory
    ? detectedTools.find((d) => d.categoryId === activePopoverCategory)
    : undefined;

  const row1Presets = CREATOR_NICHE_PRESETS.slice(0, 6);
  const row2Presets = CREATOR_NICHE_PRESETS.slice(6);

  const handleSelectPreset = (preset: CreatorNichePreset) => {
    setSelectedPresetId(preset.id);
    setAgentName(preset.agentName);
    setAgentRole(preset.role);
    setPromptText(preset.promptText);
    setChipOverrides(preset.chipOverrides);
    setActivePopoverCategory(null);
    setIsEditingRawText(false);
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
    }, 350);
  };

  const handleProceedToGoogleConnect = () => {
    setErrorMsg(null);
    setActivePopoverCategory(null);
    if (!companyName.trim()) {
      const inferred = deriveCompanyNameForAgentSales({
        websiteUrl,
        instagramHandle,
        ownerName: user?.displayName ?? undefined,
        agentName,
      });
      setCompanyName(inferred);
    }
    setStep('connect_google');
  };

  const executeProvision = useCallback(
    async (params: {
      ownerName: string;
      ownerEmail: string;
      ownerPhone: string;
      authMethod: 'google' | 'email';
      ownerPhotoUrl?: string;
      googleWorkspaceAuthorized?: boolean;
      googleWorkspaceScopes?: string[];
    }) => {
      setErrorMsg(null);
      setSubmitting(true);
      try {
        const resolvedCompany = deriveCompanyNameForAgentSales({
          explicitCompanyName: companyName,
          websiteUrl,
          instagramHandle,
          ownerName: params.ownerName,
          agentName,
        });
        const resolvedNicheId = resolveNicheIdFromCreatorPreset(selectedPresetId, 'ecommerce');
        const cleanedPhoneDigits = params.ownerPhone.replace(/\D/g, '');
        const safePhone =
          cleanedPhoneDigits.length >= 10 ? params.ownerPhone.trim() : '5511000000000';

        const companyProfile: TenantKnowledgeInput | undefined =
          websiteUrl.trim() || instagramHandle.trim()
            ? {
                ...(websiteUrl.trim() ? { websiteUrl: websiteUrl.trim() } : {}),
                ...(instagramHandle.trim() ? { instagramUrl: instagramHandle.trim() } : {}),
              }
            : undefined;

        await onProvisionTenant({
          companyName: resolvedCompany,
          ownerName: params.ownerName.trim() || 'Empreendedor',
          ownerEmail: params.ownerEmail.trim().toLowerCase(),
          ownerPhone: safePhone,
          nicheId: resolvedNicheId,
          planId: 'trial',
          ...(initialPartnerCode?.trim() ? { partnerCode: initialPartnerCode.trim() } : {}),
          ...(companyProfile ? { companyProfile } : {}),
          runInitialScan: Boolean(websiteUrl.trim()),
          whatsappBotMode: { mode: 'own_number', commanderNumbers: [] },
          agentCreator: {
            agentName: agentName.trim() || 'Assistente Comercial IA',
            agentRole: agentRole.trim() || 'Atendimento, Vendas e Agendamento',
            promptText: promptText.trim(),
            ...(websiteUrl.trim() ? { websiteUrl: websiteUrl.trim() } : {}),
            ...(instagramHandle.trim() ? { instagramHandle: instagramHandle.trim() } : {}),
            detectedTools: detectedTools.map((d) => `${d.categoryTitle}: ${d.selectedOption.name}`),
            mascotId: activeMascotPreset.id,
            presetId: selectedPresetId,
            sourceChannel: 'agent_sales_page',
            authMethod: params.authMethod,
            ...(params.ownerPhotoUrl ? { ownerPhotoUrl: params.ownerPhotoUrl } : {}),
            ...(typeof params.googleWorkspaceAuthorized === 'boolean'
              ? { googleWorkspaceAuthorized: params.googleWorkspaceAuthorized }
              : {}),
            ...(params.googleWorkspaceScopes?.length
              ? { googleWorkspaceScopes: params.googleWorkspaceScopes }
              : {}),
          },
        });
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Não foi possível criar e conectar seu agente agora. Tente novamente.',
        );
      } finally {
        setSubmitting(false);
      }
    },
    [
      activeMascotPreset.id,
      agentName,
      agentRole,
      companyName,
      detectedTools,
      initialPartnerCode,
      instagramHandle,
      onProvisionTenant,
      promptText,
      selectedPresetId,
      websiteUrl,
    ],
  );

  const handleGoogleConnectClick = async () => {
    setErrorMsg(null);
    const wantsWorkspace = selectedWorkspaceScopes.length > 0;
    const alreadyHasRequestedScopes =
      hasWorkspaceAuth &&
      selectedWorkspaceScopes.every((scope) => grantedWorkspaceScopes.includes(scope));

    if (user && user.email && (!wantsWorkspace || alreadyHasRequestedScopes)) {
      await executeProvision({
        ownerName:
          user.displayName?.trim() || user.email.split('@')[0].replace(/[._-]+/g, ' '),
        ownerEmail: user.email,
        ownerPhone: ownerPhone.trim() || user.phoneNumber || '',
        authMethod: 'google',
        ownerPhotoUrl: user.photoURL ?? undefined,
        googleWorkspaceAuthorized: wantsWorkspace && alreadyHasRequestedScopes,
        googleWorkspaceScopes: wantsWorkspace && alreadyHasRequestedScopes ? grantedWorkspaceScopes : [],
      });
      return;
    }

    const res = await signInWithGoogle({
      requestWorkspaceScopes: wantsWorkspace,
      scopes: selectedWorkspaceScopes,
      forceConsent: wantsWorkspace,
    });
    if (!res?.user) return;

    const ownerEmail = res.user.email?.trim() || '';
    if (!ownerEmail) {
      setErrorMsg('Sua conta Google não retornou um e-mail válido. Use a opção com e-mail abaixo.');
      return;
    }

    const ownerName =
      res.user.displayName?.trim() ||
      ownerEmail.split('@')[0].replace(/[._-]+/g, ' ');

    await executeProvision({
      ownerName,
      ownerEmail,
      ownerPhone: ownerPhone.trim() || res.user.phoneNumber || '',
      authMethod: 'google',
      ownerPhotoUrl: res.user.photoURL ?? undefined,
      googleWorkspaceAuthorized: Boolean(res.accessToken && wantsWorkspace),
      googleWorkspaceScopes: res.accessToken ? res.scopes : [],
    });
  };

  const handleEmailFallbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (fallbackOwnerName.trim().length < 2) {
      setErrorMsg('Informe seu nome completo para criar seu agente.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fallbackOwnerEmail.trim())) {
      setErrorMsg('Informe um e-mail válido para ativar seu painel.');
      return;
    }
    await executeProvision({
      ownerName: fallbackOwnerName.trim(),
      ownerEmail: fallbackOwnerEmail.trim(),
      ownerPhone: ownerPhone.trim(),
      authMethod: 'email',
      googleWorkspaceAuthorized: false,
    });
  };

  return (
    <div
      data-testid="agent-creator-sales-page"
      data-theme-mode={theme}
      className="min-h-screen bg-slate-50 dark:bg-[#090d14] text-slate-900 dark:text-white flex flex-col selection:bg-[#00bc7d]/30 selection:text-slate-900 dark:selection:text-white transition-colors"
    >
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-white/10 bg-white/90 dark:bg-[#0d1117]/90 backdrop-blur-md transition-colors">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToLanding}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#00bc7d] text-white shadow-sm shadow-[#00bc7d]/30 group-hover:scale-105 transition-transform">
                <Sparkles className="h-4 w-4" />
              </span>
              <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
                ZapSaaS<span className="text-emerald-700 dark:text-[#00bc7d]">Pro</span>
              </span>
            </button>
            <span className="hidden md:inline-block text-xs text-slate-300 dark:text-white/25">|</span>
            <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-white/65">
              <Wand2 className="w-3.5 h-3.5 text-[#00bc7d]" />
              Monte seu Agente IA e conecte com 1 clique no Google
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {step === 'connect_google' && (
              <button
                type="button"
                data-testid="sales-back-to-design-btn"
                onClick={() => {
                  setStep('design');
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-white/90 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Editar Agente
              </button>
            )}
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-[#00bc7d]/15 text-[#008c5e] dark:text-[#00bc7d] border border-emerald-200 dark:border-[#00bc7d]/30">
              14 dias grátis • Sem cartão
            </span>
            <ThemeToggleButton variant="header" />
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-white/70 dark:hover:text-white dark:hover:bg-white/10 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Voltar ao site</span>
            </button>
            <button
              type="button"
              onClick={onEnterExistingWorkspace}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200/80 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-white border border-slate-200 dark:border-white/10 transition cursor-pointer"
            >
              Já tenho conta
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Container */}
      <main className="flex-1 px-4 sm:px-6 py-4 sm:py-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-5xl relative rounded-3xl bg-white dark:bg-[#0d1117] text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 shadow-xl dark:shadow-2xl overflow-hidden transition-colors">
          {/* Subtle radial emerald glow */}
          <div
            className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[680px] h-[340px] rounded-full opacity-15 dark:opacity-20 blur-3xl"
            style={{
              background: 'radial-gradient(circle, rgba(0,188,125,0.45) 0%, rgba(13,17,23,0) 70%)',
            }}
          />

          {/* Studio Body */}
          <div className="relative z-10 px-5 sm:px-9 py-6 sm:py-7">
            {step === 'design' ? (
              <div className="max-w-4xl mx-auto">
                {/* Hero Title */}
                <div className="text-center mb-5">
                  <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    Crie <span className="text-[#009966] dark:text-[#00bc7d]">Agentes Inteligentes</span>
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-white/55 mt-1.5">
                    Escreva como você quer o seu agente, conecte as fontes da empresa e ative com 1 clique no Google
                  </p>
                </div>

                {/* 1. Role & Company Sources Bar */}
                <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 rounded-2xl p-3">
                  <div className="bg-white dark:bg-[#0d1117]/80 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                      1. Nome do Agente
                    </label>
                    <input
                      type="text"
                      data-testid="sales-agent-name-input"
                      value={agentName}
                      onChange={(e) => setAgentName(e.target.value)}
                      placeholder="Ex: Bia Consultora"
                      className="w-full mt-0.5 bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                    />
                  </div>

                  <div className="bg-white dark:bg-[#0d1117]/80 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2">
                    <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                      2. Papel na Empresa
                    </label>
                    <input
                      type="text"
                      data-testid="sales-agent-role-input"
                      value={agentRole}
                      onChange={(e) => setAgentRole(e.target.value)}
                      placeholder="Ex: Triagem, Catálogo e Agenda"
                      className="w-full mt-0.5 bg-transparent text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                    />
                  </div>

                  <div className="bg-white dark:bg-[#0d1117]/80 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2">
                    <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                      <Globe className="w-3 h-3 text-[#009966] dark:text-[#00bc7d]" />
                      3. Site da Empresa
                    </label>
                    <input
                      type="text"
                      data-testid="sales-website-input"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://suaempresa.com.br"
                      className="w-full mt-0.5 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white/90 placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                    />
                  </div>

                  <div className="bg-white dark:bg-[#0d1117]/80 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                        <Share2 className="w-3 h-3 text-pink-500 dark:text-pink-400" />
                        4. Instagram / Fonte
                      </label>
                      <input
                        type="text"
                        data-testid="sales-instagram-input"
                        value={instagramHandle}
                        onChange={(e) => setInstagramHandle(e.target.value)}
                        placeholder="@suaempresa"
                        className="w-full mt-0.5 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white/90 placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSyncCompanySources}
                      title="Conectar fontes da empresa"
                      className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                        sourcesSynced
                          ? 'bg-emerald-50 dark:bg-[#00bc7d]/20 text-[#008c5e] dark:text-[#00bc7d] border border-emerald-200 dark:border-[#00bc7d]/40'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-white'
                      }`}
                    >
                      {syncingSources ? '...' : sourcesSynced ? '✓ Fontes' : 'Conectar'}
                    </button>
                  </div>
                </div>

                {/* 1b. Mascot Identity Picker */}
                <div
                  data-testid="sales-mascot-picker"
                  className="mb-4 rounded-2xl bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center gap-4"
                >
                  <div className="flex items-center gap-3 shrink-0">
                    <div
                      className="w-14 h-14 rounded-2xl flex items-center justify-center border border-slate-200 dark:border-white/10"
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
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>Mascote: {activeMascotPreset.name}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-white/55">
                        {activeMascotPreset.colorLabel} · {activeMascotPreset.personality}
                      </p>
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <AgentMascotPicker
                      selectedMascotId={activeMascotPreset.id}
                      usedMascotIds={[]}
                      variant={isDark ? 'dark' : 'light'}
                      ariaPrefix="Selecionar mascote do agente"
                      onSelect={(preset) => setSelectedMascotId(preset.id)}
                    />
                  </div>
                </div>

                {/* 2. Conversational Prompt Box with Inline Highlighted Tool Chips */}
                <div className="relative rounded-2xl bg-slate-50/80 dark:bg-[#161c28] border border-slate-200 dark:border-white/15 shadow-sm dark:shadow-xl p-4 sm:p-6 transition-all focus-within:border-[#00bc7d]/70">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-white/45">
                      Descreva como você gostaria de construir seu agente (clique nos destaques verdes para trocar a ferramenta):
                    </span>
                    <button
                      type="button"
                      data-testid="sales-toggle-edit-prompt-btn"
                      onClick={() => setIsEditingRawText((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-white hover:bg-slate-100 border border-slate-200 dark:border-transparent dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-white/80 transition cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3 h-3" />
                      {isEditingRawText ? 'Ver Ferramentas Destacadas' : 'Editar Texto'}
                    </button>
                  </div>

                  {isEditingRawText ? (
                    <textarea
                      data-testid="sales-prompt-textarea"
                      value={promptText}
                      onChange={(e) => setPromptText(e.target.value)}
                      rows={4}
                      placeholder="Descreva como você gostaria do seu agente no WhatsApp..."
                      className="w-full bg-white dark:bg-[#0d1117]/70 border border-slate-200 dark:border-white/10 rounded-xl p-3.5 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/35 focus:outline-none focus:border-[#00bc7d] resize-none leading-relaxed"
                    />
                  ) : (
                    <div
                      data-testid="sales-highlighted-prompt"
                      className="min-h-[96px] text-sm sm:text-[17px] leading-relaxed text-slate-800 dark:text-white/95 font-normal select-text pr-4 sm:pr-12"
                    >
                      {promptSegments.map((seg, idx) => {
                        if (seg.type === 'chip' && seg.tool) {
                          const tool = seg.tool;
                          const isOpen = activePopoverCategory === tool.categoryId;
                          return (
                            <button
                              key={`${tool.categoryId}_${idx}`}
                              type="button"
                              data-testid={`sales-prompt-tool-chip-${tool.categoryId}`}
                              onClick={() =>
                                setActivePopoverCategory((prev) =>
                                  prev === tool.categoryId ? null : tool.categoryId,
                                )
                              }
                              className={`inline-flex items-center gap-1.5 mx-1 my-0.5 px-2.5 py-0.5 rounded-md font-semibold text-white transition shadow-sm cursor-pointer ${
                                isOpen
                                  ? 'bg-emerald-700 ring-2 ring-emerald-700/40 dark:ring-white/80'
                                  : 'bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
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

                  {/* Bottom Bar inside Prompt Box */}
                  <div className="mt-4 pt-3 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 dark:text-white/40 mr-1">
                        Ferramentas detectadas:
                      </span>
                      {detectedTools.map((tool) => {
                        const isOpen = activePopoverCategory === tool.categoryId;
                        return (
                          <button
                            key={tool.categoryId}
                            type="button"
                            data-testid={`sales-detected-bar-chip-${tool.categoryId}`}
                            onClick={() =>
                              setActivePopoverCategory((prev) =>
                                prev === tool.categoryId ? null : tool.categoryId,
                              )
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer border ${
                              isOpen
                                ? 'bg-[#009966] dark:bg-[#00bc7d] text-white border-transparent'
                                : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700 dark:border-transparent dark:bg-white/10 dark:hover:bg-white/15 dark:text-white/85'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${isOpen ? 'bg-white' : 'bg-[#00bc7d]'}`} />
                            <span>{tool.categoryTitle}:</span>
                            <span className={`font-bold ${isOpen ? 'text-white' : 'text-[#008c5e] dark:text-[#00bc7d]'}`}>
                              {tool.selectedOption.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      data-testid="sales-create-and-connect-btn"
                      onClick={handleProceedToGoogleConnect}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-emerald-700/20 transition cursor-pointer"
                    >
                      <span>Criar e Conectar</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Tool Switcher Popover */}
                  {activePopoverTool && (
                    <div
                      data-testid="sales-tool-switcher-popover"
                      className="mt-3 sm:absolute sm:left-6 sm:bottom-16 z-30 w-full sm:w-80 rounded-2xl bg-white dark:bg-[#1a2232] border border-slate-200 dark:border-white/15 shadow-2xl p-3.5 text-left"
                    >
                      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200 dark:border-white/10">
                        <div>
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {activePopoverTool.categoryTitle}
                          </span>
                          <span className="ml-1.5 text-[11px] text-slate-500 dark:text-white/45">— detectado</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActivePopoverCategory(null)}
                          className="text-xs text-slate-500 hover:text-slate-900 dark:text-white/50 dark:hover:text-white px-1.5 cursor-pointer"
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
                              data-testid={`sales-tool-option-${option.id}`}
                              onClick={() =>
                                handleSelectToolOption(activePopoverTool.categoryId, option.id)
                              }
                              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left transition cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-50 dark:bg-[#00bc7d]/20 border border-emerald-300 dark:border-[#00bc7d]/50 text-slate-900 dark:text-white'
                                  : 'bg-slate-50 hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10 border border-transparent text-slate-700 dark:text-white/80'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                    isSelected ? 'bg-[#00bc7d]' : 'bg-slate-300 dark:bg-white/25'
                                  }`}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">
                                    {option.name}
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-white/50 truncate">
                                    {option.description}
                                  </div>
                                </div>
                              </div>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#009966] dark:text-[#00bc7d] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-white/10 text-[10px] text-slate-500 dark:text-white/40 text-center">
                        Clique para alternar entre ferramentas
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Quick-Start Niche Pills (2 centered rows) */}
                <div className="mt-6 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {row1Presets.map((preset) => {
                      const isSelected = selectedPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`sales-niche-pill-${preset.id}`}
                          onClick={() => handleSelectPreset(preset)}
                          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-50 dark:bg-white/15 text-slate-900 dark:text-white border-[#009966] dark:border-[#00bc7d] shadow-sm'
                              : 'bg-white hover:bg-slate-50 dark:bg-[#161c28]/90 dark:hover:bg-white/10 text-slate-700 dark:text-white/75 border-slate-200 dark:border-white/10'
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
                          data-testid={`sales-niche-pill-${preset.id}`}
                          onClick={() => handleSelectPreset(preset)}
                          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-50 dark:bg-white/15 text-slate-900 dark:text-white border-[#009966] dark:border-[#00bc7d] shadow-sm'
                              : 'bg-white hover:bg-slate-50 dark:bg-[#161c28]/90 dark:hover:bg-white/10 text-slate-700 dark:text-white/75 border-slate-200 dark:border-white/10'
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
              /* STEP 2: 1-Click Google Login & Instant Tenant Activation */
              <div data-testid="sales-google-connect-step" className="max-w-3xl mx-auto">
                <div className="text-center mb-6">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-[#00bc7d]/15 border border-emerald-200 dark:border-[#00bc7d]/30 text-[#008c5e] dark:text-[#00bc7d] text-xs font-semibold mb-3">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Agente pronto para ser ativado no seu painel
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    Conecte com o <span className="text-[#009966] dark:text-[#00bc7d]">Google</span> e ative agora
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-white/55 mt-1.5 max-w-xl mx-auto">
                    Seu ambiente exclusivo será provisionado automaticamente com o agente que você acabou de criar e 14 dias de teste grátis.
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  {/* Left: Configured Agent Summary */}
                  <div className="lg:col-span-5 rounded-2xl bg-slate-50 dark:bg-[#151c28] border border-slate-200 dark:border-white/10 p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-3 mb-4">
                        <div
                          className="w-14 h-14 rounded-2xl flex items-center justify-center border border-slate-200 dark:border-white/10 shrink-0"
                          style={{ backgroundColor: `${activeMascotPreset.colorHex}20` }}
                        >
                          <AgentMascot
                            mascotId={activeMascotPreset.id}
                            size={48}
                            status="respondendo"
                            showFeet={true}
                          />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#009966] dark:text-[#00bc7d]">
                            Seu Agente Personalizado
                          </span>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{agentName}</h3>
                          <p className="text-xs text-slate-600 dark:text-white/55 truncate">{agentRole}</p>
                        </div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#0d1117]/80 border border-slate-200 dark:border-white/10 p-3.5 text-xs text-slate-700 dark:text-white/75 leading-relaxed">
                        <p className="line-clamp-3">{promptText}</p>
                      </div>

                      {detectedTools.length > 0 && (
                        <div className="mt-3.5">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/40 mb-1.5">
                            Ferramentas vinculadas
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {detectedTools.map((tool) => (
                              <span
                                key={tool.categoryId}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-[#00bc7d]/15 border border-emerald-200 dark:border-[#00bc7d]/30 text-[11px] font-semibold text-[#008c5e] dark:text-[#5ee9b5]"
                              >
                                <Check className="w-3 h-3" />
                                {tool.selectedOption.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-1.5 text-[11px] text-slate-600 dark:text-white/60">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#009966] dark:text-[#00bc7d] shrink-0" />
                        <span>Ambiente isolado com licença Trial de 14 dias</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-[#009966] dark:text-[#00bc7d] shrink-0" />
                        <span>Acesso imediato ao QR Code do WhatsApp e CRM</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Google Login + Optional Details */}
                  <div className="lg:col-span-7 rounded-2xl bg-slate-50/70 dark:bg-[#161c28] border border-slate-200 dark:border-white/15 p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-sm dark:shadow-xl">
                    <div className="space-y-4">
                      {/* Optional quick customization fields */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="bg-white dark:bg-[#0d1117]/80 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2.5 focus-within:border-[#00bc7d]/60">
                          <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/50">
                            <Building2 className="w-3 h-3 text-[#009966] dark:text-[#00bc7d]" />
                            Nome da Empresa
                          </label>
                          <input
                            type="text"
                            data-testid="sales-company-name-input"
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                            placeholder="Ex: Pizzaria Bella Napoli"
                            className="w-full mt-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                          />
                        </div>

                        <div className="bg-white dark:bg-[#0d1117]/80 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2.5 focus-within:border-[#00bc7d]/60">
                          <label className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/50">
                            <Phone className="w-3 h-3 text-[#009966] dark:text-[#00bc7d]" />
                            WhatsApp (opcional)
                          </label>
                          <input
                            type="tel"
                            data-testid="sales-whatsapp-input"
                            value={ownerPhone}
                            onChange={(e) => setOwnerPhone(e.target.value)}
                            placeholder="(11) 99999-8888"
                            className="w-full mt-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Google Workspace Permissions Selector (Sheets, Drive & Apps Script) */}
                      <div
                        data-testid="sales-google-workspace-permissions"
                        className="rounded-xl bg-white dark:bg-[#0d1117]/85 border border-slate-200 dark:border-white/10 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              Permissões Google Workspace (opcional)
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-white/55">
                              Autorize criação e edição no seu Google Sheets, Drive e Apps Script ao entrar. Seu painel inicia limpo, sem dados fictícios.
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-[#00bc7d]/15 text-[#008c5e] dark:text-[#5ee9b5] border border-emerald-200 dark:border-[#00bc7d]/30">
                            {selectedWorkspaceScopes.length}/{GOOGLE_WORKSPACE_CAPABILITIES.length}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {GOOGLE_WORKSPACE_CAPABILITIES.map((cap) => {
                            const checked = selectedWorkspaceScopes.includes(cap.scope);
                            return (
                              <label
                                key={cap.id}
                                data-testid={`sales-workspace-scope-${cap.id}`}
                                className={`flex items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                                  checked
                                    ? 'bg-emerald-50/70 dark:bg-[#00bc7d]/10 border-emerald-300 dark:border-[#00bc7d]/35 text-slate-900 dark:text-white'
                                    : 'bg-slate-50/60 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 text-slate-700 dark:text-white/70 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleWorkspaceScope(cap.scope)}
                                  className="mt-0.5 rounded border-slate-300 dark:border-white/30 bg-white dark:bg-[#0d1117] text-[#00bc7d] focus:ring-[#00bc7d]"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block text-xs font-semibold">{cap.title}</span>
                                  <span className="block text-[11px] text-slate-600 dark:text-white/55 leading-snug">
                                    {cap.description}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Signed-in Google User Preview */}
                      {user && (
                        <div className="flex items-center gap-3 rounded-xl bg-emerald-50 dark:bg-[#00bc7d]/10 border border-emerald-200 dark:border-[#00bc7d]/30 px-3.5 py-2.5">
                          {user.photoURL ? (
                            <img
                              src={user.photoURL}
                              alt={user.displayName || 'Conta Google'}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full border border-emerald-300 dark:border-[#00bc7d]/50 object-cover"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-[#00bc7d]/25 text-[#008c5e] dark:text-[#00bc7d] flex items-center justify-center font-bold text-sm">
                              {(user.displayName || user.email || 'G')[0].toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              Conectado como {user.displayName || user.email}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-white/60 truncate">{user.email}</p>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-[#00bc7d]/20 text-[#008c5e] dark:text-[#5ee9b5]">
                            {hasWorkspaceAuth ? 'Workspace ativo' : 'Google ativo'}
                          </span>
                        </div>
                      )}

                      {/* Primary 1-Click Official-Style Google Sign-In CTA */}
                      <button
                        type="button"
                        data-testid="sales-google-connect-btn"
                        disabled={signingIn || submitting}
                        onClick={() => void handleGoogleConnectClick()}
                        className="w-full py-3.5 px-5 rounded-xl bg-white hover:bg-[#f8f9fa] active:scale-[0.99] text-[#1f1f1f] border border-slate-300 dark:border-[#747775]/40 font-semibold text-sm shadow-sm dark:shadow-lg transition flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
                      >
                        {signingIn || submitting ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin text-[#00bc7d]" />
                            <span>
                              {submitting
                                ? 'Criando seu tenant limpo e ativando agente...'
                                : 'Autorizando com o Google...'}
                            </span>
                          </>
                        ) : (
                          <>
                            <svg
                              version="1.1"
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 48 48"
                              className="w-5 h-5 shrink-0"
                              aria-hidden="true"
                            >
                              <path
                                fill="#EA4335"
                                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                              />
                              <path
                                fill="#4285F4"
                                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                              />
                              <path
                                fill="#FBBC05"
                                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                              />
                              <path
                                fill="#34A853"
                                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                              />
                            </svg>
                            <span>
                              {user && (!selectedWorkspaceScopes.length || hasWorkspaceAuth)
                                ? `Ativar agente como ${user.displayName?.split(' ')[0] || 'Google'} →`
                                : selectedWorkspaceScopes.length > 0
                                  ? 'Entrar com o Google e Autorizar Workspace'
                                  : 'Entrar com o Google e Ativar Agente'}
                            </span>
                          </>
                        )}
                      </button>

                      {(errorMsg || authError) && (
                        <div
                          data-testid="sales-error-banner"
                          className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200"
                        >
                          {errorMsg || authError}
                        </div>
                      )}

                      {/* Collapsible Secondary Email Fallback */}
                      <div className="pt-2 border-t border-slate-200 dark:border-white/10">
                        <button
                          type="button"
                          data-testid="sales-email-fallback-toggle"
                          onClick={() => setShowEmailFallback((v) => !v)}
                          className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-white/55 dark:hover:text-white/85 transition cursor-pointer py-1"
                        >
                          <span>Prefere criar sem popup do Google? Continuar com e-mail</span>
                          {showEmailFallback ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>

                        {showEmailFallback && (
                          <form
                            onSubmit={handleEmailFallbackSubmit}
                            data-testid="sales-email-fallback-form"
                            className="mt-3 space-y-2.5"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div className="bg-white dark:bg-[#0d1117]/80 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 focus-within:border-[#00bc7d]/60">
                                <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                                  <User className="w-3 h-3 text-[#009966] dark:text-[#00bc7d]" />
                                  Seu Nome
                                </label>
                                <input
                                  type="text"
                                  required
                                  data-testid="sales-fallback-name-input"
                                  value={fallbackOwnerName}
                                  onChange={(e) => setFallbackOwnerName(e.target.value)}
                                  placeholder="Ex: Maria Clara"
                                  className="w-full mt-0.5 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                                />
                              </div>
                              <div className="bg-white dark:bg-[#0d1117]/80 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 focus-within:border-[#00bc7d]/60">
                                <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-white/45">
                                  <Mail className="w-3 h-3 text-[#009966] dark:text-[#00bc7d]" />
                                  Seu E-mail
                                </label>
                                <input
                                  type="email"
                                  required
                                  data-testid="sales-fallback-email-input"
                                  value={fallbackOwnerEmail}
                                  onChange={(e) => setFallbackOwnerEmail(e.target.value)}
                                  placeholder="voce@empresa.com.br"
                                  className="w-full mt-0.5 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-white/30 focus:outline-none"
                                />
                              </div>
                            </div>
                            <button
                              type="submit"
                              data-testid="sales-fallback-submit-btn"
                              disabled={submitting}
                              className="w-full py-2.5 px-4 rounded-xl bg-[#009966] hover:bg-[#007a52] dark:bg-[#00bc7d] dark:hover:bg-[#00a870] text-white font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                            >
                              {submitting ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Ativando ambiente...</span>
                                </>
                              ) : (
                                <>
                                  <span>Criar Conta e Ativar Agente</span>
                                  <ArrowRight className="w-4 h-4" />
                                </>
                              )}
                            </button>
                          </form>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-white/40 text-center">
                      Ao ativar, seu painel já abre com o agente configurado e nossa equipe acompanha a ativação do seu ambiente.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
