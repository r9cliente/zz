import {
  buildGlobalTelemetrySnapshot,
  HttpTelemetryTracker,
  type GlobalTelemetrySnapshot,
} from '../shared/globalTelemetry.js';
import { getPublicGatewayConfigs, store } from './store.js';
import { getStudioState } from './studioStore.js';
import { getLicenseTunnelPublicSnapshot } from './licenseTunnelStore.js';
import { instaboxLicenseManager } from './instaboxLicenseService.js';
import {
  collectProductionRuntimeMetrics,
  getProductionControlSnapshot,
} from './productionControlStore.js';

export const globalHttpTelemetryTracker = new HttpTelemetryTracker({
  maxSamples: 1500,
  windowMs: 15 * 60_000,
});

export async function collectGlobalTelemetrySnapshot(options?: {
  liveInstabox?: boolean;
}): Promise<GlobalTelemetrySnapshot> {
  const runtimeMetrics = collectProductionRuntimeMetrics();
  const prodSnap = getProductionControlSnapshot();
  const studioState = getStudioState();
  const tunnelSnap = getLicenseTunnelPublicSnapshot();
  const instaboxStatus = await instaboxLicenseManager.getStatus({
    live: Boolean(options?.liveInstabox),
  });
  const gateways = getPublicGatewayConfigs();

  return buildGlobalTelemetrySnapshot({
    nowMs: Date.now(),
    runtimeMetrics,
    productionConfig: prodSnap.config,
    httpSummary: globalHttpTelemetryTracker.getSummary(),
    vpsNodes: studioState.vpsBlueprints,
    licenseMachines: tunnelSnap.machines,
    licenseTunnelEnabled: tunnelSnap.config.enabled,
    licenseTunnelSubdomain: tunnelSnap.config.subdomain,
    licenseNodeTokenConfigured: tunnelSnap.config.nodeTokenConfigured,
    licenseTunnelProbe: tunnelSnap.lastProbe,
    instaboxStatus,
    gateways,
    billingTransactions: store.billingTransactions,
    tenants: store.tenants,
    telemetryEvents: store.telemetryEvents,
    productionAuditLog: prodSnap.auditLog,
  });
}
