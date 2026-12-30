import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  getAuthErrorMessage,
  refreshAdminSession,
  signInAdmin,
  signOutUser,
  subscribeToAuthFailures,
} from '../services/authService';
import {
  createAuthOperationTracker,
  createRouteSessionInitializer,
  createSessionRestoreCache,
  getInitializationFailureState,
} from './authRouting';

const AuthContext = createContext(null);
const sessionRestoreCache = createSessionRestoreCache(refreshAdminSession);

function getAdminFromResponse(response) {
  const admin = response?.data?.admin;
  if (!admin || admin.role !== 'admin' || typeof admin.id !== 'string') {
    throw new Error('The backend returned an invalid administrator profile.');
  }

  return {
    id: admin.id,
    name: typeof admin.name === 'string' ? admin.name : '',
    email: typeof admin.email === 'string' ? admin.email : '',
    role: 'admin',
  };
}

function stateFor(user, authStatus, error = null) {
  return {
    user,
    isAuthenticated: Boolean(user),
    isAdmin: user?.role === 'admin',
    isLoading: authStatus === 'idle' || authStatus === 'checking',
    authStatus,
    error,
  };
}

export function AuthProvider({ children }) {
  const location = useLocation();
  const [authState, setAuthState] = useState(() => stateFor(null, 'idle'));
  const mountedRef = useRef(false);
  const operationTrackerRef = useRef(null);
  if (!operationTrackerRef.current) operationTrackerRef.current = createAuthOperationTracker();
  const operationTracker = operationTrackerRef.current;

  const initializeAuth = useCallback(async ({ force = false } = {}) => {
    if (force) sessionRestoreCache.reset();
    const operation = operationTracker.begin();
    setAuthState((current) => stateFor(current.user, 'checking'));

    try {
      const response = await sessionRestoreCache.get();
      const admin = getAdminFromResponse(response);
      if (mountedRef.current && operationTracker.isCurrent(operation)) {
        setAuthState(stateFor(admin, 'authenticated'));
      }
      return true;
    } catch (error) {
      if (mountedRef.current && operationTracker.isCurrent(operation)) {
        setAuthState((current) => {
          const failureState = getInitializationFailureState(error, current.user);
          return stateFor(failureState.user, failureState.authStatus, failureState.error);
        });
      }
      return false;
    }
  }, [operationTracker]);

  const login = useCallback(async (email, password) => {
    sessionRestoreCache.reset();
    const operation = operationTracker.begin();
    try {
      const response = await signInAdmin(email, password);
      const admin = getAdminFromResponse(response);
      if (mountedRef.current && operationTracker.isCurrent(operation)) {
        setAuthState(stateFor(admin, 'authenticated'));
      }
      return admin;
    } catch (error) {
      if (mountedRef.current && operationTracker.isCurrent(operation)) {
        setAuthState((current) => stateFor(current.user, current.user ? 'authenticated' : 'unauthenticated', error));
      }
      throw error;
    }
  }, [operationTracker]);

  const logout = useCallback(async () => {
    sessionRestoreCache.reset();
    const operation = operationTracker.begin();
    try {
      await signOutUser();
      if (mountedRef.current && operationTracker.isCurrent(operation)) {
        setAuthState(stateFor(null, 'unauthenticated'));
      }
      return true;
    } catch (error) {
      if (mountedRef.current && operationTracker.isCurrent(operation)) {
        setAuthState(error?.terminalAuth
          ? stateFor(null, 'unauthenticated', error)
          : (current) => stateFor(current.user, current.user ? 'authenticated' : 'unavailable', error));
      }
      throw error;
    }
  }, [operationTracker]);

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = subscribeToAuthFailures((error) => {
      if (mountedRef.current) {
        // A terminal refresh result invalidates every older login or restore.
        operationTracker.invalidate();
        sessionRestoreCache.reset();
        setAuthState(stateFor(null, 'unauthenticated', error));
      }
    });

    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [operationTracker]);

  const routeInitializerRef = useRef(null);
  if (!routeInitializerRef.current) {
    routeInitializerRef.current = createRouteSessionInitializer(() => initializeAuth());
  }

  useEffect(() => {
    const initialization = routeInitializerRef.current(location.pathname);
    if (initialization) void initialization;
  }, [location.pathname]);

  const value = {
    ...authState,
    login,
    logout,
    initializeAuth,
    authErrorMessage: authState.error ? getAuthErrorMessage(authState.error, 'verify session') : null,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider.');
  return context;
}
