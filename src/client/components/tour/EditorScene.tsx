import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence, useMotionValue, animate } from 'motion/react';
import {
  Zap,
  Check,
  Wifi,
  Pencil,
  Trash2,
  Sparkles,
  Plus,
  Bot,
  BookOpen,
  Paperclip,
  Clock,
  UserCheck,
  TrendingUp,
  Puzzle,
  KeyRound,
  Search,
  ChevronDown,
  X,
  Users,
  HelpCircle,
  MessageSquare,
  Ban,
  Link2,
  Circle,
  Mic,
  Send,
} from 'lucide-react';
import { AgentFace, parseFaceTraits, FaceTraits } from './AgentFace';
import {
  BIA_FACE,
  DEMO_META,
  SPRING,
  fadeUp,
  navTarget,
  TourTimelineSpec,
} from './tourShared';

export const EDITOR_BEATS = {
  drawerOpen: 'drawer-open',
  enter: 'enter',
  drawerClose: 'drawer-close',
  open: 'editor-open',
  topicOpen: 'topic-open',
  jump: 'jump-card',
   pulseEnd: 'pulse-end',
  switchOn: 'switch-on',
  saving: 'saving',
  saved: 'saved',
  barOut: 'savebar-out',
  testOpen: 'test-open',
  typing: 'typing',
  sent: 'user-sent',
  reply1: 'reply-1',
  reply2: 'reply-2',
  testClose: 'test-close',
  topicClose: 'topic-close',
  drawerReopen: 'drawer-reopen',
  close: 'editor-close',
  leave: 'leave',
} as const;

export const EDITOR_TARGETS = {
  agentEdit: 'editor-agent-edit',
  menuSubitem: 'editor-submenu-messages',
  topicRitmo: 'editor-topic-ritmo',
  main: 'editor-main',
  messagesCard: 'editor-messages-card',
  linksSwitch: 'editor-switch-links',
  save: 'editor-save',
  testOpen: 'editor-test-open',
  testPanel: 'editor-test-panel',
  testInput: 'editor-test-input',
  testSend: 'editor-test-send',
  close: 'editor-close',
  testBack: 'editor-test-back',
  topicBack: 'editor-topic-back',
  editorBack: 'editor-back',
} as const;

export const EDITOR_TIMELINE: TourTimelineSpec = {
  id: 'editor',
  duration: 9.5,
  route: 'agents',
  navItem: 'agents',
  beats: [
    { id: EDITOR_BEATS.enter, at: 0.6 },
    { id: EDITOR_BEATS.open, at: 1.7 },
    { id: EDITOR_BEATS.jump, at: 2.55 },
    { id: EDITOR_BEATS.switchOn, at: 3.57 },
    { id: EDITOR_BEATS.pulseEnd, at: 3.65 },
    { id: EDITOR_BEATS.saving, at: 4.4 },
    { id: EDITOR_BEATS.saved, at: 4.75 },
    { id: EDITOR_BEATS.typing, at: 5.0 },
    { id: EDITOR_BEATS.sent, at: 6.0 },
    { id: EDITOR_BEATS.reply1, at: 6.65 },
    { id: EDITOR_BEATS.barOut, at: 6.75 },
    { id: EDITOR_BEATS.reply2, at: 7.4 },
    { id: EDITOR_BEATS.close, at: 8.4 },
    { id: EDITOR_BEATS.leave, at: 9.15 },
  ],
  cursor: [
    { at: 0, target: navTarget('agents'), click: true, travel: 0.6 },
    { at: 1.15, target: EDITOR_TARGETS.agentEdit, click: true, travel: 0.55 },
    { at: 2.05, target: EDITOR_TARGETS.menuSubitem, click: true, travel: 0.5 },
    { at: 3.12, target: EDITOR_TARGETS.linksSwitch, click: true, travel: 0.45 },
    { at: 3.95, target: EDITOR_TARGETS.save, click: true, travel: 0.45 },
    { at: 4.5, target: EDITOR_TARGETS.testInput, click: true, travel: 0.5 },
    { at: 5.7, target: EDITOR_TARGETS.testSend, click: true, travel: 0.3 },
    { at: 7.85, target: EDITOR_TARGETS.close, click: true, travel: 0.55 },
    { at: 8.6, target: navTarget('dashboard'), click: true, travel: 0.55 },
  ],
  camera: [],
};

