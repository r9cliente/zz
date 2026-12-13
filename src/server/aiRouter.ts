import { GoogleGenAI } from '@google/genai';
import OpenAI from 'openai';
import {
  AI_PROVIDER_MAP,
  sortKeysForFailover,
  validateCustomProviderUrl,
  type TenantAiKeyPublic,
} from '../shared/aiProviders.js';
import {
  buildTtsSpeechStyle,
  formatBRL,
  type BotSettings,
  type Lead,
  type TtsVoiceName,
  type TtsVoiceTone,
} from '../shared/consortium.js';
import {
  buildBusinessCatalogPromptBlock,
  type CatalogProduct,
  type CatalogSalesConfig,
} from '../shared/catalog.js';
import {
  buildTenantIntelligencePromptBlock,
  type TenantKnowledgeBase,
} from '../shared/tenantKnowledge.js';
import {
  generateMultimodalConsortiumReply as generateEnvGeminiReply,
  hasGeminiKey,
  synthesizeSpeechWav as synthesizeEnvGeminiSpeech,
  transcribeAudioBuffer as transcribeEnvGeminiAudio,
} from './gemini.js';
import { getTenantKeySecret } from './keyVault.js';
import { adjustWavSpeed, convertAudioToWav, extensionFromMime } from './media.js';
import { assertPublicHttpsEndpoint } from './networkGuard.js';

export interface BusinessCatalogPromptInput {
  isBusinessAccount: boolean;
  businessProfileName?: string;
  items: CatalogProduct[];
  config: CatalogSalesConfig;
}

function buildConversationPrompt(
  lead: Lead,
  settings: BotSettings,
  input: {
    text?: string;
    hasImage: boolean;
    audioTranscript?: string;
    businessCatalog?: BusinessCatalogPromptInput;
    tenantKnowledge?: TenantKnowledgeBase;
    commanderInstructionsBlock?: string;
  },
): string {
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
    input.hasImage
      ? 'O cliente anexou uma imagem. Analise os detalhes visuais relevantes para avançar o atendimento comercial.'
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const intelligenceBlock = buildTenantIntelligencePromptBlock(
    settings.companyName || settings.botNiche,
    input.tenantKnowledge,
  );

  const catalogBlock = input.businessCatalog
    ? buildBusinessCatalogPromptBlock({
        isBusinessAccount: input.businessCatalog.isBusinessAccount,
        businessProfileName: input.businessCatalog.businessProfileName,
        items: input.businessCatalog.items,
        config: input.businessCatalog.config,
        lead,
        incomingText: input.text || input.audioTranscript,
      })
    : '';

  return [
    `Empresa: ${settings.companyName || settings.botNiche}`,
    `Nicho: ${settings.botNiche}`,
    `Lead: ${lead.name}, categoria ${lead.category}, valor estimado ${formatBRL(lead.creditAmount)} em ${lead.termMonths}x, etapa ${lead.stage}.`,
    lead.notes ? `Observações: ${lead.notes}` : '',
    intelligenceBlock,
    catalogBlock,
    input.commanderInstructionsBlock || '',
    'Histórico recente:',
    historyLines || '(início da conversa)',
    incomingSummary || 'Nova interação do cliente.',
    'Responda em português do Brasil, em no máximo 3 frases diretas e naturais para WhatsApp, sem markdown pesado.',
  ]
    .filter(Boolean)
    .join('\n');
}

async function resolveOpenAiCompatibleBaseUrl(keyMeta: TenantAiKeyPublic): Promise<string> {
  const spec = AI_PROVIDER_MAP[keyMeta.providerId];
  if (keyMeta.providerId === 'custom' || keyMeta.baseUrl) {
    const check = validateCustomProviderUrl(keyMeta.baseUrl || spec.defaultBaseUrl || '');
    if (!check.valid) {
      throw new Error(check.error);
    }
    await assertPublicHttpsEndpoint(check.normalizedUrl, {
      label: 'URL do provedor de IA',
    });
    return check.normalizedUrl;
  }
  return spec.defaultBaseUrl || 'https://api.openai.com/v1';
}

