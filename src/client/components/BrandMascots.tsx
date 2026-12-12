import React from 'react';
import { AgentFace, parseFaceTraits, type FaceTraits } from './tour/AgentFace';

/**
 * Official ZapSaaSPro brand mascots — matching the Green (Verdinho) and Orange (Laranjinha)
 * characters featured on the landing page showcase and interactive dashboard tour.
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
  className?: string;
}

export const GreenMascot: React.FC<SingleMascotProps> = ({
  size = 44,
  status = 'respondendo',
  interactive = true,
  className = '',
}) => (
  <AgentFace
    traits={GREEN_MASCOT_TRAITS}
    size={size}
    status={toFaceStatus(status)}
    interactive={interactive}
    className={className}
  />
);

export const OrangeMascot: React.FC<
  SingleMascotProps & { variant?: 'crown' | 'antenna' }
> = ({
  size = 44,
  status = 'respondendo',
  interactive = true,
  variant = 'crown',
  className = '',
}) => (
  <AgentFace
    traits={variant === 'antenna' ? ORANGE_ANTENNA_MASCOT_TRAITS : ORANGE_CROWN_MASCOT_TRAITS}
    size={size}
    status={toFaceStatus(status)}
    interactive={interactive}
    className={className}
  />
);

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
