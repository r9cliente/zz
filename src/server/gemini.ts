import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { BotSettings, Lead, TtsVoiceName, TtsVoiceTone } from '../shared/consortium.js';
import { buildTtsSpeechStyle, formatBRL } from '../shared/consortium.js';
import {
  getCategoriesForNiche,
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_TONE_LABELS,
  validateCustomTemplateInput,
  type TemplateCategory,
  type TemplateTone,
  type WhatsAppMessageTemplate,
} from '../shared/messageTemplates.js';
import type { NicheId } from '../shared/niches.js';
import type {
  ExtractedVisualProduct,
  VisualImageQuality,
} from '../shared/visualProductMatch.js';
import { adjustWavSpeed, convertAudioToWav, extensionFromMime } from './media.js';

function getApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.GEMINI_KEY;
}

export function hasGeminiKey(): boolean {
  return Boolean(getApiKey());
}

let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error(
      'Nenhuma chave do Google Gemini configurada. Cadastre sua chave na aba Chaves de API para ativar respostas, transcrição e voz da IA.',
    );
  }
  if (!cachedAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

function getTtsClient(): GoogleGenAI {
  getAiClient();
  if (!cachedTtsAi) {
    throw new Error('Cliente TTS Gemini não inicializado.');
  }
  return cachedTtsAi;
}

export async function transcribeAudioBuffer(
  audioBuffer: Buffer,
  mimeType: string,
): Promise<string> {
  const ai = getAiClient();
  const ext = extensionFromMime(mimeType);
  const converted = await convertAudioToWav(audioBuffer, ext);

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: converted.mimeType,
            data: converted.buffer.toString('base64'),
          },
        },
        {
          text: 'Transcreva fielmente este áudio em português do Brasil, sem adicionar comentários extras.',
        },
      ],
    },
  });

  const transcript = response.text?.trim();
  if (!transcript) {
    throw new Error('Não foi possível transcrever o áudio recebido.');
  }
  return transcript;
}

export async function generateMultimodalConsortiumReply(
  lead: Lead,
  settings: BotSettings,
  input: {
    text?: string;
    imageBuffer?: Buffer;
    imageMimeType?: string;
    audioTranscript?: string;
    catalogPromptBlock?: string;
    tenantIntelligenceBlock?: string;
    commanderInstructionsBlock?: string;
  },
): Promise<string> {
  const ai = getAiClient();

  const historyLines = lead.messages
    .filter((m) => !m.isInternalNote)
    .slice(-8)
    .map((m) => {
      const label = m.sender === 'cliente' ? 'Cliente' : 'Consultor';
      const extra =
        m.mediaType === 'audio' && m.transcript
          ? `[Áudio transcrito]: ${m.transcript}`
          : m.mediaType === 'image'
            ? `[Imagem enviada] ${m.text}`
            : m.text;
      return `${label}: ${extra}`;
    })
    .join('\n');

  const incomingSummary = [
    input.audioTranscript ? `Transcrição do áudio enviado pelo cliente: "${input.audioTranscript}"` : '',
    input.text ? `Mensagem/legenda do cliente: "${input.text}"` : '',
    input.imageBuffer
      ? 'O cliente anexou uma imagem. Analise atentamente os detalhes visuais relevantes para avançar a venda.'
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const promptText = [
    `Nicho: ${settings.botNiche}`,
    `Dados do lead: ${lead.name}, categoria ${lead.category}, valor estimado ${formatBRL(lead.creditAmount)} em ${lead.termMonths}x, estágio ${lead.stage}.`,
    lead.notes ? `Observações: ${lead.notes}` : '',
    input.tenantIntelligenceBlock || '',
    input.catalogPromptBlock || '',
    input.commanderInstructionsBlock || '',
    'Histórico recente:',
    historyLines || '(início da conversa)',
    incomingSummary || 'Nova interação do cliente.',
    'Responda em português do Brasil, em no máximo 3 frases objetivas e humanas de WhatsApp, sem markdown pesado.',
  ]
    .filter(Boolean)
    .join('\n');

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (input.imageBuffer && input.imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: input.imageMimeType.split(';')[0]?.trim() || 'image/jpeg',
        data: input.imageBuffer.toString('base64'),
      },
    });
  }
  parts.push({ text: promptText });

  const model =
    settings.geminiModel &&
    !settings.geminiModel.startsWith('gemini-1.') &&
    !settings.geminiModel.startsWith('gemini-2.0')
      ? settings.geminiModel
      : 'gemini-4-hydrogen';

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config: {
      systemInstruction: settings.systemPrompt,
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('O modelo Gemini retornou uma resposta vazia.');
  }
  return text;
}

