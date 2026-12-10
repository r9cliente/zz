import { GoogleGenAI } from '@google/genai';
import type { BotSettings, Lead, TtsVoiceName, TtsVoiceTone } from '../shared/consortium.js';
import { buildTtsSpeechStyle, formatBRL } from '../shared/consortium.js';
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