const ACTIVE_TOPIC_SLUG = 'ritmo';

interface TopicConfig {
  slug: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  hasSubmenu: boolean;
  items: string[];
  summary: string;
}

const TOPICS: TopicConfig[] = [
  {
    slug: 'instrucoes',
    label: 'Instruções',
    hint: 'Nome, foto e o que ele fala',
    icon: Bot,
    hasSubmenu: true,
    items: ['Nome e foto', 'O que ele fala e como fala', 'Relógio e fuso horário'],
    summary: `${DEMO_META.agentName} · horário de Brasília`,
  },
  {
    slug: 'conhecimento',
    label: 'Conhecimento',
    hint: 'Documentos e o que ele aprendeu',
    icon: BookOpen,
    hasSubmenu: false,
    items: ['Documentos e páginas do site'],
    summary: 'Documentos e páginas do site',
  },
  {
    slug: 'audio-fotos-arquivos',
    label: 'Áudio, fotos e arquivos',
    hint: 'O que o cliente manda e o que ele envia',
    icon: Paperclip,
    hasSubmenu: true,
    items: ['O que ele entende do cliente', 'Responder com voz', 'Arquivos que ele envia'],
    summary: 'Entende áudio, foto, localização e mais',
  },
  {
    slug: ACTIVE_TOPIC_SLUG,
    label: 'Ritmo da conversa',
    hint: 'Tempo e jeito de mandar',
    icon: Clock,
    hasSubmenu: true,
    items: ['Tempo para responder', 'Como as mensagens saem'],
    summary: 'Espera 3 s para responder',
  },
  {
    slug: 'quando-voce-assume',
    label: 'Quando você assume',
    hint: 'Pausa da IA e avisos pra você',
    icon: UserCheck,
    hasSubmenu: true,
    items: [
      'A IA para quando você responde',
      'Quando a IA volta a responder',
      'Horário da IA',
      'Avisar você no WhatsApp',
      'Celular e tique azul',
    ],
    summary: 'Para quando você responde, volta em 24 h',
  },
  {
    slug: 'vendas',
    label: 'Vendas e retorno',
    hint: 'Chamar de volta, leads e links',
    icon: TrendingUp,
    hasSubmenu: true,
    items: ['Chamar de volta quem sumiu', 'Classificar clientes', 'Links com rastreio'],
    summary: 'Chamar de volta, leads e links',
  },
  {
    slug: 'integracoes',
    label: 'Integrações',
    hint: 'Agenda, planilhas e outros apps',
    icon: Puzzle,
    hasSubmenu: false,
    items: ['Apps que ele pode usar'],
    summary: 'Agenda, planilhas e outros apps do número',
  },
  {
    slug: 'ia-e-chave',
    label: 'IA e chave',
    hint: 'A IA do plano ou a sua chave',
    icon: KeyRound,
    hasSubmenu: false,
    items: ['Qual IA responde e a sua chave'],
    summary: 'ZapSaaSPro IA',
  },
];

const ACTIVE_TOPIC = TOPICS.find((t) => t.slug === ACTIVE_TOPIC_SLUG)!;
const AGENT_SUBTITLE = `Atende no número ${DEMO_META.storeName}`;
const SPEED_OPTIONS = ['Muito rápido', 'Rápido', 'Normal', 'Lento', 'Humanizado', 'Personalizado'];

const TEST_CHAT_DATA = {
  title: 'Testar',
  subtitle: 'Responde na hora, sem o ritmo da conversa',
  emptyTitle: 'Envie uma mensagem para começar',
  emptyHint: 'Teste como o agente responderá',
  placeholder: 'Ex.: oi, tudo bem?',
  userMessage: 'oi, vocês entregam hoje?',
  replies: ['Oi! Entregamos sim 😊', 'Pedidos até as 15h saem no mesmo dia.'],
  userTime: '14:32',
  replyTime: '14:32',
};

const OTHER_AGENTS: { name: string; face: FaceTraits; connections: number }[] = [
  {
    name: 'Atendente de Vendas',
    face: parseFaceTraits('rosto:circulo.34d399.redondos.sorriso.fone.liso.1'),
    connections: 0,
  },
  {
    name: 'Pós-venda',
    face: parseFaceTraits('rosto:quadrado.fb923c.grandes.aberta.antena.liso.0'),
    connections: 0,
  },
];

