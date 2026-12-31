import type { AgentMascotId } from './agentMascots.js';
import type { TtsVoiceName, TtsVoiceTone } from './consortium.js';

export type SalesAggressionLevel = 'consultivo' | 'equilibrado' | 'closer_agressivo';

export type SalesFrameworkId =
  | 'spin_selling'
  | 'bant'
  | 'aida'
  | 'gatilhos_cialdini'
  | 'ancoragem_preco'
  | 'fechamento_assumido'
  | 'quebra_objecao_3_passos';

export type SalesConversionGoal =
  | 'fechar_pix_agora'
  | 'enviar_link_checkout'
  | 'agendar_reuniao_qualificada'
  | 'gerar_proposta_formal';

export type MascotCommandPriority = 'critica' | 'alta' | 'normal';

export type MascotCommandCategory =
  | 'abertura'
  | 'qualificacao'
  | 'objecao'
  | 'fechamento'
  | 'pos_venda'
  | 'regra';

export type TrainingMaterialType =
  | 'livro'
  | 'arquivo'
  | 'site'
  | 'texto'
  | 'script_vendas'
  | 'catalogo_precos';

export interface MascotSalesProfile {
  mascotName: string;
  mascotId: AgentMascotId;
  customFaceSpec: string;
  roleTitle: string;
  aggressionLevel: SalesAggressionLevel;
  salesFrameworks: SalesFrameworkId[];
  conversionGoal: SalesConversionGoal;
  closingOfferHook: string;
  checkoutOrPixInstruction: string;
  forbiddenTopics: string[];
  enabled?: boolean;
  speechTone?: TtsVoiceTone;
  ttsVoice?: TtsVoiceName;
  ttsSpeed?: number;
  speechStyleNote?: string;
}

export interface MascotDirectCommand {
  id: string;
  commandText: string;
  priority: MascotCommandPriority;
  category: MascotCommandCategory;
  active: boolean;
  createdAt: string;
}

export interface TrainingMaterialChunk {
  index: number;
  text: string;
  keywords: string[];
}

