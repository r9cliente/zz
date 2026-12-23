import {
  clampChimeVolume,
  type NotificationChimePrefs,
} from '../../shared/notificationChimes';

let sharedAudioCtx: AudioContext | null = null;
let lastChimeAtMs = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio on the first user gesture so subsequent background
 * polling/SSE events can play subtle notification chimes smoothly.
 */
export function unlockNotificationAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // Ignore autoplay block gracefully
    });
  }
}

interface ToneStep {
  freq: number;
  startOffset: number;
  duration: number;
  type: OscillatorType;
  gainScale: number;
}

function playSequence(steps: ToneStep[], volume: number, ignoreCooldown = false): boolean {
  const nowMs = Date.now();
  if (!ignoreCooldown && nowMs - lastChimeAtMs < 450) {
    return false;
  }

  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
    if (!ignoreCooldown) return false;
  }

  lastChimeAtMs = nowMs;
  const baseTime = ctx.currentTime + 0.01;
  const safeVolume = clampChimeVolume(volume);

  for (const step of steps) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = step.type;
    osc.frequency.setValueAtTime(step.freq, baseTime + step.startOffset);

    const peak = Math.max(0.001, safeVolume * step.gainScale);
    const t0 = baseTime + step.startOffset;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + step.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + step.duration + 0.02);
  }

  return true;
}

/**
 * Gentle two-note ascending glass/marimba chime for new WhatsApp messages.
 */
export function playMessageArrivalChime(
  prefs: Pick<NotificationChimePrefs, 'enabled' | 'volume' | 'onNewMessage'>,
  options?: { forcePreview?: boolean },
): boolean {
  if (!options?.forcePreview && (!prefs.enabled || !prefs.onNewMessage)) return false;
  return playSequence(
    [
      { freq: 659.25, startOffset: 0, duration: 0.16, type: 'sine', gainScale: 0.75 }, // E5
      { freq: 987.77, startOffset: 0.085, duration: 0.24, type: 'sine', gainScale: 0.6 }, // B5
    ],
    prefs.volume,
    Boolean(options?.forcePreview),
  );
}

/**
 * Soft wood-bell transition chime for Kanban stage moves (warm triad on deal won).
 */
export function playStageChangeChime(
  prefs: Pick<NotificationChimePrefs, 'enabled' | 'volume' | 'onStageChange'>,
  options?: { isWon?: boolean; forcePreview?: boolean },
): boolean {
  if (!options?.forcePreview && (!prefs.enabled || !prefs.onStageChange)) return false;
  if (options?.isWon) {
    return playSequence(
      [
        { freq: 523.25, startOffset: 0, duration: 0.16, type: 'triangle', gainScale: 0.65 }, // C5
        { freq: 659.25, startOffset: 0.08, duration: 0.18, type: 'triangle', gainScale: 0.6 }, // E5
        { freq: 783.99, startOffset: 0.16, duration: 0.3, type: 'sine', gainScale: 0.7 }, // G5
      ],
      prefs.volume,
      Boolean(options?.forcePreview),
    );
  }
  return playSequence(
    [
      { freq: 587.33, startOffset: 0, duration: 0.13, type: 'triangle', gainScale: 0.55 }, // D5
      { freq: 739.99, startOffset: 0.07, duration: 0.19, type: 'sine', gainScale: 0.5 }, // F#5
    ],
    prefs.volume,
    Boolean(options?.forcePreview),
  );
}

/**
 * Subtle warm amber alert chime for expiring-license threshold breaches
 * inside the Super Admin Automated Audit Summary Card.
 */
export function playExpiringLicenseChime(
  enabled: boolean,
  options?: { critical?: boolean; volume?: number; forcePreview?: boolean },
): boolean {
  if (!options?.forcePreview && !enabled) return false;
  const volume = options?.volume ?? 0.22;

  if (options?.critical) {
    return playSequence(
      [
        { freq: 880, startOffset: 0, duration: 0.14, type: 'triangle', gainScale: 0.62 }, // A5
        { freq: 698.46, startOffset: 0.11, duration: 0.15, type: 'triangle', gainScale: 0.58 }, // F5
        { freq: 880, startOffset: 0.22, duration: 0.22, type: 'sine', gainScale: 0.62 }, // A5
      ],
      volume,
      Boolean(options?.forcePreview),
    );
  }

  return playSequence(
    [
      { freq: 783.99, startOffset: 0, duration: 0.15, type: 'sine', gainScale: 0.6 }, // G5
      { freq: 659.25, startOffset: 0.11, duration: 0.24, type: 'sine', gainScale: 0.55 }, // E5
    ],
    volume,
    Boolean(options?.forcePreview),
  );
}

