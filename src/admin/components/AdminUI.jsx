import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  LoaderCircle,
  X,
} from 'lucide-react';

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
        <p className="mt-2 max-w-2xl text-sm text-slate-500">{description}</p>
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
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-modal-title"
        className={`my-auto w-full ${size} overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0d1222] shadow-2xl shadow-black/50`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] px-5 py-4 sm:px-6">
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

export function AdminField({
  label,
  name,
  value,
  onChange,
  type = 'text',
  placeholder = '',
  required = false,
  rows = 4,
  options = [],
  min,
  max,
  disabled = false,
  helperText,
}) {
  const fieldClass =
    'w-full rounded-xl border border-white/[0.09] bg-[#080c18] px-3.5 py-2.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-indigo-400/50 focus:ring-2 focus:ring-indigo-400/10 disabled:cursor-not-allowed disabled:opacity-50';
  const commonProps = {
    id: name,
    name,
    value: value ?? '',
    onChange,
    required,
    disabled,
    'aria-required': required || undefined,
    className: fieldClass,
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-xs font-medium text-slate-300">
        {label}
        {required && <span className="ml-1 text-rose-300">*</span>}
      </label>
      {options.length > 0 ? (
        <select {...commonProps}>
          {options.map((option) => (
            <option key={option.value} value={option.value} className="bg-[#0d1222]">
              {option.label}
            </option>
          ))}
        </select>
      ) : type === 'textarea' ? (
        <textarea {...commonProps} rows={rows} placeholder={placeholder} />
      ) : (
        <input {...commonProps} type={type} placeholder={placeholder} min={min} max={max} />
      )}
      {helperText && <p className="text-[11px] leading-relaxed text-slate-500">{helperText}</p>}
    </div>
  );
}

export function ImageUploadField({ label, preview, onChange, helperText = 'Image files up to 600 KB.' }) {
  const [error, setError] = useState('');

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file.');
      event.target.value = '';
      return;
    }
    if (file.size > 600 * 1024) {
      setError('Image must be 600 KB or smaller for browser demo storage.');
      event.target.value = '';
      return;
    }

    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onChange(reader.result);
      else setError('Could not preview this image.');
    };
    reader.onerror = () => setError('Could not read this image file.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2">
      <span className="block text-xs font-medium text-slate-300">{label}</span>
      <div className="flex flex-col gap-3 rounded-xl border border-dashed border-white/[0.12] bg-[#080c18]/70 p-3 sm:flex-row sm:items-center">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.03]">
          {preview ? (
            <img src={preview} alt={`${label} preview`} className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="h-6 w-6 text-slate-600" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <input
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="block w-full text-xs text-slate-400 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-400/10 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-indigo-200 hover:file:bg-indigo-400/20"
          />
          <p className="mt-2 text-[11px] text-slate-500">{helperText}</p>
          {error && <p className="mt-1 text-[11px] text-rose-300">{error}</p>}
        </div>
      </div>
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

export function AdminLoadingState({ label = 'Loading demo data...' }) {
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

export function ConfirmDialog({ title, description, onCancel, onConfirm, confirmLabel = 'Delete' }) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConfirm = async () => {
    setIsSubmitting(true);
    await onConfirm();
    setIsSubmitting(false);
  };

  return (
    <AdminModal title={title} description={description} onClose={onCancel} size="max-w-md">
      <div className="flex justify-end gap-2 px-5 py-4 sm:px-6">
        <AdminButton variant="secondary" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </AdminButton>
        <AdminButton variant="danger" onClick={handleConfirm} disabled={isSubmitting}>
          {isSubmitting ? 'Deleting...' : confirmLabel}
        </AdminButton>
      </div>
    </AdminModal>
  );
}