export async function synthesizeSpeechWav(
  text: string,
  voiceName: TtsVoiceName = 'Kore',
  tone: TtsVoiceTone = 'consultivo',
  speed = 1.0,
): Promise<Buffer> {
  const ttsAi = getTtsClient();
  const cleanText = text.replace(/[*_`#]/g, '').trim().slice(0, 600);
  const style = buildTtsSpeechStyle(tone, speed);

  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: cleanText,
            speechMetadata: {
              style,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('O modelo TTS não retornou dados de áudio.');
  }
  const rawWav = Buffer.from(base64Audio, 'base64');
  return adjustWavSpeed(rawWav, speed);
}

export async function generateSuperAdminExecutiveBriefing(contextPrompt: string): Promise<{
  headline: string;
  executiveSummary: string;
  topPriorities: string[];
}> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: contextPrompt,
    config: {
      systemInstruction:
        'Você é a Diretora de Operações IA (Funcionária de IA Executiva) do Super Admin de um SaaS de WhatsApp IA. Responda em português do Brasil de forma objetiva, confiável e orientada a receita (MRR), retenção (anti-churn), estabilidade e upsell. Retorne estritamente JSON conforme o schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: {
            type: Type.STRING,
            description: 'Manchete executiva curta de 1 frase resumindo o estado real da operação.',
          },
          executiveSummary: {
            type: Type.STRING,
            description: 'Resumo gerencial de 2 a 3 frases com números reais de MRR, risco e oportunidades.',
          },
          topPriorities: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Lista de 2 a 4 prioridades concretas em ordem de impacto financeiro/operacional.',
          },
        },
        required: ['headline', 'executiveSummary', 'topPriorities'],
      },
    },
  });

  const raw = (response.text ?? '').trim();
  if (!raw) {
    throw new Error('O modelo Gemini retornou um briefing executivo vazio.');
  }
  const parsed = JSON.parse(raw) as {
    headline?: string;
    executiveSummary?: string;
    topPriorities?: unknown[];
  };
  return {
    headline: String(parsed.headline || 'Auditoria executiva concluída').slice(0, 220),
    executiveSummary: String(parsed.executiveSummary || '').slice(0, 900),
    topPriorities: Array.isArray(parsed.topPriorities)
      ? parsed.topPriorities.map((p) => String(p)).filter(Boolean).slice(0, 5)
      : [],
  };
}

export async function answerSuperAdminExecutiveQuestion(
  contextPrompt: string,
  question: string,
): Promise<string> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `CONTEXTO ATUAL DA OPERAÇÃO SAAS:\n${contextPrompt}`,
      `\nPERGUNTA DO SUPER ADMIN:\n${question.trim()}`,
    ].join('\n'),
    config: {
      systemInstruction:
        'Você é o Funcionário de IA Executivo do Super Admin da plataforma ZapSaaSPro. Responda em português do Brasil, de forma direta, confiável e com números exatos do contexto fornecido. Quando sugerir uma ação (renovar, suspender, aprovar comissão ou fazer upgrade), mencione o nome exato do cliente/parceiro e o impacto em R$. Nunca invente dados fora do contexto.',
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('O Funcionário de IA do Super Admin não retornou resposta.');
  }
  return text;
}

export async function generateWhatsAppTemplateWithAi(params: {
  brief: string;
  tone: TemplateTone;
  preferredCategory?: TemplateCategory;
  companyName: string;
  nicheId: NicheId;
  nicheName: string;
  nicheSector: string;
  nicheTagline: string;
  companyDossier?: string;
  tenantApiKey?: string;
}): Promise<{ template: WhatsAppMessageTemplate; modelUsed: string }> {
  const ai = params.tenantApiKey
    ? new GoogleGenAI({
        apiKey: params.tenantApiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : getAiClient();

  const allowedCategories = getCategoriesForNiche(params.nicheId);
  const categoryGuide = allowedCategories
    .map((cat) => `- ${cat}: ${TEMPLATE_CATEGORY_LABELS[cat]}`)
    .join('\n');

  const ethicsRule =
    params.nicheId === 'advocacia'
      ? 'Mantenha sobriedade, caráter informativo e zero promessa de resultado (compatível com Provimento 205/2021 OAB).'
      : params.nicheId === 'clinica'
        ? 'Mantenha linguagem acolhedora, ética e sem sensacionalismo (compatível com CRO/CFM).'
        : 'Use linguagem profissional, clara e natural do setor informado. NUNCA mencione OAB, CRO, advocacia ou odontologia.';

  const modelUsed = 'gemini-4-hydrogen';
  const prompt = [
    `EMPRESA DO TENANT: ${params.companyName}`,
    `NICHO ATIVO: ${params.nicheName} (${params.nicheSector})`,
    `PROPOSTA DO NICHO: ${params.nicheTagline}`,
    params.companyDossier ? `CONTEXTO DA EMPRESA:\n${params.companyDossier.slice(0, 1200)}` : '',
    `TOM DESEJADO: ${TEMPLATE_TONE_LABELS[params.tone]}`,
    params.preferredCategory
      ? `CATEGORIA PREFERIDA PELO USUÁRIO: ${params.preferredCategory} (${TEMPLATE_CATEGORY_LABELS[params.preferredCategory]})`
      : 'CATEGORIA: Escolha a categoria mais adequada da lista permitida abaixo.',
    `CATEGORIAS PERMITIDAS PARA ESTE NICHO:\n${categoryGuide}`,
    `PEDIDO BREVE DO USUÁRIO:\n"${params.brief}"`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await ai.models.generateContent({
    model: modelUsed,
    contents: prompt,
    config: {
      systemInstruction: [
        'Você é um especialista sênior em copywriting operacional e atendimento via WhatsApp no Brasil.',
        'Crie UM modelo de mensagem WhatsApp pronto para uso, 100% aderente à empresa e ao nicho do tenant informado.',
        'Regras obrigatórias:',
        '1. Escreva em português do Brasil, natural, humano e escaneável para leitura no celular (use *negrito* do WhatsApp e quebras de linha limpas, sem markdown de títulos #).',
        '2. Use variáveis dinâmicas entre chaves duplas em snake_case minúsculo, como {{cliente}}, {{empresa}} e campos práticos do pedido (ex: {{potencia_kwp}}, {{data_visita}}, {{valor_pix}}).',
        '3. Retorne o campo "variables" contendo todas as variáveis usadas no corpo, cada uma com key (exatamente igual ao texto dentro de {{}}), label amigável em português e example realista para o nicho.',
        `4. ${ethicsRule}`,
        '5. Nunca invente outro nicho e nunca use termos de setores diferentes do nicho ativo.',
        '6. Retorne estritamente o JSON no schema solicitado.',
      ].join('\n'),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Título curto e direto do modelo (máx. 80 caracteres).',
          },
          category: {
            type: Type.STRING,
            description: `Um dos códigos permitidos: ${allowedCategories.join(', ')}`,
          },
          timingHint: {
            type: Type.STRING,
            description: 'Quando enviar essa mensagem (ex: Logo após aprovação da concessionária).',
          },
          recommendedUse: {
            type: Type.STRING,
            description: 'Objetivo prático da mensagem em 1 frase curta.',
          },
          body: {
            type: Type.STRING,
            description: 'Texto pronto da mensagem de WhatsApp usando {{variaveis}} em snake_case.',
          },
          variables: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING },
                label: { type: Type.STRING },
                example: { type: Type.STRING },
              },
              required: ['key', 'label', 'example'],
            },
            description: 'Lista das variáveis {{...}} utilizadas no corpo da mensagem.',
          },
        },
        required: ['title', 'category', 'timingHint', 'recommendedUse', 'body', 'variables'],
      },
    },
  });

  const raw = (response.text ?? '').trim();
  if (!raw) {
    throw new Error('O modelo Gemini retornou uma resposta vazia ao criar o modelo.');
  }

  let parsed: {
    title?: string;
    category?: string;
    timingHint?: string;
    recommendedUse?: string;
    body?: string;
    variables?: Array<{ key?: string; label?: string; example?: string }>;
  };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Não foi possível interpretar o modelo estruturado retornado pela IA.');
  }

  const rawCategory = String(parsed.category || '').trim() as TemplateCategory;
  const resolvedCategory: TemplateCategory =
    params.preferredCategory && allowedCategories.includes(params.preferredCategory)
      ? params.preferredCategory
      : allowedCategories.includes(rawCategory)
        ? rawCategory
        : allowedCategories[0] ?? 'boas_vindas';

  const sanitizedVariables = Array.isArray(parsed.variables)
    ? parsed.variables
        .map((v) => ({
          key: String(v?.key || '')
            .replace(/^\{\{|\}\}$/g, '')
            .trim()
            .toLowerCase(),
          label: String(v?.label || '').trim(),
          example: String(v?.example || '').trim(),
        }))
        .filter((v) => v.key.length > 0)
    : [];

  const check = validateCustomTemplateInput({
    title: String(parsed.title || 'Novo modelo WhatsApp').slice(0, 100),
    body: String(parsed.body || '').slice(0, 2000),
    nicheId: params.nicheId,
    audience: params.nicheId,
    category: resolvedCategory,
    timingHint: String(parsed.timingHint || 'Envio sob demanda no WhatsApp').slice(0, 120),
    recommendedUse: String(
      parsed.recommendedUse || `Modelo gerado com IA para ${params.nicheName}.`,
    ).slice(0, 200),
    ethicsNote: `Gerado com IA · ${params.nicheName}`,
    variables: sanitizedVariables,
    aiGenerated: true,
  });

  if (!check.valid) {
    throw new Error(`Modelo gerado pela IA ficou inválido: ${check.error}`);
  }

  return {
    template: {
      ...check.template,
      id: `tpl-ai-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      isCustom: true,
      aiGenerated: true,
    },
    modelUsed,
  };
}

