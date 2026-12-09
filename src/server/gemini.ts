import { GoogleGenAI } from '@google/genai';
import type { BotSettings, Lead } from '../shared/consortium.js';
import { formatBRL } from '../shared/consortium.js';

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.GEMINI_KEY);
}

export async function generateConsortiumReply(
  lead: Lead,
  settings: BotSettings,
  incomingMessage: string,
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GEMINI_KEY;
  if (!apiKey) {
    throw new Error(
      'Chave GEMINI_API_KEY não configurada no ambiente. Configure sua chave no painel Settings > Secrets para ativar respostas reais da IA.',
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const historyLines = lead.messages
    .slice(-8)
    .map((m) => `${m.sender === 'cliente' ? 'Cliente' : 'Consultor'}: ${m.text}`)
    .join('\n');

  const prompt = [
    `Nicho: ${settings.botNiche}`,
    `Dados do lead: ${lead.name}, categoria ${lead.category}, carta desejada ${formatBRL(lead.creditAmount)} em ${lead.termMonths} meses, estágio ${lead.stage}.`,
    lead.notes ? `Observações: ${lead.notes}` : '',
    'Histórico recente:',
    historyLines || '(início da conversa)',
    `Nova mensagem do cliente: ${incomingMessage}`,
    'Responda em no máximo 3 frases curtas, tom consultivo de WhatsApp, sem markdown pesado.',
  ]
    .filter(Boolean)
    .join('\n');

  const model = settings.geminiModel && !settings.geminiModel.startsWith('gemini-1.') && !settings.geminiModel.startsWith('gemini-2.0')
    ? settings.geminiModel
    : 'gemini-4-hydrogen';

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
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
