import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  Hand,
  Loader2,
  Palette,
  PartyPopper,
  RotateCcw,
  Shuffle,
  Sparkles,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import {
  AGENT_MASCOT_PRESETS,
  MASCOT_ACCESSORY_OPTIONS,
  MASCOT_EYE_OPTIONS,
  MASCOT_MOUTH_OPTIONS,
  MASCOT_PATTERN_OPTIONS,
  MASCOT_REACTION_OPTIONS,
  MASCOT_SHAPE_OPTIONS,
  getMascotPresetByColorCode,
  getMascotReactionMeta,
  getPresetDefaultVoiceProfile,
  getTtsToneLabel,
  parseMascotFaceSpec,
  randomizeMascotFaceTraits,
  resolveAgentMascot,
  resolveAgentVoiceProfile,
  sanitizeSpeechStyleNote,
  serializeMascotFaceTraits,
  type AgentMascotPreset,
  type AgentMascotReaction,
  type MascotFaceTraits,
} from '../../shared/agentMascots';
import {
  TTS_SPEED_MAX,
  TTS_SPEED_MIN,
  TTS_SPEED_PRESETS,
  TTS_VOICE_SPECS,
  TTS_VOICE_TONE_SPECS,
  describeTtsSpeed,
  type TtsVoiceName,
  type TtsVoiceTone,
} from '../../shared/consortium';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import { previewTtsVoiceApi } from '../api';
import { AgentFace, type AgentLocomotion } from './tour/AgentFace';

export interface MascotCustomizerApplyPayload {
  mascotId: AgentMascotPreset['id'];
  mascotFaceSpec: string;
  speechTone: TtsVoiceTone;
  ttsVoice: TtsVoiceName;
  ttsSpeed: number;
  speechStyleNote: string;
}

interface AgentMascotCustomizerModalProps {
  agent: AgentTeamMember;
  fallbackIndex: number;
  initialTab?: 'visual' | 'voice';
  onClose: () => void;
  onApply: (payload: MascotCustomizerApplyPayload) => void;
}

type PreviewStatus = 'respondendo' | 'digitando' | 'assumiu' | 'semnumero';

const PREVIEW_STATUS_OPTIONS: ReadonlyArray<{ id: PreviewStatus; label: string }> = [
  { id: 'respondendo', label: 'Online' },
  { id: 'digitando', label: 'Digitando' },
  { id: 'assumiu', label: 'Pausado' },
  { id: 'semnumero', label: 'Offline' },
];

const PREVIEW_LOCOMOTION_OPTIONS: ReadonlyArray<{ id: AgentLocomotion; label: string }> = [
  { id: 'idle', label: 'Parado' },
  { id: 'running', label: 'Correndo' },
  { id: 'jumping', label: 'Pulando' },
];

