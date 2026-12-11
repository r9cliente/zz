import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  Sparkles,
  Bot,
  Users,
  Repeat,
  Puzzle,
  Terminal,
  Webhook,
  MessageSquare,
  Columns3,
  Map,
  LifeBuoy,
  Megaphone,
  ChevronLeft,
  Zap,
} from 'lucide-react';
import { parseFaceTraits, FaceTraits } from './AgentFace';

export const BRAND_COLORS = {
  brand50: '#ecfdf5',
  brand100: '#d0fae5',
  brand200: '#a4f4cf',
  brand300: '#5ee9b5',
  brand400: '#00d492',
  brand500: '#00bc7d',
  brand600: '#009966',
  brand700: '#007a55',
  brand800: '#006045',
  brand900: '#004f3b',
  brand950: '#002c22',
  violet: '#8b5cf6',
  rose: '#f43f5e',
  amber: '#f59e0b',
};

export const STAGE_DIMS = {
  desktop: { width: 1240, height: 780 },
  mobile: { width: 390, height: 760 },
};

export const DEMO_META = {
  ownerFirst: 'Dono',
  ownerFull: 'Dono Teste',
  ownerInitials: 'DT',
  storeName: 'Loja Exemplo',
  agentName: 'Bia da Loja Exemplo',
  agentFaceSpec: 'rosto:estrela.fb923c.ciclope.aberta.coroa.liso.1',
  domain: 'app.zapsaaspro.com.br',
};

export const BIA_FACE: FaceTraits = parseFaceTraits(DEMO_META.agentFaceSpec);

export const ROUTES = {
  dashboard: `${DEMO_META.domain}/dashboard`,
  'follow-up': `${DEMO_META.domain}/follow-up`,
  agents: `${DEMO_META.domain}/agents`,
};

