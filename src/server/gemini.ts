import { GoogleGenAI, Type } from '@google/genai';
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
    `Dados do lead: ${lead.name}, categoria ${lead.category}, valor estimado ${formatBRL(lead.creditAmount)} em ${lead.termMonths} meses, estágio ${lead.stage}.`,
    lead.notes ? `Observações: ${lead.notes}` : '',
    input.tenantIntelligenceBlock || '',
    input.catalogPromptBlock || '',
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

