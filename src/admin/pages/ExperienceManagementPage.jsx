import { useState } from 'react';
import { BriefcaseBusiness, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  AdminButton,
  AdminEmptyState,
  AdminField,
  AdminLoadingState,
  AdminModal,
  AdminNotice,
  AdminPageHeader,
  ConfirmDialog,
} from '../components/AdminUI';
import useAdminCollection from '../hooks/useAdminCollection';

const employmentOptions = ['Full-time', 'Part-time', 'Contract', 'Freelance', 'Internship'].map(
  (type) => ({ value: type, label: type })
);
const emptyExperience = {
  jobTitle: '',
  organization: '',
  employmentType: 'Full-time',
  startDate: '',
  endDate: '',
  current: false,
  description: '',
};

function ExperienceForm({ initialExperience, onCancel, onSave }) {
  const [form, setForm] = useState(initialExperience || emptyExperience);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
      ...(name === 'current' && checked ? { endDate: '' } : {}),
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    const saved = await onSave({ ...form, endDate: form.current ? '' : form.endDate });
    setIsSaving(false);
    if (!saved) setFormError('Unable to save this experience. Review the page error and retry.');
  };

  return (
    <AdminModal
      title={initialExperience ? 'Edit experience' : 'Add experience'}
      description="Experience details are saved as browser demo data."
      onClose={onCancel}
    >
      <form onSubmit={handleSubmit} className="max-h-[calc(100vh-150px)] space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
        {formError && <AdminNotice type="error">{formError}</AdminNotice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField label="Job title" name="jobTitle" value={form.jobTitle} onChange={handleChange} placeholder="Frontend Developer" required />
          <AdminField label="Organization" name="organization" value={form.organization} onChange={handleChange} placeholder="Company name" required />
        </div>
        <AdminField
          label="Employment type"
          name="employmentType"
          value={form.employmentType}
          onChange={handleChange}
          options={employmentOptions}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField label="Start date" name="startDate" type="month" value={form.startDate} onChange={handleChange} required />
          <AdminField label="End date" name="endDate" type="month" value={form.endDate} onChange={handleChange} disabled={form.current} />
        </div>
        <label className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-xs font-medium text-slate-300">
          <input
            type="checkbox"
            name="current"
            checked={form.current}
            onChange={handleChange}
            className="h-4 w-4 rounded border-white/20 bg-[#080c18] text-indigo-500 focus:ring-indigo-400"
          />
          I currently work here
        </label>
        <AdminField label="Description" name="description" type="textarea" rows={4} value={form.description} onChange={handleChange} placeholder="Describe your responsibilities and achievements" required />
        <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
          <AdminButton variant="secondary" onClick={onCancel} disabled={isSaving}>Cancel</AdminButton>
          <AdminButton type="submit" disabled={isSaving}>{isSaving ? 'Saving...' : 'Save experience'}</AdminButton>
        </div>
      </form>
    </AdminModal>
  );
}

export default function ExperienceManagementPage() {
  const { items, isLoading, error, setError, save, remove, reload } = useAdminCollection('experience');
  const [editingExperience, setEditingExperience] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const [experienceToDelete, setExperienceToDelete] = useState(null);
  const [notice, setNotice] = useState('');

  const handleSave = async (experience) => {
    const saved = await save(experience);
    if (saved) {
      setIsAdding(false);
      setEditingExperience(null);
      setNotice(experience.id ? 'Experience changes saved.' : 'Experience added to demo data.');
    }
    return saved;
  };

  const handleDelete = async () => {
    if (await remove(experienceToDelete.id)) {
      setExperienceToDelete(null);
      setNotice('Experience removed from demo data.');
    }
  };

  return (
    <>
      <AdminPageHeader
        eyebrow="Portfolio content"
        title="Experience"
        description="Showcase your roles, responsibilities, and career history."
        action={
          <AdminButton
            icon={Plus}
            onClick={() => {
              setError('');
              setIsAdding(true);
            }}
          >
            Add Experience
          </AdminButton>
        }
      />
      {notice && <AdminNotice onDismiss={() => setNotice('')}>{notice}</AdminNotice>}
      {error && (
        <AdminNotice type="error" onDismiss={() => setError('')}>
          {error}
          {items.length === 0 && <button type="button" onClick={reload} className="ml-2 underline">Retry</button>}
        </AdminNotice>
      )}
      {isLoading ? (
        <AdminLoadingState label="Loading experience..." />
      ) : items.length === 0 ? (
        <AdminEmptyState
          title="No experience added"
          description="Add a role to highlight your professional experience."
          icon={BriefcaseBusiness}
          action={<AdminButton icon={Plus} onClick={() => setIsAdding(true)}>Add experience</AdminButton>}
        />
      ) : (
        <section aria-label="Experience records" className="space-y-4">
          {items.map((experience) => (
            <article key={experience.id} className="rounded-2xl border border-white/[0.07] bg-[#0d1222] p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row">
                <div className="flex min-w-0 gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-400/[0.1] text-indigo-300">
                    <BriefcaseBusiness className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-slate-100">{experience.jobTitle}</h2>
                      {experience.current && (
                        <span className="rounded-full bg-emerald-400/[0.09] px-2 py-1 text-[10px] font-semibold text-emerald-300">
                          Current
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-medium text-indigo-200">{experience.organization}</p>
                    <p className="mt-1 text-xs text-slate-500">{experience.employmentType}</p>
                    <p className="mt-3 text-xs text-slate-400">
                      {experience.startDate} — {experience.current ? 'Present' : experience.endDate || 'Not specified'}
                    </p>
                    <p className="mt-3 max-w-3xl whitespace-pre-line text-xs leading-relaxed text-slate-500">
                      {experience.description}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-start gap-1 self-end sm:self-start">
                  <button
                    type="button"
                    aria-label={`Edit ${experience.jobTitle}`}
                    onClick={() => {
                      setError('');
                      setEditingExperience(experience);
                    }}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.06] hover:text-indigo-200"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${experience.jobTitle}`}
                    onClick={() => setExperienceToDelete(experience)}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-400/[0.08] hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}
      {(isAdding || editingExperience) && (
        <ExperienceForm
          key={editingExperience?.id || 'new-experience'}
          initialExperience={editingExperience}
          onCancel={() => {
            setIsAdding(false);
            setEditingExperience(null);
          }}
          onSave={handleSave}
        />
      )}
      {experienceToDelete && (
        <ConfirmDialog
          title="Delete experience?"
          description={`“${experienceToDelete.jobTitle}” at ${experienceToDelete.organization} will be removed from demo data.`}
          onCancel={() => setExperienceToDelete(null)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}
