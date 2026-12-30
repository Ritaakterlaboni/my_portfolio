export function requiresSessionInitialization(pathname) {
  return pathname === '/login' || pathname === '/admin' || pathname.startsWith('/admin/');
}

export function createRouteSessionInitializer(initialize) {
  let started = false;

  return (pathname) => {
    if (started || !requiresSessionInitialization(pathname)) return null;
    started = true;
    return initialize();
  };
}

export function createAuthOperationTracker() {
  let revision = 0;
  return {
    begin() {
      revision += 1;
      return revision;
    },
    invalidate() {
      revision += 1;
    },
    isCurrent(operation) {
      return operation === revision;
    },
  };
}

export function createSessionRestoreCache(restore) {
  let sharedPromise = null;
  return {
    get() {
      if (!sharedPromise) sharedPromise = Promise.resolve().then(restore);
      return sharedPromise;
    },
    reset() {
      sharedPromise = null;
    },
  };
}

export function getProtectedRouteDecision({ isLoading, authStatus, user, isAdmin }) {
  if (isLoading || authStatus === 'idle' || authStatus === 'checking') return 'loading';
  if (authStatus === 'unavailable') return 'unavailable';
  if (!user) return 'login';
  if (!isAdmin) return 'admin-required';
  return 'allow';
}

export function getAdminLoginDestination({ isLoading, user, isAdmin, from }) {
  if (isLoading || !user || !isAdmin) return null;
  if (from?.pathname?.startsWith('/admin')) {
    return `${from.pathname}${from.search || ''}`;
  }
  return '/admin/dashboard';
}

export function getInitializationFailureState(error, user) {
  if (error?.terminalAuth) {
    return { user: null, authStatus: 'unauthenticated', error };
  }

  return {
    user,
    authStatus: user ? 'authenticated' : 'unavailable',
    error,
  };
}
