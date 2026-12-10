import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  ensureUserProfileInFirestore,
  isUserSuperAdmin,
  signInWithGooglePopup,
  signOutGoogle,
} from '../firebase';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSuperAdmin: boolean;
  role: 'super_admin' | 'tenant_owner' | 'guest';
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<'super_admin' | 'tenant_owner' | 'guest'>('guest');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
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

  const signInWithGoogle = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar com o Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const signOut = async () => {
    setAuthError(null);
    await signOutGoogle();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isSuperAdmin: role === 'super_admin',
        role,
        authError,
        signingIn,
        signInWithGoogle,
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