export interface MascotTrainingMaterial {
  id: string;
  title: string;
  type: TrainingMaterialType;
  sourceLabel: string;
  sourceUrl?: string;
  mimeType?: string;
  summary: string;
  content: string;
  wordCount: number;
  charCount: number;
  chunks: TrainingMaterialChunk[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SalesObjectionPlaybook {
  id: string;
  triggerPhrase: string;
  triggerKeywords: string[];
  winningResponse: string;
  closingQuestion: string;
  enabled: boolean;
  createdAt: string;
}

export interface SparringTurnRecord {
  id: string;
  buyerMessage: string;
  mascotReply: string;
  providerUsed: string;
  citedMaterialTitles: string[];
  matchedObjections: string[];
  appliedCommandsCount: number;
  conversionSignals: {
    addressedObjection: boolean;
    hasClosingCta: boolean;
    hasAdvancingQuestion: boolean;
    conciseForWhatsapp: boolean;
  };
  createdAt: string;
}

export interface TenantMascotSalesBrain {
  tenantId: string;
  profile: MascotSalesProfile;
  commands: MascotDirectCommand[];
  materials: MascotTrainingMaterial[];
  objections: SalesObjectionPlaybook[];
  sparringHistory: SparringTurnRecord[];
  updatedAt: string;
}

export interface MascotReadinessItem {
  id: string;
  label: string;
  done: boolean;
  detail: string;
}

export interface MascotReadinessReport {
  completedCount: number;
  totalCount: number;
  totalMaterials: number;
  totalChunks: number;
  totalWords: number;
  activeCommands: number;
  activeObjections: number;
  items: MascotReadinessItem[];
}

export const SALES_FRAMEWORK_CATALOG: ReadonlyArray<{
  id: SalesFrameworkId;
  name: string;
  summary: string;
  promptDirective: string;
}> = [
  {
    id: 'spin_selling',
    name: 'SPIN Selling',
    summary: 'Situação, Problema, Implicação e Necessidade de Solução antes do preço.',
    promptDirective:
      'Use SPIN Selling: descubra a situação e a dor real do lead, amplifique o custo da inação e só então apresente a solução como alívio imediato.',
  },
  {
    id: 'bant',
    name: 'Qualificação BANT',
    summary: 'Valida Orçamento, Autoridade, Necessidade e Prazo sem parecer interrogatório.',
    promptDirective:
      'Qualifique naturalmente orçamento, decisor, urgência e prazo para priorizar leads prontos para comprar.',
  },
  {
    id: 'aida',
    name: 'Funil AIDA',
    summary: 'Atenção, Interesse, Desejo e Ação clara na mesma conversa.',
    promptDirective:
      'Estruture a resposta em ritmo AIDA: gere gancho imediato, destaque o benefício concreto e termine com uma chamada clara para ação.',
  },
  {
    id: 'gatilhos_cialdini',
    name: 'Gatilhos Mentais (Cialdini)',
    summary: 'Prova social, autoridade, escassez legítima e reciprocidade.',
    promptDirective:
      'Aplique prova social real, autoridade técnica e escassez verdadeira (vagas, prazo da condição) sem exageros artificiais.',
  },
  {
    id: 'ancoragem_preco',
    name: 'Ancoragem de Valor',
    summary: 'Mostra o retorno e o custo de não agir antes de falar o investimento.',
    promptDirective:
      'Sempre ancore o retorno financeiro ou ganho prático antes de informar o valor; divida o investimento em parcela diária/mensal quando fizer sentido.',
  },
  {
    id: 'fechamento_assumido',
    name: 'Fechamento Assumido',
    summary: 'Conduz com duas opções positivas (ex.: PIX hoje ou cartão em 12x).',
    promptDirective:
      'Use fechamento assumido com alternativa positiva: "Prefere garantir no PIX com a condição de hoje ou parcelar no cartão?"',
  },
  {
    id: 'quebra_objecao_3_passos',
    name: 'Quebra de Objeção em 3 Passos',
    summary: 'Validar empatia → Reenquadrar valor → Retomar pergunta de fechamento.',
    promptDirective:
      'Diante de qualquer objeção, valide sem confrontar, reenquadre o valor com um argumento concreto da base de conhecimento e devolva uma pergunta de avanço.',
  },
];

export const CONVERSION_GOAL_CATALOG: ReadonlyArray<{
  id: SalesConversionGoal;
  label: string;
  directive: string;
}> = [
  {
    id: 'fechar_pix_agora',
    label: 'Fechar venda e receber no PIX agora',
    directive:
      'Objetivo principal: conduzir o lead até o pagamento imediato via PIX, confirmando dados mínimos e enviando a instrução/chave de fechamento assim que houver sinal de compra.',
  },
  {
    id: 'enviar_link_checkout',
    label: 'Converter no link de checkout / cartão',
    directive:
      'Objetivo principal: eliminar dúvidas rapidamente e entregar o link de checkout/pagamento com chamada direta para concluir agora.',
  },
  {
    id: 'agendar_reuniao_qualificada',
    label: 'Agendar reunião / avaliação qualificada',
    directive:
      'Objetivo principal: qualificar o interesse e fechar data e horário exatos com duas opções concretas de agenda.',
  },
  {
    id: 'gerar_proposta_formal',
    label: 'Emitir proposta personalizada e avançar para contrato',
    directive:
      'Objetivo principal: coletar os parâmetros necessários, apresentar a proposta com ancoragem de valor e confirmar o próximo passo para assinatura.',
  },
];

export interface SalesBookPreset {
  id: string;
  title: string;
  author: string;
  type: TrainingMaterialType;
  summary: string;
  content: string;
}

export const SALES_BOOK_PRESETS: readonly SalesBookPreset[] = [
  {
    id: 'book_spin_selling',
    title: 'Livro: SPIN Selling — Diagnóstico de Alta Conversão',
    author: 'Playbook inspirado em Neil Rackham',
    type: 'livro',
    summary: 'Método de 4 camadas de perguntas para transformar leads frios em compradores decididos.',
    content: [
      'CAPÍTULO 1 — PERGUNTAS DE SITUAÇÃO: Faça no máximo 2 perguntas rápidas de contexto para entender o cenário atual do comprador sem entediá-lo.',
      'CAPÍTULO 2 — PERGUNTAS DE PROBLEMA: Descubra o gargalo que faz o cliente perder dinheiro, tempo ou clientes hoje. Sem dor clara não existe urgência de compra.',
      'CAPÍTULO 3 — PERGUNTAS DE IMPLICAÇÃO: Conecte o problema ao impacto real no faturamento, na rotina ou no resultado. Exemplo: "Quanto custa por mês deixar esses leads sem resposta rápida?"',
      'CAPÍTULO 4 — NECESSIDADE DE SOLUÇÃO: Faça o próprio cliente verbalizar o ganho de resolver o problema agora. Quando o cliente diz o benefício, a objeção de preço cai drasticamente.',
      'REGRA DE OURO: Apresente benefícios ligados diretamente à dor revelada, nunca despeje uma lista genérica de características.',
    ].join('\n\n'),
  },
  {
    id: 'book_cialdini_persuasao',
    title: 'Livro: Armas da Persuasão — 6 Gatilhos de Fechamento',
    author: 'Playbook inspirado em Robert Cialdini',
    type: 'livro',
    summary: 'Reciprocidade, prova social, autoridade, coerência, afinidade e escassez aplicados ao WhatsApp.',
    content: [
      '1. RECIPROCIDADE: Entregue um insight prático ou diagnóstico rápido logo nas primeiras mensagens antes de pedir a venda.',
      '2. PROVA SOCIAL: Cite resultados concretos de clientes do mesmo perfil ou nicho para eliminar o medo de errar.',
      '3. AUTORIDADE: Fale com segurança técnica e clareza de especialista, sem rodeios ou excesso de desculpas.',
      '4. COERÊNCIA E COMPROMISSO: Obtenha pequenos "sins" durante a conversa ("Faz sentido resolver isso ainda esta semana?").',
      '5. ESCASSEZ REAL: Destaque condições válidas hoje, bônus de implantação ou agenda limitada sem criar falsas ameaças.',
      '6. AFINIDADE: Espelhe o ritmo e o vocabulário do cliente (mais direto com executivos, mais caloroso com consumidores finais).',
    ].join('\n\n'),
  },
  {
    id: 'book_whatsapp_closer',
    title: 'Manual: Máquina de Fechamento no WhatsApp (Lead → Dinheiro no Caixa)',
    author: 'Manual Operacional de Conversão',
    type: 'script_vendas',
    summary: 'Cadência de mensagens curtas, ritmo de resposta, ancoragem de preço e fechamento por PIX.',
    content: [
      'REGRA DOS 3 BLOCOS: Mensagens longas reduzem leitura no WhatsApp. Use no máximo 2 a 3 frases objetivas e termine SEMPRE com uma pergunta fácil de responder.',
      'QUANDO O LEAD PERGUNTA "QUAL O PREÇO?" LOGO DE CARA: Nunca esconda o preço de forma irritante, mas entregue o valor acompanhado do principal resultado e pergunte qual opção encaixa melhor no objetivo dele.',
      'RECUPERAÇÃO DE LEAD SILENCIOSO: Se o lead parou de responder, retome com pergunta de baixo atrito: "Ficou alguma dúvida sobre a condição ou prefere que eu segure o bônus até às 18h?"',
      'FECHAMENTO DIRETO NO CAIXA: Ao identificar sinal de compra ("como funciona para começar?", "aceita PIX?", "quanto fica parcelado?"), pare de explicar teoria e entregue imediatamente o passo de pagamento.',
    ].join('\n\n'),
  },
  {
    id: 'book_objections_master',
    title: 'Manual: Quebra de Objeções Difíceis & Negociação',
    author: 'Playbook de Fechamento Comercial',
    type: 'livro',
    summary: 'Respostas prontas para "tá caro", "vou pensar", "falar com sócio" e "já tenho fornecedor".',
    content: [
      'OBJEÇÃO "ESTÁ CARO": Caro em comparação a quê? Isole se é orçamento total ou percepção de valor. Mostre o retorno obtido logo no primeiro mês e ofereça parcelamento ou condição especial à vista no PIX.',
      'OBJEÇÃO "VOU PENSAR": Em 80% dos casos significa uma dúvida oculta. Pergunte com leveza: "Perfeito! Só para eu te ajudar melhor, o que ainda ficou em aberto — o investimento, o prazo ou como funciona na prática?"',
      'OBJEÇÃO "PRECISO FALAR COM MEU SÓCIO / ESPOSA": Ajude o lead a vender internamente enviando um resumo de 3 linhas com benefício, retorno e garantia.',
      'OBJEÇÃO "DEPOIS EU VEJO": Mostre o custo de adiar e proponha um micro-compromisso hoje com garantia ou reserva de condição.',
    ].join('\n\n'),
  },
];

export const QUICK_SALES_COMMAND_PACKS: ReadonlyArray<{
  label: string;
  category: MascotCommandCategory;
  priority: MascotCommandPriority;
  commandText: string;
}> = [
  {
    label: 'Sempre terminar com pergunta de avanço',
    category: 'fechamento',
    priority: 'critica',
    commandText:
      'Nunca encerre uma resposta sem uma pergunta clara que avance o lead para o pagamento, proposta ou agendamento.',
  },
  {
    label: 'Ancorar valor antes de falar preço',
    category: 'qualificacao',
    priority: 'alta',
    commandText:
      'Antes de informar o preço, conecte a solução ao ganho concreto do cliente e destaque o diferencial ou garantia incluída.',
  },
  {
    label: 'Fechar no PIX assim que houver sinal de compra',
    category: 'fechamento',
    priority: 'critica',
    commandText:
      'Quando o lead demonstrar interesse em fechar, ofereça imediatamente a opção PIX à vista ou cartão parcelado e peça a confirmação para liberar agora.',
  },
  {
    label: 'Respostas curtas de WhatsApp (máx. 3 frases)',
    category: 'abertura',
    priority: 'alta',
    commandText:
      'Escreva como um vendedor humano top no WhatsApp: frases curtas, diretas, sem blocos enormes de texto e sem linguagem robótica.',
  },
];

const PT_STOPWORDS = new Set([
  'para', 'como', 'mais', 'com', 'que', 'uma', 'uns', 'umas', 'dos', 'das', 'nos', 'nas',
  'por', 'pelo', 'pela', 'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa', 'sobre', 'entre',
  'onde', 'quando', 'quem', 'qual', 'quais', 'isso', 'este', 'esta', 'esse', 'essa', 'aqui',
  'muito', 'tambem', 'ainda', 'sempre', 'tudo', 'todos', 'todas', 'cada', 'voce', 'voces',
  'eles', 'elas', 'foi', 'sao', 'sera', 'ser', 'ter', 'tem', 'pode', 'podem', 'fazer',
  'feito', 'melhor', 'novo', 'nova', 'nao', 'sim', 'mas', 'porque', 'pois', 'entao', 'agora',
]);

export function normalizeSearchTokens(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
  const tokens = cleaned
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !PT_STOPWORDS.has(tok));
  return Array.from(new Set(tokens));
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function chunkTextIntoPassages(
  rawText: string,
  options?: { maxChunkChars?: number; maxChunks?: number },
): TrainingMaterialChunk[] {
  const maxChunkChars = Math.max(200, Math.min(1200, options?.maxChunkChars ?? 680));
  const maxChunks = Math.max(1, Math.min(30, options?.maxChunks ?? 24));
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const chunks: TrainingMaterialChunk[] = [];
  let buffer = '';

  const flush = () => {
    const clean = buffer.trim();
    if (!clean || chunks.length >= maxChunks) return;
    chunks.push({
      index: chunks.length,
      text: clean.slice(0, maxChunkChars),
      keywords: normalizeSearchTokens(clean).slice(0, 28),
    });
    buffer = '';
  };

  for (const para of paragraphs) {
    if (chunks.length >= maxChunks) break;
    if (para.length > maxChunkChars) {
      flush();
      for (let pos = 0; pos < para.length && chunks.length < maxChunks; pos += maxChunkChars - 60) {
        const slice = para.slice(pos, pos + maxChunkChars).trim();
        if (slice) {
          chunks.push({
            index: chunks.length,
            text: slice,
            keywords: normalizeSearchTokens(slice).slice(0, 28),
          });
        }
      }
      continue;
    }

    if (!buffer) {
      buffer = para;
    } else if (buffer.length + 2 + para.length <= maxChunkChars) {
      buffer = `${buffer}\n${para}`;
    } else {
      flush();
      buffer = para;
    }
  }
  flush();

  return chunks;
}

export function createDefaultObjections(
  nowIso: string = new Date().toISOString(),
): SalesObjectionPlaybook[] {
  return [
    {
      id: 'obj_caro',
      triggerPhrase: 'Está caro / fora do orçamento',
      triggerKeywords: ['caro', 'preco', 'orcamento', 'grana', 'dinheiro', 'desconto', 'valor'],
      winningResponse:
        'Entendo totalmente olhar o investimento com cuidado. Na prática, nossos clientes recuperam esse valor rapidamente porque param de perder vendas e economizam tempo logo na primeira semana.',
      closingQuestion:
        'Para facilitar hoje, prefere aproveitar a condição à vista no PIX ou parcelar no cartão?',
      enabled: true,
      createdAt: nowIso,
    },
    {
      id: 'obj_pensar',
      triggerPhrase: 'Vou pensar e depois te aviso',
      triggerKeywords: ['pensar', 'depois', 'aviso', 'ver', 'calma', 'semana', 'amanha'],
      winningResponse:
        'Combinado, respeito seu tempo! Geralmente quando alguém pede para pensar é porque ficou um ponto específico em aberto — seja entrega, garantia ou forma de pagamento.',
      closingQuestion:
        'Qual detalhe eu posso te esclarecer agora em 30 segundos para você decidir com segurança?',
      enabled: true,
      createdAt: nowIso,
    },
    {
      id: 'obj_socio',
      triggerPhrase: 'Preciso falar com meu sócio / esposa',
      triggerKeywords: ['socio', 'esposa', 'marido', 'diretor', 'equipe', 'aprovar', 'conversar'],
      winningResponse:
        'Excelente! Para facilitar sua conversa, já posso te mandar um resumo de 3 pontos com o retorno esperado, o prazo e a garantia para vocês validarem rápido.',
      closingQuestion:
        'Quer que eu deixe a condição de hoje pré-reservada até às 18h enquanto você mostra para ele(a)?',
      enabled: true,
      createdAt: nowIso,
    },
    {
      id: 'obj_concorrente',
      triggerPhrase: 'Já tenho fornecedor / já uso outra solução',
      triggerKeywords: ['fornecedor', 'concorrente', 'ja uso', 'ja tenho', 'outro', 'outra'],
      winningResponse:
        'Ótimo sinal, isso mostra que você já valoriza investir nisso. A maioria dos nossos clientes veio justamente buscando mais velocidade no atendimento e melhor retorno no caixa.',
      closingQuestion:
        'Se você pudesse melhorar apenas um resultado do seu fornecedor atual hoje, qual seria?',
      enabled: true,
      createdAt: nowIso,
    },
  ];
}

export function createDefaultMascotSalesBrain(
  tenantId: string,
  companyName?: string,
  nowIso: string = new Date().toISOString(),
): TenantMascotSalesBrain {
  return {
    tenantId,
    profile: {
      mascotName: companyName ? `Mascote Closer ${companyName}`.slice(0, 60) : 'Verdinho Closer',
      mascotId: 'emerald',
      customFaceSpec: '',
      roleTitle: 'Consultor de Vendas & Fechamento',
      aggressionLevel: 'equilibrado',
      salesFrameworks: ['spin_selling', 'ancoragem_preco', 'quebra_objecao_3_passos', 'fechamento_assumido'],
      conversionGoal: 'fechar_pix_agora',
      closingOfferHook:
        'Condição especial para fechamento hoje no PIX ou parcelamento facilitado com suporte completo na implantação.',
      checkoutOrPixInstruction:
        'Quando o cliente confirmar que quer fechar, confirme nome/e-mail e envie imediatamente a chave PIX ou link de pagamento.',
      forbiddenTopics: [
        'Nunca inventar preços, prazos ou descontos que não estejam na base de conhecimento.',
        'Nunca encerrar a conversa sem propor o próximo passo comercial.',
      ],
    },
    commands: [
      {
        id: 'cmd_default_1',
        commandText:
          'Responda sempre de forma humana, objetiva (máximo 3 frases) e conduza o lead do interesse até o pagamento no caixa.',
        priority: 'critica',
        category: 'fechamento',
        active: true,
        createdAt: nowIso,
      },
      {
        id: 'cmd_default_2',
        commandText:
          'Antes de passar apenas o preço seco, reforce o benefício principal e pergunte qual objetivo o cliente quer resolver primeiro.',
        priority: 'alta',
        category: 'qualificacao',
        active: true,
        createdAt: nowIso,
      },
    ],
    materials: [],
    objections: createDefaultObjections(nowIso),
    sparringHistory: [],
    updatedAt: nowIso,
  };
}

export interface RetrievedKnowledgeHit {
  materialId: string;
  materialTitle: string;
  materialType: TrainingMaterialType;
  excerpt: string;
  score: number;
}

export function retrieveRelevantKnowledgePassages(
  materials: MascotTrainingMaterial[],
  queryText: string,
  topK = 4,
): RetrievedKnowledgeHit[] {
  const activeMaterials = materials.filter((m) => m.enabled && m.chunks.length > 0);
  if (activeMaterials.length === 0) return [];

  const queryTokens = normalizeSearchTokens(queryText);
  const hits: RetrievedKnowledgeHit[] = [];

  for (const material of activeMaterials) {
    const titleTokens = new Set(normalizeSearchTokens(material.title));
    for (const chunk of material.chunks) {
      let score = 0;
      if (queryTokens.length === 0) {
        score = chunk.index === 0 ? 1 : 0.2;
      } else {
        const chunkSet = new Set(chunk.keywords);
        for (const q of queryTokens) {
          if (chunkSet.has(q)) score += 3;
          else if (chunk.text.toLowerCase().includes(q)) score += 1.5;
          if (titleTokens.has(q)) score += 2;
        }
      }
      if (score > 0) {
        hits.push({
          materialId: material.id,
          materialTitle: material.title,
          materialType: material.type,
          excerpt: chunk.text,
          score,
        });
      }
    }
  }

  hits.sort((a, b) => b.score - a.score);

  // If query had no direct lexical matches, include first chunk of top 2 active materials so the bot always has core context
  if (hits.length === 0) {
    return activeMaterials.slice(0, Math.min(2, topK)).map((m) => ({
      materialId: m.id,
      materialTitle: m.title,
      materialType: m.type,
      excerpt: m.chunks[0]!.text,
      score: 0.5,
    }));
  }

  // Deduplicate keeping at most 2 passages per material for broad coverage
  const selected: RetrievedKnowledgeHit[] = [];
  const countByMaterial = new Map<string, number>();
  for (const hit of hits) {
    const used = countByMaterial.get(hit.materialId) ?? 0;
    if (used >= 2) continue;
    selected.push(hit);
    countByMaterial.set(hit.materialId, used + 1);
    if (selected.length >= topK) break;
  }

  return selected;
}

export function matchSalesObjections(
  objections: SalesObjectionPlaybook[],
  incomingText: string,
): SalesObjectionPlaybook[] {
  const lower = incomingText
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!lower.trim()) return [];

  return objections
    .filter((obj) => obj.enabled)
    .filter((obj) => {
      const keywords =
        obj.triggerKeywords.length > 0
          ? obj.triggerKeywords
          : normalizeSearchTokens(obj.triggerPhrase);
      return keywords.some((kw) => {
        const cleanKw = kw
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim();
        return cleanKw.length >= 2 && lower.includes(cleanKw);
      });
    })
    .slice(0, 2);
}

const PRIORITY_WEIGHT: Record<MascotCommandPriority, number> = {
  critica: 3,
  alta: 2,
  normal: 1,
};

export function buildMascotSalesBrainPromptBlock(
  brain: TenantMascotSalesBrain | null | undefined,
  incomingMessage = '',
): {
  promptBlock: string;
  citedMaterialTitles: string[];
  matchedObjections: string[];
  appliedCommandsCount: number;
} {
  if (!brain || brain.profile.enabled === false) {
    return {
      promptBlock: '',
      citedMaterialTitles: [],
      matchedObjections: [],
      appliedCommandsCount: 0,
    };
  }

  const lines: string[] = [];
  const { profile } = brain;

  const goalSpec = CONVERSION_GOAL_CATALOG.find((g) => g.id === profile.conversionGoal);
  const aggressionDirective =
    profile.aggressionLevel === 'closer_agressivo'
      ? 'Postura de fechamento: Closer de alta conversão — seja assertivo, conduza ativamente para o pagamento/fechamento hoje sem perder a educação.'
      : profile.aggressionLevel === 'consultivo'
        ? 'Postura de fechamento: Consultivo — diagnostique bem a necessidade, gere alta confiança e convide para o próximo passo sem pressão excessiva.'
        : 'Postura de fechamento: Equilibrado — combine empatia consultiva com condução objetiva para fechar o negócio.';

  lines.push('=== CÉREBRO ADESTRADO DO MASCOTE VENDEDOR (MÁQUINA DE CONVERSÃO) ===');
  lines.push(`Identidade do Mascote: ${profile.mascotName} — ${profile.roleTitle}.`);
  lines.push(aggressionDirective);
  if (goalSpec) {
    lines.push(goalSpec.directive);
  }

  const activeFrameworks = SALES_FRAMEWORK_CATALOG.filter((f) =>
    profile.salesFrameworks.includes(f.id),
  );
  if (activeFrameworks.length > 0) {
    lines.push('Frameworks de Vendas Ativos:');
    for (const fw of activeFrameworks) {
      lines.push(`- ${fw.name}: ${fw.promptDirective}`);
    }
  }

  if (profile.closingOfferHook.trim()) {
    lines.push(`Gancho / Condição de Fechamento: ${profile.closingOfferHook.trim()}`);
  }
  if (profile.checkoutOrPixInstruction.trim()) {
    lines.push(`Instrução de Caixa / PIX / Checkout: ${profile.checkoutOrPixInstruction.trim()}`);
  }

  const activeCommands = [...brain.commands]
    .filter((c) => c.active && c.commandText.trim())
    .sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority])
    .slice(0, 12);

  if (activeCommands.length > 0) {
    lines.push('Ordens Diretas do Dono (OBRIGATÓRIO OBEDECER):');
    for (const cmd of activeCommands) {
      lines.push(`- [${cmd.priority.toUpperCase()} / ${cmd.category}] ${cmd.commandText.trim()}`);
    }
  }

  const matchedObjs = matchSalesObjections(brain.objections, incomingMessage);
  if (matchedObjs.length > 0) {
    lines.push('Objeção Detectada na Mensagem Atual — Use Este Argumento de Quebra:');
    for (const obj of matchedObjs) {
      lines.push(`- Gatilho ("${obj.triggerPhrase}"): ${obj.winningResponse}`);
      if (obj.closingQuestion.trim()) {
        lines.push(`  Pergunta de fechamento sugerida: ${obj.closingQuestion.trim()}`);
      }
    }
  }

  const retrievedHits = retrieveRelevantKnowledgePassages(brain.materials, incomingMessage, 4);
  if (retrievedHits.length > 0) {
    lines.push('Base de Inteligência Absorvida (Livros, Arquivos, Sites e Textos do Tenant):');
    for (const hit of retrievedHits) {
      lines.push(`- [${hit.materialType.toUpperCase()}] ${hit.materialTitle}: ${hit.excerpt}`);
    }
  }

  if (profile.forbiddenTopics.length > 0) {
    lines.push('Limites e Guardrails Invioláveis:');
    for (const rule of profile.forbiddenTopics.slice(0, 8)) {
      if (rule.trim()) lines.push(`- ${rule.trim()}`);
    }
  }

  lines.push('=== FIM DO CÉREBRO DO MASCOTE VENDEDOR ===');

  return {
    promptBlock: lines.join('\n'),
    citedMaterialTitles: Array.from(new Set(retrievedHits.map((h) => h.materialTitle))),
    matchedObjections: matchedObjs.map((o) => o.triggerPhrase),
    appliedCommandsCount: activeCommands.length,
  };
}

