export type PairingGuideStepId = 'prepare' | 'method' | 'link' | 'done';
export type PairingGuideMethod = 'qr' | 'code';
export type PairingMascotLocomotion = 'idle' | 'running' | 'jumping' | 'landing';

export interface PairingGuideStep {
  id: PairingGuideStepId;
  title: string;
  subtitle: string;
  speechSpeaker: 'Verdinho' | 'Laranjinha' | 'Verdinho & Laranjinha';
  speechText: string;
  actionHint: string;
  greenLocomotion: PairingMascotLocomotion;
  orangeLocomotion: PairingMascotLocomotion;
  greenStatus: 'respondendo' | 'digitando' | 'pausado' | 'semnumero';
  orangeStatus: 'respondendo' | 'digitando' | 'pausado' | 'semnumero';
}

export const PAIRING_GUIDE_STORAGE_PREFIX = 'vendazap-pairing-guide-seen:';

export const PAIRING_GUIDE_STEPS: ReadonlyArray<PairingGuideStep> = [
  {
    id: 'prepare',
    title: '1. Prepare seu WhatsApp',
    subtitle: 'Deixe o aplicativo aberto no celular que vai atender seus clientes.',
    speechSpeaker: 'Verdinho',
    speechText: 'Oi! Em menos de 1 minuto deixamos seu WhatsApp conectado com segurança.',
    actionHint: 'Abra o WhatsApp → toque em Mais opções (⋮) ou Configurações → Aparelhos conectados.',
    greenLocomotion: 'jumping',
    orangeLocomotion: 'idle',
    greenStatus: 'respondendo',
    orangeStatus: 'respondendo',
  },
  {
    id: 'method',
    title: '2. Escolha como parear',
    subtitle: 'Use QR Code no computador ou Código de 8 dígitos direto no mesmo celular.',
    speechSpeaker: 'Laranjinha',
    speechText: 'Está no celular agora? O código de 8 dígitos evita precisar de duas telas!',
    actionHint: 'Toque abaixo no jeito mais prático para ver a demonstração.',
    greenLocomotion: 'idle',
    orangeLocomotion: 'running',
    greenStatus: 'respondendo',
    orangeStatus: 'digitando',
  },
  {
    id: 'link',
    title: '3. Confirme o vínculo',
    subtitle: 'Aponte a câmera para o QR Code ou digite o código gerado no painel.',
    speechSpeaker: 'Verdinho',
    speechText: 'Assim que o WhatsApp confirmar, suas mensagens e a IA ficam sincronizadas na hora.',
    actionHint: 'Se demorar mais de 1 minuto, clique em "Atualizar QR" ou peça um novo código.',
    greenLocomotion: 'running',
    orangeLocomotion: 'idle',
    greenStatus: 'digitando',
    orangeStatus: 'respondendo',
  },
  {
    id: 'done',
    title: '4. Tudo pronto para conectar!',
    subtitle: 'Agora é só abrir a janela de pareamento e iniciar sua primeira sessão.',
    speechSpeaker: 'Verdinho & Laranjinha',
    speechText: 'Quando conectar, nós avisamos se a linha cair ou se precisar reconectar.',
    actionHint: 'Clique em "Ir para pareamento" para gerar seu QR Code ou código de 8 dígitos.',
    greenLocomotion: 'jumping',
    orangeLocomotion: 'jumping',
    greenStatus: 'respondendo',
    orangeStatus: 'respondendo',
  },
];

export function getPairingGuideStorageKey(tenantId: string): string {
  const safeId = (tenantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default';
  return `${PAIRING_GUIDE_STORAGE_PREFIX}${safeId}`;
}

export function hasSeenPairingGuide(raw: string | null | undefined): boolean {
  return raw === '1' || raw === 'true';
}

export function shouldShowFirstAccessGuide(input: {
  seenRaw: string | null | undefined;
  connectedSessionsCount: number;
}): boolean {
  if (input.connectedSessionsCount > 0) return false;
  return !hasSeenPairingGuide(input.seenRaw);
}

export function clampPairingGuideStepIndex(index: number): number {
  if (!Number.isFinite(index)) return 0;
  return Math.min(PAIRING_GUIDE_STEPS.length - 1, Math.max(0, Math.round(index)));
}
