import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

interface SavedTrialCertificateFile {
  licenseServerUrl?: string;
  hardwareHash?: string;
  record?: {
    licenseKey?: string;
    installerVersion?: string;
  };
}

export interface TrialSelfHeartbeatMetrics {
  whatsappConnected: boolean;
  messagesCount: number;
  leadsCount: number;
}

const CERT_FILE = path.resolve(process.cwd(), '.data', 'trial-certificate.json');
const HEARTBEAT_INTERVAL_MS = 60_000;

function readSavedCert(): SavedTrialCertificateFile | null {
  try {
    if (!fs.existsSync(CERT_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(CERT_FILE, 'utf8')) as SavedTrialCertificateFile;
    if (!raw || typeof raw !== 'object') return null;
    return raw;
  } catch {
    return null;
  }
}

function getSafeLicenseServerUrl(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function getDiskFreeGb(): number {
  try {
    const s = fs.statfsSync(process.cwd());
    return Math.round(((s.bavail * s.bsize) / (1024 ** 3)) * 10) / 10;
  } catch {
    return 0;
  }
}

/**
 * Starts a lightweight periodic heartbeat when this running instance was activated
 * via the Universal Installer (.data/trial-certificate.json). Keeps the Super Admin
 * map indicator green ("online") and updates live usage telemetry automatically.
 */
export function startTrialSelfHeartbeat(getMetrics: () => TrialSelfHeartbeatMetrics): () => void {
  const saved = readSavedCert();
  const baseUrl = getSafeLicenseServerUrl(
    saved?.licenseServerUrl || process.env.ZAPSAASPRO_LICENSE_SERVER_URL,
  );
  const hwHash = typeof saved?.hardwareHash === 'string' ? saved.hardwareHash.trim() : '';
  if (!baseUrl || !hwHash) {
    return () => {};
  }

  const startedAtMs = Date.now();
  const endpoint = `${baseUrl}/api/trial/telemetry`;
  const licenseKey = saved?.record?.licenseKey || '';
  const installerVersion = saved?.record?.installerVersion || '';

  let stopped = false;
  const sendHeartbeat = async () => {
    if (stopped) return;
    try {
      const m = getMetrics();
      const cpus = os.cpus();
      const payload = {
        hardwareFingerprint: hwHash,
        licenseKey,
        installerVersion,
        telemetry: {
          osVersion: `${os.type()} ${os.release()}`,
          arch: os.arch(),
          cpuModel: (cpus[0]?.model || '').trim(),
          cpuCores: cpus.length,
          ramTotalGb: Math.round((os.totalmem() / (1024 ** 3)) * 10) / 10,
          diskFreeGb: getDiskFreeGb(),
          nodeVersion: process.version,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
          locale: Intl.DateTimeFormat().resolvedOptions().locale || '',
          uptimeMinutes: Math.max(0, Math.round((Date.now() - startedAtMs) / 60_000)),
          whatsappConnected: Boolean(m.whatsappConnected),
          messagesCount: Math.max(0, Math.round(Number(m.messagesCount) || 0)),
          leadsCount: Math.max(0, Math.round(Number(m.leadsCount) || 0)),
        },
      };
      await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Never impact running server when license server is temporarily unreachable
    }
  };

  const initialTimer = setTimeout(() => {
    void sendHeartbeat();
  }, 4_000);
  initialTimer.unref?.();

  const intervalTimer = setInterval(() => {
    void sendHeartbeat();
  }, HEARTBEAT_INTERVAL_MS);
  intervalTimer.unref?.();

  return () => {
    stopped = true;
    clearTimeout(initialTimer);
    clearInterval(intervalTimer);
  };
}
