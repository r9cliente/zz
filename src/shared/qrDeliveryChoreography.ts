export type QrDeliveryPhase =
  | 'waiting'
  | 'fetch_out'
  | 'bring_back'
  | 'hammer'
  | 'align'
  | 'settled';

export interface QrDeliveryPhaseMeta {
  id: QrDeliveryPhase;
  durationMs: number;
  speaker: 'Verdinho' | 'Laranjinha' | 'Verdinho & Laranjinha';
  caption: string;
  badgeText: string;
}

export const QR_DELIVERY_PHASES: ReadonlyArray<QrDeliveryPhaseMeta> = [
  {
    id: 'waiting',
    durationMs: 650,
    speaker: 'Verdinho & Laranjinha',
    caption: 'Aguardando o QR Code carregar...',
    badgeText: 'Preparando QR...',
  },
  {
    id: 'fetch_out',
    durationMs: 1150,
    speaker: 'Laranjinha',
    caption: 'Ih, escapou lá pra fora! O Verdinho já pulou pra buscar o QR Code!',
    badgeText: 'Buscando...',
  },
  {
    id: 'bring_back',
    durationMs: 1250,
    speaker: 'Verdinho',
    caption: 'Peguei! Voltando com o QR Code bem firme!',
    badgeText: 'Trazendo QR...',
  },
  {
    id: 'hammer',
    durationMs: 1800,
    speaker: 'Verdinho',
    caption: 'Pá! Pá! Pá! Ih, martelei forte e soltou o lado direito!',
    badgeText: 'Fixando...',
  },
  {
    id: 'align',
    durationMs: 1500,
    speaker: 'Laranjinha',
    caption: 'Deixa comigo! Vou empurrar e deixar retinho pra você escanear!',
    badgeText: 'Alinhando...',
  },
  {
    id: 'settled',
    durationMs: 0,
    speaker: 'Verdinho & Laranjinha',
    caption: 'QR Code limpo e alinhado! Aponte a câmera para conectar na hora.',
    badgeText: 'Escaneie agora',
  },
];

export const QR_DELIVERY_SEQUENCE: ReadonlyArray<QrDeliveryPhase> = [
  'waiting',
  'fetch_out',
  'bring_back',
  'hammer',
  'align',
  'settled',
];

export function getQrDeliveryPhaseMeta(phase: QrDeliveryPhase): QrDeliveryPhaseMeta {
  return QR_DELIVERY_PHASES.find((item) => item.id === phase) ?? QR_DELIVERY_PHASES[0];
}

export function getNextQrDeliveryPhase(phase: QrDeliveryPhase): QrDeliveryPhase {
  const idx = QR_DELIVERY_SEQUENCE.indexOf(phase);
  if (idx < 0 || idx >= QR_DELIVERY_SEQUENCE.length - 1) return 'settled';
  return QR_DELIVERY_SEQUENCE[idx + 1];
}

export function getInitialQrDeliveryPhase(input: {
  hasQrImage: boolean;
  isLoading: boolean;
  reducedMotion: boolean;
  replayRequested?: boolean;
}): QrDeliveryPhase {
  if (input.reducedMotion) {
    return input.hasQrImage && !input.isLoading ? 'settled' : 'waiting';
  }
  if (!input.hasQrImage || input.isLoading) {
    return 'waiting';
  }
  return input.replayRequested ? 'fetch_out' : 'fetch_out';
}

export function getQrNoticeText(input: {
  method: 'qr' | 'code';
  phase: QrDeliveryPhase;
  hasQrImage: boolean;
}): string {
  if (input.method === 'code') {
    return 'Código de 8 dígitos solicitado! Digite-o no seu WhatsApp.';
  }
  if (!input.hasQrImage || input.phase === 'waiting') {
    return 'Gerando seu QR Code ao vivo — aguarde um instante.';
  }
  if (input.phase === 'fetch_out' || input.phase === 'bring_back') {
    return 'QR Code pronto! Verdinho está trazendo a imagem para o quadro acima.';
  }
  if (input.phase === 'hammer') {
    return 'Fixando o QR Code acima — só um segundo enquanto Laranjinha alinha!';
  }
  if (input.phase === 'align') {
    return 'Quase pronto! Laranjinha está alinhando o lado direito do QR Code acima.';
  }
  return 'Sessão iniciada! Aponte a câmera para o QR Code acima.';
}
