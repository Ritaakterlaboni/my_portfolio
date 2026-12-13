import { useState } from 'react';
import {
  Braces,
  Code2,
  Database,
  Palette,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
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

const skillIcons = { Code2, Braces, Database, Palette, Sparkles };
const iconOptions = Object.keys(skillIcons).map((icon) => ({ value: icon, label: icon }));
const categoryOptions = ['Frontend', 'Backend', 'Design', 'Tools', 'Soft Skills', 'Other'].map(
  (category) => ({ value: category, label: category })
);
const emptySkill = { name: '', category: 'Frontend', proficiency: 75, icon: 'Code2' };

function SkillForm({ initialSkill, onCancel, onSave }) {
  const [form, setForm] = useState(initialSkill || emptySkill);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    const saved = await onSave({ ...form, proficiency: Number(form.proficiency) });
    setIsSaving(false);
    if (!saved) setError('Unable to save this skill. Review the page error and try again.');
  };

  return (
    <AdminModal
      title={initialSkill ? 'Edit skill' : 'Add skill'}
      description="Skill changes are saved in this browser as demo data."
      onClose={onCancel}
      size="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5 sm:px-6">
        {error && <AdminNotice type="error">{error}</AdminNotice>}
        <AdminField label="Skill name" name="name" value={form.name} onChange={handleChange} placeholder="e.g. React" required />
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField
            label="Category"
            name="category"
            value={form.category}
            onChange={handleChange}
            options={categoryOptions}
          />
          <AdminField
            label="Skill icon"
            name="icon"
            value={form.icon}
            onChange={handleChange}
            options={iconOptions}
          />
        </div>
        <AdminField
          label="Proficiency (%)"
          name="proficiency"
          type="number"
          min="0"
          max="100"
          value={form.proficiency}
          onChange={handleChange}
          required
        />
        <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
          <AdminButton variant="secondary" onClick={onCancel} disabled={isSaving}>Cancel</AdminButton>
          <AdminButton type="submit" disabled={isSaving}>{isSaving ? 'Saving...' : 'Save skill'}</AdminButton>
        </div>
      </form>
    </AdminModal>
  );
}

export default function SkillsManagementPage() {
  const { items, isLoading, error, setError, save, remove, reload } = useAdminCollection('skills');
  const [editingSkill, setEditingSkill] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const [skillToDelete, setSkillToDelete] = useState(null);
  const [notice, setNotice] = useState('');

  const handleSave = async (skill) => {
    const saved = await save(skill);
    if (saved) {
      setIsAdding(false);
      setEditingSkill(null);
      setNotice(skill.id ? 'Skill changes saved.' : 'Skill added to demo data.');
    }
    return saved;
  };

  const handleDelete = async () => {
    if (await remove(skillToDelete.id)) {
      setSkillToDelete(null);
      setNotice('Skill removed from demo data.');
    }
  };

  return (
    <>
      <AdminPageHeader
        eyebrow="Portfolio content"
        title="Skills"
        description="Organize the capabilities and tools shown on your portfolio."
        action={
          <AdminButton
            icon={Plus}
            onClick={() => {
              setError('');
              setIsAdding(true);
            }}
          >
            Add Skill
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
        <AdminLoadingState label="Loading skills..." />
      ) : items.length === 0 ? (
        <AdminEmptyState
          title="No skills yet"
          description="Add a skill and its proficiency level to populate this list."
          icon={Wrench}
          action={<AdminButton icon={Plus} onClick={() => setIsAdding(true)}>Add your first skill</AdminButton>}
        />
      ) : (
        <section aria-label="Skills list" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((skill) => {
            const Icon = skillIcons[skill.icon] || Code2;
            return (
              <article key={skill.id} className="rounded-2xl border border-white/[0.07] bg-[#0d1222] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-400/[0.09] text-cyan-300">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-slate-100">{skill.name}</h2>
                      <p className="mt-1 text-[11px] text-slate-500">{skill.category}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${skill.name}`}
                      onClick={() => {
                        setError('');
                        setEditingSkill(skill);
                      }}
                      className="rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.06] hover:text-indigo-200"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${skill.name}`}
                      onClick={() => setSkillToDelete(skill)}
                      className="rounded-lg p-2 text-slate-500 transition hover:bg-rose-400/[0.08] hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-5 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Proficiency</span>
                  <span className="font-semibold text-slate-300">{skill.proficiency}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${skill.name} proficiency`}
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-valuenow={skill.proficiency}
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-indigo-400"
                    style={{ width: `${Math.min(100, Math.max(0, skill.proficiency))}%` }}
                  />
                </div>
              </article>
            );
          })}
        </section>
      )}
      {(isAdding || editingSkill) && (
        <SkillForm
          key={editingSkill?.id || 'new-skill'}
          initialSkill={editingSkill}
          onCancel={() => {
            setIsAdding(false);
            setEditingSkill(null);
          }}
          onSave={handleSave}
        />
      )}
      {skillToDelete && (
        <ConfirmDialog
          title="Delete skill?"
          description={`“${skillToDelete.name}” will be removed from browser demo data.`}
          onCancel={() => setSkillToDelete(null)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}
