import { inspectTextContentSafety } from './contentSafety.js';

export type EscrowRiskLevel = 'baixo' | 'medio' | 'alto';

export interface EscrowRiskAssessment {
  score: number;
  level: EscrowRiskLevel;
  shouldHoldAutoRelease: boolean;
  reasons: string[];
}

export interface EscrowRiskShiftInput {
  grossTotalBRL: number;
  quantityNeeded: number;
  urgency: string;
  roleTitle: string;
  description: string;
}

export interface EscrowRiskHistoryContext {
  priorDisputesByTenant: number;
  totalShiftsByTenant: number;
  hasRecentPayoutChange?: boolean;
}

export function scoreShiftEscrowRisk(
  shift: EscrowRiskShiftInput,
  ctx: EscrowRiskHistoryContext,
): EscrowRiskAssessment {
  let score = 0;
  const reasons: string[] = [];

  if (ctx.priorDisputesByTenant > 0) {
    const pts = Math.min(45, ctx.priorDisputesByTenant * 25 + 10);
    score += pts;
    reasons.push(`Solicitante possui ${ctx.priorDisputesByTenant} disputa(s) anterior(es).`);
  }

  if (shift.grossTotalBRL >= 3000) {
    score += 35;
    reasons.push(`Valor total elevado (R$ ${shift.grossTotalBRL.toFixed(0)}).`);
  } else if (shift.grossTotalBRL >= 1500) {
    score += 20;
    reasons.push(`Valor acima da média operacional (R$ ${shift.grossTotalBRL.toFixed(0)}).`);
  }

  if (ctx.totalShiftsByTenant <= 1 && shift.grossTotalBRL >= 800) {
    score += 20;
    reasons.push('Primeiro chamado da conta com valor significativo.');
  }

  if (shift.urgency === 'urgente_hoje') {
    score += 10;
    reasons.push('Chamado de urgência máxima para o mesmo dia.');
  }

  if (shift.quantityNeeded >= 4) {
    score += 15;
    reasons.push(`Alta quantidade de colaboradores em um único chamado (${shift.quantityNeeded}).`);
  }

  if (ctx.hasRecentPayoutChange) {
    score += 25;
    reasons.push('Alteração recente nos dados de recebimento/PIX.');
  }

  const safety = inspectTextContentSafety(`${shift.roleTitle}\n${shift.description}`);
  if (safety.blocked) {
    score += 60;
    reasons.push(safety.primaryMessage || 'Conteúdo sinalizado pelo filtro de segurança.');
  } else if (!safety.safe) {
    score += 25;
    reasons.push(safety.primaryMessage || 'Alerta moderado no texto do chamado.');
  }

  const capped = Math.min(100, score);
  const level: EscrowRiskLevel = capped >= 70 ? 'alto' : capped >= 35 ? 'medio' : 'baixo';

  return {
    score: capped,
    level,
    shouldHoldAutoRelease: capped >= 70,
    reasons,
  };
}
