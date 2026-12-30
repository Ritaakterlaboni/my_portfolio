import { useEffect, useLayoutEffect, useRef } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  X,
} from 'lucide-react';
import { lockDocumentScroll } from '../../services/modalScrollLock.js';

export function AdminPageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 sm:mb-8 sm:flex-row sm:items-end">
      <div>
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-300">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl md:max-w-[35rem] lg:max-w-2xl text-sm text-slate-500">{description}</p>
      </div>
      {action && <div className="self-start sm:self-auto">{action}</div>}
    </div>
  );
}
export function AdminButton({
  children,
  variant = 'primary',
  icon: Icon,
  type = 'button',
  disabled = false,
  className = '',
  ...props
}) {
  const variants = {
    primary: 'border border-indigo-400/20 bg-indigo-500 text-white shadow-lg shadow-indigo-950/30 hover:bg-indigo-400',
    secondary: 'border border-white/[0.09] bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]',
    danger: 'border border-rose-400/20 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20',
    ghost: 'border border-transparent text-slate-400 hover:bg-white/[0.05] hover:text-white',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${variants[variant]} ${className}`}
      {...props}
    >
      {Icon && <Icon className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function AdminModal({ title, description, onClose, children, size = 'max-w-2xl' }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useLayoutEffect(() => lockDocumentScroll({
    body: document.body,
    root: document.documentElement,
    windowRef: window,
  }), []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] flex h-screen h-[100dvh] items-center justify-center overflow-hidden overscroll-contain bg-slate-950/75 p-3 backdrop-blur-sm sm:p-4"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-modal-title"
        className={`flex max-h-[calc(100vh-1.5rem)] max-h-[calc(100dvh-1.5rem)] min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0d1222] shadow-2xl shadow-black/50 sm:max-h-[calc(100vh-2rem)] sm:max-h-[calc(100dvh-2rem)] ${size}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.07] px-5 py-4 sm:px-6">
          <div>
            <h2 id="admin-modal-title" className="text-base font-semibold text-white">
              {title}
            </h2>
            {description && <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p>}
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function AdminNotice({ type = 'success', children, onDismiss }) {
  const isError = type === 'error';
  const Icon = isError ? AlertCircle : CheckCircle2;

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`mb-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
        isError
          ? 'border-rose-400/20 bg-rose-400/[0.07] text-rose-200'
          : 'border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200'
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1 leading-relaxed">{children}</p>
      {onDismiss && (
        <button
          type="button"
          aria-label="Dismiss message"
          onClick={onDismiss}
          className="rounded p-0.5 opacity-70 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function AdminLoadingState({ label = 'Loading...' }) {
  return (
    <div className="flex min-h-48 items-center justify-center gap-3 rounded-2xl border border-white/[0.07] bg-[#0d1222] text-sm text-slate-400">
      <LoaderCircle className="h-5 w-5 animate-spin text-indigo-300" />
      {label}
    </div>
  );
}

export function AdminEmptyState({ title, description, icon: Icon, action }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.09] bg-[#0d1222] px-6 py-10 text-center">
      {Icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-400/[0.09] text-indigo-300">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h2 className="text-sm font-semibold text-slate-200">{title}</h2>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
