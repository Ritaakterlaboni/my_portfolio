import { useState } from 'react';
import { GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react';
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

const emptyEducation = {
  institution: '',
  degree: '',
  department: '',
  startYear: '',
  endYear: '',
  result: '',
  description: '',
};

function EducationForm({ initialEducation, onCancel, onSave }) {
  const [form, setForm] = useState(initialEducation || emptyEducation);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const handleChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    const saved = await onSave(form);
    setIsSaving(false);
    if (!saved) setFormError('Unable to save this education record. Review the page error and retry.');
  };

  return (
    <AdminModal
      title={initialEducation ? 'Edit education' : 'Add education'}
      description="Education details are saved as browser demo data."
      onClose={onCancel}
    >
      <form onSubmit={handleSubmit} className="max-h-[calc(100vh-150px)] space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
        {formError && <AdminNotice type="error">{formError}</AdminNotice>}
        <AdminField label="Institution name" name="institution" value={form.institution} onChange={handleChange} placeholder="University or school" required />
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField label="Degree" name="degree" value={form.degree} onChange={handleChange} placeholder="Bachelor of Science" required />
          <AdminField label="Department" name="department" value={form.department} onChange={handleChange} placeholder="Computer Science" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField label="Start year" name="startYear" type="number" min="1900" max="2100" value={form.startYear} onChange={handleChange} required />
          <AdminField label="End year" name="endYear" type="number" min={form.startYear || '1900'} max="2100" value={form.endYear} onChange={handleChange} helperText="Leave blank if currently studying." />
        </div>
        <AdminField label="CGPA / Result" name="result" value={form.result} onChange={handleChange} placeholder="e.g. 3.75 / 4.00" />
        <AdminField label="Description" name="description" type="textarea" rows={3} value={form.description} onChange={handleChange} placeholder="Relevant coursework, honors, or achievements" />
        <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
          <AdminButton variant="secondary" onClick={onCancel} disabled={isSaving}>Cancel</AdminButton>
          <AdminButton type="submit" disabled={isSaving}>{isSaving ? 'Saving...' : 'Save education'}</AdminButton>
        </div>
      </form>
    </AdminModal>
  );
}

export default function EducationManagementPage() {
  const { items, isLoading, error, setError, save, remove, reload } = useAdminCollection('education');
  const [editingEducation, setEditingEducation] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const [educationToDelete, setEducationToDelete] = useState(null);
  const [notice, setNotice] = useState('');

  const handleSave = async (education) => {
    const saved = await save(education);
    if (saved) {
      setIsAdding(false);
      setEditingEducation(null);
      setNotice(education.id ? 'Education changes saved.' : 'Education added to demo data.');
    }
    return saved;
  };

  const handleDelete = async () => {
    if (await remove(educationToDelete.id)) {
      setEducationToDelete(null);
      setNotice('Education record removed from demo data.');
    }
  };

  return (
    <>
      <AdminPageHeader
        eyebrow="Portfolio content"
        title="Education"
        description="Manage your academic background, qualifications, and results."
        action={
          <AdminButton
            icon={Plus}
            onClick={() => {
              setError('');
              setIsAdding(true);
            }}
          >
            Add Education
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
        <AdminLoadingState label="Loading education..." />
      ) : items.length === 0 ? (
        <AdminEmptyState
          title="No education added"
          description="Add an education record to show your academic history."
          icon={GraduationCap}
          action={<AdminButton icon={Plus} onClick={() => setIsAdding(true)}>Add education</AdminButton>}
        />
      ) : (
        <section aria-label="Education records" className="space-y-4">
          {items.map((education) => (
            <article key={education.id} className="rounded-2xl border border-white/[0.07] bg-[#0d1222] p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row">
                <div className="flex min-w-0 gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-400/[0.1] text-violet-300">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-100">{education.degree}</h2>
                    <p className="mt-1 text-xs font-medium text-indigo-200">{education.institution}</p>
                    <p className="mt-1 text-xs text-slate-500">{education.department || 'Department not specified'}</p>
                    <p className="mt-3 text-xs text-slate-400">
                      {education.startYear} — {education.endYear || 'Present'}
                      {education.result && <span className="ml-2 text-slate-500">· {education.result}</span>}
                    </p>
                    {education.description && (
                      <p className="mt-3 max-w-3xl text-xs leading-relaxed text-slate-500">{education.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-start gap-1 self-end sm:self-start">
                  <button
                    type="button"
                    aria-label={`Edit ${education.degree}`}
                    onClick={() => {
                      setError('');
                      setEditingEducation(education);
                    }}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.06] hover:text-indigo-200"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${education.degree}`}
                    onClick={() => setEducationToDelete(education)}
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
      {(isAdding || editingEducation) && (
        <EducationForm
          key={editingEducation?.id || 'new-education'}
          initialEducation={editingEducation}
          onCancel={() => {
            setIsAdding(false);
            setEditingEducation(null);
          }}
          onSave={handleSave}
        />
      )}
      {educationToDelete && (
        <ConfirmDialog
          title="Delete education record?"
          description={`“${educationToDelete.degree}” at ${educationToDelete.institution} will be removed from demo data.`}
          onCancel={() => setEducationToDelete(null)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}
