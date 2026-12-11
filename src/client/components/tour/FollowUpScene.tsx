import React, { useRef, useState, useEffect, useLayoutEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Repeat,
  ChevronDown,
  Trash2,
  Plus,
  Clock,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  DEMO_META,
  SPRING,
  fadeUp,
  navTarget,
  TourTimelineSpec,
} from './tourShared';

export const FOLLOWUP_BEATS = {
  enter: 'enter',
  toggleOn: 'toggle-on',
  addStep: 'add-step',
  modeFixed: 'mode-fixed',
  typeStart: 'type-start',
  scrollDown: 'scroll-down',
  saving: 'saving',
  saved: 'saved',
  scrollTop: 'scroll-top',
  tabAgendados: 'tab-agendados',
  leave: 'leave',
} as const;

export const FOLLOWUP_TARGETS = {
  silenceSwitch: 'follow-up-silence-switch',
  addStep: 'follow-up-add-step',
  step2Card: 'follow-up-step-2',
  step2ModeFixed: 'follow-up-step-2-fixed',
  step2Textarea: 'follow-up-step-2-textarea',
  saveButton: 'follow-up-save',
  tabAgendados: 'follow-up-tab-agendados',
} as const;

export const FOLLOWUP_TIMELINE: TourTimelineSpec = {
  id: 'follow-up',
  duration: 7.7,
  route: 'follow-up',
  navItem: 'follow-up',
  beats: [
    { id: FOLLOWUP_BEATS.enter, at: 0.5 },
    { id: FOLLOWUP_BEATS.toggleOn, at: 1.45 },
    { id: FOLLOWUP_BEATS.addStep, at: 2.05 },
    { id: FOLLOWUP_BEATS.modeFixed, at: 2.95 },
    { id: FOLLOWUP_BEATS.typeStart, at: 3.15 },
    { id: FOLLOWUP_BEATS.scrollDown, at: 3.9 },
    { id: FOLLOWUP_BEATS.saving, at: 4.95 },
    { id: FOLLOWUP_BEATS.saved, at: 5.25 },
    { id: FOLLOWUP_BEATS.scrollTop, at: 5.45 },
    { id: FOLLOWUP_BEATS.tabAgendados, at: 6.45 },
    { id: FOLLOWUP_BEATS.leave, at: 7.35 },
  ],
  cursor: [
    { at: 0, target: navTarget('follow-up'), click: true, travel: 0.5 },
    { at: 0.95, target: FOLLOWUP_TARGETS.silenceSwitch, click: true, travel: 0.5 },
    { at: 1.6, target: FOLLOWUP_TARGETS.addStep, click: true, travel: 0.45 },
    { at: 2.55, target: FOLLOWUP_TARGETS.step2ModeFixed, click: true, travel: 0.4 },
    { at: 4.5, target: FOLLOWUP_TARGETS.saveButton, click: true, travel: 0.45 },
    { at: 6.0, target: FOLLOWUP_TARGETS.tabAgendados, click: true, travel: 0.45 },
    { at: 6.9, target: navTarget('agents'), click: true, travel: 0.45 },
  ],
  camera: [
    { at: 2.3, until: 3.85, target: FOLLOWUP_TARGETS.step2Card, zoom: 1.015 },
  ],
};

const FOLLOWUP_TABS = [
  { id: 'config', label: 'Configuração' },
  { id: 'scheduled', label: 'Agendados' },
  { id: 'stalled', label: 'Leads parados (4)' },
  { id: 'results', label: 'Resultados' },
];

const FIXED_MESSAGE_TEXT = 'Oi! Ainda posso te ajudar com o pedido?';

const SCHEDULED_ITEMS = [
  {
    id: 'ag-1',
    name: 'Carla Mendes',
    phone: '+55 21 99812-4410',
    stepLabel: '1º toque',
    mode: 'IA',
    sendAt: 'Hoje às 15:40',
    preview: 'Perguntar se ficou alguma dúvida sobre o prazo de Niterói',
  },
  {
    id: 'ag-2',
    name: 'Marina Costa',
    phone: '+55 11 98741-2209',
    stepLabel: '2º toque',
    mode: 'Texto fixo',
    sendAt: 'Hoje às 17:10',
    preview: FIXED_MESSAGE_TEXT,
  },
];

