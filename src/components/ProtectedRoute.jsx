import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { user, isAdmin, isLoading, error } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <main
        className="flex min-h-screen items-center justify-center bg-[#050713] px-4 text-slate-300"
        role="status"
      >
        Verifying administrator access...
      </main>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (error || !isAdmin) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: location,
          authError: error ? 'verification-failed' : 'admin-required',
        }}
      />
    );
  }

  return children;
}
