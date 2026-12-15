import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Sparkles, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createAccount, signInAdmin } from '../services/authService';
import Navbar from './Navbar';
import Footer from './Footer';
import LoginPage from '../pages/LoginPage';
import SignUpPage from '../pages/SignUpPage';

export default function AuthSlider() {
  const location = useLocation();
  const navigate = useNavigate();
  const isSignUp = location.pathname === '/signup';
  const { user, isAdmin, isLoading } = useAuth();

  const initialAuthError = location.state?.authError === 'admin-required'
    ? 'This account does not have administrator access.'
    : location.state?.authError === 'verification-failed'
      ? 'Could not verify administrator access. Please sign in again.'
      : null;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useEffect(() => {
    if (!isLoading && user && isAdmin) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [isAdmin, isLoading, navigate, user]);

  const goToLogin = () => navigate('/login');
  const goToSignUp = () => navigate('/signup');
  const handleSignIn = ({ email, password, rememberMe }) =>
    signInAdmin(email, password, rememberMe);
  const handleSignUp = ({ name, email, password }) =>
    createAccount(email, password, name);

  return (
    <div className="relative min-h-screen bg-[#050713] text-slate-100 selection:bg-indigo-500/30 selection:text-cyan-200 overflow-x-hidden flex flex-col">
      {/* Global Background Ambient Glows matching existing theme */}
      <div className="fixed top-0 left-1/4 -z-10 h-[500px] w-[500px] rounded-full bg-blue-600/10 blur-[160px] pointer-events-none" />
      <div className="fixed bottom-0 right-1/4 -z-10 h-[600px] w-[600px] rounded-full bg-purple-600/10 blur-[180px] pointer-events-none" />

      <Navbar />

      <main className="relative flex-1 flex flex-col items-center justify-center pt-28 pb-16 px-4 mesh-bg">
        <div className="absolute inset-0 grid-bg opacity-40 pointer-events-none" />

        <div className="relative z-10 w-full max-w-[960px]">
          {/* Back to Portfolio link */}
          <div className="mb-5 flex items-center justify-between">
            <Link
              to="/"
              className="group inline-flex items-center gap-2 rounded-xl border border-white/10 bg-dark-900/70 px-4 py-2 text-xs font-semibold text-slate-300 backdrop-blur-md transition-all hover:border-indigo-500/40 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-x-1" />
              <span>Back to Portfolio</span>
            </Link>
          </div>

          {/* ───── Desktop Two-Sided Sliding Card (md and up) ───── */}
          <div className="hidden md:block relative w-full min-h-[590px] overflow-hidden rounded-3xl border border-white/10 bg-dark-900/75 backdrop-blur-2xl shadow-glass">
            {/* Sign In Panel (Left half when active) */}
            <div
              className={`absolute top-0 left-0 h-full w-1/2 transition-all duration-700 ease-in-out ${
                isSignUp
                  ? 'translate-x-full opacity-0 z-10 pointer-events-none'
                  : 'translate-x-0 opacity-100 z-20 pointer-events-auto'
              }`}
              aria-hidden={isSignUp}
            >
              <LoginPage
                onSwitchMode={goToSignUp}
                onSubmit={handleSignIn}
                initialError={initialAuthError}
              />
            </div>

            {/* Sign Up Panel (Right half when active) */}
            <div
              className={`absolute top-0 left-0 h-full w-1/2 transition-all duration-700 ease-in-out ${
                isSignUp
                  ? 'translate-x-full opacity-100 z-20 pointer-events-auto'
                  : 'translate-x-0 opacity-0 z-10 pointer-events-none'
              }`}
              aria-hidden={!isSignUp}
            >
              <SignUpPage onSwitchMode={goToLogin} onSubmit={handleSignUp} />
            </div>

            {/* Sliding Overlay Container */}
            <div
              className={`absolute top-0 left-1/2 h-full w-1/2 overflow-hidden z-30 transition-transform duration-700 ease-in-out ${
                isSignUp ? '-translate-x-full' : 'translate-x-0'
              }`}
            >
              {/* Double-width Gradient Overlay Track */}
              <div
                className={`relative -left-full h-full w-[200%] bg-gradient-to-br from-blue-600/95 via-indigo-700/95 to-purple-800/95 transition-transform duration-700 ease-in-out ${
                  isSignUp ? 'translate-x-1/2' : 'translate-x-0'
                }`}
              >
                {/* Decorative Grid & Ambient Blobs inside Overlay */}
                <div className="absolute inset-0 grid-bg opacity-30 pointer-events-none" />
                <div className="absolute -top-24 -left-24 h-64 w-64 rounded-full bg-cyan-400/20 blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 -right-24 h-64 w-64 rounded-full bg-purple-400/25 blur-3xl pointer-events-none" />

                {/* Left Overlay Panel (Visible when Sign Up is active -> prompts Sign In) */}
                <div
                  className={`auth-overlay-panel absolute top-0 left-0 flex h-full w-1/2 flex-col items-center justify-center px-10 text-center transition-transform duration-700 ease-in-out ${
                    isSignUp ? 'translate-x-0' : '-translate-x-[20%]'
                  }`}
                >
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-cyan-300 backdrop-blur-md shadow-glow-indigo">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h2 className="font-display text-3xl font-extrabold text-white">
                    Welcome Back!
                  </h2>
                  <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-200">
                    Already have an account? Sign in with your credentials to stay connected and manage your profile.
                  </p>
                  <button
                    type="button"
                    onClick={goToLogin}
                    className="mt-8 inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-8 py-3 text-sm font-semibold text-white backdrop-blur-md transition-all duration-300 hover:bg-white hover:text-dark-950 hover:scale-105 active:scale-95"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Sign In</span>
                  </button>
                </div>

                {/* Right Overlay Panel (Visible when Login is active -> prompts Sign Up) */}
                <div
                  className={`auth-overlay-panel absolute top-0 right-0 flex h-full w-1/2 flex-col items-center justify-center px-10 text-center transition-transform duration-700 ease-in-out ${
                    isSignUp ? 'translate-x-[20%]' : 'translate-x-0'
                  }`}
                >
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-cyan-300 backdrop-blur-md shadow-glow-indigo">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h2 className="font-display text-3xl font-extrabold text-white">
                    Hello, Friend!
                  </h2>
                  <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-200">
                    New here? Create an account in seconds and explore a seamless, modern authentication experience.
                  </p>
                  <button
                    type="button"
                    onClick={goToSignUp}
                    className="mt-8 inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-8 py-3 text-sm font-semibold text-white backdrop-blur-md transition-all duration-300 hover:bg-white hover:text-dark-950 hover:scale-105 active:scale-95"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>Sign Up</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ───── Mobile / Small Screen Sliding Card (< md) ───── */}
          <div className="md:hidden w-full overflow-hidden rounded-3xl border border-white/10 bg-dark-900/75 backdrop-blur-2xl shadow-glass">
            {/* Mobile Mode Toggle Bar */}
            <div className="border-b border-white/10 p-4">
              <div className="relative grid grid-cols-2 rounded-xl border border-white/10 bg-dark-950/80 p-1">
                <span
                  aria-hidden="true"
                  className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 shadow-glow-indigo transition-transform duration-500 ease-in-out ${
                    isSignUp ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
                <button
                  type="button"
                  onClick={goToLogin}
                  className={`relative z-10 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                    !isSignUp ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={goToSignUp}
                  className={`relative z-10 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors ${
                    isSignUp ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Sign Up</span>
                </button>
              </div>
            </div>

            {/* Mobile Sliding Track */}
            <div
              className={`flex w-[200%] transition-transform duration-500 ease-in-out ${
                isSignUp ? '-translate-x-1/2' : 'translate-x-0'
              }`}
            >
              <div className="w-1/2 shrink-0">
                <LoginPage
                  onSwitchMode={goToSignUp}
                  onSubmit={handleSignIn}
                  initialError={initialAuthError}
                />
              </div>
              <div className="w-1/2 shrink-0">
                <SignUpPage onSwitchMode={goToLogin} onSubmit={handleSignUp} />
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
