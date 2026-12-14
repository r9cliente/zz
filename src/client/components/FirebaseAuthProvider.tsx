import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  clearCachedWorkspaceAccessToken,
  ensureUserProfileInFirestore,
  getCachedWorkspaceAccessToken,
  getCachedWorkspaceScopes,
  isUserSuperAdmin,
  signInWithGooglePopup,
  signOutGoogle,
  type GooglePopupSignInOptions,
  type GooglePopupSignInResult,
} from '../firebase';
import { GOOGLE_WORKSPACE_SCOPES } from '../../shared/googleWorkspace';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSuperAdmin: boolean;
  role: 'super_admin' | 'tenant_owner' | 'guest';
  authError: string | null;
  signingIn: boolean;
  workspaceAccessToken: string | null;
  grantedWorkspaceScopes: string[];
  hasWorkspaceAuth: boolean;
  signInWithGoogle: (options?: GooglePopupSignInOptions) => Promise<GooglePopupSignInResult | null>;
  connectGoogleWorkspace: (scopes?: readonly string[]) => Promise<GooglePopupSignInResult | null>;
  clearWorkspaceToken: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<'super_admin' | 'tenant_owner' | 'guest'>('guest');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [workspaceAccessToken, setWorkspaceAccessToken] = useState<string | null>(() =>
    getCachedWorkspaceAccessToken(),
  );
  const [grantedWorkspaceScopes, setGrantedWorkspaceScopes] = useState<string[]>(() =>
    getCachedWorkspaceScopes(),
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        clearCachedWorkspaceAccessToken();
        setWorkspaceAccessToken(null);
        setGrantedWorkspaceScopes([]);
        setRole('guest');
        setAuthReady(true);
        return;
      }

      const initialRole = isUserSuperAdmin(nextUser) ? 'super_admin' : 'tenant_owner';
      setRole(initialRole);
      setAuthReady(true);

      void ensureUserProfileInFirestore(nextUser)
        .then((res) => setRole(res.role))
        .catch(() => {
          // keep derived verified-email role if profile write fails transiently
        });
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(
    async (options?: GooglePopupSignInOptions): Promise<GooglePopupSignInResult | null> => {
      setSigningIn(true);
      setAuthError(null);
      try {
        const res = await signInWithGooglePopup(options);
        setWorkspaceAccessToken(res.accessToken);
        setGrantedWorkspaceScopes(res.scopes);
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Falha ao autenticar com o Google.';
        if (!msg.includes('popup-closed-by-user')) {
          setAuthError(msg);
        }
        return null;
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const connectGoogleWorkspace = useCallback(
    async (scopes?: readonly string[]): Promise<GooglePopupSignInResult | null> => {
      return signInWithGoogle({
        requestWorkspaceScopes: true,
        scopes: scopes && scopes.length > 0 ? scopes : GOOGLE_WORKSPACE_SCOPES,
        forceConsent: true,
      });
    },
    [signInWithGoogle],
  );

  const clearWorkspaceToken = useCallback(() => {
    clearCachedWorkspaceAccessToken();
    setWorkspaceAccessToken(null);
    setGrantedWorkspaceScopes([]);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    clearCachedWorkspaceAccessToken();
    setWorkspaceAccessToken(null);
    setGrantedWorkspaceScopes([]);
    await signOutGoogle();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isSuperAdmin: role === 'super_admin',
        role,
        authError,
        signingIn,
        workspaceAccessToken,
        grantedWorkspaceScopes,
        hasWorkspaceAuth: Boolean(workspaceAccessToken),
        signInWithGoogle,
        connectGoogleWorkspace,
        clearWorkspaceToken,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useFirebaseAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth deve ser usado dentro de FirebaseAuthProvider.');
  }
  return ctx;
}
