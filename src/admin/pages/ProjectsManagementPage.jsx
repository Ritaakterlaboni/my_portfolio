import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AdminButton,
  AdminEmptyState,
  AdminLoadingState,
  AdminModal,
  AdminNotice,
  AdminPageHeader,
} from '../components/AdminUI';
import ProjectFormModal from '../components/ProjectFormModal';
import {
  createAdminProject,
  deleteAdminProject,
  getAdminProjects,
  getProjectAssetCleanupFeedback,
  getSafeProjectError,
  updateAdminProject,
} from '../../services/projectService.js';
import { getProjectPaginationState, getSafeProjectImage } from '../../services/projectUiState.js';

const PAGE_SIZE = 12;

function formatUpdatedAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function StatusBadge({ status }) {
  const published = status === 'published';
  return (
    <span className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${published ? 'border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-300' : 'border-amber-400/15 bg-amber-400/[0.08] text-amber-200'}`}>
      {published ? 'Published' : 'Draft'}
    </span>
  );
}

function ProjectCard({ project, onEdit, onDelete }) {
  const thumbnail = getSafeProjectImage(project.thumbnail?.url);
  return (
    <article className="grid gap-4 rounded-2xl border border-white/[0.07] bg-[#0d1222] p-4 sm:p-5 lg:grid-cols-[9rem_minmax(0,1fr)_auto] lg:items-center">
      <div className="aspect-[16/10] overflow-hidden rounded-xl border border-white/[0.06] bg-[#080c18] lg:aspect-square">
        {thumbnail ? (
          <img src={thumbnail} alt={project.thumbnail?.altText || project.title} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-slate-600"><BriefcaseBusiness className="h-7 w-7" /></div>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="break-words text-base font-semibold text-white">{project.title}</h2>
          {project.featured && <span className="rounded-full border border-indigo-400/15 bg-indigo-400/[0.08] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-indigo-200">Featured</span>}
        </div>
        <p className="mt-1 break-all text-xs text-slate-500">/{project.slug}</p>
        <p className="mt-2 line-clamp-2 break-words text-sm leading-relaxed text-slate-400">{project.shortDescription}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
          <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-slate-300">{project.category}</span>
          <StatusBadge status={project.status} />
          <time dateTime={project.updatedAt}>Updated {formatUpdatedAt(project.updatedAt)}</time>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-white/[0.06] pt-3 lg:border-0 lg:pt-0">
        <AdminButton variant="secondary" icon={Pencil} className="min-h-10 flex-1 sm:flex-none" onClick={(event) => onEdit(project, event)}>
          Edit
        </AdminButton>
        <AdminButton variant="danger" icon={Trash2} className="min-h-10 flex-1 sm:flex-none" onClick={(event) => onDelete(project, event)}>
          Delete
        </AdminButton>
      </div>
    </article>
  );
}

export default function ProjectsManagementPage() {
  const [projects, setProjects] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [page, setPage] = useState(1);
  const [draftSearch, setDraftSearch] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);
  const [formState, setFormState] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteState, setDeleteState] = useState({ pending: false, error: '' });
  const requestSequenceRef = useRef(0);
  const deleteInFlightRef = useRef(false);
  const formTriggerRef = useRef(null);

  const query = useMemo(() => ({ page, limit: PAGE_SIZE, search, category, status }), [page, search, category, status]);

  useEffect(() => {
    let active = true;
    const requestId = ++requestSequenceRef.current;
    setIsLoading(true);
    setError('');

    getAdminProjects(query)
      .then((response) => {
        if (!active || requestId !== requestSequenceRef.current) return;
        const rows = Array.isArray(response?.data?.projects) ? response.data.projects : [];
        const nextPagination = getProjectPaginationState(response?.data?.pagination);
        if (nextPagination.page !== page) {
          setPage(nextPagination.page);
          return;
        }
        setProjects(rows);
        setPagination(nextPagination);
      })
      .catch((requestError) => {
        if (active && requestId === requestSequenceRef.current) {
          setError(getSafeProjectError(requestError, 'Projects could not be loaded. Try again.'));
        }
      })
      .finally(() => {
        if (active && requestId === requestSequenceRef.current) setIsLoading(false);
      });

    return () => { active = false; };
  }, [query, page, retryCount, refreshCount]);

  const closeForm = useCallback(() => {
    setFormState(null);
    const trigger = formTriggerRef.current;
    window.requestAnimationFrame(() => trigger?.focus());
  }, []);

  const openCreate = (event) => {
    formTriggerRef.current = event.currentTarget;
    setNotice('');
    setFormState({ mode: 'create', project: null });
  };

  const openEdit = (project, event) => {
    formTriggerRef.current = event.currentTarget;
    setNotice('');
    setFormState({ mode: 'edit', project });
  };

  const saveProject = async (payload) => {
    if (!formState) return;
    let response;
    if (formState.mode === 'create') {
      response = await createAdminProject(payload);
      setNotice('Project created successfully.');
    } else {
      response = await updateAdminProject(formState.project.id, payload);
      setNotice(getProjectAssetCleanupFeedback('updated', response?.data?.assetCleanup));
    }
    setFormState(null);
    setRefreshCount((value) => value + 1);
    window.requestAnimationFrame(() => formTriggerRef.current?.focus());
  };

  const openDelete = (project, event) => {
    if (deleteInFlightRef.current) return;
    formTriggerRef.current = event.currentTarget;
    setNotice('');
    setDeleteState({ pending: false, error: '' });
    setDeleteTarget(project);
  };

  const closeDelete = () => {
    if (deleteInFlightRef.current) return;
    setDeleteTarget(null);
    setDeleteState({ pending: false, error: '' });
    window.requestAnimationFrame(() => formTriggerRef.current?.focus());
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteInFlightRef.current) return;
    deleteInFlightRef.current = true;
    setDeleteState({ pending: true, error: '' });
    try {
      const response = await deleteAdminProject(deleteTarget.id);
      setDeleteTarget(null);
      setNotice(getProjectAssetCleanupFeedback('deleted', response?.data?.assetCleanup));
      setRefreshCount((value) => value + 1);
      window.requestAnimationFrame(() => formTriggerRef.current?.focus());
    } catch (requestError) {
      setDeleteState({ pending: false, error: getSafeProjectError(requestError, 'Project could not be deleted. Try again.') });
    } finally {
      deleteInFlightRef.current = false;
    }
  };

  const categories = [...new Set(projects.map((project) => project.category).filter(Boolean))];

  return (
    <>
      <AdminPageHeader
        eyebrow="Portfolio CMS"
        title="Projects"
        description="Create, edit, publish, and organize the projects shown on your public portfolio."
        action={<AdminButton icon={Plus} onClick={openCreate}>Add project</AdminButton>}
      />

      {notice && <AdminNotice onDismiss={() => setNotice('')}>{notice}</AdminNotice>}

      <section aria-label="Project search and filters" className="mb-4 grid gap-3 rounded-2xl border border-white/[0.07] bg-[#0d1222] p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(14rem,1.5fr)_minmax(10rem,1fr)_minmax(9rem,0.8fr)_auto_auto]">
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(draftSearch.trim());
          }}
        >
          <label className="text-xs font-semibold text-slate-400">
            Search projects
            <span className="relative mt-1.5 block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input type="search" value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} maxLength={100} placeholder="Title, description, category" className="min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#080c18] pl-9 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-indigo-400/40 focus:ring-2 focus:ring-indigo-400/10" />
            </span>
          </label>
          <label className="text-xs font-semibold text-slate-400">
            Category
            <input type="search" list="admin-project-categories" value={category} onChange={(event) => { setPage(1); setCategory(event.target.value); }} maxLength={80} placeholder="All categories" className="mt-1.5 min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#080c18] px-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-indigo-400/40 focus:ring-2 focus:ring-indigo-400/10" />
            <datalist id="admin-project-categories">{categories.map((value) => <option key={value} value={value} />)}</datalist>
          </label>
          <label className="text-xs font-semibold text-slate-400">
            Publication status
            <select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }} className="mt-1.5 min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#080c18] px-3 text-sm text-slate-100 outline-none focus:border-indigo-400/40 focus:ring-2 focus:ring-indigo-400/10">
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </label>
          <AdminButton type="submit" icon={Search} className="self-end">Search</AdminButton>
          <AdminButton variant="secondary" className="self-end" onClick={() => { setDraftSearch(''); setSearch(''); setCategory(''); setStatus(''); setPage(1); }}>
            Clear filters
          </AdminButton>
        </form>
      </section>

      {error && !isLoading ? (
        <AdminNotice type="error">
          {error}
          <button type="button" onClick={() => setRetryCount((value) => value + 1)} className="ml-2 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300">Retry</button>
        </AdminNotice>
      ) : isLoading ? (
        <AdminLoadingState label="Loading projects..." />
      ) : projects.length === 0 ? (
        <AdminEmptyState
          title={search || category || status ? 'No projects match these filters' : 'No projects yet'}
          description={search || category || status ? 'Try another search or clear the filters.' : 'Create a project to manage what appears in the portfolio.'}
          icon={BriefcaseBusiness}
          action={search || category || status
            ? <AdminButton variant="secondary" onClick={() => { setDraftSearch(''); setSearch(''); setCategory(''); setStatus(''); setPage(1); }}>Clear filters</AdminButton>
            : <AdminButton icon={Plus} onClick={openCreate}>Add project</AdminButton>}
        />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
            <p>{pagination?.total ?? projects.length} project{pagination?.total === 1 ? '' : 's'}</p>
            <p>Featured projects appear first; drafts stay hidden from the public portfolio.</p>
          </div>
          <section aria-label="Managed projects" className="space-y-3">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} onEdit={openEdit} onDelete={openDelete} />
            ))}
          </section>
          {pagination && pagination.totalPages > 1 && (
            <nav aria-label="Project pages" className="mt-5 flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0d1222] px-3 py-2">
              <AdminButton variant="secondary" icon={ChevronLeft} disabled={!pagination.canPrevious || isLoading} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</AdminButton>
              <span className="text-xs text-slate-400">Page {pagination.page} of {pagination.totalPages}</span>
              <AdminButton variant="secondary" icon={ChevronRight} disabled={!pagination.canNext || isLoading} onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}>Next</AdminButton>
            </nav>
          )}
        </>
      )}

      {formState && (
        <ProjectFormModal
          key={`${formState.mode}-${formState.project?.id ?? 'new'}`}
          project={formState.project}
          onClose={closeForm}
          onSave={saveProject}
        />
      )}

      {deleteTarget && (
        <AdminModal
          title="Delete project?"
          description="This permanently deletes the project record. Its public card will disappear immediately."
          onClose={closeDelete}
          size="max-w-lg"
        >
          <div className="space-y-5 px-5 py-5 sm:px-6">
            <p className="break-words text-sm text-slate-300">
              Delete <span className="font-semibold text-white">{deleteTarget.title}</span>?
            </p>
            {deleteState.error && <AdminNotice type="error">{deleteState.error}</AdminNotice>}
            <div className="flex flex-col-reverse justify-end gap-2 border-t border-white/[0.06] pt-4 sm:flex-row">
              <AdminButton variant="secondary" disabled={deleteState.pending} onClick={closeDelete}>Cancel</AdminButton>
              <AdminButton variant="danger" icon={Trash2} disabled={deleteState.pending} aria-busy={deleteState.pending} onClick={() => void confirmDelete()}>
                {deleteState.pending ? 'Deleting...' : 'Delete project'}
              </AdminButton>
            </div>
          </div>
        </AdminModal>
      )}
    </>
  );
}
