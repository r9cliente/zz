import React, { useMemo, useState } from 'react';
import { Check, RotateCcw, Shuffle, Sparkles, X } from 'lucide-react';
import {
  AGENT_MASCOT_PRESETS,
  MASCOT_ACCESSORY_OPTIONS,
  MASCOT_EYE_OPTIONS,
  MASCOT_MOUTH_OPTIONS,
  MASCOT_PATTERN_OPTIONS,
  MASCOT_SHAPE_OPTIONS,
  getMascotPresetByColorCode,
  parseMascotFaceSpec,
  randomizeMascotFaceTraits,
  resolveAgentMascot,
  serializeMascotFaceTraits,
  type AgentMascotPreset,
  type MascotFaceTraits,
} from '../../shared/agentMascots';
import type { AgentTeamMember } from '../../shared/agentPlatform';
import { AgentFace } from './tour/AgentFace';

interface AgentMascotCustomizerModalProps {
  agent: AgentTeamMember;
  fallbackIndex: number;
  onClose: () => void;
  onApply: (payload: { mascotId: AgentMascotPreset['id']; mascotFaceSpec: string }) => void;
}

export const AgentMascotCustomizerModal: React.FC<AgentMascotCustomizerModalProps> = ({
  agent,
  fallbackIndex,
  onClose,
  onApply,
}) => {
  const initialPreset = useMemo(
    () => resolveAgentMascot(agent, fallbackIndex),
    [agent, fallbackIndex],
  );
  const [traits, setTraits] = useState<MascotFaceTraits>(() =>
    parseMascotFaceSpec(
      agent.mascotFaceSpec || initialPreset.faceSpec,
      initialPreset.colorHex.replace(/^#/, ''),
    ),
  );
  const [shuffleCounter, setShuffleCounter] = useState(1);

  const activePreset = useMemo(() => getMascotPresetByColorCode(traits.color), [traits.color]);
  const liveFaceSpec = useMemo(() => serializeMascotFaceTraits(traits), [traits]);

  const handleRandomize = () => {
    const nextCount = shuffleCounter + 1;
    setShuffleCounter(nextCount);
    setTraits(
      randomizeMascotFaceTraits(`${agent.id}-${Date.now()}-${nextCount}`, traits.color),
    );
  };

  const handleResetColorDefault = () => {
    setTraits(
      parseMascotFaceSpec(activePreset.faceSpec, activePreset.colorHex.replace(/^#/, '')),
    );
  };

  const handleApply = () => {
    onApply({
      mascotId: activePreset.id,
      mascotFaceSpec: liveFaceSpec,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mascot-customizer-title"
      data-testid="agent-mascot-customizer-modal"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 app-backdrop-enter"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto app-modal-enter">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="mascot-customizer-title"
              className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Estúdio do Mascote · {agent.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Personalize cor, formato, expressão e acessório exclusivo para este agente.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar estúdio do mascote"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Live Animated Preview */}
          <div className="md:col-span-5 flex flex-col items-center gap-3">
            <div
              className="w-full aspect-square max-w-[230px] rounded-2xl border flex flex-col items-center justify-center p-4 transition-colors"
              style={{
                backgroundColor: activePreset.softBgHex,
                borderColor: activePreset.borderHex,
              }}
            >
              <AgentFace
                traits={traits}
                size={132}
                showFeet={true}
                status="respondendo"
              />
              <span
                className="mt-2 text-xs font-bold"
                style={{ color: activePreset.textHex }}
              >
                {activePreset.name} · {activePreset.colorLabel}
              </span>
            </div>

            <div className="w-full max-w-[230px] flex gap-2">
              <button
                type="button"
                data-testid="mascot-customizer-shuffle-btn"
                onClick={handleRandomize}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Sortear
              </button>
              <button
                type="button"
                onClick={handleResetColorDefault}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                title="Restaurar padrão desta cor"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Padrão
              </button>
            </div>

            <div className="w-full max-w-[230px] pt-1">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2 text-center">
                Paleta da Família (10 cores)
              </p>
              <div className="flex flex-wrap justify-center gap-2">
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
                      className={`h-7 w-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                        selected
                          ? 'ring-2 ring-offset-2 dark:ring-offset-slate-900 ring-slate-900 dark:ring-white scale-110'
                          : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: preset.colorHex }}
                      title={`${preset.name} (${preset.colorLabel})`}
                    >
                      {selected && <Check className="w-3.5 h-3.5 text-slate-950 stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Trait Controls */}
          <div className="md:col-span-7 space-y-4">
            <div>
              <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Formato do Corpo
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MASCOT_SHAPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`mascot-shape-${opt.id}`}
                    onClick={() => setTraits((prev) => ({ ...prev, shape: opt.id }))}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer whitespace-nowrap ${
                      traits.shape === opt.id
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-500'
                        : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Olhos
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {MASCOT_EYE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`mascot-eyes-${opt.id}`}
                    onClick={() => setTraits((prev) => ({ ...prev, eyes: opt.id }))}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer ${
                      traits.eyes === opt.id
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-500'
                        : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Expressão / Boca
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {MASCOT_MOUTH_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`mascot-mouth-${opt.id}`}
                    onClick={() => setTraits((prev) => ({ ...prev, mouth: opt.id }))}
                    className={`px-2 py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer ${
                      traits.mouth === opt.id
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-500'
                        : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Acessório
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {MASCOT_ACCESSORY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`mascot-accessory-${opt.id}`}
                    onClick={() => setTraits((prev) => ({ ...prev, accessory: opt.id }))}
                    className={`px-2 py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer ${
                      traits.accessory === opt.id
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-500'
                        : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
              <div>
                <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Estampa
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {MASCOT_PATTERN_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTraits((prev) => ({ ...prev, pattern: opt.id }))}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition cursor-pointer whitespace-nowrap ${
                        traits.pattern === opt.id
                          ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-500'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                <span>Bochechas rosadas</span>
                <input
                  type="checkbox"
                  checked={traits.blush}
                  onChange={(e) => setTraits((prev) => ({ ...prev, blush: e.target.checked }))}
                  className="rounded border-slate-300 dark:border-slate-600 accent-emerald-700"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-testid="mascot-customizer-apply-btn"
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Aplicar mascote
          </button>
        </div>
      </div>
    </div>
  );
};