export const SPRING = {
  soft: { type: 'spring' as const, stiffness: 190, damping: 26, mass: 0.9 },
  firm: { type: 'spring' as const, stiffness: 260, damping: 28, mass: 0.8 },
  snappy: { type: 'spring' as const, stiffness: 360, damping: 28, mass: 0.7 },
  camera: { duration: 0.9, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
  cursor: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
};

export function fadeUp(isStatic?: boolean, delay = 0, y = 8) {
  if (isStatic) return {};
  return {
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    transition: { ...SPRING.soft, delay },
  };
}

export function navTarget(id: string) {
  return `shell-nav-${id}`;
}

export interface TourBeat {
  id: string;
  at: number;
}

export interface TourCursorStep {
  at: number;
  target: string;
  click?: boolean;
  travel?: number;
}

export interface TourCameraStep {
  at: number;
  until: number;
  target: string;
  zoom: number;
}

export interface TourTimelineSpec {
  id: 'dashboard' | 'follow-up' | 'editor';
  duration: number;
  route: 'dashboard' | 'follow-up' | 'agents';
  navItem: string;
  beats: TourBeat[];
  cursor: TourCursorStep[];
  camera: TourCameraStep[];
}

export function measureTargetCenter(
  rootEl: HTMLElement | null,
  target: string,
  stageSize: { width: number; height: number }
): { x: number; y: number } | null {
  if (!rootEl) return null;
  const el = rootEl.querySelector<HTMLElement>(`[data-tour-target="${target}"]`);
  if (!el) return null;
  const rootRect = rootEl.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  if (rootRect.width === 0 || rootRect.height === 0) return null;
  const sx = stageSize.width / rootRect.width;
  const sy = stageSize.height / rootRect.height;
  return {
    x: (elRect.left - rootRect.left + elRect.width / 2) * sx,
    y: (elRect.top - rootRect.top + elRect.height / 2) * sy,
  };
}

export interface TourCursorProps {
  rootRef: React.RefObject<HTMLDivElement | null>;
  steps: TourCursorStep[];
  activeIndex: number;
  clickKey: number;
  stageSize: { width: number; height: number };
}

export const TourCursor: React.FC<TourCursorProps> = ({
  rootRef,
  steps,
  activeIndex,
  clickKey,
  stageSize,
}) => {
  const [coords, setCoords] = useState<{ x: number; y: number; travel: number } | null>(null);
  const currentStep = activeIndex >= 0 ? steps[activeIndex] : undefined;

  useEffect(() => {
    if (!currentStep) return;
    let raf1 = 0;
    let raf2 = 0;
    const update = () => {
      const pt = measureTargetCenter(rootRef.current, currentStep.target, stageSize);
      if (pt) {
        setCoords({ x: pt.x, y: pt.y, travel: currentStep.travel ?? 0.55 });
      }
    };
    raf1 = requestAnimationFrame(() => {
      update();
      raf2 = requestAnimationFrame(update);
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [currentStep, rootRef, stageSize]);

  if (!coords) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-[80]"
      initial={false}
      animate={{ x: coords.x, y: coords.y }}
      transition={{ duration: coords.travel, ease: SPRING.cursor.ease }}
    >
      <AnimatePresence>
        {clickKey > 0 && (
          <motion.span
            key={clickKey}
            className="absolute -left-5 -top-5 h-10 w-10 rounded-full border-2 border-app-brand-500"
            initial={{ scale: 0.25, opacity: 0.75 }}
            animate={{ scale: 1.55, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>
      <motion.svg
        key={`ptr-${clickKey}`}
        width={22}
        height={26}
        viewBox="0 0 22 26"
        className="-translate-x-[3px] -translate-y-[2px] drop-shadow-[0_4px_8px_rgb(15_23_42/0.28)]"
        initial={clickKey > 0 ? { scale: 0.84 } : false}
        animate={{ scale: 1 }}
        transition={SPRING.snappy}
      >
        <path
          d="M3 2.4 L3 20.4 L7.7 16.1 L10.9 23.2 L14.1 21.7 L10.9 14.8 L17.4 14.8 Z"
          fill="#0f172a"
          stroke="#ffffff"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      </motion.svg>
    </motion.div>
  );
};

interface NavSection {
  title?: string;
  items: {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeTone?: 'solid' | 'soft';
  }[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: 'NOVO', badgeTone: 'solid' },
    ],
  },
  {
    title: 'Agentes',
    items: [
      { id: 'twin', label: 'Twin', icon: Sparkles },
      { id: 'agents', label: 'Agentes', icon: Bot },
      { id: 'team', label: 'Equipe', icon: Users, badge: 'Novo', badgeTone: 'soft' },
      { id: 'follow-up', label: 'Follow-up', icon: Repeat, badge: 'Novo', badgeTone: 'soft' },
    ],
  },
  {
    title: 'Conectar',
    items: [
      { id: 'integrations', label: 'Integrações', icon: Puzzle },
      { id: 'mcp', label: 'Claude e MCP', icon: Terminal, badge: 'Novo', badgeTone: 'soft' },
      { id: 'webhooks', label: 'Webhooks', icon: Webhook },
    ],
  },
  {
    title: 'Operação',
    items: [
      { id: 'chat', label: 'Chat', icon: MessageSquare },
      { id: 'kanban', label: 'Kanban', icon: Columns3 },
    ],
  },
  {
    title: 'Comunidade',
    items: [{ id: 'roadmap', label: 'Roadmap', icon: Map }],
  },
];

const NavBadge: React.FC<{ label: string; tone?: 'solid' | 'soft' }> = ({ label, tone }) =>
  tone === 'solid' ? (
    <span className="ml-auto rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
      {label}
    </span>
  ) : (
    <span className="ml-auto rounded-full bg-app-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-app-brand-700 ring-1 ring-inset ring-app-brand-600/20">
      {label}
    </span>
  );

const ConnectionSummary: React.FC = () => (
  <div className="border-b border-slate-100 p-2.5">
    <div className="px-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
      Número selecionado
    </div>
    <div className="flex w-full items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 text-left">
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold leading-tight text-slate-800">
          {DEMO_META.storeName}
        </div>
        <div className="truncate text-[11px] leading-tight text-slate-500">Conectado</div>
      </div>
    </div>
  </div>
);

const NavList: React.FC<{ activeItem: string; layoutGroup: string }> = ({
  activeItem,
  layoutGroup,
}) => (
  <nav className="flex-1 overflow-hidden px-2.5 py-2">
    {NAV_SECTIONS.map((sec, idx) => (
      <div key={sec.title ?? `root-${idx}`} className={idx > 0 ? 'mt-3' : ''}>
        {sec.title && (
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {sec.title}
          </div>
        )}
        <ul className="space-y-0.5">
          {sec.items.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeItem;
            return (
              <li key={item.id}>
                <div
                  data-tour-target={navTarget(item.id)}
                  className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors ${
                    isActive ? 'font-semibold text-slate-900' : 'font-medium text-slate-600'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId={`${layoutGroup}-nav-active`}
                      transition={SPRING.firm}
                      className="absolute inset-0 rounded-lg bg-slate-100"
                    >
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-app-brand-500" />
                    </motion.span>
                  )}
                  <Icon
                    className={`relative z-10 h-4 w-4 shrink-0 ${
                      isActive ? 'text-app-brand-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="relative z-10 truncate">{item.label}</span>
                  {item.badge && (
                    <span className="relative z-10 ml-auto">
                      <NavBadge label={item.badge} tone={item.badgeTone} />
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    ))}
  </nav>
);

export interface AppShellProps {
  activeItem: string;
  overlay?: React.ReactNode;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ activeItem, overlay, children }) => {
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-slate-50 font-app-sans text-slate-900 antialiased select-none">
      <header className="relative z-30 flex h-[60px] shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/95 pr-6">
        <div className="flex items-center">
          <div className="flex h-[60px] w-[232px] shrink-0 items-center gap-2.5 border-r border-slate-200/80 px-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#00bc7d] to-emerald-600 text-white shadow-sm">
              <Zap className="h-5 w-5 fill-current" />
            </span>
            <div className="flex flex-col leading-none">
              <span className="text-[15px] font-extrabold tracking-tight text-slate-900">
                ZapSaaS<span className="text-[#00bc7d]">Pro</span>
              </span>
              <span className="mt-0.5 text-[10px] font-semibold tracking-wide text-slate-400">
                WhatsApp IA
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className=" inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-medium text-emerald-700">
            <LifeBuoy className="h-3.5 w-3.5" />
            <span>Suporte</span>
          </span>
          <span className="relative inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-app-brand-600 via-app-brand-500 to-teal-500 py-1.5 pl-2.5 pr-3.5 text-xs font-semibold text-white shadow-md shadow-app-brand-500/20 ring-1 ring-app-brand-400/50">
            <span className="relative flex h-5 w-5 items-center justify-center rounded-full bg-white/20">
              <Megaphone className="h-3 w-3 text-white" />
            </span>
            <span className="tracking-tight">Novidades</span>
          </span>
          <span className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm text-slate-700">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-app-brand-50 text-xs font-semibold text-app-brand-700 ring-1 ring-inset ring-app-brand-600/20">
              {DEMO_META.ownerInitials}
            </span>
            <span className="max-w-[140px] truncate text-xs font-medium text-slate-700">
              {DEMO_META.ownerFull}
            </span>
          </span>
        </div>
      </header>
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <aside className="relative flex h-full w-[232px] shrink-0 flex-col border-r border-slate-200/80 bg-white">
          <span
            aria-hidden="true"
            className="absolute -right-3 top-3.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </span>
          <ConnectionSummary />
          <NavList activeItem={activeItem} layoutGroup="desktop" />
        </aside>
        <main className="relative min-h-0 min-w-0 flex-1 overflow-hidden">{children}</main>
      </div>
      {overlay}
    </div>
  );
};

export interface TourStageProps {
  rootRef: React.RefObject<HTMLDivElement | null>;
  cameraStep?: TourCameraStep;
  cursor?: React.ReactNode;
  children: React.ReactNode;
}

export const TourStage: React.FC<TourStageProps> = ({
  rootRef,
  cameraStep,
  cursor,
  children,
}) => {
  const stageSize = STAGE_DIMS.desktop;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [camTransform, setCamTransform] = useState({ zoom: 1, x: 0, y: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateScale = () => {
      if (!el) return;
      const w = el.clientWidth;
      if (w > 0) setScale(w / stageSize.width);
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [stageSize.width]);

  useEffect(() => {
    if (!cameraStep) {
      setCamTransform({ zoom: 1, x: 0, y: 0 });
      return;
    }
    const raf = requestAnimationFrame(() => {
      const pt = measureTargetCenter(rootRef.current, cameraStep.target, stageSize);
      if (!pt) {
        setCamTransform({ zoom: 1, x: 0, y: 0 });
        return;
      }
      const zoom = cameraStep.zoom;
      const maxX = ((stageSize.width * (zoom - 1)) / 2) * 0.85;
      const maxY = ((stageSize.height * (zoom - 1)) / 2) * 0.85;
      const rawX = (stageSize.width / 2 - pt.x) * (zoom - 1);
      const rawY = (stageSize.height / 2 - pt.y) * (zoom - 1);
      setCamTransform({
        zoom,
        x: Math.max(-maxX, Math.min(maxX, rawX)),
        y: Math.max(-maxY, Math.min(maxY, rawY)),
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [cameraStep, rootRef, stageSize]);

  return (
    <div
      ref={containerRef}
      data-tour-root=""
      data-tour-layout="desktop"
      className="relative w-full overflow-hidden bg-slate-50"
      style={{ aspectRatio: `${stageSize.width} / ${stageSize.height}` }}
    >
      <div
        className=" absolute left-0 top-0 origin-top-left overflow-hidden"
        style={{
          width: stageSize.width,
          height: stageSize.height,
          transform: `scale(${scale})`,
        }}
      >
        <div
          ref={rootRef}
          className="relative h-full w-full overflow-hidden"
          style={{ width: stageSize.width, height: stageSize.height }}
        >
          <motion.div
            className="relative h-full w-full origin-center"
            initial={false}
            animate={{
              scale: camTransform.zoom,
              x: camTransform.x,
              y: camTransform.y,
            }}
            transition={SPRING.camera}
          >
            {children}
          </motion.div>
          {cursor}
        </div>
      </div>
    </div>
  );
};
