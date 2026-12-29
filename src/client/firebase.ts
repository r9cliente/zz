import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { GOOGLE_WORKSPACE_SCOPES } from '../shared/googleWorkspace';

export const SUPER_ADMIN_EMAIL = 'r9cliente@gmail.com';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const FIRESTORE_DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  (import.meta.env.VITE_FIRESTORE_DATABASE_ID as string | undefined) ||
  'ai-studio-vendazap-863acfe1-2362-42ea-8946-55d91d21dec2';
export const db =
  FIRESTORE_DATABASE_ID === '(default)'
    ? getFirestore(app)
    : getFirestore(app, FIRESTORE_DATABASE_ID);
export const googleProvider = new GoogleAuthProvider();
GOOGLE_WORKSPACE_SCOPES.forEach((scope) => googleProvider.addScope(scope));
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory OAuth access token cache — NEVER persisted to localStorage or sessionStorage.
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceScopes: string[] = [];

export function getCachedWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function getCachedWorkspaceScopes(): string[] {
  return [...cachedWorkspaceScopes];
}

export function clearCachedWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceScopes = [];
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function isUserSuperAdmin(user: User | null): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return user.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export interface GooglePopupSignInOptions {
  requestWorkspaceScopes?: boolean;
  scopes?: readonly string[];
  forceConsent?: boolean;
}

export interface GooglePopupSignInResult {
  user: User;
  accessToken: string | null;
  scopes: string[];
}

export async function signInWithGooglePopup(
  options?: GooglePopupSignInOptions,
): Promise<GooglePopupSignInResult> {
  const shouldRequestWorkspace = options?.requestWorkspaceScopes !== false;
  const requestedScopes = shouldRequestWorkspace
    ? Array.from(new Set(options?.scopes && options.scopes.length > 0 ? options.scopes : GOOGLE_WORKSPACE_SCOPES))
    : [];

  const provider = new GoogleAuthProvider();
  requestedScopes.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({
    prompt: options?.forceConsent ? 'consent select_account' : 'select_account',
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken ?? null;

  if (token && requestedScopes.length > 0) {
    cachedWorkspaceAccessToken = token;
    cachedWorkspaceScopes = requestedScopes;
  } else if (requestedScopes.length === 0) {
    cachedWorkspaceAccessToken = null;
    cachedWorkspaceScopes = [];
  }

  return {
    user: result.user,
    accessToken: cachedWorkspaceAccessToken,
    scopes: [...cachedWorkspaceScopes],
  };
}

export async function signOutGoogle(): Promise<void> {
  clearCachedWorkspaceAccessToken();
  await signOut(auth);
}

export async function ensureUserProfileInFirestore(
  user: User,
  activeTenantId?: string,
): Promise<{ role: 'super_admin' | 'tenant_owner' }> {
  const userPath = `users/${user.uid}`;
  const expectedRole: 'super_admin' | 'tenant_owner' = isUserSuperAdmin(user)
    ? 'super_admin'
    : 'tenant_owner';

  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: (user.email || '').toLowerCase(),
        displayName: (user.displayName || user.email || 'Usuário').slice(0, 120),
        role: expectedRole,
        ...(activeTenantId ? { tenantId: activeTenantId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { role: expectedRole };
    }
    const existing = snap.data() as { role?: string };
    return {
      role: existing.role === 'super_admin' || expectedRole === 'super_admin'
        ? 'super_admin'
        : 'tenant_owner',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}