function useTypewriter(text: string, active: boolean, isStatic = false, charMs = 20) {
  const [count, setCount] = useState(isStatic ? text.length : 0);
  useEffect(() => {
    if (isStatic) {
      setCount(text.length);
      return;
    }
    if (!active) {
      setCount(0);
      return;
    }
    const timer = setInterval(() => {
      setCount((c) => {
        if (c >= text.length) {
          clearInterval(timer);
          return c;
        }
        return c + 1;
      });
    }, charMs);
    return () => clearInterval(timer);
  }, [active, charMs, isStatic, text]);
  return text.slice(0, count);
}

const SwitchToggle: React.FC<{ checked: boolean; target?: string }> = ({ checked, target }) => (
  <span
    data-tour-target={target}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-150 ${
      checked ? 'bg-app-brand-600' : 'bg-slate-200'
    }`}
  >
    <motion.span
      className="inline-flex h-5 w-5 rounded-full bg-white shadow"
      initial={false}
      animate={{ x: checked ? 20 : 0 }}
      transition={SPRING.firm}
    />
  </span>
);

const ModeRadio: React.FC<{
  checked: boolean;
  label: string;
  target?: string;
}> = ({ checked, label, target }) => (
  <span
    data-tour-target={target}
    className="inline-flex items-center gap-1.5 text-sm text-slate-700"
  >
    <span
      className={`flex h-4 w-4 items-center justify-center rounded-full border ${
        checked ? 'border-app-brand-600 bg-app-brand-600' : 'border-slate-300 bg-white'
      }`}
    >
      {checked && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
    </span>
    <span className={checked ? 'font-medium text-slate-900' : 'text-slate-600'}>{label}</span>
  </span>
);

const StepCard: React.FC<{
  index: number;
  delayValue: number;
  delayUnit: string;
  mode: 'ai' | 'fixed';
  fixedText?: string;
  showCursor?: boolean;
  cardTarget?: string;
  fixedModeTarget?: string;
  textareaTarget?: string;
}> = ({
  index,
  delayValue,
  delayUnit,
  mode,
  fixedText = '',
  showCursor,
  cardTarget,
  fixedModeTarget,
  textareaTarget,
}) => (
  <motion.div
    layout
    data-tour-target={cardTarget}
    initial={{ opacity: 0, y: 10, scale: 0.98 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={SPRING.firm}
    className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3"
  >
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-slate-800">{index}ª mensagem</span>
        <span className="text-slate-500">depois de</span>
        <span className="inline-flex h-8 w-16 items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-sm font-medium text-slate-900">
          {delayValue}
        </span>
        <span className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800">
          <span>{delayUnit}</span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </span>
      </div>
      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
        <Trash2 className="h-3.5 w-3.5" />
        <span>Remover</span>
      </span>
    </div>

    <div className="flex flex-wrap items-center gap-4 text-sm">
      <ModeRadio checked={mode === 'ai'} label="escrita pela IA" />
      <ModeRadio checked={mode === 'fixed'} label="por mim" target={fixedModeTarget} />
    </div>

    {mode === 'fixed' && (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="space-y-1"
      >
        <div
          data-tour-target={textareaTarget}
          className="min-h-[60px] w-full rounded-md border border-app-brand-500 bg-white px-3 py-2 text-sm text-slate-900 ring-2 ring-app-brand-500/20"
        >
          {fixedText ? (
            <span>
              {fixedText}
              {showCursor && (
                <span className="ml-px inline-block h-[1.05em] w-px translate-y-[0.15em] animate-pulse bg-slate-900" />
              )}
            </span>
          ) : (
            <span className="text-slate-400">Escreva a mensagem que será enviada...</span>
          )}
        </div>
        <div className="flex justify-between text-xs text-slate-400">
          <span>Seja breve e direto, como uma mensagem real de WhatsApp.</span>
          <span className="font-app-mono tabular-nums">{fixedText.length}/1000</span>
        </div>
      </motion.div>
    )}
  </motion.div>
);

const ScheduledList: React.FC = () => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={SPRING.soft}
    className="space-y-3"
  >
    <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-2.5 text-xs text-emerald-800">
      <div className="flex items-center gap-2 font-medium">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        <span>Follow-up ativo · 2 envios programados para hoje</span>
      </div>
      <span className="font-app-mono text-[11px] font-semibold">Janela 09:00–18:00</span>
    </div>

    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-app-xs">
      <div className="divide-y divide-slate-100">
        {SCHEDULED_ITEMS.map((item, idx) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING.soft, delay: 0.06 * idx }}
            className="flex items-center justify-between gap-3 px-5 py-3.5"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">{item.name}</span>
                <span className="font-app-mono text-xs text-slate-400">{item.phone}</span>
                <span className="rounded-full bg-app-brand-50 px-2 py-0.5 text-[11px] font-semibold text-app-brand-700 ring-1 ring-inset ring-app-brand-600/20">
                  {item.stepLabel}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {item.mode === 'IA' && <Sparkles className="h-2.5 w-2.5 text-app-brand-600" />}
                  <span>{item.mode}</span>
                </span>
              </div>
              <p className="mt-1 truncate text-xs text-slate-500">{item.preview}</p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2.5 py-1 font-app-mono text-xs font-medium text-slate-700 ring-1 ring-inset ring-slate-200/80">
                <Clock className="h-3 w-3 text-slate-400" />
                <span>{item.sendAt}</span>
              </span>
              <span className="text-xs font-medium text-slate-400">Cancelar</span>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  </motion.div>
);

export interface FollowUpSceneProps {
  reached: (beat: string) => boolean;
  isStatic?: boolean;
}

export const FollowUpScene: React.FC<FollowUpSceneProps> = ({ reached, isStatic }) => {
  const entered = isStatic || reached(FOLLOWUP_BEATS.enter);
  const toggledOn = isStatic || reached(FOLLOWUP_BEATS.toggleOn);
  const step2Added = isStatic || reached(FOLLOWUP_BEATS.addStep);
  const modeFixed = isStatic || reached(FOLLOWUP_BEATS.modeFixed);
  const typingStarted = isStatic || reached(FOLLOWUP_BEATS.typeStart);
  const scrolledDown = !isStatic && reached(FOLLOWUP_BEATS.scrollDown);
  const saving = !isStatic && reached(FOLLOWUP_BEATS.saving) && !reached(FOLLOWUP_BEATS.saved);
  const saved = isStatic || reached(FOLLOWUP_BEATS.saved);
  const scrolledTop = !isStatic && reached(FOLLOWUP_BEATS.scrollTop);
  const tabAgendados = !isStatic && reached(FOLLOWUP_BEATS.tabAgendados);

  const typedText = useTypewriter(FIXED_MESSAGE_TEXT, typingStarted, isStatic);
  const activeTab = tabAgendados ? 'scheduled' : 'config';

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const step2WrapRef = useRef<HTMLDivElement | null>(null);
  const saveFooterRef = useRef<HTMLDivElement | null>(null);
  const [scrollY, setScrollY] = useState(0);

  useLayoutEffect(() => {
    if (isStatic || tabAgendados || scrolledTop) {
      setScrollY(0);
      return;
    }
    const vp = viewportRef.current;
    const ct = contentRef.current;
    if (!vp || !ct) return;
    const maxScroll = Math.max(0, ct.scrollHeight - vp.clientHeight + 20);
    if (scrolledDown && saveFooterRef.current) {
      const f = saveFooterRef.current;
      const desired = Math.max(0, f.offsetTop + f.offsetHeight - vp.clientHeight + 28);
      setScrollY(-Math.min(maxScroll, desired));
      return;
    }
    if (step2Added && step2WrapRef.current) {
      const s = step2WrapRef.current;
      const desired = Math.max(0, s.offsetTop + s.offsetHeight - vp.clientHeight + 64);
      setScrollY(-Math.min(maxScroll, desired));
      return;
    }
    setScrollY(0);
  }, [step2Added, scrolledDown, scrolledTop, tabAgendados, modeFixed, typedText, isStatic]);

  if (!entered) return null;

  return (
    <div ref={viewportRef} className="relative h-full w-full overflow-hidden bg-slate-50">
      <motion.div
        ref={contentRef}
        initial={false}
        animate={{ y: scrollY }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto max-w-5xl space-y-5 px-6 py-6"
      >
        {/* Header */}
        <motion.div
          {...fadeUp(isStatic, 0)}
          className="flex flex-wrap items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-app-brand-50 text-app-brand-600 ring-1 ring-app-brand-100">
              <Repeat className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Follow-up</h1>
              <p className="mt-0.5 text-sm text-slate-600">
                Retome conversas paradas no WhatsApp sem precisar lembrar de cada cliente.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-500">Número:</label>
            <span className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-2xs">
              <span>{DEMO_META.storeName}</span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </span>
          </div>
        </motion.div>

        {/* Sub-tabs */}
        <div className="border-b border-slate-200">
          <nav className="-mb-px flex gap-1">
            {FOLLOWUP_TABS.map((t) => {
              const isSelected = t.id === activeTab;
              return (
                <span
                  key={t.id}
                  data-tour-target={
                    t.id === 'scheduled' ? FOLLOWUP_TARGETS.tabAgendados : undefined
                  }
                  className={`relative border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                    isSelected
                      ? 'border-app-brand-600 text-app-brand-700'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  {t.id === 'scheduled' && saved ? 'Agendados (2)' : t.label}
                </span>
              );
            })}
          </nav>
        </div>

        {activeTab === 'scheduled' ? (
          <ScheduledList />
        ) : (
          <div className="space-y-4">
            {/* Section 1: Quando o lead para de responder */}
            <motion.section
              {...fadeUp(isStatic, 0.05)}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-app-xs"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    ① Quando o lead para de responder
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Manda mensagens em sequência se o cliente sumir no meio da conversa. Se ele
                    responder, a sequência para sozinha.
                  </p>
                </div>
                <SwitchToggle
                  checked={toggledOn}
                  target={FOLLOWUP_TARGETS.silenceSwitch}
                />
              </div>

              <AnimatePresence initial={false}>
                {toggledOn && (
                  <motion.div
                    key="steps-body"
                    initial={isStatic ? false : { opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={SPRING.firm}
                    className="overflow-hidden"
                  >
                    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                      <StepCard
                        index={1}
                        delayValue={30}
                        delayUnit="minutos"
                        mode="ai"
                      />
                      {step2Added && (
                        <div ref={step2WrapRef}>
                          <StepCard
                            index={2}
                            delayValue={4}
                            delayUnit="horas"
                            mode={modeFixed ? 'fixed' : 'ai'}
                            fixedText={typedText}
                            showCursor={!isStatic && typingStarted && !scrolledDown}
                            cardTarget={FOLLOWUP_TARGETS.step2Card}
                            fixedModeTarget={FOLLOWUP_TARGETS.step2ModeFixed}
                            textareaTarget={FOLLOWUP_TARGETS.step2Textarea}
                          />
                        </div>
                      )}
                      <span
                        data-tour-target={FOLLOWUP_TARGETS.addStep}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Adicionar mais uma mensagem</span>
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.section>

            {/* Section 2: Quando o lead some */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-app-xs">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    ② Quando o lead some
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Manda uma mensagem única depois de vários dias sem contato — bom para
                    recuperar orçamentos antigos.
                  </p>
                </div>
                <SwitchToggle checked={true} />
              </div>

              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-600">Enviar</span>
                  <span className="inline-flex h-8 w-16 items-center justify-center rounded-md border border-slate-300 bg-white px-2 text-sm font-medium text-slate-900">
                    30
                  </span>
                  <span className="text-slate-600">
                    dias depois da última mensagem do lead
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <ModeRadio checked={true} label="escrita pela IA" />
                  <ModeRadio checked={false} label="por mim" />
                </div>
              </div>
            </section>

            {/* Section 3: Horário de envio */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-app-xs">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-slate-500" />
                <h3 className="text-sm font-semibold text-slate-900">Horário de envio</h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Mensagens agendadas fora dessa janela esperam o próximo horário permitido.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-600">Das</span>
                <span className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-app-mono text-xs text-slate-800">
                  09:00
                </span>
                <span className="text-slate-600">às</span>
                <span className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-app-mono text-xs text-slate-800">
                  18:00
                </span>
                <span className="text-xs text-slate-400">(horário de Brasília)</span>
              </div>
            </section>

            {/* Bottom save bar */}
            <div
              ref={saveFooterRef}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-app-xs"
            >
              <div className="text-xs text-slate-500">
                As mudanças valem para as próximas conversas e atualizam os envios pendentes.
              </div>
              <span
                data-tour-target={FOLLOWUP_TARGETS.saveButton}
                className={`inline-flex items-center gap-2 rounded-lg bg-app-brand-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-opacity ${
                  saving ? 'opacity-70' : ''
                }`}
              >
                {saving && (
                  <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-r-transparent" />
                )}
                <span>{saving ? 'Salvando...' : 'Salvar'}</span>
              </span>
            </div>
          </div>
        )}
      </motion.div>

      {/* Toast notification when saved */}
      <AnimatePresence>
        {!isStatic && saved && !tabAgendados && (
          <motion.div
            key="saved-toast"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10 }}
            transition={SPRING.snappy}
            className="pointer-events-none absolute bottom-5 right-6 z-30 flex items-center gap-2 rounded-xl bg-app-brand-950 px-4 py-2.5 text-xs font-semibold text-white shadow-xl"
          >
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-app-brand-500 text-white">
              <Check className="h-3 w-3" strokeWidth={2.6} />
            </span>
            <span>Follow-up salvo</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