export async function analyzeEcommerceProductPhoto(params: {
  imageBase64: string;
  mimeType: string;
  customerNote?: string;
}): Promise<{ extracted: ExtractedVisualProduct; modelUsed: string }> {
  const ai = getAiClient();
  const modelUsed = 'gemini-4-hydrogen';

  const promptLines = [
    'Analise esta imagem enviada por um cliente de e-commerce no WhatsApp perguntando se a loja tem o produto.',
    params.customerNote
      ? `Mensagem/legenda enviada pelo cliente junto com a foto: "${params.customerNote}"`
      : 'O cliente enviou apenas a foto perguntando se há o produto em estoque.',
    'Extraia os atributos visuais e técnicos reais observados na foto para cruzar com um catálogo de estoque externo.',
    'Se houver etiqueta, placa técnica, SKU ou código legível na imagem, transcreva exatamente em ocrTextOrCode.',
    'Se a foto estiver muito escura, borrada, cortada ou sem produto identificável, marque imageQuality como "blurry" e confidence abaixo de 40 — NUNCA invente detalhes que não estejam visíveis.',
  ];

  const response = await ai.models.generateContent({
    model: modelUsed,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.imageBase64,
          },
        },
        {
          text: promptLines.join('\n'),
        },
      ],
    },
    config: {
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
      systemInstruction:
        'Você é um motor de visão computacional para e-commerce brasileiro (WhatsApp Commerce). Analise fotos de produtos, prints de inspiração e etiquetas técnicas com precisão, em português do Brasil. Retorne estritamente JSON no schema especificado, sem inventar marcas ou códigos que não estejam na imagem.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          productName: {
            type: Type.STRING,
            description: 'Descrição objetiva do produto visto na foto em português do Brasil.',
          },
          category: {
            type: Type.STRING,
            description:
              'Categoria principal do produto (ex: Vestuário, Couro & Acessórios, Mobiliário & Decoração, Automação Industrial, Calçados, Eletrônicos, Casa).',
          },
          brandOrStyle: {
            type: Type.STRING,
            description: 'Estilo visual ou marca visível na foto (vazio se não houver).',
          },
          dominantColors: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Lista de 1 a 4 cores predominantes em português.',
          },
          materialOrFinish: {
            type: Type.STRING,
            description: 'Material ou acabamento perceptível (ex: linho, couro, bouclé, madeira carvalho, metal).',
          },
          technicalSpecs: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Detalhes estruturais ou especificações técnicas visíveis (ex: 380V, 5kW, alça ajustável, encosto curvo).',
          },
          ocrTextOrCode: {
            type: Type.STRING,
            description: 'Código SKU, referência ou texto de etiqueta/placa lido na foto via OCR (vazio se não existir).',
          },
          keywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'De 3 a 8 palavras-chave curtas em português para busca no estoque.',
          },
          confidence: {
            type: Type.INTEGER,
            description: 'Nível de confiança visual de 0 a 100.',
          },
          imageQuality: {
            type: Type.STRING,
            description: 'Qualidade da foto: "clear", "partial" ou "blurry".',
          },
          imageQualityNote: {
            type: Type.STRING,
            description: 'Observação breve de 1 frase sobre nitidez, iluminação e o que foi identificado.',
          },
        },
        required: [
          'productName',
          'category',
          'brandOrStyle',
          'dominantColors',
          'materialOrFinish',
          'technicalSpecs',
          'ocrTextOrCode',
          'keywords',
          'confidence',
          'imageQuality',
          'imageQualityNote',
        ],
      },
    },
  });

  const raw = (response.text ?? '').trim();
  if (!raw) {
    throw new Error('O modelo Gemini Vision retornou uma resposta vazia.');
  }

  let parsed: Partial<ExtractedVisualProduct>;
  try {
    parsed = JSON.parse(raw) as Partial<ExtractedVisualProduct>;
  } catch {
    throw new Error('Não foi possível interpretar o retorno estruturado da análise visual.');
  }

  const rawQuality = String(parsed.imageQuality || 'partial').toLowerCase();
  const imageQuality: VisualImageQuality =
    rawQuality === 'clear' || rawQuality === 'blurry' || rawQuality === 'partial'
      ? rawQuality
      : 'partial';

  const extracted: ExtractedVisualProduct = {
    productName: String(parsed.productName || 'Produto enviado por foto').trim().slice(0, 140),
    category: String(parsed.category || 'Geral').trim().slice(0, 80),
    brandOrStyle: String(parsed.brandOrStyle || '').trim().slice(0, 80),
    dominantColors: Array.isArray(parsed.dominantColors)
      ? parsed.dominantColors.map((c) => String(c).trim()).filter(Boolean).slice(0, 5)
      : [],
    materialOrFinish: String(parsed.materialOrFinish || '').trim().slice(0, 120),
    technicalSpecs: Array.isArray(parsed.technicalSpecs)
      ? parsed.technicalSpecs.map((s) => String(s).trim()).filter(Boolean).slice(0, 6)
      : [],
    ocrTextOrCode: String(parsed.ocrTextOrCode || '').trim().slice(0, 80),
    keywords: Array.isArray(parsed.keywords)
      ? parsed.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 10)
      : [],
    confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0))),
    imageQuality,
    imageQualityNote: String(
      parsed.imageQualityNote || 'Imagem analisada via visão computacional multimodal.',
    )
      .trim()
      .slice(0, 220),
  };

  return { extracted, modelUsed };
}


