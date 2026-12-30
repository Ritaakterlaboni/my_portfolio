import { useEffect, useRef, useState } from 'react';
import { AdminButton, AdminModal, AdminNotice } from './AdminUI';
import { SkillIcon } from '../../components/SkillIcon';
import { getSafeSkillError } from '../../services/skillService.js';
import {
  SKILL_ICON_OPTIONS,
  getSkillIconLightContrastClass,
  isValidHexColor,
} from '../../services/skillUiState.js';
import {
  SKILL_CATEGORY_SUGGESTIONS,
  SKILL_LIMITS,
  countCodePoints,
  createSkillFormValues,
  serializeSkillForm,
  validateSkillForm,
} from '../../services/skillAdminFormState.js';

const inputClass = 'mt-1.5 min-h-11 w-full rounded-xl border border-white/[0.09] bg-[#080c18] px-3.5 py-2.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-indigo-400/50 focus:ring-2 focus:ring-indigo-400/10 disabled:opacity-60';
const textareaClass = `${inputClass} min-h-24 resize-y leading-relaxed`;

function FieldError({ error }) {
  return error ? <p className="mt-1.5 text-xs text-rose-300" role="alert">{error}</p> : null;
}

export default function SkillFormModal({ skill, categorySuggestions = [], onClose, onSave }) {
  const [values, setValues] = useState(() => createSkillFormValues(skill));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [pending, setPending] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const initialValuesRef = useRef(JSON.stringify(values));
  const contentRef = useRef(null);
  const nameRef = useRef(null);
  const discardButtonRef = useRef(null);

  const isDirty = JSON.stringify(values) !== initialValuesRef.current;

  useEffect(() => {
    const focusFrame = window.requestAnimationFrame(() => {
      if (confirmDiscard) discardButtonRef.current?.focus();
      else nameRef.current?.focus();
    });

    const trapTab = (event) => {
      if (event.key !== 'Tab') return;
      const dialog = contentRef.current?.closest('[role="dialog"]');
      const focusable = [...(dialog?.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ) ?? [])].filter((element) => !element.hasAttribute('hidden'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', trapTab);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', trapTab);
    };
  }, [confirmDiscard]);

  const requestClose = () => {
    if (pending) return;
    if (isDirty) setConfirmDiscard(true);
    else onClose();
  };

  const updateField = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setSubmitError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (pending) return;

    const validationErrors = validateSkillForm(values);
    setErrors(validationErrors);
    setSubmitError('');
    if (Object.keys(validationErrors).length) {
      const firstInvalid = Object.keys(validationErrors)[0];
      contentRef.current?.querySelector(`[name="${firstInvalid}"]`)?.focus();
      return;
    }

    setPending(true);
    try {
      await onSave(serializeSkillForm(values));
    } catch (error) {
      setSubmitError(getSafeSkillError(error, 'Skill could not be saved. Review the fields and try again.'));
      setPending(false);
    }
  };

  const allCategoryHints = [...new Set([...SKILL_CATEGORY_SUGGESTIONS, ...categorySuggestions])]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));

  const numericProficiency = /^\d+$/.test(String(values.proficiency).trim())
    ? Math.max(0, Math.min(100, Number(values.proficiency)))
    : 0;
  const previewColor = isValidHexColor(values.color) ? values.color.trim() : '#6366f1';
  const previewProgressColor = isValidHexColor(values.progressColor) ? values.progressColor.trim() : previewColor;

  return (
    <AdminModal
      title={confirmDiscard ? 'Discard unsaved changes?' : (skill ? 'Edit skill' : 'Add skill')}
      description={confirmDiscard
        ? 'Your unsaved skill changes will be lost if you close this form.'
        : 'Manage technical skill entries and presentation styling for the public Skills section.'}
      onClose={requestClose}
      size="max-w-3xl"
    >
      {confirmDiscard ? (
        <div ref={contentRef} className="space-y-5 px-5 py-5 sm:px-6">
          <AdminNotice type="error">This form contains unsaved changes.</AdminNotice>
          <div className="flex flex-col-reverse justify-end gap-2 border-t border-white/[0.06] pt-4 sm:flex-row">
            <AdminButton variant="secondary" onClick={() => setConfirmDiscard(false)}>
              Keep editing
            </AdminButton>
            <button
              ref={discardButtonRef}
              type="button"
              onClick={onClose}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 sm:text-sm"
            >
              Discard changes
            </button>
          </div>
        </div>
      ) : (
        <form ref={contentRef} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {submitError && <AdminNotice type="error">{submitError}</AdminNotice>}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-300">
                <span className="flex items-center justify-between gap-2">
                  <span>Skill name <span className="text-rose-300" aria-hidden="true">*</span></span>
                  <span className="font-mono text-[11px] font-normal text-slate-500">
                    {countCodePoints(values.name)} / {SKILL_LIMITS.name}
                  </span>
                </span>
                <input
                  ref={nameRef}
                  name="name"
                  value={values.name}
                  maxLength={SKILL_LIMITS.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  className={inputClass}
                  placeholder="e.g. React.js"
                  autoComplete="off"
                  disabled={pending}
                />
                <FieldError error={errors.name} />
              </label>

              <label className="text-xs font-semibold text-slate-300">
                <span>Category slug <span className="text-rose-300" aria-hidden="true">*</span></span>
                <input
                  name="category"
                  list="admin-skill-category-presets"
                  value={values.category}
                  maxLength={SKILL_LIMITS.category}
                  onChange={(event) => updateField('category', event.target.value.toLowerCase())}
                  className={inputClass}
                  placeholder="frontend, backend, tools"
                  autoComplete="off"
                  disabled={pending}
                />
                <datalist id="admin-skill-category-presets">
                  {allCategoryHints.map((item) => <option key={item} value={item} />)}
                </datalist>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SKILL_CATEGORY_SUGGESTIONS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={pending}
                      onClick={() => updateField('category', preset)}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                        values.category === preset
                          ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-200'
                          : 'border-white/[0.08] bg-white/[0.03] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <FieldError error={errors.category} />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="text-xs font-semibold text-slate-300">
                <label htmlFor="skill-proficiency-input" className="flex items-center justify-between gap-2">
                  <span>Proficiency (0–100) <span className="text-rose-300" aria-hidden="true">*</span></span>
                  <span className="font-mono text-[11px] text-indigo-300">{numericProficiency}%</span>
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <input
                    id="skill-proficiency-input"
                    name="proficiency"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={values.proficiency}
                    onChange={(event) => updateField('proficiency', event.target.value)}
                    className={`${inputClass} mt-0 w-24 shrink-0`}
                    placeholder="0-100"
                    disabled={pending}
                  />
                  <input
                    type="range"
                    aria-label="Proficiency slider"
                    min={0}
                    max={100}
                    step={1}
                    value={numericProficiency}
                    onChange={(event) => updateField('proficiency', event.target.value)}
                    className="h-2 w-full cursor-pointer accent-indigo-500"
                    disabled={pending}
                  />
                </div>
                <FieldError error={errors.proficiency} />
              </div>

              <label className="text-xs font-semibold text-slate-300">
                <span>Display order <span className="font-normal text-slate-500">(lower appears first)</span></span>
                <input
                  name="displayOrder"
                  type="number"
                  min={0}
                  step={1}
                  value={values.displayOrder}
                  onChange={(event) => updateField('displayOrder', event.target.value)}
                  className={inputClass}
                  disabled={pending}
                />
                <FieldError error={errors.displayOrder} />
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-300">
              <span className="flex items-center justify-between gap-2">
                <span>Description</span>
                <span className="font-mono text-[11px] font-normal text-slate-500">
                  {countCodePoints(values.description)} / {SKILL_LIMITS.description}
                </span>
              </span>
              <textarea
                name="description"
                value={values.description}
                maxLength={SKILL_LIMITS.description}
                rows={2}
                onChange={(event) => updateField('description', event.target.value)}
                className={textareaClass}
                placeholder="Key frameworks, capabilities, or workflow focus"
                disabled={pending}
              />
              <FieldError error={errors.description} />
            </label>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-xs font-semibold text-slate-300">
                Icon key
                <input
                  name="iconKey"
                  list="admin-skill-icon-keys"
                  value={values.iconKey}
                  maxLength={SKILL_LIMITS.iconKey}
                  onChange={(event) => updateField('iconKey', event.target.value.toLowerCase())}
                  className={inputClass}
                  placeholder="e.g. react, nodejs"
                  autoComplete="off"
                  disabled={pending}
                />
                <datalist id="admin-skill-icon-keys">
                  {SKILL_ICON_OPTIONS.map((item) => (
                    <option key={item.key} value={item.key}>{item.label}</option>
                  ))}
                </datalist>
                <FieldError error={errors.iconKey} />
              </label>

              <div className="text-xs font-semibold text-slate-300">
                <label htmlFor="skill-color-hex">Icon color</label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Pick icon color"
                    value={previewColor}
                    onChange={(event) => updateField('color', event.target.value)}
                    className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-white/[0.09] bg-[#080c18] p-1"
                    disabled={pending}
                  />
                  <input
                    id="skill-color-hex"
                    name="color"
                    type="text"
                    value={values.color}
                    maxLength={7}
                    onChange={(event) => updateField('color', event.target.value)}
                    className={`${inputClass} mt-0 font-mono`}
                    placeholder="#61dafb"
                    disabled={pending}
                  />
                </div>
                <FieldError error={errors.color} />
              </div>

              <div className="text-xs font-semibold text-slate-300">
                <label htmlFor="skill-progress-color-hex">Progress bar color</label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Pick progress bar color"
                    value={previewProgressColor}
                    onChange={(event) => updateField('progressColor', event.target.value)}
                    className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-white/[0.09] bg-[#080c18] p-1"
                    disabled={pending}
                  />
                  <input
                    id="skill-progress-color-hex"
                    name="progressColor"
                    type="text"
                    value={values.progressColor}
                    maxLength={7}
                    onChange={(event) => updateField('progressColor', event.target.value)}
                    className={`${inputClass} mt-0 font-mono`}
                    placeholder="#38bdf8"
                    disabled={pending}
                  />
                </div>
                <FieldError error={errors.progressColor} />
              </div>
            </div>

            {/* Live Icon Presets & Card Preview */}
            <div className="grid gap-4 rounded-2xl border border-white/[0.07] bg-[#080c18] p-4 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center">
              <div>
                <p className="text-xs font-semibold text-slate-300">Quick icon selector</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {SKILL_ICON_OPTIONS.slice(0, 18).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={pending}
                      title={opt.label}
                      aria-label={`Select ${opt.label} icon`}
                      onClick={() => updateField('iconKey', opt.key)}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border text-sm transition ${
                        values.iconKey === opt.key
                          ? 'border-indigo-400/50 bg-indigo-500/20 text-white'
                          : 'border-white/[0.07] bg-white/[0.03] text-slate-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      <SkillIcon iconKey={opt.key} category={values.category} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#0d1222] p-4">
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#050713] text-xl ${getSkillIconLightContrastClass(values)}`}
                    style={{ color: previewColor }}
                  >
                    <SkillIcon iconKey={values.iconKey} category={values.category} />
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-400">{numericProficiency}%</span>
                </div>
                <p className="mt-2.5 truncate text-sm font-bold text-white">
                  {values.name.trim() || 'Skill Preview'}
                </p>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${numericProficiency}%`,
                      backgroundColor: previewProgressColor,
                    }}
                  />
                </div>
              </div>
            </div>

            <label className="flex min-h-11 items-center gap-3 rounded-xl border border-white/[0.09] bg-[#080c18] px-3.5 py-2.5 text-sm text-slate-300">
              <input
                name="active"
                type="checkbox"
                checked={values.active}
                onChange={(event) => updateField('active', event.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-slate-900 text-indigo-500 focus:ring-indigo-400"
                disabled={pending}
              />
              Active skill (visible in the public portfolio Skills section)
            </label>
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-white/[0.07] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <AdminButton variant="secondary" disabled={pending} onClick={requestClose}>
              Cancel
            </AdminButton>
            <AdminButton type="submit" disabled={pending} aria-busy={pending}>
              {pending ? 'Saving...' : (skill ? 'Save skill' : 'Create skill')}
            </AdminButton>
          </div>
        </form>
      )}
    </AdminModal>
  );
}