async function callSingleProviderForReply(
  keyMeta: TenantAiKeyPublic,
  apiKey: string,
  lead: Lead,
  settings: BotSettings,
  input: {
    text?: string;
    imageBuffer?: Buffer;
    imageMimeType?: string;
    audioTranscript?: string;
    businessCatalog?: BusinessCatalogPromptInput;
    tenantKnowledge?: TenantKnowledgeBase;
    commanderInstructionsBlock?: string;
  },
): Promise<string> {
  const promptText = buildConversationPrompt(lead, settings, {
    text: input.text,
    hasImage: Boolean(input.imageBuffer),
    audioTranscript: input.audioTranscript,
    businessCatalog: input.businessCatalog,
    tenantKnowledge: input.tenantKnowledge,
    commanderInstructionsBlock: input.commanderInstructionsBlock,
  });

  if (keyMeta.providerId === 'gemini') {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (input.imageBuffer && input.imageMimeType) {
      parts.push({
        inlineData: {
          mimeType: input.imageMimeType.split(';')[0]?.trim() || 'image/jpeg',
          data: input.imageBuffer.toString('base64'),
        },
      });
    }
    parts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: keyMeta.model || 'gemini-4-hydrogen',
      contents: { parts },
      config: { systemInstruction: settings.systemPrompt },
    });
    const out = response.text?.trim();
    if (!out) throw new Error('Resposta vazia retornada pelo Gemini.');
    return out;
  }

  if (keyMeta.providerId === 'anthropic') {
    const contentBlocks: Array<Record<string, unknown>> = [];
    if (input.imageBuffer && input.imageMimeType) {
      contentBlocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: input.imageMimeType.split(';')[0]?.trim() || 'image/jpeg',
          data: input.imageBuffer.toString('base64'),
        },
      });
    }
    contentBlocks.push({ type: 'text', text: promptText });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: keyMeta.model || 'claude-sonnet-4-20250514',
          max_tokens: 450,
          system: settings.systemPrompt,
          messages: [{ role: 'user', content: contentBlocks }],
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => resp.statusText);
        throw new Error(`Anthropic HTTP ${resp.status}: ${errText.slice(0, 140)}`);
      }
      const data = (await resp.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const out = data.content?.find((b) => b.type === 'text')?.text?.trim();
      if (!out) throw new Error('Resposta vazia retornada pela Anthropic.');
      return out;
    } finally {
      clearTimeout(timer);
    }
  }

  // OpenAI & OpenAI-compatible providers (openai, groq, openrouter, deepseek, mistral, xai, custom)
  const baseURL = await resolveOpenAiCompatibleBaseUrl(keyMeta);
  const client = new OpenAI({
    apiKey,
    baseURL,
    timeout: 20000,
    maxRetries: 1,
  });

  const spec = AI_PROVIDER_MAP[keyMeta.providerId];
  const userContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] | string =
    input.imageBuffer && input.imageMimeType && spec.supportsVision
      ? [
          {
            type: 'image_url',
            image_url: {
              url: `data:${input.imageMimeType.split(';')[0]?.trim() || 'image/jpeg'};base64,${input.imageBuffer.toString('base64')}`,
            },
          },
          { type: 'text', text: promptText },
        ]
      : promptText;

  const completion = await client.chat.completions.create({
    model: keyMeta.model || spec.defaultModel,
    messages: [
      { role: 'system', content: settings.systemPrompt },
      { role: 'user', content: userContent },
    ],
    max_tokens: 450,
  });

  const out = completion.choices[0]?.message?.content?.trim();
  if (!out) throw new Error(`Resposta vazia retornada por ${spec.name}.`);
  return out;
}

export function hasAnyAiConfiguredForTenant(tenantKeys: TenantAiKeyPublic[]): boolean {
  const hasEnabledTenantKey = tenantKeys.some((k) => k.enabled && Boolean(getTenantKeySecret(k.id)));
  return hasEnabledTenantKey || hasGeminiKey();
}

