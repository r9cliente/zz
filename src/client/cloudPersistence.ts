import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, handleFirestoreError, isUserSuperAdmin, OperationType } from './firebase';
import type {
  CloudAutomationBlueprintPayload,
  CloudControlSnapshotPayload,
} from '../shared/automationAlertsHub';

export interface CloudSnapshotRecord {
  id: string;
  kind: string;
  environment: string;
  version: number;
  activeCount: number;
  totalCount: number;
  status: string;
  label: string;
  configMap: Record<string, string | number | boolean>;
  updatedByEmail: string;
  updatedAtIso: string | null;
}

export interface CloudBlueprintRecord {
  id: string;
  name: string;
  description: string;
  providerCompany: string;
  platform: string;
  category: string;
  triggerEvent: string;
  webhookHost: string;
  scope: string;
  targetTenantIds: string[];
  deployedCount: number;
  autoProvisionNewTenants: boolean;
  offerTier: string;
  enabled: boolean;
  updatedAtIso: string | null;
}

export interface CloudSyncStatusSummary {
  projectId: string;
  databaseId: string;
  authenticatedAsAdmin: boolean;
  adminEmail: string | null;
  snapshots: CloudSnapshotRecord[];
  blueprints: CloudBlueprintRecord[];
}

function toIsoString(val: unknown): string | null {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return null;
}

export function getFirebaseCloudMetadata(): {
  projectId: string;
  databaseId: string;
  authenticatedAsAdmin: boolean;
  adminEmail: string | null;
} {
  const currentUser = auth.currentUser;
  return {
    projectId: firebaseConfig.projectId,
    databaseId:
      (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
      (import.meta.env.VITE_FIRESTORE_DATABASE_ID as string | undefined) ||
      'ai-studio-vendazap-863acfe1-2362-42ea-8946-55d91d21dec2',
    authenticatedAsAdmin: isUserSuperAdmin(currentUser),
    adminEmail: currentUser?.email ?? null,
  };
}

export async function loadAdminCloudPersistenceState(): Promise<CloudSyncStatusSummary> {
  const meta = getFirebaseCloudMetadata();
  if (!meta.authenticatedAsAdmin || !auth.currentUser) {
    return {
      ...meta,
      snapshots: [],
      blueprints: [],
    };
  }

  const snapshotsPath = 'adminControlSnapshots';
  const blueprintsPath = 'automationBlueprints';
  const snapshots: CloudSnapshotRecord[] = [];
  const blueprints: CloudBlueprintRecord[] = [];

  try {
    const snapQuery = query(collection(db, snapshotsPath), limit(20));
    const snapDocs = await getDocs(snapQuery);
    snapDocs.forEach((docSnap) => {
      const data = docSnap.data();
      snapshots.push({
        id: String(data.id || docSnap.id),
        kind: String(data.kind || docSnap.id),
        environment: String(data.environment || 'production'),
        version: Number(data.version || 1),
        activeCount: Number(data.activeCount || 0),
        totalCount: Number(data.totalCount || 0),
        status: String(data.status || 'synced'),
        label: String(data.label || docSnap.id),
        configMap:
          data.configMap && typeof data.configMap === 'object'
            ? (data.configMap as Record<string, string | number | boolean>)
            : {},
        updatedByEmail: String(data.updatedByEmail || ''),
        updatedAtIso: toIsoString(data.updatedAt),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, snapshotsPath);
  }

  try {
    const bpQuery = query(collection(db, blueprintsPath), limit(80));
    const bpDocs = await getDocs(bpQuery);
    bpDocs.forEach((docSnap) => {
      const data = docSnap.data();
      blueprints.push({
        id: String(data.id || docSnap.id),
        name: String(data.name || docSnap.id),
        description: String(data.description || ''),
        providerCompany: String(data.providerCompany || ''),
        platform: String(data.platform || 'n8n'),
        category: String(data.category || 'atendimento'),
        triggerEvent: String(data.triggerEvent || 'lead.created'),
        webhookHost: String(data.webhookHost || 'unconfigured'),
        scope: String(data.scope || 'all_tenants'),
        targetTenantIds: Array.isArray(data.targetTenantIds)
          ? data.targetTenantIds.filter((v): v is string => typeof v === 'string')
          : [],
        deployedCount: Number(data.deployedCount || 0),
        autoProvisionNewTenants: Boolean(data.autoProvisionNewTenants),
        offerTier: String(data.offerTier || 'incluso'),
        enabled: Boolean(data.enabled),
        updatedAtIso: toIsoString(data.updatedAt),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, blueprintsPath);
  }

  return {
    ...meta,
    snapshots,
    blueprints,
  };
}

export async function syncAdminBundleToFirestore(bundle: {
  snapshots: CloudControlSnapshotPayload[];
  blueprints: CloudAutomationBlueprintPayload[];
}): Promise<{ syncedSnapshots: number; syncedBlueprints: number }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isUserSuperAdmin(currentUser)) {
    throw new Error(
      'Faça login com sua conta Google Super Admin verificada para sincronizar na nuvem (Firebase Firestore).',
    );
  }

  const uid = currentUser.uid;
  const email = (currentUser.email || '').toLowerCase();
  let syncedSnapshots = 0;
  let syncedBlueprints = 0;

  for (const snap of bundle.snapshots) {
    const docPath = `adminControlSnapshots/${snap.id}`;
    const ref = doc(db, 'adminControlSnapshots', snap.id);
    try {
      const existing = await getDoc(ref);
      const createdAtValue = existing.exists()
        ? existing.data().createdAt ?? serverTimestamp()
        : serverTimestamp();
      await setDoc(ref, {
        id: snap.id,
        kind: snap.kind,
        environment: snap.environment,
        version: Math.max(1, Math.round(snap.version)),
        activeCount: Math.max(0, Math.round(snap.activeCount)),
        totalCount: Math.max(0, Math.round(snap.totalCount)),
        status: snap.status,
        label: snap.label.slice(0, 160),
        configMap: snap.configMap,
        updatedByUid: uid,
        updatedByEmail: email.slice(0, 180),
        createdAt: createdAtValue,
        updatedAt: serverTimestamp(),
      });
      syncedSnapshots += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }

  for (const bp of bundle.blueprints) {
    const docPath = `automationBlueprints/${bp.id}`;
    const ref = doc(db, 'automationBlueprints', bp.id);
    try {
      const existing = await getDoc(ref);
      const createdByUid = existing.exists()
        ? String(existing.data().createdByUid || uid)
        : uid;
      const createdAtValue = existing.exists()
        ? existing.data().createdAt ?? serverTimestamp()
        : serverTimestamp();
      await setDoc(ref, {
        id: bp.id,
        name: bp.name.slice(0, 120),
        description: bp.description.slice(0, 400),
        providerCompany: bp.providerCompany.slice(0, 120),
        platform: bp.platform,
        category: bp.category,
        triggerEvent: bp.triggerEvent.slice(0, 80),
        webhookHost: bp.webhookHost.slice(0, 120),
        scope: bp.scope,
        targetTenantIds: bp.targetTenantIds.slice(0, 100),
        deployedCount: Math.max(0, Math.round(bp.deployedCount)),
        autoProvisionNewTenants: Boolean(bp.autoProvisionNewTenants),
        offerTier: bp.offerTier,
        enabled: Boolean(bp.enabled),
        createdByUid,
        createdAt: createdAtValue,
        updatedAt: serverTimestamp(),
      });
      syncedBlueprints += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }

  return { syncedSnapshots, syncedBlueprints };
}
