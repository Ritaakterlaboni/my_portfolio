import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertCircle, LoaderCircle, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAdminLoginDestination } from '../context/authRouting';
import Navbar from './Navbar';
import Footer from './Footer';
import LoginPage from '../pages/LoginPage';

export default function AuthSlider() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAdmin, isLoading, authStatus, authErrorMessage, login, initializeAuth } = useAuth();

  const initialAuthError = location.state?.authError === 'admin-required'
    ? 'Administrator access is required for that page.'
    : location.state?.authError === 'session-expired'
      ? 'Your administrator session has expired. Please sign in again.'
    : null;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    const destination = getAdminLoginDestination({
      isLoading,
      user,
      isAdmin,
      from: location.state?.from,
    });
    if (destination) navigate(destination, { replace: true });
  }, [isAdmin, isLoading, location.state, navigate, user]);

  const handleSignIn = async ({ email, password }) => {
    const admin = await login(email, password);
    const destination = getAdminLoginDestination({
      isLoading: false,
      user: admin,
      isAdmin: admin.role === 'admin',
      from: location.state?.from,
    });
    navigate(destination, { replace: true });
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-[#050713] text-slate-100 selection:bg-indigo-500/30 selection:text-cyan-200">
      <div className="fixed left-1/4 top-0 -z-10 h-[500px] w-[500px] rounded-full bg-blue-600/10 blur-[160px]" />
      <div className="fixed bottom-0 right-1/4 -z-10 h-[600px] w-[600px] rounded-full bg-purple-600/10 blur-[180px]" />

      <Navbar />

      <main className="relative flex flex-1 flex-col items-center justify-center px-4 pb-16 pt-28 mesh-bg">
        <div className="absolute inset-0 grid-bg opacity-40" />
        <div className="relative z-10 w-full max-w-xl">
          <div className="mb-5">
            <Link
              to="/"
              className="group inline-flex items-center gap-2 rounded-xl border border-white/10 bg-dark-900/70 px-4 py-2 text-xs font-semibold text-slate-300 backdrop-blur-md transition hover:border-indigo-500/40 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-1" />
              <span>Back to Portfolio</span>
            </Link>
          </div>

          <div className="mb-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-dark-900/75 px-5 py-4 backdrop-blur-2xl">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-300/20 bg-indigo-400/10 text-cyan-200">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white">Portfolio Admin</h1>
              <p className="mt-0.5 text-xs text-slate-400">Administrator sign in</p>
            </div>
          </div>

          {initialAuthError && (
            <p className="mb-4 rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-100" role="alert">
              {initialAuthError}
            </p>
          )}

          {isLoading && (
            <p className="mb-4 flex items-center gap-2 rounded-xl border border-indigo-400/20 bg-indigo-400/10 px-4 py-3 text-sm text-indigo-100" role="status">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Checking for an existing administrator session...
            </p>
          )}

          {authStatus === 'unavailable' && (
            <div className="mb-4 rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100" role="alert">
              <p className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {authErrorMessage || 'The authentication service is temporarily unavailable.'}
              </p>
              <button
                type="button"
                onClick={() => void initializeAuth({ force: true })}
                className="mt-2 text-xs font-semibold text-cyan-200 underline decoration-cyan-400/50 underline-offset-4 hover:text-white"
              >
                Retry session check
              </button>
            </div>
          )}

          <div className="overflow-hidden rounded-3xl border border-white/10 bg-dark-900/75 shadow-glass backdrop-blur-2xl">
            <LoginPage onSubmit={handleSignIn} initialError={null} isCheckingSession={isLoading} />
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
