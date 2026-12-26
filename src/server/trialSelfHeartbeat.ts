import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  SignedTrialCertificate,
  TrialLicensePublicRecord,
  TrialStorePublicInfo,
} from '../shared/trialLicense.js';

export interface SavedTrialCertificateFile {
  licenseServerUrl?: string;
  hardwareHash?: string;
  record?: Partial<TrialLicensePublicRecord> & {
    licenseKey?: string;
    installerVersion?: string;
  };
  certificate?: SignedTrialCertificate;
  store?: TrialStorePublicInfo;
  lastSyncedAt?: string;
}

export interface TrialSelfHeartbeatMetrics {
  whatsappConnected: boolean;
  messagesCount: number;
  leadsCount: number;
}

const CERT_FILE = path.resolve(process.cwd(), '.data', 'trial-certificate.json');
const HEARTBEAT_INTERVAL_MS = 60_000;

export function readSavedTrialCert(): SavedTrialCertificateFile | null {
  try {
    if (!fs.existsSync(CERT_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(CERT_FILE, 'utf8')) as SavedTrialCertificateFile;
    if (!raw || typeof raw !== 'object') return null;
    return raw;
  } catch {
    return null;
  }
}

export function writeSavedTrialCert(next: SavedTrialCertificateFile): void {
  try {
    fs.mkdirSync(path.dirname(CERT_FILE), { recursive: true });
    const tmp = `${CERT_FILE}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    fs.renameSync(tmp, CERT_FILE);
  } catch {
    // Non-fatal in read-only environments
  }
}

export function getSafeLicenseServerUrl(raw: string | undefined): string | null {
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
 * map indicator green ("online"), updates live usage telemetry, and syncs back
 * any remote extension, revocation, or paid-key upgrade immediately.
 */
export function startTrialSelfHeartbeat(getMetrics: () => TrialSelfHeartbeatMetrics): () => void {
  const saved = readSavedTrialCert();
  const baseUrl = getSafeLicenseServerUrl(
    saved?.licenseServerUrl || process.env.ZAPSAASPRO_LICENSE_SERVER_URL,
  );
  const hwHash = typeof saved?.hardwareHash === 'string' ? saved.hardwareHash.trim() : '';
  if (!baseUrl || !hwHash) {
    return () => {};
  }

  const startedAtMs = Date.now();
  const endpoint = `${baseUrl}/api/trial/telemetry`;
  const installerVersion = saved?.record?.installerVersion || '';

  let stopped = false;
  const sendHeartbeat = async () => {
    if (stopped) return;
    try {
      const current = readSavedTrialCert() || saved || {};
      const licenseKey = current?.record?.licenseKey || '';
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
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          record?: TrialLicensePublicRecord;
          certificate?: SignedTrialCertificate;
          store?: TrialStorePublicInfo;
        } | null;
        if (data?.ok && data.record) {
          writeSavedTrialCert({
            ...current,
            licenseServerUrl: baseUrl,
            hardwareHash: hwHash,
            record: data.record,
            ...(data.certificate ? { certificate: data.certificate } : {}),
            ...(data.store ? { store: data.store } : {}),
            lastSyncedAt: new Date().toISOString(),
          });
        }
      }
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
