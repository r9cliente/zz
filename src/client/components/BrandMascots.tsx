import React from 'react';
import {
  AGENT_MASCOT_PRESETS,
  getAgentMascotPreset,
  resolveAgentMascot,
  type AgentMascotId,
  type AgentMascotPreset,
  type AgentMascotRef,
} from '../../shared/agentMascots';
import { AgentFace, parseFaceTraits, type FaceTraits } from './tour/AgentFace';

/**
 * Official ZapSaaSPro brand mascots — matching the Green (Verdinho) and Orange (Laranjinha)
 * characters featured on the landing page showcase and interactive dashboard tour, plus the
 * full 10-color agent mascot family (one distinct mascot per created AI agent).
 */
export const GREEN_MASCOT_TRAITS: FaceTraits = parseFaceTraits(
  'rosto:circulo.34d399.redondos.sorriso.fone.liso.1',
);

export const ORANGE_CROWN_MASCOT_TRAITS: FaceTraits = parseFaceTraits(
  'rosto:estrela.fb923c.ciclope.aberta.coroa.liso.1',
);

export const ORANGE_ANTENNA_MASCOT_TRAITS: FaceTraits = parseFaceTraits(
  'rosto:quadrado.fb923c.grandes.aberta.antena.liso.0',
);

export type MascotStatus = 'respondendo' | 'digitando' | 'pausado' | 'semnumero';

function toFaceStatus(
  status: MascotStatus,
): 'respondendo' | 'digitando' | 'assumiu' | 'semnumero' {
  return status === 'pausado' ? 'assumiu' : status;
}

interface SingleMascotProps {
  size?: number;
  status?: MascotStatus;
  interactive?: boolean;
  showFeet?: boolean;
  hideGroundShadow?: boolean;
  locomotion?: 'idle' | 'running' | 'jumping' | 'landing';
  qrBounce?: boolean;
  speechBubble?: boolean;
  speechBubbleSide?: 'right' | 'left';
  className?: string;
}

export const GreenMascot: React.FC<SingleMascotProps> = ({
  size = 44,
  status = 'respondendo',
  interactive = true,
  showFeet = true,
  hideGroundShadow = false,
  locomotion = 'idle',
  qrBounce = false,
  speechBubble = false,
  speechBubbleSide = 'right',
  className = '',
}) => (
  <AgentFace
    traits={GREEN_MASCOT_TRAITS}
    size={size}
    status={toFaceStatus(status)}
    interactive={interactive}
    showFeet={showFeet}
    hideGroundShadow={hideGroundShadow}
    locomotion={locomotion}
    qrBounce={qrBounce}
    speechBubble={speechBubble}
    speechBubbleSide={speechBubbleSide}
    className={className}
  />
);

export const OrangeMascot: React.FC<
  SingleMascotProps & { variant?: 'crown' | 'antenna' }
> = ({
  size = 44,
  status = 'respondendo',
  interactive = true,
  showFeet = true,
  hideGroundShadow = false,
  locomotion = 'idle',
  qrBounce = false,
  speechBubble = false,
  speechBubbleSide = 'right',
  variant = 'crown',
  className = '',
}) => (
  <AgentFace
    traits={variant === 'antenna' ? ORANGE_ANTENNA_MASCOT_TRAITS : ORANGE_CROWN_MASCOT_TRAITS}
    size={size}
    status={toFaceStatus(status)}
    interactive={interactive}
    showFeet={showFeet}
    hideGroundShadow={hideGroundShadow}
    locomotion={locomotion}
    qrBounce={qrBounce}
    speechBubble={speechBubble}
    speechBubbleSide={speechBubbleSide}
    className={className}
  />
);

export interface AgentMascotProps extends SingleMascotProps {
  agent?: AgentMascotRef | null;
  mascotId?: string;
  faceSpec?: string;
  fallbackIndex?: number;
}

/**
 * Renders the unique colored mascot for any created AI agent (10 distinct color
 * personalities with expressive eyes, accessories, and animated little feet).
 */
export const AgentMascot: React.FC<AgentMascotProps> = ({
  agent,
  mascotId,
  faceSpec,
  fallbackIndex = 0,
  size = 44,
  status = 'respondendo',
  interactive = true,
  showFeet = true,
  hideGroundShadow = false,
  locomotion = 'idle',
  qrBounce = false,
  speechBubble = false,
  speechBubbleSide = 'right',
  className = '',
}) => {
  const preset: AgentMascotPreset =
    (mascotId ? getAgentMascotPreset(mascotId) : null) ??
    resolveAgentMascot(agent, fallbackIndex);
  const spec = faceSpec || agent?.mascotFaceSpec || preset.faceSpec;
  const traits = parseFaceTraits(spec);

  return (
    <span
      data-testid={`agent-mascot-${preset.id}`}
      data-mascot-color={preset.id}
      title={`${preset.name} (${preset.colorLabel})`}
      className="inline-flex items-center justify-center shrink-0 select-none"
    >
      <AgentFace
        traits={traits}
        size={size}
        status={toFaceStatus(status)}
        interactive={interactive}
        showFeet={showFeet}
        hideGroundShadow={hideGroundShadow}
        locomotion={locomotion}
        qrBounce={qrBounce}
        speechBubble={speechBubble}
        speechBubbleSide={speechBubbleSide}
        className={className}
      />
    </span>
  );
};

interface MascotTeamClusterProps {
  agents: ReadonlyArray<AgentMascotRef & { enabled?: boolean }>;
  size?: number;
  maxVisible?: number;
  className?: string;
}

