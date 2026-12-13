import { useState } from 'react';
import {
  ExternalLink,
  Code2,
  ImagePlus,
  Pencil,
  Plus,
  Star,
  Trash2,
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
  ImageUploadField,
} from '../components/AdminUI';
import useAdminCollection from '../hooks/useAdminCollection';

const emptyProject = {
  title: '',
  description: '',
  image: '',
  technologies: '',
  githubUrl: '',
  liveUrl: '',
  featured: false,
  status: 'Draft',
};

function ProjectForm({ initialProject, onCancel, onSave, isSaving }) {
  const [form, setForm] = useState(() =>
    initialProject
      ? { ...initialProject, technologies: initialProject.technologies.join(', ') }
      : emptyProject
  );
  const [notice, setNotice] = useState('');

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const record = {
      ...form,
      technologies: form.technologies
        .split(',')
        .map((technology) => technology.trim())
        .filter(Boolean),
    };
    const saved = await onSave(record);
    if (!saved) setNotice('Could not save this project. Check the message on the page and try again.');
  };

  return (
    <AdminModal
      title={initialProject ? 'Edit project' : 'Add new project'}
      description="Project data is saved in this browser as demo content."
      onClose={onCancel}
    >
      <form onSubmit={handleSubmit} className="max-h-[calc(100vh-150px)] space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
        {notice && <AdminNotice type="error">{notice}</AdminNotice>}
        <AdminField
          label="Project title"
          name="title"
          value={form.title}
          onChange={handleChange}
          placeholder="e.g. Portfolio Website"
          required
        />
        <AdminField
          label="Description"
          name="description"
          value={form.description}
          onChange={handleChange}
          type="textarea"
          rows={3}
          placeholder="Briefly describe the project"
          required
        />
        <ImageUploadField
          label="Project image"
          preview={form.image}
          onChange={(image) => setForm((current) => ({ ...current, image }))}
        />
        <AdminField
          label="Technologies"
          name="technologies"
          value={form.technologies}
          onChange={handleChange}
          placeholder="React, Tailwind CSS, Vite"
          helperText="Separate technologies with commas."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField
            label="GitHub URL"
            name="githubUrl"
            type="url"
            value={form.githubUrl}
            onChange={handleChange}
            placeholder="https://github.com/..."
          />
          <AdminField
            label="Live demo URL"
            name="liveUrl"
            type="url"
            value={form.liveUrl}
            onChange={handleChange}
            placeholder="https://..."
          />
        </div>
        <AdminField
          label="Publication status"
          name="status"
          value={form.status}
          onChange={handleChange}
          options={[
            { value: 'Draft', label: 'Draft' },
            { value: 'Published', label: 'Published' },
          ]}
        />
        <label className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-xs font-medium text-slate-300">
          <input
            type="checkbox"
            name="featured"
            checked={form.featured}
            onChange={handleChange}
            className="h-4 w-4 rounded border-white/20 bg-[#080c18] text-indigo-500 focus:ring-indigo-400"
          />
          Feature this project on the portfolio
        </label>
        <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
          <AdminButton variant="secondary" onClick={onCancel} disabled={isSaving}>
            Cancel
          </AdminButton>
          <AdminButton type="submit" disabled={isSaving}>
            {isSaving ? 'Saving...' : initialProject ? 'Save changes' : 'Add project'}
          </AdminButton>
        </div>
      </form>
    </AdminModal>
  );
}