export function analyzeSparringConversionSignals(
  replyText: string,
  matchedObjectionsCount: number,
): SparringTurnRecord['conversionSignals'] {
  const clean = replyText.trim();
  const lower = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const hasAdvancingQuestion = clean.includes('?');
  const hasClosingCta =
    /(pix|checkout|link|parcel|fechar|garantir|agendar|horario|confirmar|proposta|comecar|hoje|reservar)/i.test(
      lower,
    );
  const addressedObjection =
    matchedObjectionsCount === 0 ||
    /(entendo|compreendo|retorno|garantia|valor|parcel|investimento|economia|resultado|beneficio|resumo)/i.test(
      lower,
    );
  const conciseForWhatsapp = clean.length > 20 && clean.length <= 520;

  return {
    addressedObjection,
    hasClosingCta,
    hasAdvancingQuestion,
    conciseForWhatsapp,
  };
}

export function computeMascotReadiness(brain: TenantMascotSalesBrain): MascotReadinessReport {
  const activeMaterials = brain.materials.filter((m) => m.enabled);
  const totalChunks = activeMaterials.reduce((acc, m) => acc + m.chunks.length, 0);
  const totalWords = activeMaterials.reduce((acc, m) => acc + m.wordCount, 0);
  const activeCommands = brain.commands.filter((c) => c.active).length;
  const activeObjections = brain.objections.filter((o) => o.enabled).length;

  const items: MascotReadinessItem[] = [
    {
      id: 'persona_offer',
      label: 'Identidade e oferta de fechamento configuradas',
      done:
        brain.profile.mascotName.trim().length >= 2 &&
        brain.profile.closingOfferHook.trim().length >= 10 &&
        brain.profile.checkoutOrPixInstruction.trim().length >= 10,
      detail: 'Nome do mascote, oferta principal e instrução de PIX/checkout.',
    },
    {
      id: 'commands',
      label: 'Pelo menos 3 ordens diretas ativas',
      done: activeCommands >= 3,
      detail: `${activeCommands} ordem(ns) ativa(s) no cérebro.`,
    },
    {
      id: 'materials',
      label: 'Livros, arquivos, sites ou textos absorvidos',
      done: activeMaterials.length >= 1,
      detail: `${activeMaterials.length} material(is) · ${totalChunks} trechos indexados.`,
    },
    {
      id: 'objections',
      label: 'Quebra de objeções calibrada (mín. 3)',
      done: activeObjections >= 3,
      detail: `${activeObjections} objeção(ões) prontas para rebater.`,
    },
    {
      id: 'sparring',
      label: 'Validado na Arena de Conversão',
      done: brain.sparringHistory.length >= 1,
      detail: `${brain.sparringHistory.length} simulação(ões) realizada(s).`,
    },
  ];

  return {
    completedCount: items.filter((i) => i.done).length,
    totalCount: items.length,
    totalMaterials: activeMaterials.length,
    totalChunks,
    totalWords,
    activeCommands,
    activeObjections,
    items,
  };
}

