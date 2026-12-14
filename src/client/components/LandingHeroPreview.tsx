import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LayoutDashboard, Repeat, Bot } from 'lucide-react';
import { AgentFace, parseFaceTraits } from './tour/AgentFace';
import {
  ROUTES,
  STAGE_DIMS,
  AppShell,
  TourCursor,
  TourStage,
  TourTimelineSpec,
} from './tour/tourShared';
import {
  DASHBOARD_BEATS,
  DASHBOARD_TIMELINE,
  DashboardScene,
} from './tour/DashboardScene';
import {
  FOLLOWUP_BEATS,
  FOLLOWUP_TIMELINE,
  FollowUpScene,
} from './tour/FollowUpScene';
import {
  EDITOR_BEATS,
  EDITOR_TIMELINE,
  EditorScene,
  EditorOverlay,
} from './tour/EditorScene';

type SceneId = 'dashboard' | 'follow-up' | 'editor';

const SCENE_TABS: {
  id: SceneId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'follow-up', label: 'Follow-up', icon: Repeat },
  { id: 'editor', label: 'Editar agente', icon: Bot },
];

const SCENE_ORDER: SceneId[] = ['dashboard', 'follow-up', 'editor'];

const TIMELINES: Record<SceneId, TourTimelineSpec> = {
  dashboard: DASHBOARD_TIMELINE,
  'follow-up': FOLLOWUP_TIMELINE,
  editor: EDITOR_TIMELINE,
};

const PEEK_MASCOT_TOP_RIGHT = parseFaceTraits(
  'rosto:circulo.34d399.redondos.sorriso.fone.liso.1'
);
const PEEK_MASCOT_BOTTOM_LEFT = parseFaceTraits(
  'rosto:quadrado.fb923c.grandes.aberta.antena.liso.0'
);

function getShellOverrides(
  sceneId: SceneId,
  reached: (beat: string) => boolean
): { activeItem?: string; route?: string } {
  if (sceneId === 'dashboard') {
    return reached(DASHBOARD_BEATS.leave)
      ? { activeItem: 'follow-up', route: ROUTES['follow-up'] }
      : {};
  }
  if (sceneId === 'follow-up') {
    return {
      ...(!reached(FOLLOWUP_BEATS.enter)
        ? { activeItem: 'dashboard', route: ROUTES.dashboard }
        : {}),
      ...(reached(FOLLOWUP_BEATS.leave)
        ? { activeItem: 'agents', route: ROUTES.agents }
        : {}),
    };
  }
  return {
    ...(!reached(EDITOR_BEATS.enter)
      ? { activeItem: 'follow-up', route: ROUTES['follow-up'] }
      : {}),
    ...(reached(EDITOR_BEATS.leave)
      ? { activeItem: 'dashboard', route: ROUTES.dashboard }
      : {}),
  };
}

