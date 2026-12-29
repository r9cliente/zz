import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Award,
  Compass,
  Filter,
  Hexagon,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react';
import { formatBRL } from '../../shared/consortium';
import {
  buildSwarmTopologyData,
  type LeadRoutingPlan,
  type RoutingStrategy,
  type SwarmHexNode,
} from '../../shared/leadRouting';

interface LeadRoutingSwarmChartProps {
  plan: LeadRoutingPlan;
  onFilterByAssignee?: (assignee: string) => void;
  onHighlightTarget?: (assignee: string | null) => void;
}

const STRATEGY_SHORT_LABEL: Record<RoutingStrategy, string> = {
  balanceado: 'MENOR CARGA',
  round_robin: 'RODÍZIO',
  afinidade: 'ESPECIALIDADE',
  regiao_especialidade: 'REGIÃO + SKILL',
  valor_prioritario: 'ALTO VALOR',
};

function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    // Pointy-top honeycomb orientation
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function getStatusPalette(status: SwarmHexNode['status']) {
  if (status === 'critical') {
    return {
      stroke: '#fb7185',
      fill: 'rgba(136, 19, 55, 0.55)',
      glow: 'rgba(244, 63, 94, 0.42)',
      text: '#fecdd3',
      badgeBg: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    };
  }
  if (status === 'warning') {
    return {
      stroke: '#fbbf24',
      fill: 'rgba(120, 53, 15, 0.52)',
      glow: 'rgba(245, 158, 11, 0.36)',
      text: '#fde68a',
      badgeBg: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    };
  }
  if (status === 'paused') {
    return {
      stroke: '#64748b',
      fill: 'rgba(30, 41, 59, 0.55)',
      glow: 'rgba(100, 116, 139, 0.16)',
      text: '#94a3b8',
      badgeBg: 'bg-slate-700/60 text-slate-300 border-slate-600/60',
    };
  }
  return {
    stroke: '#34d399',
    fill: 'rgba(6, 78, 59, 0.48)',
    glow: 'rgba(16, 185, 129, 0.38)',
    text: '#d1fae5',
    badgeBg: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  };
}

function getUrgencyHexColor(level: 'critico' | 'alta' | 'normal'): string {
  if (level === 'critico') return '#fb7185';
  if (level === 'alta') return '#fbbf24';
  return '#34d399';
}