/**
 * Safe text extractor for uploaded files (UTF-8 text, Markdown, CSV, JSON, HTML, and basic PDF text streams).
 */
export function extractReadableTextFromUploadedFile(params: {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): { text: string; detectedFormat: string } {
  const lowerName = params.fileName.toLowerCase();
  const lowerMime = params.mimeType.toLowerCase();

  if (lowerName.endsWith('.pdf') || lowerMime.includes('pdf')) {
    const latin1 = params.buffer.toString('latin1');
    const extractedParts: string[] = [];
    // Extract literal strings inside PDF text blocks (...) Tj / TJ
    const regex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|'|")/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(latin1)) !== null && extractedParts.length < 4000) {
      const cleaned = match[1]!
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, ' ')
        .replace(/\\t/g, ' ')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\\/g, '\\')
        .trim();
      if (cleaned.length >= 2 && /[a-zA-ZÀ-ÿ0-9]/.test(cleaned)) {
        extractedParts.push(cleaned);
      }
    }
    const joined = extractedParts.join(' ').replace(/\s+/g, ' ').trim();
    if (joined.length >= 40) {
      return { text: joined.slice(0, 60_000), detectedFormat: 'PDF (texto extraído)' };
    }
    // Fallback printable text extraction
    const fallback = params.buffer
      .toString('utf8')
      .replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      text: fallback.slice(0, 60_000),
      detectedFormat: 'PDF (extração direta)',
    };
  }

  let rawText = params.buffer.toString('utf8');
  if (lowerName.endsWith('.html') || lowerName.endsWith('.htm') || lowerMime.includes('html')) {
    rawText = rawText
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return { text: rawText.slice(0, 60_000), detectedFormat: 'HTML' };
  }

  if (lowerName.endsWith('.json') || lowerMime.includes('json')) {
    try {
      const parsed = JSON.parse(rawText);
      return {
        text: JSON.stringify(parsed, null, 2).slice(0, 60_000),
        detectedFormat: 'JSON',
      };
    } catch {
      return { text: rawText.slice(0, 60_000), detectedFormat: 'JSON (bruto)' };
    }
  }

  return {
    text: rawText.replace(/\u0000/g, '').trim().slice(0, 60_000),
    detectedFormat: lowerName.endsWith('.md')
      ? 'Markdown'
      : lowerName.endsWith('.csv')
        ? 'CSV'
        : 'Texto',
  };
}
