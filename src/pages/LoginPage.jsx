import { useEffect, useState } from "react";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { getAuthErrorMessage } from "../services/authService";

const email = import.meta.env.VITE_PRIMARY_EMAIL;
const password = import.meta.env.VITE_Password;

export default function LoginPage({
  onSubmit,
  initialError,
  isCheckingSession = false,
}) {
  const [formData, setFormData] = useState({
    email: email,
    password: password,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [authError, setAuthError] = useState(initialError);

  useEffect(() => {
    setAuthError(initialError || null);
  }, [initialError]);

  const validate = () => {
    const nextErrors = {};
    if (!formData.email.trim()) {
      nextErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }

    if (!formData.password) {
      nextErrors.password = "Password is required.";
    } else if (new TextEncoder().encode(formData.password).length > 72) {
      nextErrors.password = "Password must be no longer than 72 UTF-8 bytes.";
    }

    return nextErrors;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    setAuthError(null);
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isCheckingSession) return;
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    setStatusMessage(null);
    setAuthError(null);

    try {
      await onSubmit({
        email: formData.email.trim(),
        password: formData.password,
      });
      setStatusMessage("Signed in successfully! Welcome back.");
      setFormData((prev) => ({ ...prev, password: "" }));
    } catch (error) {
      setAuthError(getAuthErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col justify-center px-5 py-6 sm:px-8 lg:px-10 sm:py-10">
      <div className="mb-6">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-mono uppercase tracking-widest text-cyan-300">
          <LogIn className="h-3.5 w-3.5" />
          <span>Administrator Access</span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          Sign In
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
          Sign in to manage the portfolio.
        </p>
      </div>

      {statusMessage && (
        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}


{authError && (
  <div
    className="mb-5 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm dark:border-rose-500/30 dark:bg-rose-500/10"
    role="alert"
  >
    <AlertCircle className="h-4 w-4 shrink-0 text-rose-800 dark:text-rose-300" />
    <span className="text-rose-800 dark:text-rose-200">
      {authError}
    </span>
  </div>
)}


      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Email Field */}
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-email"
              type="email"
              name="email"
              autoComplete="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="you@example.com"
              className={`w-full rounded-xl border bg-dark-950/80 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none transition-all focus:border-indigo-500 focus:shadow-glow-indigo ${
                errors.email ? "border-rose-500/80" : "border-white/10"
              }`}
            />
          </div>
          {errors.email && (
            <p className="mt-1 flex items-center gap-1 text-xs text-rose-400">
              <AlertCircle className="h-3 w-3 shrink-0" />
              <span>{errors.email}</span>
            </p>
          )}
        </div>

        {/* Password Field */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="login-password"
              className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
              Password
            </label>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter your password"
              className={`w-full rounded-xl border bg-dark-950/80 py-3 pl-10 pr-11 text-sm text-white placeholder-slate-500 outline-none transition-all focus:border-indigo-500 focus:shadow-glow-indigo ${
                errors.password ? "border-rose-500/80" : "border-white/10"
              }`}
            />
            {/* <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-white">
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button> */}
          </div>
          {errors.password && (
            <p className="mt-1 flex items-center gap-1 text-xs text-rose-400">
              <AlertCircle className="h-3 w-3 shrink-0" />
              <span>{errors.password}</span>
            </p>
          )}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting || isCheckingSession}
          className="group mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 py-3.5 text-sm font-semibold text-white shadow-glow-indigo transition-all duration-300 hover:from-blue-500 hover:to-purple-500 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60">
          {isSubmitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              <span>Signing In...</span>
            </>
          ) : (
            <>
              <span>Sign In</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </>
          )}
        </button>
      </form>
    </div>
  );
}