/**
 * Overlapping cameo of the tenant's actual agent mascots (each in its own color).
 */
export const MascotTeamCluster: React.FC<MascotTeamClusterProps> = ({
  agents,
  size = 34,
  maxVisible = 4,
  className = '',
}) => {
  const visible = agents.slice(0, maxVisible);
  if (visible.length === 0) {
    return <MascotDuo size={size} className={className} />;
  }
  return (
    <div
      data-testid="mascot-team-cluster"
      className={`inline-flex items-center shrink-0 select-none ${className}`}
      aria-label={`Mascotes da equipe de ${agents.length} agentes`}
    >
      {visible.map((ag, idx) => (
        <span
          key={ag.id}
          style={{ zIndex: idx + 1 }}
          className={`relative drop-shadow-xs ${idx > 0 ? '-ml-2.5' : ''}`}
        >
          <AgentMascot
            agent={ag}
            fallbackIndex={idx}
            size={size}
            status={ag.enabled === false ? 'pausado' : 'respondendo'}
          />
        </span>
      ))}
    </div>
  );
};

interface AgentMascotPickerProps {
  selectedMascotId: AgentMascotId | string;
  onSelect: (preset: AgentMascotPreset) => void;
  usedMascotIds?: readonly string[];
  variant?: 'light' | 'dark';
  compact?: boolean;
  ariaPrefix?: string;
}

/**
 * Interactive 10-color mascot picker allowing users to choose or swap any
 * agent's mascot color in one click while seeing which colors are already in use.
 */
export const AgentMascotPicker: React.FC<AgentMascotPickerProps> = ({
  selectedMascotId,
  onSelect,
  usedMascotIds = [],
  variant = 'light',
  compact = false,
  ariaPrefix = 'Escolher mascote',
}) => {
  const usedSet = new Set(usedMascotIds);
  const isDark = variant === 'dark';

  return (
    <div
      role="radiogroup"
      aria-label="Cor do mascote do agente"
      className={`flex flex-wrap items-center ${compact ? 'gap-1.5' : 'gap-2'}`}
    >
      {AGENT_MASCOT_PRESETS.map((preset) => {
        const isSelected = preset.id === selectedMascotId;
        const isUsedByOther = usedSet.has(preset.id) && !isSelected;

        if (compact) {
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={`${ariaPrefix} ${preset.name} (${preset.colorLabel})`}
              title={
                isUsedByOther
                  ? `${preset.name} (${preset.colorLabel}) · já usado por outro agente`
                  : `${preset.name} (${preset.colorLabel})`
              }
              data-testid={`mascot-swatch-${preset.id}`}
              onClick={() => onSelect(preset)}
              className={`relative flex items-center justify-center rounded-full transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${
                isSelected
                  ? 'h-6 w-6 scale-110 ring-2 ring-slate-900 ring-offset-1'
                  : 'h-5 w-5 hover:scale-110 opacity-85 hover:opacity-100'
              }`}
              style={{ backgroundColor: preset.colorHex }}
            >
              {isSelected && (
                <span className="h-2 w-2 rounded-full bg-white shadow-xs" aria-hidden="true" />
              )}
              {isUsedByOther && (
                <span
                  className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-slate-400 ring-1 ring-white"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        }

        return (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-label={`${ariaPrefix} ${preset.name} (${preset.colorLabel})`}
            data-testid={`mascot-option-${preset.id}`}
            onClick={() => onSelect(preset)}
            className={`group inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 ${
              isSelected
                ? isDark
                  ? 'bg-white/15 text-white border-white/50 shadow-sm'
                  : 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : isDark
                  ? 'bg-white/5 hover:bg-white/10 text-white/80 border-white/10'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            <AgentFace
              traits={parseFaceTraits(preset.faceSpec)}
              size={24}
              status="respondendo"
              interactive={false}
              showFeet={true}
              hideGroundShadow={true}
            />
            <span className="whitespace-nowrap">{preset.name}</span>
            {isUsedByOther && (
              <span
                className={`text-[10px] font-normal ${isDark ? 'text-white/40' : 'text-slate-400'}`}
              >
                em uso
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

interface MascotDuoProps {
  size?: number;
  status?: MascotStatus;
  greenStatus?: MascotStatus;
  orangeStatus?: MascotStatus;
  orangeVariant?: 'crown' | 'antenna';
  className?: string;
}

/**
 * Paired cameo of Verdinho (Green) + Laranjinha (Orange) used across sidebars,
 * executive headers, and empty states throughout ZapSaaSPro.
 */
export const MascotDuo: React.FC<MascotDuoProps> = ({
  size = 38,
  status,
  greenStatus,
  orangeStatus,
  orangeVariant = 'crown',
  className = '',
}) => {
  const resolvedGreen = greenStatus ?? status ?? 'respondendo';
  const resolvedOrange = orangeStatus ?? status ?? 'respondendo';
  return (
    <div
      className={`inline-flex items-center shrink-0 select-none ${className}`}
      aria-label="Mascotes ZapSaaSPro Verdinho e Laranjinha"
    >
      <span className="relative z-10 -mr-2.5 drop-shadow-xs">
        <GreenMascot size={size} status={resolvedGreen} />
      </span>
      <span className="relative z-20 drop-shadow-xs">
        <OrangeMascot size={size} status={resolvedOrange} variant={orangeVariant} />
      </span>
    </div>
  );
};
