import { GoogleGenAI } from '@google/genai';
import type { DeliveryWorkspaceState } from '../shared/deliveryRouting.js';
import {
  buildDeliverySquadMetrics,
  buildDeterministicSquadResponse,
  getSquadAgentById,
  parseSquadJsonResponse,
  selectCollaboratingAgents,
  type DeliverySquadAgentId,
  type SquadConversationResult,
} from '../shared/deliverySquad.js';

function getGeminiApiKey(): string | undefined {
  return process.env.GEMINI_API_KEY || process.env.GEMINI_KEY;
}

export async function askDeliverySquad(input: {
  agentId: DeliverySquadAgentId;
  question: string;
  deliveryState: DeliveryWorkspaceState;
}): Promise<SquadConversationResult> {
  const { agentId, question, deliveryState } = input;
  const metrics = buildDeliverySquadMetrics(deliveryState);
  const consultedIds = selectCollaboratingAgents(agentId, question, 3);
  const apiKey = getGeminiApiKey()?.trim();

  if (!apiKey) {
    return buildDeterministicSquadResponse(agentId, question, metrics);
  }

  const primary = getSquadAgentById(agentId)!;
  const specialists = consultedIds
    .map((id) => getSquadAgentById(id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const prompt = [
    `Você é o sistema de orquestração multi-agente do ZapSaaSPro para a operação de delivery "${metrics.storeName}".`,
    `O lojista fez a seguinte pergunta para ${primary.name} (${primary.role}):`,
    `"${question}"`,
    '',
    'Especialistas convocados para conversar entre si antes da resposta final:',
    ...specialists.map((s) => `- ${s.id} (${s.name} — ${s.role}): ${s.specialty}`),
    '',
    'Dados REAIS em tempo real da operação:',
    JSON.stringify(metrics),
    '',
    'Gere SOMENTE um JSON válido (sem markdown) exatamente com este formato:',
    '{',
    '  "interAgentThread": [',
    `    { "fromAgentId": "${primary.id}", "toAgentId": "${specialists[0]?.id ?? primary.id}", "message": "pergunta curta e natural chamando o time", "metricHighlight": "tag curta opcional" },`,
    '    // mais 2 a 4 falas curtas entre os agentes citando números reais acima',
    '  ],',
    '  "finalAnswer": "resposta consolidada, direta e acolhedora em português do agente principal (máximo 3 frases)",',
    '  "actionItems": ["ação prática 1", "ação prática 2", "ação prática 3"]',
    '}',
    '',
    `Regras: use apenas os IDs permitidos [${[primary.id, ...consultedIds].join(', ')}]. Não invente receitas ou pedidos fora dos dados fornecidos.`,
  ].join('\n');

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
    const response = await ai.models.generateContent({
      model: 'gemini-helium',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.5,
      },
    });
    const text = response.text ?? '';
    const parsed = parseSquadJsonResponse(text, primary.id, consultedIds);
    if (parsed) return parsed;
  } catch (err) {
    console.warn(
      '[DeliverySquad] Fallback para motor estruturado:',
      err instanceof Error ? err.message : 'erro inesperado',
    );
  }

  return buildDeterministicSquadResponse(agentId, question, metrics);
}