export function LeadRoutingSwarmChart({
  plan,
  onFilterByAssignee,
  onHighlightTarget,
}: LeadRoutingSwarmChartProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const topology = useMemo(() => buildSwarmTopologyData(plan), [plan]);

  const activeFocusId = hoveredId ?? selectedId;
  const focusedNode = useMemo(
    () => topology.nodes.find((n) => n.id === (selectedId ?? hoveredId)) ?? null,
    [topology.nodes, selectedId, hoveredId],
  );

  const handleSelectNode = (node: SwarmHexNode) => {
    setSelectedId((prev) => {
      const next = prev === node.id ? null : node.id;
      onHighlightTarget?.(next ? node.name : null);
      return next;
    });
  };

  const hubColor =
    plan.metrics.balanceScoreAfter >= 80
      ? '#34d399'
      : plan.metrics.balanceScoreAfter >= 55
        ? '#fbbf24'
        : '#fb7185';

  const activeLinksCount = topology.links.filter((l) => l.active).length;

  return (
    <div
      data-testid="routing-swarm-honeycomb"
      className="relative rounded-xl border border-emerald-500/25 bg-[#060a12] overflow-hidden shadow-lg shadow-slate-950/30"
    >
      {/* Top Telemetry Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-sm">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 shrink-0">
            <Hexagon className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-emerald-200 font-mono">
                /swarm · Colméia de Despacho
              </span>
              {activeLinksCount > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                  <span
                    className={`w-1.5 h-1.5 rounded-full bg-emerald-400 ${
                      reducedMotion ? '' : 'animate-pulse'
                    }`}
                  />
                  {activeLinksCount} fluxo{activeLinksCount === 1 ? '' : 's'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-mono text-slate-400">
          {plan.metrics.regionMatchedCount > 0 && (
            <span className="inline-flex items-center gap-1 text-cyan-300">
              <MapPin className="w-3 h-3" />
              {plan.metrics.regionMatchedCount} região
            </span>
          )}
          {plan.metrics.skillMatchedCount > 0 && (
            <span className="inline-flex items-center gap-1 text-violet-300">
              <Compass className="w-3 h-3" />
              {plan.metrics.skillMatchedCount} skill
            </span>
          )}
          <span className="text-slate-300">
            {topology.nodes.length} nó{topology.nodes.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Main Honeycomb SVG Canvas */}
      <div className="relative w-full aspect-[16/10] sm:aspect-[760/440] min-h-[300px] bg-[radial-gradient(circle_at_50%_48%,rgba(16,185,129,0.14),rgba(6,10,18,0.96)_62%)]">
        {topology.nodes.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-slate-400">
            <Hexagon className="w-8 h-8 text-slate-600" />
            <p className="text-xs font-medium text-slate-300">
              Nenhum nó na colméia ainda.
            </p>
            <p className="text-[11px]">
              Adicione atendentes na fila para visualizar o mapa hexagonal /swarm.
            </p>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${topology.viewBoxWidth} ${topology.viewBoxHeight}`}
            className="w-full h-full block select-none"
            role="img"
            aria-label="Gráfico em colméia do roteamento /swarm entre atendentes"
          >
            <defs>
              {/* Repeating background honeycomb lattice */}
              <pattern
                id="swarm-honeycomb-grid"
                width="56"
                height="48.5"
                patternUnits="userSpaceOnUse"
              >
                <polygon
                  points="28,0 56,12.1 56,36.4 28,48.5 0,36.4 0,12.1"
                  fill="none"
                  stroke="rgba(52, 211, 153, 0.065)"
                  strokeWidth="0.9"
                />
              </pattern>

              <filter id="swarm-glow-emerald" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              <linearGradient id="swarm-beam-region" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#34d399" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.95" />
              </linearGradient>

              <linearGradient id="swarm-beam-skill" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#34d399" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.95" />
              </linearGradient>
            </defs>

            {/* Ambient Honeycomb Lattice */}
            <rect
              x="0"
              y="0"
              width={topology.viewBoxWidth}
              height={topology.viewBoxHeight}
              fill="url(#swarm-honeycomb-grid)"
            />

            {/* Subtle Orbital Guide Rings */}
            <circle
              cx={topology.hubX}
              cy={topology.hubY}
              r="142"
              fill="none"
              stroke="rgba(148, 163, 184, 0.09)"
              strokeDasharray="4 6"
              strokeWidth="1"
            />
            {topology.nodes.length > 6 && (
              <circle
                cx={topology.hubX}
                cy={topology.hubY}
                r="204"
                fill="none"
                stroke="rgba(148, 163, 184, 0.07)"
                strokeDasharray="3 8"
                strokeWidth="1"
              />
            )}

            {/* Pulsing Radar Wave around Hub */}
            {!reducedMotion && activeLinksCount > 0 && (
              <polygon
                points={hexPoints(topology.hubX, topology.hubY, topology.hubRadius + 4)}
                fill="none"
                stroke={hubColor}
                strokeOpacity="0.35"
                strokeWidth="1.5"
                className="routing-swarm-hub-wave"
                style={{ transformOrigin: `${topology.hubX}px ${topology.hubY}px` }}
              />
            )}

            {/* Links from Hub to Attendant Hex Nodes */}
            <g>
              {topology.links.map((link) => {
                const pathId = `swarm-path-${link.id}`;
                const d = `M ${link.x1} ${link.y1} Q ${link.cx} ${link.cy} ${link.x2} ${link.y2}`;
                const dimmed = activeFocusId !== null && activeFocusId !== link.targetId;
                const strokeColor = !link.active
                  ? 'rgba(100, 116, 139, 0.28)'
                  : link.hasRegionMatch && link.hasSkillMatch
                    ? 'url(#swarm-beam-region)'
                    : link.hasRegionMatch
                      ? '#22d3ee'
                      : link.hasSkillMatch
                        ? 'url(#swarm-beam-skill)'
                        : '#34d399';
                const strokeWidth = link.active ? Math.min(4.2, 1.5 + link.flowCount * 0.55) : 1.1;

                return (
                  <g
                    key={link.id}
                    style={{
                      opacity: dimmed ? 0.16 : 1,
                      transition: 'opacity 220ms ease',
                    }}
                  >
                    <path
                      id={pathId}
                      d={d}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={strokeWidth}
                      strokeDasharray={link.active ? undefined : '4 5'}
                      strokeLinecap="round"
                      filter={link.active ? 'url(#swarm-glow-emerald)' : undefined}
                    />
                    {!reducedMotion && link.active && (
                      <>
                        <circle
                          r={link.flowCount >= 3 ? 3.8 : 3}
                          fill={link.hasRegionMatch ? '#67e8f9' : '#6ee7b7'}
                        >
                          <animateMotion
                            dur={`${Math.max(1.5, 2.8 - link.flowCount * 0.2)}s`}
                            repeatCount="indefinite"
                            path={d}
                          />
                        </circle>
                        {link.flowCount >= 2 && (
                          <circle r="2.2" fill="#e2e8f0" opacity="0.85">
                            <animateMotion
                              dur={`${Math.max(1.5, 2.8 - link.flowCount * 0.2)}s`}
                              begin="0.9s"
                              repeatCount="indefinite"
                              path={d}
                            />
                          </circle>
                        )}
                      </>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Outer Lead Swarm Mini-Hex Clusters */}
            <g>
              {topology.nodes.map((node) => {
                const dimmed = activeFocusId !== null && activeFocusId !== node.id;
                return (
                  <g
                    key={`cluster-${node.id}`}
                    style={{
                      opacity: dimmed ? 0.14 : 1,
                      transition: 'opacity 220ms ease',
                    }}
                  >
                    {node.clusterLeads.map((lead, idx) => {
                      const dotColor = getUrgencyHexColor(lead.urgencyLevel);
                      return (
                        <g key={lead.leadId}>
                          <line
                            x1={node.x}
                            y1={node.y}
                            x2={lead.x}
                            y2={lead.y}
                            stroke={dotColor}
                            strokeOpacity="0.35"
                            strokeWidth="1"
                          />
                          <motion.polygon
                            initial={reducedMotion ? false : { scale: 0, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{
                              type: 'spring',
                              stiffness: 340,
                              damping: 24,
                              delay: reducedMotion ? 0 : idx * 0.04,
                            }}
                            points={hexPoints(lead.x, lead.y, 7.5)}
                            fill="rgba(15, 23, 42, 0.9)"
                            stroke={dotColor}
                            strokeWidth="1.5"
                            style={{ transformOrigin: `${lead.x}px ${lead.y}px` }}
                          >
                            <title>
                              {lead.leadName} ({lead.urgencyLevel})
                              {lead.regionMatched ? ' · Região compatível' : ''}
                              {lead.skillMatched ? ' · Skill compatível' : ''}
                            </title>
                          </motion.polygon>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </g>

            {/* Central Dispatch Hub Hexagon */}
            <g>
              <polygon
                points={hexPoints(topology.hubX, topology.hubY, topology.hubRadius + 7)}
                fill="rgba(16, 185, 129, 0.07)"
                stroke={hubColor}
                strokeOpacity="0.35"
                strokeWidth="1"
              />
              <polygon
                points={hexPoints(topology.hubX, topology.hubY, topology.hubRadius)}
                fill="#0b1322"
                stroke={hubColor}
                strokeWidth="2.4"
                filter="url(#swarm-glow-emerald)"
              />
              <polygon
                points={hexPoints(topology.hubX, topology.hubY, topology.hubRadius - 8)}
                fill="none"
                stroke="rgba(226, 232, 240, 0.14)"
                strokeWidth="0.9"
              />
              <text
                x={topology.hubX}
                y={topology.hubY - 16}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="8.5"
                fontFamily="monospace"
                letterSpacing="1.2"
              >
                ROTEADOR
              </text>
              <text
                x={topology.hubX}
                y={topology.hubY + 7}
                textAnchor="middle"
                fill={hubColor}
                fontSize="24"
                fontWeight="700"
                fontFamily="monospace"
              >
                {plan.metrics.balanceScoreAfter}
              </text>
              <text
                x={topology.hubX}
                y={topology.hubY + 21}
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize="7.5"
                fontFamily="monospace"
                letterSpacing="0.6"
              >
                {STRATEGY_SHORT_LABEL[plan.strategy]}
              </text>
            </g>

            {/* Attendant Honeycomb Nodes */}
            <g>
              {topology.nodes.map((node, idx) => {
                const palette = getStatusPalette(node.status);
                const isSelected = selectedId === node.id;
                const dimmed = activeFocusId !== null && activeFocusId !== node.id;
                const r = topology.nodeRadius;
                const shortName =
                  node.name.length > 13 ? `${node.name.slice(0, 12)}…` : node.name;

                return (
                  <motion.g
                    key={node.id}
                    initial={reducedMotion ? false : { scale: 0.72, opacity: 0 }}
                    animate={{ scale: isSelected ? 1.08 : 1, opacity: dimmed ? 0.3 : 1 }}
                    transition={{
                      type: 'spring',
                      stiffness: 320,
                      damping: 24,
                      delay: reducedMotion ? 0 : idx * 0.045,
                    }}
                    style={{
                      transformOrigin: `${node.x}px ${node.y}px`,
                      cursor: 'pointer',
                    }}
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => handleSelectNode(node)}
                  >
                    {/* Selection Outer Ring */}
                    {isSelected && (
                      <polygon
                        points={hexPoints(node.x, node.y, r + 6)}
                        fill="none"
                        stroke="#f8fafc"
                        strokeOpacity="0.65"
                        strokeWidth="1.4"
                      />
                    )}

                    {/* Main Hex Cell */}
                    <polygon
                      points={hexPoints(node.x, node.y, r)}
                      fill={palette.fill}
                      stroke={palette.stroke}
                      strokeWidth={isSelected ? 2.6 : 1.9}
                      strokeDasharray={node.available ? undefined : '4 3'}
                      filter={node.addedCount > 0 ? 'url(#swarm-glow-emerald)' : undefined}
                    />

                    {/* Subtle inner bevel highlight */}
                    <polygon
                      points={hexPoints(node.x, node.y, r - 6)}
                      fill="none"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="0.8"
                    />

                    {/* Senior marker dot */}
                    {node.senior && (
                      <circle
                        cx={node.x}
                        cy={node.y - r + 10}
                        r="3.2"
                        fill="#fbbf24"
                        stroke="#0f172a"
                        strokeWidth="1"
                      />
                    )}

                    {/* Initials & Load Ratio */}
                    <text
                      x={node.x}
                      y={node.y - 2}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize={r >= 38 ? '14' : '11.5'}
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      {node.initials}
                    </text>
                    <text
                      x={node.x}
                      y={node.y + 12}
                      textAnchor="middle"
                      fill={palette.text}
                      fontSize={r >= 38 ? '9.5' : '8.5'}
                      fontFamily="monospace"
                    >
                      {node.afterCount}/{node.maxCapacity}
                    </text>

                    {/* Micro Region/Skill indicator dots */}
                    {node.regions.length > 0 && (
                      <circle
                        cx={node.x - 10}
                        cy={node.y + r - 13}
                        r="2.8"
                        fill="#22d3ee"
                      />
                    )}
                    {node.skills.length > 0 && (
                      <circle
                        cx={node.x + 10}
                        cy={node.y + r - 13}
                        r="2.8"
                        fill="#a78bfa"
                      />
                    )}

                    {/* Incoming +N pill badge */}
                    {node.addedCount > 0 && (
                      <g>
                        <rect
                          x={node.x + r * 0.42}
                          y={node.y - r * 0.92}
                          width="24"
                          height="15"
                          rx="7.5"
                          fill="#10b981"
                          stroke="#064e3b"
                          strokeWidth="1"
                        />
                        <text
                          x={node.x + r * 0.42 + 12}
                          y={node.y - r * 0.92 + 10.5}
                          textAnchor="middle"
                          fill="#022c22"
                          fontSize="9"
                          fontWeight="700"
                          fontFamily="monospace"
                        >
                          +{node.addedCount}
                        </text>
                      </g>
                    )}

                    {/* Name caption below hex */}
                    <text
                      x={node.x}
                      y={node.y + r + 14}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="10"
                      fontWeight="600"
                    >
                      {shortName}
                    </text>
                  </motion.g>
                );
              })}
            </g>
          </svg>
        )}

        {/* Interactive Node Inspector HUD */}
        <AnimatePresence>
          {focusedNode && (
            <motion.div
              key={focusedNode.id}
              initial={reducedMotion ? false : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="absolute top-3 right-3 z-20 w-56 max-w-[calc(100%-1.5rem)] rounded-lg border border-slate-700/90 bg-slate-950/92 backdrop-blur-md p-3 text-xs text-slate-200 shadow-xl"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-white truncate">{focusedNode.name}</span>
                    {focusedNode.senior && (
                      <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-[10px] font-mono text-slate-400">
                    {focusedNode.available ? 'ONLINE NA FILA' : 'PAUSADO'} · {focusedNode.loadPercent}% ocupação
                  </p>
                </div>
                {selectedId && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      onHighlightTarget?.(null);
                    }}
                    aria-label="Fechar detalhes do nó"
                    className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                <div className="rounded bg-slate-900/90 border border-slate-800 px-2 py-1">
                  <span className="text-slate-400 block">Carga</span>
                  <span className="text-white font-semibold">
                    {focusedNode.beforeCount} → {focusedNode.afterCount}/{focusedNode.maxCapacity}
                  </span>
                </div>
                <div className="rounded bg-slate-900/90 border border-slate-800 px-2 py-1">
                  <span className="text-slate-400 block">Recebidos</span>
                  <span className="text-emerald-300 font-semibold">
                    +{focusedNode.addedCount}
                    {focusedNode.removedCount > 0 ? ` / -${focusedNode.removedCount}` : ''}
                  </span>
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>Pipeline</span>
                <span className="text-slate-100 font-semibold">
                  {formatBRL(focusedNode.pipelineBRLAfter)}
                </span>
              </div>

              {(focusedNode.regions.length > 0 || focusedNode.skills.length > 0) && (
                <div className="mt-2 pt-2 border-t border-slate-800 space-y-1 text-[10px]">
                  {focusedNode.regions.length > 0 && (
                    <div className="flex items-start gap-1.5 text-cyan-200">
                      <MapPin className="w-3 h-3 mt-0.5 shrink-0 text-cyan-400" />
                      <span className="truncate">{focusedNode.regions.join(', ')}</span>
                    </div>
                  )}
                  {focusedNode.skills.length > 0 && (
                    <div className="flex items-start gap-1.5 text-violet-200">
                      <Sparkles className="w-3 h-3 mt-0.5 shrink-0 text-violet-400" />
                      <span className="truncate">{focusedNode.skills.join(', ')}</span>
                    </div>
                  )}
                </div>
              )}

              {onFilterByAssignee && (
                <button
                  type="button"
                  onClick={() => onFilterByAssignee(focusedNode.name)}
                  className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  <Filter className="w-3 h-3" />
                  Filtrar leads no CRM
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-2 border-t border-slate-800/80 bg-slate-950/90 text-[10px] font-mono text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-sm bg-emerald-400" /> Normal &lt;75%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-sm bg-amber-400" /> Atenção 75–94%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-sm bg-rose-400" /> Crítico ≥95%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-sm bg-cyan-400" /> Região
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-sm bg-violet-400" /> Skill
          </span>
        </div>
        <span className="text-slate-500">Clique em um hexágono para inspecionar</span>
      </div>
    </div>
  );
}