export async function generateTenantAwareReply(
  tenantKeys: TenantAiKeyPublic[],
  lead: Lead,
  settings: BotSettings,
  input: {
    text?: string;
    imageBuffer?: Buffer;
    imageMimeType?: string;
    audioTranscript?: string;
    businessCatalog?: BusinessCatalogPromptInput;
    tenantKnowledge?: TenantKnowledgeBase;
    commanderInstructionsBlock?: string;
  },
): Promise<{ text: string; providerUsed: string }> {
  const ordered = sortKeysForFailover(tenantKeys, 'chat_visao');
  const errors: string[] = [];

  for (const keyMeta of ordered) {
    const rawSecret = getTenantKeySecret(keyMeta.id);
    if (!rawSecret) continue;
    try {
      const text = await callSingleProviderForReply(keyMeta, rawSecret, lead, settings, input);
      return { text, providerUsed: `${AI_PROVIDER_MAP[keyMeta.providerId].name} (${keyMeta.label})` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'erro desconhecido';
      errors.push(`${keyMeta.label}: ${msg}`);
    }
  }

  if (hasGeminiKey()) {
    const catalogPromptBlock = input.businessCatalog
      ? buildBusinessCatalogPromptBlock({
          isBusinessAccount: input.businessCatalog.isBusinessAccount,
          businessProfileName: input.businessCatalog.businessProfileName,
          items: input.businessCatalog.items,
          config: input.businessCatalog.config,
          lead,
          incomingText: input.text || input.audioTranscript,
        })
      : undefined;
    const tenantIntelligenceBlock = buildTenantIntelligencePromptBlock(
      settings.companyName || settings.botNiche,
      input.tenantKnowledge,
    );
    const text = await generateEnvGeminiReply(lead, settings, {
      ...input,
      catalogPromptBlock,
      tenantIntelligenceBlock: tenantIntelligenceBlock || undefined,
      commanderInstructionsBlock: input.commanderInstructionsBlock || undefined,
    });
    return { text, providerUsed: 'Google Gemini (servidor)' };
  }

  if (errors.length > 0) {
    throw new Error(`Falha nas chaves configuradas do tenant (${errors.join(' | ')}).`);
  }

  throw new Error(
    'Nenhuma chave de API ativa neste tenant. Cadastre sua chave em "Chaves de API" (Gemini, OpenAI, Anthropic, Groq, etc.) ou configure GEMINI_API_KEY no servidor.',
  );
}

export async function transcribeWithTenantOrEnv(
  tenantKeys: TenantAiKeyPublic[],
  audioBuffer: Buffer,
  mimeType: string,
): Promise<string> {
  const ordered = sortKeysForFailover(tenantKeys, 'audio_voz');
  for (const keyMeta of ordered) {
    if (keyMeta.providerId !== 'gemini') continue;
    const rawSecret = getTenantKeySecret(keyMeta.id);
    if (!rawSecret) continue;
    try {
      const ai = new GoogleGenAI({
        apiKey: rawSecret,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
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
      if (transcript) return transcript;
    } catch {
      // try next key
    }
  }

  return transcribeEnvGeminiAudio(audioBuffer, mimeType);
}

export async function synthesizeWithTenantOrEnv(
  tenantKeys: TenantAiKeyPublic[],
  text: string,
  voiceName: TtsVoiceName = 'Kore',
  tone: TtsVoiceTone = 'consultivo',
  speed = 1.0,
): Promise<Buffer> {
  const ordered = sortKeysForFailover(tenantKeys, 'audio_voz');
  const style = buildTtsSpeechStyle(tone, speed);

  for (const keyMeta of ordered) {
    if (keyMeta.providerId !== 'gemini') continue;
    const rawSecret = getTenantKeySecret(keyMeta.id);
    if (!rawSecret) continue;
    try {
      const ttsAi = new GoogleGenAI({
        apiKey: rawSecret,
        apiVersion: 'v1beta',
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const cleanText = text.replace(/[*_`#]/g, '').trim().slice(0, 600);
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
      if (base64Audio) {
        const rawWav = Buffer.from(base64Audio, 'base64');
        return adjustWavSpeed(rawWav, speed);
      }
    } catch {
      // try next key
    }
  }

  return synthesizeEnvGeminiSpeech(text, voiceName, tone, speed);
}

export async function testTenantAiKey(
  keyMeta: TenantAiKeyPublic,
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const rawSecret = getTenantKeySecret(keyMeta.id);
  if (!rawSecret) {
    return {
      ok: false,
      latencyMs: 0,
      message: 'Segredo indisponível na memória após reinício. Atualize a chave para reativar.',
    };
  }

  const startedAt = Date.now();
  try {
    if (keyMeta.providerId === 'gemini') {
      const ai = new GoogleGenAI({
        apiKey: rawSecret,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const resp = await ai.models.generateContent({
        model: keyMeta.model || 'gemini-4-hydrogen',
        contents: 'Responda apenas com: OK',
      });
      const latencyMs = Date.now() - startedAt;
      return {
        ok: Boolean(resp.text?.trim()),
        latencyMs,
        message: `Conexão validada com ${keyMeta.model} (${latencyMs} ms).`,
      };
    }

    if (keyMeta.providerId === 'anthropic') {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const resp = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': rawSecret,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: keyMeta.model || 'claude-3-5-haiku-latest',
            max_tokens: 8,
            messages: [{ role: 'user', content: 'OK' }],
          }),
        });
        const latencyMs = Date.now() - startedAt;
        if (!resp.ok) {
          const errText = await resp.text().catch(() => resp.statusText);
          return {
            ok: false,
            latencyMs,
            message: `Anthropic retornou HTTP ${resp.status}: ${errText.slice(0, 110)}`,
          };
        }
        return {
          ok: true,
          latencyMs,
          message: `Conexão Anthropic validada (${latencyMs} ms).`,
        };
      } finally {
        clearTimeout(timer);
      }
    }

    const baseURL = await resolveOpenAiCompatibleBaseUrl(keyMeta);
    const client = new OpenAI({
      apiKey: rawSecret,
      baseURL,
      timeout: 10000,
      maxRetries: 0,
    });
    await client.chat.completions.create({
      model: keyMeta.model || AI_PROVIDER_MAP[keyMeta.providerId].defaultModel,
      messages: [{ role: 'user', content: 'Responda apenas: OK' }],
      max_tokens: 5,
    });
    const latencyMs = Date.now() - startedAt;
    return {
      ok: true,
      latencyMs,
      message: `Conexão validada com ${AI_PROVIDER_MAP[keyMeta.providerId].name} (${latencyMs} ms).`,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const msg = err instanceof Error ? err.message : 'Erro ao conectar ao provedor.';
    return {
      ok: false,
      latencyMs,
      message: msg.slice(0, 160),
    };
  }
}