export const AgentMascotCustomizerModal: React.FC<AgentMascotCustomizerModalProps> = ({
  agent,
  fallbackIndex,
  initialTab = 'visual',
  onClose,
  onApply,
}) => {
  const initialPreset = useMemo(
    () => resolveAgentMascot(agent, fallbackIndex),
    [agent, fallbackIndex],
  );
  const initialSpec = useMemo(
    () => agent.mascotFaceSpec || initialPreset.faceSpec,
    [agent.mascotFaceSpec, initialPreset.faceSpec],
  );
  const initialTraits = useMemo(
    () => parseMascotFaceSpec(initialSpec, initialPreset.colorHex.replace(/^#/, '')),
    [initialSpec, initialPreset.colorHex],
  );
  const initialVoice = useMemo(
    () => resolveAgentVoiceProfile(agent, fallbackIndex),
    [agent, fallbackIndex],
  );

  const [activeTab, setActiveTab] = useState<'visual' | 'voice'>(initialTab);
  const [traits, setTraits] = useState<MascotFaceTraits>(() => initialTraits);
  const [speechTone, setSpeechTone] = useState<TtsVoiceTone>(() => initialVoice.speechTone);
  const [ttsVoice, setTtsVoice] = useState<TtsVoiceName>(() => initialVoice.ttsVoice);
  const [ttsSpeed, setTtsSpeed] = useState<number>(() => initialVoice.ttsSpeed);
  const [speechStyleNote, setSpeechStyleNote] = useState<string>(
    () => initialVoice.speechStyleNote,
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewAudioUrl, setPreviewAudioUrl] = useState<string | null>(null);

  const [shuffleCounter, setShuffleCounter] = useState(1);
  const [previewStatus, setPreviewStatus] = useState<PreviewStatus>('respondendo');
  const [previewLocomotion, setPreviewLocomotion] = useState<AgentLocomotion>('idle');
  const [showFeetPreview, setShowFeetPreview] = useState(true);
  const [activeReaction, setActiveReaction] = useState<AgentMascotReaction>('none');
  const [reactionKey, setReactionKey] = useState(0);
  const reactionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activePreset = useMemo(() => getMascotPresetByColorCode(traits.color), [traits.color]);
  const activeReactionMeta = useMemo(
    () => getMascotReactionMeta(activeReaction),
    [activeReaction],
  );
  const liveFaceSpec = useMemo(() => serializeMascotFaceTraits(traits), [traits]);
  const normalizedInitialSpec = useMemo(
    () => serializeMascotFaceTraits(initialTraits),
    [initialTraits],
  );
  const cleanStyleNote = useMemo(
    () => sanitizeSpeechStyleNote(speechStyleNote),
    [speechStyleNote],
  );
  const hasVoiceChanges =
    speechTone !== initialVoice.speechTone ||
    ttsVoice !== initialVoice.ttsVoice ||
    Math.abs(ttsSpeed - initialVoice.ttsSpeed) > 0.001 ||
    cleanStyleNote !== initialVoice.speechStyleNote;
  const hasChanges = liveFaceSpec !== normalizedInitialSpec || hasVoiceChanges;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    };
  }, []);

  const triggerReaction = (reaction: Exclude<AgentMascotReaction, 'none'>) => {
    const meta = getMascotReactionMeta(reaction);
    if (!meta) return;
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    setActiveReaction(reaction);
    setReactionKey((k) => k + 1);
    reactionTimerRef.current = setTimeout(() => {
      setActiveReaction('none');
    }, meta.durationMs);
  };

  const handleRandomize = (includeColor = false) => {
    const nextCount = shuffleCounter + 1;
    setShuffleCounter(nextCount);
    setTraits(
      randomizeMascotFaceTraits(
        `${agent.id}-${Date.now()}-${nextCount}`,
        includeColor ? undefined : traits.color,
      ),
    );
  };

  const handleResetColorDefault = () => {
    setTraits(
      parseMascotFaceSpec(activePreset.faceSpec, activePreset.colorHex.replace(/^#/, '')),
    );
  };

  const handleResetVoiceToPreset = () => {
    const presetVoice = getPresetDefaultVoiceProfile(activePreset);
    setSpeechTone(presetVoice.speechTone);
    setTtsVoice(presetVoice.ttsVoice);
    setTtsSpeed(presetVoice.ttsSpeed);
    setSpeechStyleNote('');
    setPreviewError(null);
  };

  const handlePreviewVoice = async () => {
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewAudioUrl(null);
    try {
      const sampleText = `Olá! Eu sou ${agent.name || activePreset.name}, do time ${activePreset.name}. Como posso te ajudar hoje?`;
      const result = await previewTtsVoiceApi({
        voice: ttsVoice,
        tone: speechTone,
        speed: ttsSpeed,
        text: sampleText,
      });
      setPreviewAudioUrl(result.audioUrl);
    } catch (err) {
      setPreviewError(
        err instanceof Error
          ? err.message
          : 'Não foi possível gerar a amostra de áudio. Verifique a chave de IA configurada.',
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleRevert = () => {
    setTraits(initialTraits);
    setSpeechTone(initialVoice.speechTone);
    setTtsVoice(initialVoice.ttsVoice);
    setTtsSpeed(initialVoice.ttsSpeed);
    setSpeechStyleNote(initialVoice.speechStyleNote);
    setPreviewError(null);
  };

  const handleApply = () => {
    onApply({
      mascotId: activePreset.id,
      mascotFaceSpec: liveFaceSpec,
      speechTone,
      ttsVoice,
      ttsSpeed,
      speechStyleNote: cleanStyleNote,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mascot-customizer-title"
      data-testid="agent-mascot-customizer-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-2.5 sm:p-5 app-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden app-modal-enter">
        {/* Sticky Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
          <div className="min-w-0">
            <h2
              id="mascot-customizer-title"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 truncate"
            >
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              Estúdio do Mascote · {agent.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Personalize o visual, as reações e o tom de fala e voz exclusivos deste mascote.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar estúdio do mascote"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT: Hero Live Animated Preview Stage */}
            <div className="lg:col-span-5 lg:sticky lg:top-0 flex flex-col gap-3.5">
              <div
                className="relative w-full min-h-[300px] sm:min-h-[360px] rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-gradient-to-b from-slate-50 to-white dark:from-slate-800/80 dark:to-slate-950 flex flex-col items-center justify-center px-4 py-6 overflow-hidden transition-colors"
              >
                {/* Soft color-matched ambient glow behind the mascot */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute w-64 h-64 rounded-full blur-3xl opacity-25 dark:opacity-20 transition-colors duration-300"
                  style={{ backgroundColor: activePreset.colorHex }}
                />

                {/* Top pill with mascot identity */}
                <div className="relative z-10 mb-2 text-center">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: activePreset.colorHex }}
                    />
                    {activePreset.name} · {activePreset.colorLabel}
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {activePreset.personality}
                  </p>
                </div>

                {/* Large Hero Mascot Display */}
                <div className="relative z-10 flex items-center justify-center py-4 min-h-[212px] sm:min-h-[256px]">
                  <AgentFace
                    traits={traits}
                    size={220}
                    showFeet={showFeetPreview}
                    status={activeReaction !== 'none' ? 'respondendo' : previewStatus}
                    locomotion={activeReaction === 'celebrate' ? 'idle' : previewLocomotion}
                    reaction={activeReaction}
                    reactionKey={reactionKey}
                    interactive={true}
                    className="w-[180px] h-[180px] sm:w-[228px] sm:h-[228px] drop-shadow-md"
                  />
                </div>

                <p
                  data-testid="mascot-reaction-status"
                  className={`relative z-10 mt-1 min-h-[18px] text-[11px] font-medium text-center transition-colors ${
                    activeReactionMeta
                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {activeReactionMeta
                    ? activeReactionMeta.stageMessage
                    : 'Passe o mouse para seguir o olhar · clique no mascote para interagir'}
                </p>

                {/* Live scale preview bar */}
                <div className="relative z-10 mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-700/70 w-full flex items-center justify-center gap-5">
                  <div className="flex flex-col items-center gap-1">
                    <AgentFace
                      traits={traits}
                      size={28}
                      showFeet={showFeetPreview}
                      status={activeReaction !== 'none' ? 'respondendo' : previewStatus}
                      reaction={activeReaction}
                      reactionKey={reactionKey}
                      interactive={false}
                      hideGroundShadow={true}
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Chat</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <AgentFace
                      traits={traits}
                      size={44}
                      showFeet={showFeetPreview}
                      status={activeReaction !== 'none' ? 'respondendo' : previewStatus}
                      reaction={activeReaction}
                      reactionKey={reactionKey}
                      interactive={false}
                      hideGroundShadow={true}
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Card</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <AgentFace
                      traits={traits}
                      size={62}
                      showFeet={showFeetPreview}
                      status={activeReaction !== 'none' ? 'respondendo' : previewStatus}
                      reaction={activeReaction}
                      reactionKey={reactionKey}
                      interactive={false}
                      hideGroundShadow={true}
                    />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Perfil</span>
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="grid grid-cols-2 sm:flex gap-2">
                <button
                  type="button"
                  data-testid="mascot-customizer-shuffle-btn"
                  onClick={() => handleRandomize(false)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer transition-colors"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Sortear traços
                </button>
                <button
                  type="button"
                  onClick={() => handleRandomize(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer transition-colors"
                  title="Sortear visual e cor"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Tudo
                </button>
                <button
                  type="button"
                  onClick={handleResetColorDefault}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer transition-colors"
                  title="Restaurar padrão desta cor"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Padrão
                </button>
              </div>

              {/* Animation / Reactions / Status preview toggles */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2.5">
                <div className="space-y-1.5 pb-2 border-b border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Reações animadas
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                      Clique para testar
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MASCOT_REACTION_OPTIONS.map((opt) => {
                      const isActive = activeReaction === opt.id;
                      const Icon =
                        opt.id === 'wink'
                          ? Eye
                          : opt.id === 'wave'
                            ? Hand
                            : PartyPopper;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`mascot-reaction-${opt.id}`}
                          aria-pressed={isActive}
                          title={opt.shortHint}
                          onClick={() => triggerReaction(opt.id)}
                          className={`inline-flex items-center justify-center gap-1.5 px-2 py-2 text-[11px] font-semibold rounded-lg border transition cursor-pointer ${
                            isActive
                              ? opt.id === 'celebrate'
                                ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-xs'
                                : 'bg-emerald-700 dark:bg-emerald-600 border-emerald-700 dark:border-emerald-600 text-white shadow-xs'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-500/60 dark:hover:border-emerald-500/60 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Testar estado
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showFeetPreview}
                      onChange={(e) => setShowFeetPreview(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
                    />
                    Pezinhos
                  </label>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {PREVIEW_STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreviewStatus(opt.id)}
                      className={`px-1.5 py-1.5 text-[11px] font-medium rounded-md transition cursor-pointer ${
                        previewStatus === opt.id
                          ? 'bg-slate-900 dark:bg-emerald-600 text-white shadow-2xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {PREVIEW_LOCOMOTION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreviewLocomotion(opt.id)}
                      className={`px-1.5 py-1 text-[11px] font-medium rounded-md transition cursor-pointer ${
                        previewLocomotion === opt.id
                          ? 'bg-emerald-700 dark:bg-emerald-600 text-white'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT: Visual & Voice Controls */}
            <div className="lg:col-span-7 space-y-5">
              {/* Tab switcher */}
              <div
                role="tablist"
                aria-label="Seções de personalização do mascote"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'visual'}
                  data-testid="mascot-tab-visual"
                  onClick={() => setActiveTab('visual')}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    activeTab === 'visual'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs border border-slate-200/80 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" />
                  Visual
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'voice'}
                  data-testid="mascot-tab-voice"
                  onClick={() => setActiveTab('voice')}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    activeTab === 'voice'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs border border-slate-200/80 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Tom &amp; Voz
                </button>
              </div>

              {activeTab === 'visual' ? (
                <>
              {/* Palette */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Cor do Mascote
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activePreset.colorLabel}
                  </span>
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                  {AGENT_MASCOT_PRESETS.map((preset) => {
                    const code = preset.colorHex.replace(/^#/, '').toLowerCase();
                    const selected = traits.color === code;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-label={`Cor ${preset.colorLabel}`}
                        aria-pressed={selected}
                        onClick={() => setTraits((prev) => ({ ...prev, color: code }))}
                        className={`h-9 w-9 mx-auto rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                          selected
                            ? 'ring-2 ring-offset-2 dark:ring-offset-slate-900 ring-slate-900 dark:ring-white scale-110 shadow-sm'
                            : 'hover:scale-110 opacity-90 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.colorHex }}
                        title={`${preset.name} (${preset.colorLabel})`}
                      >
                        {selected && <Check className="w-4 h-4 text-slate-950 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Shape */}
              <div>
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Formato do Corpo
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {MASCOT_SHAPE_OPTIONS.map((opt) => {
                    const selected = traits.shape === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`mascot-shape-${opt.id}`}
                        aria-pressed={selected}
                        onClick={() => setTraits((prev) => ({ ...prev, shape: opt.id }))}
                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition cursor-pointer ${
                          selected
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600 dark:ring-emerald-500 text-emerald-900 dark:text-emerald-200'
                            : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <AgentFace
                          traits={{ ...traits, shape: opt.id }}
                          size={40}
                          interactive={false}
                          hideGroundShadow={true}
                          showFeet={false}
                        />
                        <span className="text-[11px] font-medium whitespace-nowrap">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Eyes */}
              <div>
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Olhos
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {MASCOT_EYE_OPTIONS.map((opt) => {
                    const selected = traits.eyes === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`mascot-eyes-${opt.id}`}
                        aria-pressed={selected}
                        onClick={() => setTraits((prev) => ({ ...prev, eyes: opt.id }))}
                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition cursor-pointer ${
                          selected
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600 dark:ring-emerald-500 text-emerald-900 dark:text-emerald-200'
                            : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <AgentFace
                          traits={{ ...traits, eyes: opt.id }}
                          size={38}
                          interactive={false}
                          hideGroundShadow={true}
                          showFeet={false}
                        />
                        <span className="text-[11px] font-medium truncate max-w-full">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mouth */}
              <div>
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Expressão / Boca
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {MASCOT_MOUTH_OPTIONS.map((opt) => {
                    const selected = traits.mouth === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`mascot-mouth-${opt.id}`}
                        aria-pressed={selected}
                        onClick={() => setTraits((prev) => ({ ...prev, mouth: opt.id }))}
                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition cursor-pointer ${
                          selected
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600 dark:ring-emerald-500 text-emerald-900 dark:text-emerald-200'
                            : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <AgentFace
                          traits={{ ...traits, mouth: opt.id }}
                          size={38}
                          interactive={false}
                          hideGroundShadow={true}
                          showFeet={false}
                        />
                        <span className="text-[11px] font-medium whitespace-nowrap">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Accessory */}
              <div>
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Acessório
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {MASCOT_ACCESSORY_OPTIONS.map((opt) => {
                    const selected = traits.accessory === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`mascot-accessory-${opt.id}`}
                        aria-pressed={selected}
                        onClick={() => setTraits((prev) => ({ ...prev, accessory: opt.id }))}
                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition cursor-pointer ${
                          selected
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600 dark:ring-emerald-500 text-emerald-900 dark:text-emerald-200'
                            : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <AgentFace
                          traits={{ ...traits, accessory: opt.id }}
                          size={40}
                          interactive={false}
                          hideGroundShadow={true}
                          showFeet={false}
                        />
                        <span className="text-[11px] font-medium truncate max-w-full">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pattern + Blush */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
                <div className="flex-1">
                  <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                    Estampa do Corpo
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {MASCOT_PATTERN_OPTIONS.map((opt) => {
                      const selected = traits.pattern === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setTraits((prev) => ({ ...prev, pattern: opt.id }))}
                          className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition cursor-pointer ${
                            selected
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600 dark:ring-emerald-500 text-emerald-900 dark:text-emerald-200'
                              : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <AgentFace
                            traits={{ ...traits, pattern: opt.id }}
                            size={36}
                            interactive={false}
                            hideGroundShadow={true}
                            showFeet={false}
                          />
                          <span className="text-[11px] font-medium whitespace-nowrap">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="inline-flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap sm:mb-0.5">
                  <span>Bochechas rosadas</span>
                  <input
                    type="checkbox"
                    checked={traits.blush}
                    onChange={(e) => setTraits((prev) => ({ ...prev, blush: e.target.checked }))}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
                  />
                </label>
              </div>
                </>
              ) : (
                <div className="space-y-5" data-testid="mascot-voice-panel">
                  {/* Live summary header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/60 px-4 py-3">
                    <div className="min-w-0">
                      <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Perfil vocal de {agent.name || activePreset.name}
                      </span>
                      <span
                        data-testid="mascot-voice-summary"
                        className="text-sm font-bold text-slate-900 dark:text-white"
                      >
                        {ttsVoice} · {getTtsToneLabel(speechTone)} · {ttsSpeed.toFixed(2)}x
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="mascot-voice-reset-preset-btn"
                      onClick={handleResetVoiceToPreset}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Padrão deste mascote
                    </button>
                  </div>

                  {/* Speech Tone */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Tom de fala
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Aplicado no texto da IA e no áudio PTT
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {TTS_VOICE_TONE_SPECS.map((spec) => {
                        const selected = speechTone === spec.id;
                        return (
                          <button
                            key={spec.id}
                            type="button"
                            data-testid={`mascot-tone-${spec.id}`}
                            aria-pressed={selected}
                            onClick={() => setSpeechTone(spec.id)}
                            className={`last:sm:col-span-2 text-left p-3 rounded-xl border transition cursor-pointer ${
                              selected
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600 dark:ring-emerald-500'
                                : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-bold ${
                                  selected
                                    ? 'text-emerald-900 dark:text-emerald-200'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {spec.label}
                              </span>
                              {selected && (
                                <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                              {spec.shortDescription}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Voice selection */}
                  <div>
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                      Voz (Áudio PTT)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {TTS_VOICE_SPECS.map((spec) => {
                        const selected = ttsVoice === spec.id;
                        return (
                          <button
                            key={spec.id}
                            type="button"
                            data-testid={`mascot-voice-${spec.id}`}
                            aria-pressed={selected}
                            onClick={() => setTtsVoice(spec.id)}
                            className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                              selected
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600 dark:ring-emerald-500'
                                : 'bg-white dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`text-xs font-bold ${
                                  selected
                                    ? 'text-emerald-900 dark:text-emerald-200'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {spec.label}
                              </span>
                              {selected && (
                                <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                              {spec.shortDescription}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Speed slider & presets */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Velocidade da fala
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {ttsSpeed.toFixed(2)}x · {describeTtsSpeed(ttsSpeed)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={TTS_SPEED_MIN}
                      max={TTS_SPEED_MAX}
                      step={0.05}
                      value={ttsSpeed}
                      data-testid="mascot-speed-slider"
                      onChange={(e) => setTtsSpeed(Number(e.target.value))}
                      className="w-full accent-emerald-700 cursor-pointer"
                    />
                    <div className="grid grid-cols-4 gap-2 mt-2">
                      {TTS_SPEED_PRESETS.map((preset) => {
                        const selected = Math.abs(ttsSpeed - preset) < 0.01;
                        return (
                          <button
                            key={preset}
                            type="button"
                            data-testid={`mascot-speed-preset-${preset}`}
                            onClick={() => setTtsSpeed(preset)}
                            className={`py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                              selected
                                ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {preset.toFixed(2)}x
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom speech style instruction */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="mascot-style-note-input"
                        className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        Estilo de fala individual (opcional)
                      </label>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        {speechStyleNote.length}/180
                      </span>
                    </div>
                    <textarea
                      id="mascot-style-note-input"
                      data-testid="mascot-style-note-input"
                      rows={3}
                      maxLength={180}
                      value={speechStyleNote}
                      onChange={(e) => setSpeechStyleNote(e.target.value)}
                      placeholder="Ex: Use frases curtas e acolhedoras, evite gírias e finalize sempre com uma pergunta objetiva."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                    />
                  </div>

                  {/* Audio preview */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Testar áudio em tempo real
                      </span>
                      <button
                        type="button"
                        data-testid="mascot-voice-preview-btn"
                        disabled={previewLoading}
                        onClick={() => void handlePreviewVoice()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
                      >
                        {previewLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        {previewLoading ? 'Gerando amostra...' : 'Ouvir amostra desta voz'}
                      </button>
                    </div>
                    {previewError && (
                      <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                        {previewError}
                      </p>
                    )}
                    {previewAudioUrl && (
                      <audio
                        controls
                        src={previewAudioUrl}
                        className="w-full h-9"
                        data-testid="mascot-voice-preview-audio"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {hasChanges ? (
              <>
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  Alterações não salvas
                </span>
                <button
                  type="button"
                  onClick={handleRevert}
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
                >
                  <Undo2 className="w-3 h-3" />
                  Reverter
                </button>
              </>
            ) : (
              <span>Visual e voz atuais aplicados</span>
            )}
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="mascot-customizer-apply-btn"
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              Aplicar mascote
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