const AgentCard: React.FC<{
  name: string;
  face: FaceTraits;
  connections: number;
  isActive: boolean;
  editTarget?: string;
}> = ({ name, face, connections, isActive, editTarget }) => (
  <div
    className={`relative flex h-full min-w-0 flex-col rounded-lg bg-white p-5 ${
      isActive
        ? 'border-2 border-app-brand-500 shadow-md ring-1 ring-app-brand-500/20'
        : 'border border-slate-200'
    }`}
  >
    <div className="mb-4 flex items-center gap-3">
      <span className="relative shrink-0">
        <AgentFace traits={face} size={48} />
        <span className="absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-white bg-app-brand-100">
          <Zap className="h-2.5 w-2.5 text-app-brand-600" />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-lg font-semibold text-slate-900">{name}</div>
        <div className="mt-1 flex min-h-[22px] items-center gap-1.5">
          {isActive && (
            <span className="inline-flex items-center gap-1 rounded-full border border-app-brand-200 bg-app-brand-50 px-2 py-0.5 text-xs font-medium text-app-brand-700">
              <Check className="h-3 w-3" />
              Ativo
            </span>
          )}
        </div>
      </div>
    </div>

    <div className="mb-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-600">Provider:</span>
        <span className="inline-flex items-center rounded border border-app-brand-500/30 bg-app-brand-50 px-2 py-1 text-xs font-medium text-app-brand-600">
          ZapSaaSPro IA
        </span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="shrink-0 text-sm text-slate-600">Model:</span>
        <span className="truncate font-app-mono text-sm text-slate-900">Nosso modelo</span>
      </div>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-sm text-slate-600">
          <Wifi className="h-3 w-3" />
          Conexões:
        </span>
        <span className="text-sm font-semibold text-slate-900">{connections}</span>
      </div>
    </div>

    <div className="mt-auto flex items-center gap-2 border-t border-slate-200 pt-4">
      <span
        data-tour-target={editTarget}
        className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700"
      >
        <Pencil className="h-4 w-4" />
        Editar
      </span>
      <span className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600">
        <Trash2 className="h-4 w-4" />
        Deletar
      </span>
    </div>
  </div>
);

export const EditorScene: React.FC<{
  reached: (beat: string) => boolean;
  isStatic?: boolean;
}> = ({ reached, isStatic }) => {
  if (!isStatic && !reached(EDITOR_BEATS.enter)) return null;

  const cards = [
    {
      name: DEMO_META.agentName,
      face: BIA_FACE,
      connections: 1,
      isActive: true,
      editTarget: EDITOR_TARGETS.agentEdit,
    },
    ...OTHER_AGENTS.map((a) => ({ ...a, isActive: false })),
  ];

  return (
    <div className="h-full overflow-hidden bg-gray-50 px-6 py-8">
      <motion.div
        {...fadeUp(isStatic)}
        className="mx-auto w-full max-w-5xl overflow-hidden rounded-xl border border-app-brand-800/20 bg-white p-6 shadow-2xl"
      >
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <div className="text-3xl font-bold text-slate-900">Agentes de IA</div>
            <p className="mt-1 text-base text-slate-600">
              Gerencie templates de configuração de IA para suas conexões
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-lg border-2 border-app-brand-600 px-3 py-1.5 text-sm font-medium text-app-brand-600">
              <Sparkles className="h-4 w-4" />
              Twin
            </span>
            <span className="flex items-center gap-2 rounded-lg border border-app-brand-500/30 bg-gradient-to-r from-app-brand-600 via-app-brand-500 to-app-brand-600 px-3 py-1.5 text-sm font-medium text-white">
              <Plus className="h-4 w-4" />
              Agente
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-6">
          {cards.map((card, idx) => (
            <motion.div key={card.name} {...fadeUp(isStatic, 0.1 + 0.08 * idx)}>
              <AgentCard {...card} />
            </motion.div>
          ))}
        </div>
      </motion.div>
    </div>
  );
};

const ChangedDot: React.FC<{ show: boolean }> = ({ show }) => (
  <AnimatePresence initial={false}>
    {show && (
      <motion.span
        key="changed"
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.15, ease: 'easeIn' } }}
        transition={SPRING.snappy}
        className="inline-block h-2 w-2 shrink-0 rounded-full bg-app-brand-500"
      />
    )}
  </AnimatePresence>
);