export default function ProjectsManagementPage() {
  const { items, isLoading, error, setError, save, remove, reload } = useAdminCollection('projects');
  const [editingProject, setEditingProject] = useState(null);
  const [isAdding, setIsAdding] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const openNewProject = () => {
    setError('');
    setNotice('');
    setIsAdding(true);
  };

  const openEditProject = (project) => {
    setError('');
    setNotice('');
    setEditingProject(project);
  };

  const closeForm = () => {
    setIsAdding(false);
    setEditingProject(null);
  };

  const handleSave = async (project) => {
    setIsSaving(true);
    const saved = await save(project);
    setIsSaving(false);
    if (saved) {
      closeForm();
      setNotice(project.id ? 'Project changes saved.' : 'Project added to demo data.');
    }
    return saved;
  };

  const handleDelete = async () => {
    const deleted = await remove(projectToDelete.id);
    if (deleted) {
      setProjectToDelete(null);
      setNotice('Project removed from demo data.');
    }
  };

  return (
    <>
      <AdminPageHeader
        eyebrow="Portfolio content"
        title="Projects"
        description="Manage the work showcased in your portfolio."
        action={<AdminButton icon={Plus} onClick={openNewProject}>Add New Project</AdminButton>}
      />

      {notice && <AdminNotice onDismiss={() => setNotice('')}>{notice}</AdminNotice>}
      {error && (
        <AdminNotice type="error" onDismiss={() => setError('')}>
          {error}
          {items.length === 0 && (
            <button type="button" onClick={reload} className="ml-2 underline underline-offset-2">
              Retry
            </button>
          )}
        </AdminNotice>
      )}

      {isLoading ? (
        <AdminLoadingState label="Loading projects..." />
      ) : items.length === 0 ? (
        <AdminEmptyState
          title="No projects yet"
          description="Add a project to start building your portfolio showcase."
          icon={ImagePlus}
          action={<AdminButton icon={Plus} onClick={openNewProject}>Add your first project</AdminButton>}
        />
      ) : (
        <section aria-label="Projects list" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {items.map((project) => (
            <article
              key={project.id}
              className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0d1222] transition hover:border-white/[0.12]"
            >
              <div className="flex min-h-32 items-center justify-center overflow-hidden border-b border-white/[0.06] bg-gradient-to-br from-indigo-500/[0.08] to-cyan-500/[0.03]">
                {project.image ? (
                  <img src={project.image} alt={`${project.title} project`} className="h-44 w-full object-cover" />
                ) : (
                  <div className="flex h-32 w-full items-center justify-center text-slate-700">
                    <ImagePlus className="h-8 w-8" />
                  </div>
                )}
              </div>
              <div className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-slate-100">{project.title}</h2>
                      {project.featured && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/[0.09] px-2 py-1 text-[10px] font-semibold text-amber-300">
                          <Star className="h-3 w-3 fill-current" /> Featured
                        </span>
                      )}
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">
                      {project.description}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      project.status === 'Published'
                        ? 'bg-emerald-400/[0.09] text-emerald-300'
                        : 'bg-amber-400/[0.09] text-amber-300'
                    }`}
                  >
                    {project.status}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {project.technologies.map((technology) => (
                    <span
                      key={technology}
                      className="rounded-md border border-white/[0.06] bg-white/[0.025] px-2 py-1 text-[10px] text-slate-400"
                    >
                      {technology}
                    </span>
                  ))}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
                  <div className="flex items-center gap-3">
                    {project.githubUrl && (
                      <a
                        href={project.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${project.title} GitHub repository`}
                        className="text-slate-500 transition hover:text-slate-200"
                      >
                        <Code2 className="h-4 w-4" />
                      </a>
                    )}
                    {project.liveUrl && (
                      <a
                        href={project.liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${project.title} live demo`}
                        className="text-slate-500 transition hover:text-slate-200"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                    {!project.githubUrl && !project.liveUrl && (
                      <span className="text-[11px] text-slate-600">No project links</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <AdminButton
                      variant="ghost"
                      icon={Pencil}
                      className="min-h-9 px-2.5 text-xs"
                      onClick={() => openEditProject(project)}
                    >
                      Edit
                    </AdminButton>
                    <AdminButton
                      variant="danger"
                      icon={Trash2}
                      className="min-h-9 px-2.5 text-xs"
                      onClick={() => setProjectToDelete(project)}
                    >
                      Delete
                    </AdminButton>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {(isAdding || editingProject) && (
        <ProjectForm
          key={editingProject?.id || 'new-project'}
          initialProject={editingProject}
          onCancel={closeForm}
          onSave={handleSave}
          isSaving={isSaving}
        />
      )}
      {projectToDelete && (
        <ConfirmDialog
          title="Delete project?"
          description={`“${projectToDelete.title}” will be removed from this browser's demo data.`}
          onCancel={() => setProjectToDelete(null)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}
