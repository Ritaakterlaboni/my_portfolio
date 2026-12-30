import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getProtectedRouteDecision } from '../context/authRouting';

export default function ProtectedRoute({ children }) {
  const { user, isAdmin, isLoading, authStatus, authErrorMessage, error, initializeAuth } = useAuth();
  const location = useLocation();
  const decision = getProtectedRouteDecision({ isLoading, authStatus, user, isAdmin });

  if (decision === 'loading') {
    return (
      <main
        className="flex min-h-screen items-center justify-center bg-[#050713] px-4 text-slate-300"
        role="status"
      >
        Verifying administrator access...
      </main>
    );
  }

  if (decision === 'unavailable') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#050713] px-4 text-center text-slate-300">
        <p role="alert">{authErrorMessage || 'The authentication service is temporarily unavailable.'}</p>
        <button
          type="button"
          onClick={() => void initializeAuth({ force: true })}
          className="rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-4 py-2 text-sm font-semibold text-indigo-100 hover:bg-indigo-500/25"
        >
          Retry session check
        </button>
      </main>
    );
  }

  if (decision === 'login' || decision === 'admin-required') {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: location,
          ...(decision === 'admin-required'
            ? { authError: 'admin-required' }
            : error?.terminalAuth
              ? { authError: 'session-expired' }
              : {}),
        }}
      />
    );
  }

  return children;
}