const EditorSwitch: React.FC<{ checked: boolean; target?: string }> = ({ checked, target }) => (
  <span
    data-tour-target={target}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-150 ${
      checked ? 'bg-app-brand-600' : 'bg-slate-200'
    }`}
  >
    <motion.span
      className="inline-flex h-5 w-5 rounded-full bg-white shadow-lg"
      initial={false}
      animate={{ x: checked ? 20 : 0 }}
      transition={SPRING.firm}
    />
  </span>
);

const SaveBar: React.FC<{ state: 'changes' | 'saving' | 'saved' | null }> = ({ state }) => (
  <AnimatePresence>
    {state && (
      <motion.div
        key="save-bar"
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 12, opacity: 0, transition: { duration: 0.15, ease: 'easeIn' } }}
        transition={SPRING.soft}
      >
        <div className="flex min-h-[60px] items-center gap-3 rounded-2xl bg-app-brand-950 px-4 py-3 text-white shadow-2xl shadow-slate-900/20">
          {state === 'saved' ? (
            <p className="flex flex-1 items-center gap-2 text-sm font-medium">
              <motion.span
                key="saved"
                initial={{ opacity: 0.25, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="inline-block"
              >
                <span className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0" strokeWidth={2.4} />
                  Salvo. Já vale no WhatsApp.
                </span>
              </motion.span>
            </p>
          ) : (
            <>
              <p className="flex-auto whitespace-nowrap text-sm font-medium">
                Você mudou 1 coisa
              </p>
              <div className="ml-auto flex items-center gap-1.5">
                <span
                  className={`rounded-lg px-3 py-2 text-sm font-medium text-white/85 ${
                    state === 'saving' ? 'opacity-50' : ''
                  }`}
                >
                  Descartar
                </span>
                <span
                  data-tour-target={EDITOR_TARGETS.save}
                  className={`flex items-center justify-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-app-brand-900 ${
                    state === 'saving' ? 'opacity-60' : ''
                  }`}
                >
                  {state === 'saving' && (
                    <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent text-app-brand-600" />
                  )}
                  {state === 'saving' ? 'Salvando…' : 'Salvar'}
                </span>
              </div>
            </>
          )}
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);

const SettingsSection: React.FC<{
  title: string;
  changed?: boolean;
  pulsing?: boolean;
  target?: string;
  children: React.ReactNode;
}> = ({ title, changed = false, pulsing = false, target, children }) => (
  <section
    data-tour-target={target}
    className={`rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-[box-shadow] duration-500 ${
      pulsing ? 'ring-2 ring-app-brand-400 ring-offset-2 ring-offset-slate-50' : ''
    }`}
  >
    <div className="mb-4 flex items-center gap-2">
      <div className="text-base font-semibold text-slate-900">{title}</div>
      <ChangedDot show={changed} />
    </div>
    <div className="space-y-4">{children}</div>
  </section>
);

const ModeOptionCard: React.FC<{
  icon: React.ReactNode;
  label: string;
  hint: string;
  selected?: boolean;
  featured?: boolean;
}> = ({ icon, label, hint, selected = false, featured = false }) => (
  <div
    className={`relative flex flex-col items-center justify-start rounded-lg border-2 p-4 text-center ${
      selected ? 'border-app-brand-500 bg-app-brand-50' : 'border-slate-200'
    }`}
  >
    {featured && (
      <span className="absolute right-1 top-1 rounded bg-gradient-to-r from-app-brand-500 to-app-brand-600 px-1.5 py-0.5 text-[9px] font-semibold text-white">
        DESTAQUE
      </span>
    )}
    {icon}
    <span className="font-medium text-slate-900">{label}</span>
    <span className="mt-1 text-xs text-slate-500">{hint}</span>
  </div>
);

const TempoParaResponderCard: React.FC = () => (
  <SettingsSection title="Tempo para responder">
    <div>
      <div className="mb-4 text-lg font-medium text-slate-900">Modo de Resposta</div>
      <div className="grid grid-cols-3 gap-4">
        <ModeOptionCard
          selected={true}
          icon={<Clock className="mx-auto mb-2 h-8 w-8 text-app-brand-500" />}
          label="Normal"
          hint="Respostas fixas e constantes"
        />
        <ModeOptionCard
          featured={true}
          icon={<Users className="mx-auto mb-2 h-8 w-8 text-app-brand-500" />}
          label="Humano"
          hint="Tempo variado, mais natural"
        />
        <ModeOptionCard
          icon={<Zap className="mx-auto mb-2 h-8 w-8 text-app-brand-500" />}
          label="Instantâneo"
          hint="Apenas para testes"
        />
      </div>
    </div>

    <div className="space-y-4 border-t border-app-brand-800/10 pt-4">
      <div className="mb-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
        <p className="mb-1 font-medium text-slate-900">Modo Normal:</p>
        <p className="text-xs leading-[1.45]">
          Configuração com tempos de resposta fixos e previsíveis. Você escolhe uma velocidade
          padrão e todas as mensagens serão enviadas sempre com esse mesmo tempo configurado.
        </p>
      </div>
      <div>
        <div className="mb-3 text-sm font-medium text-slate-900">Velocidade</div>
        <div className="space-y-2">
          {SPEED_OPTIONS.map((opt) => {
            const isChecked = opt === 'Normal';
            return (
              <div key={opt} className="flex items-center">
                <span
                  className={`mr-2 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                    isChecked
                      ? 'border-app-brand-600 bg-app-brand-600'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {isChecked && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                </span>
                <span className="text-sm text-slate-700">{opt}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div>
        <p className="mb-2 flex items-center gap-1 text-sm font-medium text-slate-700">
          Esperar antes de responder (segundos)
          <HelpCircle className="h-4 w-4 text-slate-500" />
        </p>
        <div className="flex h-10 items-center rounded-lg border border-slate-300 px-3 text-sm text-slate-900">
          3
        </div>
      </div>
    </div>
  </SettingsSection>
);

const MESSAGE_OPTIONS = [
  { icon: MessageSquare, label: 'Enviar resposta em uma mensagem', initiallyOn: false },
  { icon: Users, label: 'Incluir nome do contato na resposta', initiallyOn: false },
  { icon: Ban, label: 'Cancelar resposta ao receber nova mensagem', initiallyOn: true },
  {
    icon: Link2,
    label: 'Enviar links sem o cartão de pré-visualização',
    initiallyOn: false,
    isLinks: true,
  },
];

const ComoAsMensagensSaemCard: React.FC<{
  linksOn: boolean;
  changed: boolean;
  pulsing: boolean;
}> = ({ linksOn, changed, pulsing }) => (
  <SettingsSection
    title="Como as mensagens saem"
    changed={changed}
    pulsing={pulsing}
    target={EDITOR_TARGETS.messagesCard}
  >
    {MESSAGE_OPTIONS.map((opt) => {
      const Icon = opt.icon;
      return (
        <div
          key={opt.label}
          className="flex items-center justify-between gap-3 text-sm font-medium text-slate-700"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Icon className="h-4 w-4 shrink-0 text-app-brand-600" />
            <span>{opt.label}</span>
            <HelpCircle className="h-4 w-4 shrink-0 text-slate-400" />
          </div>
          <span className="flex shrink-0 items-center gap-3">
            <EditorSwitch
              checked={opt.isLinks ? linksOn : opt.initiallyOn}
              target={opt.isLinks ? EDITOR_TARGETS.linksSwitch : undefined}
            />
          </span>
        </div>
      );
    })}
  </SettingsSection>
);

const TypingDotsBubble: React.FC<{ isStatic?: boolean }> = ({ isStatic }) => (
  <motion.div
    className="rounded-xl border border-app-brand-800/20 bg-white px-4 py-3 shadow-sm"
    initial={!isStatic ? { opacity: 0, y: 10, scale: 0.95 } : false}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={SPRING.snappy}
  >
    <span className="flex items-center gap-1">
      {[0, 0.2, 0.4].map((delay) => (
        <motion.span
          key={delay}
          className="block h-2 w-2 rounded-full bg-app-brand-500"
          animate={
            isStatic
              ? { opacity: 0.7 }
              : { y: [0, -8, 0], opacity: [0.4, 1, 0.4] }
          }
          transition={{
            duration: 1.2,
            repeat: Number.POSITIVE_INFINITY,
            ease: 'easeInOut',
            delay,
          }}
        />
      ))}
    </span>
  </motion.div>
);

const ChatTypewriter: React.FC<{
  text: string;
  active: boolean;
  isStatic?: boolean;
  charMs?: number;
}> = ({ text, active, isStatic, charMs = 32 }) => {
  const [len, setLen] = useState(isStatic ? text.length : 0);
  useEffect(() => {
    if (isStatic) {
      setLen(text.length);
      return;
    }
    if (!active) {
      setLen(0);
      return;
    }
    const timer = setInterval(() => {
      setLen((c) => {
        if (c >= text.length) {
          clearInterval(timer);
          return c;
        }
        return Math.min(text.length, c + 1);
      });
    }, charMs);
    return () => clearInterval(timer);
  }, [active, isStatic, text, charMs]);

  return <>{text.slice(0, len)}</>;
};

const ChatBubble: React.FC<{
  fromUser: boolean;
  text: string;
  time: string;
  isStatic?: boolean;
}> = ({ fromUser, text, time, isStatic }) => (
  <motion.div
    initial={!isStatic ? { opacity: 0, y: 10 } : false}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.28, ease: 'easeOut' }}
    className={`flex ${fromUser ? 'justify-end' : 'justify-start'}`}
  >
    <div
      className={`max-w-[80%] rounded-lg px-3 py-2 shadow-sm ${
        fromUser
          ? 'bg-gradient-to-r from-app-brand-600 to-app-brand-500 text-white'
          : 'border border-app-brand-800/10 bg-white text-slate-900'
      }`}
    >
      <p className="break-words text-sm leading-relaxed">{text}</p>
      <p className="mt-1 text-right text-[10px] opacity-70">{time}</p>
    </div>
  </motion.div>
);

