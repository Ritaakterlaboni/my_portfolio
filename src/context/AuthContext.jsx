import { createContext, useContext, useEffect, useState } from 'react';
import { getIdTokenResult, onIdTokenChanged } from 'firebase/auth';
import { auth, firebaseConfigError } from '../components/firebase';

const AuthContext = createContext(undefined);

export function AuthProvider({ children }) {
  const [authState, setAuthState] = useState({
    user: null,
    isAdmin: false,
    isLoading: true,
    error: null,
  });

  useEffect(() => {
    let active = true;
    let revision = 0;

    if (!auth) {
      setAuthState({
        user: null,
        isAdmin: false,
        isLoading: false,
        error: new Error(firebaseConfigError || 'Firebase authentication is unavailable.'),
      });
      return undefined;
    }

    const unsubscribe = onIdTokenChanged(auth, (user) => {
      const currentRevision = ++revision;

      if (!user) {
        setAuthState({ user: null, isAdmin: false, isLoading: false, error: null });
        return;
      }

      setAuthState({ user, isAdmin: false, isLoading: true, error: null });

      getIdTokenResult(user)
        .then(({ claims }) => {
          if (active && currentRevision === revision) {
            setAuthState({
              user,
              isAdmin: claims.admin === true,
              isLoading: false,
              error: null,
            });
          }
        })
        .catch((error) => {
          if (active && currentRevision === revision) {
            setAuthState({ user, isAdmin: false, isLoading: false, error });
          }
        });
    });

    return () => {
      active = false;
      revision += 1;
      unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={authState}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