export const LandingHeroPreview: React.FC = () => {
  const [sceneId, setSceneId] = useState<SceneId>('dashboard');
  const [elapsed, setElapsed] = useState(0);
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);

  const playerRef = useRef<HTMLDivElement | null>(null);
  const stageRootRef = useRef<HTMLDivElement | null>(null);

  const timeline = TIMELINES[sceneId];

  useEffect(() => {
    const el = playerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInView(entry.isIntersecting);
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setPageVisible(document.visibilityState === 'visible');
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const isPlaying = inView && pageVisible;

  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastNow = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      setElapsed((prev) => {
        const next = prev + dt;
        if (next >= timeline.duration) {
          const idx = SCENE_ORDER.indexOf(sceneId);
          setSceneId(SCENE_ORDER[(idx + 1) % SCENE_ORDER.length]);
          return 0;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, sceneId, timeline.duration]);

  const handleSelectScene = useCallback((id: SceneId) => {
    const spec = TIMELINES[id];
    const enterBeat = spec.beats.find((b) => b.id === 'enter');
    setSceneId(id);
    setElapsed(enterBeat ? enterBeat.at + 0.01 : 0);
  }, []);

  const reachedBeats = useMemo(() => {
    const set = new Set<string>();
    for (const beat of timeline.beats) {
      if (elapsed >= beat.at) set.add(beat.id);
    }
    return set;
  }, [elapsed, timeline]);

  const reached = useCallback((beatId: string) => reachedBeats.has(beatId), [reachedBeats]);

  const cursorState = useMemo(() => {
    let activeIndex = -1;
    let clickKey = 0;
    timeline.cursor.forEach((step, idx) => {
      if (elapsed >= step.at) {
        activeIndex = idx;
        if (step.click && elapsed >= step.at + (step.travel ?? 0.55)) {
          clickKey = idx + 1;
        }
      }
    });
    return { activeIndex, clickKey };
  }, [elapsed, timeline.cursor]);

  const activeCameraStep = useMemo(
    () => timeline.camera.find((c) => elapsed >= c.at && elapsed < c.until),
    [elapsed, timeline.camera]
  );

  const overrides = getShellOverrides(sceneId, reached);
  const currentUrl = overrides.route ?? ROUTES[timeline.route];
  const currentNavItem = overrides.activeItem ?? timeline.navItem;
  const progress = Math.max(0, Math.min(1, elapsed / timeline.duration));

  const renderSceneContent = () => {
    switch (sceneId) {
      case 'dashboard':
        return <DashboardScene reached={reached} isStatic={false} />;
      case 'follow-up':
        return <FollowUpScene reached={reached} isStatic={false} />;
      case 'editor':
        return <EditorScene reached={reached} isStatic={false} />;
    }
  };

  const overlayContent =
    sceneId === 'editor' ? <EditorOverlay reached={reached} isStatic={false} /> : null;

  return (
    <div ref={playerRef} data-tour-player="" className="w-full">
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <div
          role="group"
          aria-label="Telas do app na animação"
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-100/80 dark:bg-slate-900/85 p-1 backdrop-blur"
        >
          {SCENE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isSelected = tab.id === sceneId;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectScene(tab.id)}
                className={`relative flex items-center gap-1.5 overflow-hidden rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200 dark:ring-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    isSelected ? 'text-app-brand-600 dark:text-app-brand-400' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span>{tab.label}</span>
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-2 bottom-0 h-[2px] origin-left rounded-full bg-app-brand-500"
                    style={{ transform: `scaleX(${progress})` }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative mx-auto w-full">
        <div className="absolute top-0 z-0 right-[9%] -translate-y-[60%]">
          <AgentFace traits={PEEK_MASCOT_TOP_RIGHT} size={92} status="respondendo" />
        </div>
        <div className="hidden md:block absolute z-0 bottom-[4%] left-0 -translate-x-[70%]">
          <AgentFace traits={PEEK_MASCOT_BOTTOM_LEFT} size={84} status="respondendo" />
        </div>

        <div className="relative z-10">
          <div className="overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.05),0_30px_70px_-32px_rgb(15_23_42/0.35)]">
            <div className="flex h-10 items-center gap-3 border-b border-slate-200/80 bg-[#f6f7f8] px-4">
              <div className="flex items-center gap-2" aria-hidden="true">
                <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
                <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
                <span className="h-3 w-3 rounded-full bg-[#28c840]" />
              </div>
              <div className="mx-auto flex h-[26px] w-[min(380px,60%)] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 font-app-mono text-xs text-slate-500">
                <svg
                  width={11}
                  height={11}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.3}
                  className="shrink-0 text-app-brand-600"
                  aria-hidden="true"
                >
                  <rect x={4} y={11} width={16} height={10} rx={2} />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={currentUrl}
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.18 }}
                    className="truncate"
                  >
                    {currentUrl}
                  </motion.span>
                </AnimatePresence>
              </div>
              <div className="w-[52px]" aria-hidden="true" />
            </div>

            <TourStage
              rootRef={stageRootRef}
              cameraStep={activeCameraStep}
              cursor={
                <TourCursor
                  rootRef={stageRootRef}
                  steps={timeline.cursor}
                  activeIndex={cursorState.activeIndex}
                  clickKey={cursorState.clickKey}
                  stageSize={STAGE_DIMS.desktop}
                />
              }
            >
              <AppShell activeItem={currentNavItem} overlay={overlayContent}>
                {renderSceneContent()}
              </AppShell>
            </TourStage>
          </div>
        </div>
      </div>
    </div>
  );
};