const TestPanel: React.FC<{
  reached: (beat: string) => boolean;
  isStatic?: boolean;
  showClose?: boolean;
}> = ({ reached, isStatic, showClose }) => {
  const typing = reached(EDITOR_BEATS.typing);
  const sent = reached(EDITOR_BEATS.sent);
  const replyCount = [reached(EDITOR_BEATS.reply1), reached(EDITOR_BEATS.reply2)].filter(
    Boolean
  ).length;
  const agentTyping = sent && replyCount < TEST_CHAT_DATA.replies.length;
  const waitingFirstReply = sent && replyCount === 0;
  const userInputActive = typing && !sent;

  return (
    <div
      data-tour-target={EDITOR_TARGETS.testPanel}
      className="flex h-full flex-col rounded-xl border border-app-brand-800/20 bg-white shadow-xl"
    >
      <div className="border-b border-app-brand-800/20 p-4">
        <div className="flex items-center justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <AgentFace
                traits={BIA_FACE}
                size={36}
                status={agentTyping ? 'digitando' : 'respondendo'}
              />
              <span className="min-w-0">{TEST_CHAT_DATA.title}</span>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <Circle className="h-3 w-3 shrink-0 text-app-brand-500" />
              <p className="mt-1 text-xs font-medium text-slate-500">
                {TEST_CHAT_DATA.subtitle}
              </p>
            </div>
          </div>
          {showClose && (
            <span className="rounded-lg p-2 text-slate-500">
              <X className="h-5 w-5" />
            </span>
          )}
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden bg-slate-50/50 p-4">
        <div className="space-y-3">
          {sent ? (
            <motion.div
              initial={!isStatic ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="mb-2 flex justify-center"
            >
              <span className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600">
                <Trash2 className="h-3 w-3" />
                Limpar Chat
              </span>
            </motion.div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-app-brand-100">
                <MessageSquare className="h-6 w-6 text-app-brand-600" />
              </div>
              <p className="text-sm font-medium text-slate-600">{TEST_CHAT_DATA.emptyTitle}</p>
              <p className="mt-1 text-xs text-slate-500">{TEST_CHAT_DATA.emptyHint}</p>
            </div>
          )}

          {sent && (
            <ChatBubble
              fromUser={true}
              text={TEST_CHAT_DATA.userMessage}
              time={TEST_CHAT_DATA.userTime}
              isStatic={isStatic}
            />
          )}

          {TEST_CHAT_DATA.replies.slice(0, replyCount).map((rep) => (
            <ChatBubble
              key={rep}
              fromUser={false}
              text={rep}
              time={TEST_CHAT_DATA.replyTime}
              isStatic={isStatic}
            />
          ))}

          <AnimatePresence>
            {agentTyping && (
              <motion.div
                key="typing"
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                className="flex justify-start"
              >
                <div className="max-w-[80%] rounded-lg border border-app-brand-800/10 bg-white px-3 py-2 shadow-sm">
                  <TypingDotsBubble isStatic={isStatic} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="border-t border-app-brand-800/20 bg-white p-3">
        <div className="flex gap-2">
          <span className="flex h-12 w-10 shrink-0 items-center justify-center rounded-lg border border-app-brand-500/30 text-slate-600">
            <Paperclip className="h-4 w-4" />
          </span>
          <span className="flex h-12 w-10 shrink-0 items-center justify-center rounded-lg border border-app-brand-500/30 text-slate-600">
            <Mic className="h-4 w-4" />
          </span>
          <span
            data-tour-target={EDITOR_TARGETS.testInput}
            className={`min-h-12 flex-1 overflow-hidden whitespace-nowrap rounded-lg border px-3 py-2 text-sm leading-relaxed ${
              userInputActive
                ? 'border-app-brand-500 ring-2 ring-app-brand-500/30'
                : 'border-app-brand-500/30'
            }`}
          >
            {userInputActive ? (
              <span className="text-slate-900">
                <ChatTypewriter
                  text={TEST_CHAT_DATA.userMessage}
                  active={typing}
                  isStatic={isStatic}
                />
                <span className="ml-px inline-block h-[1.05em] w-px translate-y-[0.15em] animate-pulse bg-slate-900" />
              </span>
            ) : (
              <span className="text-slate-500">{TEST_CHAT_DATA.placeholder}</span>
            )}
          </span>
          <span
            data-tour-target={EDITOR_TARGETS.testSend}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-app-brand-600 to-app-brand-500 text-white transition-opacity duration-150 ${
              userInputActive ? '' : 'opacity-50'
            }`}
          >
            {waitingFirstReply && !isStatic ? (
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </span>
        </div>
      </div>
    </div>
  );
};

const EditorSidebarMenu: React.FC<{
  isChanged: boolean;
  isSubitemPressed: boolean;
}> = ({ isChanged, isSubitemPressed }) => (
  <div className="flex min-h-full flex-col gap-3 p-3">
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <div className="flex h-10 w-full items-center rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-400">
        Procurar ajuste
      </div>
    </div>
    <ul className="space-y-0.5">
      {TOPICS.map((topic) => {
        const isActive = topic.slug === ACTIVE_TOPIC_SLUG;
        const Icon = topic.icon;
        return (
          <li key={topic.slug}>
            <div
              className={`relative flex items-start rounded-xl ${
                isActive ? 'bg-app-brand-50' : ''
              }`}
            >
              {isActive && (
                <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-app-brand-500" />
              )}
              <div className="min-w-0 flex-1 px-3 py-2">
                <span className="flex items-center gap-2">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-app-brand-600' : 'text-slate-500'
                    }`}
                  />
                  <span
                    className={`text-sm font-medium ${
                      isActive ? 'text-slate-900' : 'text-slate-700'
                    }`}
                  >
                    {topic.label}
                  </span>
                  {isActive && <ChangedDot show={isChanged} />}
                </span>
                <span className="mt-0.5 block pl-6 text-xs text-slate-500">{topic.hint}</span>
              </div>
              {topic.hasSubmenu && (
                <span className="mr-1 mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400">
                  <ChevronDown className={`h-4 w-4 ${isActive ? 'rotate-180' : ''}`} />
                </span>
              )}
            </div>
            {isActive && (
              <ul className="mb-1 ml-4 mt-1 space-y-0.5 border-l border-slate-200 pl-2">
                {ACTIVE_TOPIC.items.map((sub, idx) => {
                  const isSecond = idx === 1;
                  return (
                    <li key={sub}>
                      <span
                        data-tour-target={isSecond ? EDITOR_TARGETS.menuSubitem : undefined}
                        className={`block w-full rounded-lg px-2 py-1 text-[13px] transition-colors duration-150 ${
                          isSecond && isSubitemPressed
                            ? 'bg-slate-100 text-slate-900'
                            : 'text-slate-600'
                        }`}
                      >
                        {sub}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  </div>
);

function getSaveBarState(reached: (beat: string) => boolean): 'changes' | 'saving' | 'saved' | null {
  if (!reached(EDITOR_BEATS.switchOn) || reached(EDITOR_BEATS.barOut)) return null;
  if (reached(EDITOR_BEATS.saved)) return 'saved';
  if (reached(EDITOR_BEATS.saving)) return 'saving';
  return 'changes';
}

export const EditorOverlay: React.FC<{
  reached: (beat: string) => boolean;
  isStatic?: boolean;
}> = ({ reached, isStatic }) => {
  const isOpen = reached(EDITOR_BEATS.open) && (isStatic || !reached(EDITOR_BEATS.close));
  const jumped = reached(EDITOR_BEATS.jump);
  const switchOn = reached(EDITOR_BEATS.switchOn);
  const changed = switchOn && !reached(EDITOR_BEATS.saved);
  const subPressed = jumped && !reached(EDITOR_BEATS.pulseEnd);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const columnRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const scrollY = useMotionValue(0);

  useEffect(() => {
    const vp = viewportRef.current;
    const col = columnRef.current;
    const card = cardRef.current;
    if (!jumped || !vp || !col || !card) {
      if (!jumped) scrollY.set(0);
      return;
    }
    const targetOffset = -Math.min(
      Math.max(0, col.offsetHeight - vp.offsetHeight),
      Math.max(0, card.offsetTop - 24)
    );
    if (isStatic) {
      scrollY.set(targetOffset);
      return;
    }
    const ctrl = animate(scrollY, targetOffset, {
      duration: 0.55,
      ease: [0.65, 0, 0.35, 1],
    });
    return () => ctrl.stop();
  }, [jumped, isStatic, scrollY, isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="editor"
          className="absolute inset-0 z-[60]"
          exit={{
            opacity: [1, 1, 0],
            transition: { duration: 0.2, times: [0, 0.8, 1], ease: 'linear' },
          }}
        >
          <motion.div
            className="absolute inset-0 bg-slate-900/40"
            initial={!isStatic ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
          />
          <motion.div
            className="absolute inset-0 overflow-hidden bg-slate-50"
            initial={!isStatic ? { opacity: 0, scale: 0.98 } : false}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ scale: 0.98, transition: { duration: 0.16, ease: 'easeIn' } }}
            transition={{
              opacity: { duration: 0.1, ease: 'easeOut' },
              scale: { duration: 0.22, ease: 'easeOut' },
            }}
          >
            <div className="flex h-full flex-col bg-slate-50 text-slate-900">
              {/* Top drawer bar */}
              <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-6">
                <AgentFace traits={BIA_FACE} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-semibold leading-tight text-slate-900">
                    {DEMO_META.agentName}
                  </p>
                  <p className="truncate text-xs text-slate-500">{AGENT_SUBTITLE}</p>
                </div>
                <span className="rounded-lg border border-app-brand-200 bg-app-brand-50 px-3.5 py-2 text-sm font-medium text-app-brand-800">
                  Testar
                </span>
                <span
                  data-tour-target={EDITOR_TARGETS.close}
                  className="rounded-lg p-2 text-slate-500"
                >
                  <X className="h-5 w-5" />
                </span>
              </div>

              {/* 3-pane body */}
              <div className="flex min-h-0 flex-1">
                <div className="w-60 shrink-0 overflow-hidden border-r border-slate-200 bg-white">
                  <EditorSidebarMenu
                    isChanged={changed}
                    isSubitemPressed={!isStatic && subPressed}
                  />
                </div>

                <div
                  ref={viewportRef}
                  data-tour-target={EDITOR_TARGETS.main}
                  className="relative min-w-0 flex-1 overflow-hidden"
                >
                  <motion.div
                    ref={columnRef}
                    style={{ y: scrollY }}
                    className="relative mx-auto w-full max-w-[680px] px-6 pb-32 pt-8"
                  >
                    <div className="text-2xl font-semibold tracking-tight text-slate-900">
                      {ACTIVE_TOPIC.label}
                    </div>
                    <p className="mt-1 text-sm text-slate-500">{ACTIVE_TOPIC.hint}</p>
                    <div className="mt-6 space-y-4">
                      <TempoParaResponderCard />
                      <div ref={cardRef}>
                        <ComoAsMensagensSaemCard
                          linksOn={switchOn}
                          changed={changed}
                          pulsing={!isStatic && subPressed}
                        />
                      </div>
                    </div>
                  </motion.div>

                  <div className="absolute inset-x-0 bottom-6 z-20 mx-auto w-full max-w-[680px] px-6">
                    <SaveBar state={getSaveBarState(reached)} />
                  </div>
                </div>

                <div className="flex w-[380px] shrink-0 flex-col border-l border-slate-200 p-3">
                  <TestPanel reached={reached} isStatic={isStatic} showClose={true} />
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
