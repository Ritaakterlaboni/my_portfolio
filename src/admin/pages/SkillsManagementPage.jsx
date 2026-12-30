import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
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
import SkillFormModal from '../components/SkillFormModal';
import { SkillIcon } from '../../components/SkillIcon';
import {
  createAdminSkill,
  deleteAdminSkill,
  getAdminSkillById,
  getAdminSkills,
  getSafeSkillError,
  updateAdminSkill,
} from '../../services/skillService.js';
import {
  formatSkillCategoryLabel,
  getAdminSkillViewState,
  getSkillIconLightContrastClass,
  getSkillPaginationState,
} from '../../services/skillUiState.js';
import {
  SKILL_CATEGORY_SUGGESTIONS,
  createSkillStatusTransitionPayload,
} from '../../services/skillAdminFormState.js';

const PAGE_SIZE = 50;

function ActiveBadge({ active }) {
  return (
    <span
      className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
        active
          ? 'border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-300'
          : 'border-amber-400/15 bg-amber-400/[0.08] text-amber-200'
      }`}
    >
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

function SkillRow({ skill, isBusy, onEdit, onToggleActive, onDelete }) {
  const barColor = skill.progressColor || skill.color || '#6366f1';
  return (
    <article className="grid gap-4 rounded-2xl border border-white/[0.07] bg-[#0d1222] p-4 sm:p-5 lg:grid-cols-[4rem_minmax(0,1fr)_auto] lg:items-center">
      <div
        className={`flex h-14 w-14 items-center justify-center rounded-xl border border-white/[0.08] bg-[#080c18] text-2xl ${getSkillIconLightContrastClass(skill)}`}
        style={{ color: skill.color }}
      >
        <SkillIcon iconKey={skill.iconKey} category={skill.category} />
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="break-words text-base font-semibold text-white">{skill.name}</h2>
          <ActiveBadge active={skill.active} />
          <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-0.5 text-xs text-slate-300">
            {formatSkillCategoryLabel(skill.category)}
          </span>
          <span className="font-mono text-xs text-slate-500">Order {skill.displayOrder}</span>
        </div>

        {skill.description && (
          <p className="mt-1.5 line-clamp-2 break-words text-sm leading-relaxed text-slate-400">
            {skill.description}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="flex min-w-[11rem] max-w-xs flex-1 items-center gap-2.5">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]"
              role="progressbar"
              aria-label={`${skill.name} proficiency`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={skill.proficiency}
            >
              <div
                className="h-full rounded-full"
                style={{ width: `${skill.proficiency}%`, backgroundColor: barColor }}
              />
            </div>
            <span className="font-mono text-xs font-semibold text-slate-300">{skill.proficiency}%</span>
          </div>
          {skill.iconKey && (
            <span className="font-mono text-[11px] text-slate-500">icon: {skill.iconKey}</span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-white/[0.06] pt-3 lg:border-0 lg:pt-0">
        <AdminButton
          variant="secondary"
          icon={skill.active ? EyeOff : Eye}
          disabled={isBusy}
          aria-busy={isBusy}
          className="min-h-10 flex-1 sm:flex-none"
          onClick={() => void onToggleActive(skill)}
        >
          {skill.active ? 'Deactivate' : 'Activate'}
        </AdminButton>
        <AdminButton
          variant="secondary"
          icon={Pencil}
          disabled={isBusy}
          className="min-h-10 flex-1 sm:flex-none"
          onClick={(event) => void onEdit(skill, event)}
        >
          Edit
        </AdminButton>
        <AdminButton
          variant="danger"
          icon={Trash2}
          disabled={isBusy}
          className="min-h-10 flex-1 sm:flex-none"
          onClick={(event) => onDelete(skill, event)}
        >
          Delete
        </AdminButton>
      </div>
    </article>
  );
}

export default function SkillsManagementPage() {
  const [skills, setSkills] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [knownCategories, setKnownCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [page, setPage] = useState(1);
  const [draftSearch, setDraftSearch] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);
  const [formState, setFormState] = useState(null);
  const [editLoadState, setEditLoadState] = useState(null);
  const [busySkillId, setBusySkillId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteState, setDeleteState] = useState({ pending: false, error: '' });

  const requestSequenceRef = useRef(0);
  const editSequenceRef = useRef(0);
  const deleteInFlightRef = useRef(false);
  const formTriggerRef = useRef(null);

  const query = useMemo(
    () => ({ page, limit: PAGE_SIZE, search, category, active: activeFilter }),
    [page, search, category, activeFilter]
  );

  useEffect(() => {
    let active = true;
    const requestId = ++requestSequenceRef.current;
    setIsLoading(true);
    setError('');

    getAdminSkills(query)
      .then((response) => {
        if (!active || requestId !== requestSequenceRef.current) return;
        const rows = Array.isArray(response?.data?.skills) ? response.data.skills : [];
        const nextPagination = getSkillPaginationState(response?.data?.pagination);
        if (nextPagination.page !== page) {
          setPage(nextPagination.page);
          return;
        }
        setSkills(rows);
        setPagination(nextPagination);
        setKnownCategories((previous) => {
          const merged = new Set([...SKILL_CATEGORY_SUGGESTIONS, ...previous]);
          for (const row of rows) {
            if (typeof row?.category === 'string' && row.category.trim()) {
              merged.add(row.category.trim().toLowerCase());
            }
          }
          return [...merged].sort((a, b) => a.localeCompare(b));
        });
      })
      .catch((requestError) => {
        if (active && requestId === requestSequenceRef.current) {
          setError(getSafeSkillError(requestError, 'Skills could not be loaded. Try again.'));
        }
      })
      .finally(() => {
        if (active && requestId === requestSequenceRef.current) setIsLoading(false);
      });

    return () => { active = false; };
  }, [query, page, retryCount, refreshCount]);

  const restoreTriggerFocus = useCallback(() => {
    const trigger = formTriggerRef.current;
    window.requestAnimationFrame(() => trigger?.focus());
  }, []);

  const closeForm = useCallback(() => {
    setFormState(null);
    restoreTriggerFocus();
  }, [restoreTriggerFocus]);

  const openCreate = (event) => {
    formTriggerRef.current = event.currentTarget;
    setNotice('');
    setActionError('');
    setFormState({ mode: 'create', skill: null });
  };

  const loadSkillForEdit = useCallback(async (skill) => {
    const editId = ++editSequenceRef.current;
    setEditLoadState({ skill, status: 'loading', error: '' });
    try {
      const response = await getAdminSkillById(skill.id);
      if (editId !== editSequenceRef.current) return;
      const fullSkill = response?.data?.skill;
      if (!fullSkill) {
        setEditLoadState({ skill, status: 'error', error: 'Skill details were not returned.' });
        return;
      }
      setEditLoadState(null);
      setFormState({ mode: 'edit', skill: fullSkill });
    } catch (requestError) {
      if (editId !== editSequenceRef.current) return;
      setEditLoadState({
        skill,
        status: 'error',
        error: getSafeSkillError(requestError, 'Skill details could not be loaded. Try again.'),
      });
    }
  }, []);

  const openEdit = (skill, event) => {
    if (busySkillId) return;
    formTriggerRef.current = event.currentTarget;
    setNotice('');
    setActionError('');
    void loadSkillForEdit(skill);
  };

  const closeEditLoader = () => {
    editSequenceRef.current += 1;
    setEditLoadState(null);
    restoreTriggerFocus();
  };

  const saveSkill = async (payload) => {
    if (!formState) return;
    if (formState.mode === 'create') {
      await createAdminSkill(payload);
      setNotice(`"${payload.name}" added to skills.`);
    } else {
      await updateAdminSkill(formState.skill.id, payload);
      setNotice(`"${payload.name}" updated successfully.`);
    }
    setFormState(null);
    setRefreshCount((value) => value + 1);
    restoreTriggerFocus();
  };

  const toggleSkillActive = async (skill) => {
    if (busySkillId || deleteInFlightRef.current) return;
    const transition = createSkillStatusTransitionPayload(skill.active);
    setBusySkillId(skill.id);
    setActionError('');
    setNotice('');
    try {
      await updateAdminSkill(skill.id, transition);
      setNotice(transition.active ? `"${skill.name}" is now active on the public portfolio.` : `"${skill.name}" is now hidden from the public portfolio.`);
      setRefreshCount((value) => value + 1);
    } catch (requestError) {
      setActionError(getSafeSkillError(requestError, 'Skill active state could not be updated. Try again.'));
    } finally {
      setBusySkillId('');
    }
  };

  const openDelete = (skill, event) => {
    if (deleteInFlightRef.current || busySkillId) return;
    formTriggerRef.current = event.currentTarget;
    setNotice('');
    setActionError('');
    setDeleteState({ pending: false, error: '' });
    setDeleteTarget(skill);
  };

  const closeDelete = () => {
    if (deleteInFlightRef.current) return;
    setDeleteTarget(null);
    setDeleteState({ pending: false, error: '' });
    restoreTriggerFocus();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteInFlightRef.current) return;
    deleteInFlightRef.current = true;
    setDeleteState({ pending: true, error: '' });
    try {
      await deleteAdminSkill(deleteTarget.id);
      const removedName = deleteTarget.name;
      setDeleteTarget(null);
      setNotice(`"${removedName}" deleted successfully.`);
      setRefreshCount((value) => value + 1);
      restoreTriggerFocus();
    } catch (requestError) {
      setDeleteState({
        pending: false,
        error: getSafeSkillError(requestError, 'Skill could not be deleted. Try again.'),
      });
    } finally {
      deleteInFlightRef.current = false;
    }
  };

  const clearFilters = () => {
    setDraftSearch('');
    setSearch('');
    setCategory('');
    setActiveFilter('');
    setPage(1);
  };

  const hasFilters = Boolean(search || category || activeFilter);
  const viewState = getAdminSkillViewState({ isLoading, error, skills });

  return (
    <>
      <AdminPageHeader
        eyebrow="Technical Arsenal"
        title="Skills"
        description="Manage public skills, categories, proficiency bars, presentation styling, and visibility."
        action={<AdminButton icon={Plus} onClick={openCreate}>Add skill</AdminButton>}
      />

      {notice && <AdminNotice onDismiss={() => setNotice('')}>{notice}</AdminNotice>}
      {actionError && <AdminNotice type="error" onDismiss={() => setActionError('')}>{actionError}</AdminNotice>}

      <section aria-label="Skill search and filters" className="mb-4 grid gap-3 rounded-2xl border border-white/[0.07] bg-[#0d1222] p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(14rem,1.5fr)_minmax(10rem,1fr)_minmax(9rem,0.8fr)_auto_auto]">
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(draftSearch.trim());
          }}
        >
          <label className="text-xs font-semibold text-slate-400">
            Search skills
            <span className="relative mt-1.5 block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={draftSearch}
                onChange={(event) => setDraftSearch(event.target.value)}
                maxLength={100}
                placeholder="Name, description, or category"
                className="min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#080c18] pl-9 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-indigo-400/40 focus:ring-2 focus:ring-indigo-400/10"
              />
            </span>
          </label>

          <label className="text-xs font-semibold text-slate-400">
            Category
            <input
              type="search"
              list="admin-skill-categories"
              value={category}
              onChange={(event) => { setPage(1); setCategory(event.target.value.toLowerCase()); }}
              maxLength={60}
              placeholder="All categories"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#080c18] px-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-indigo-400/40 focus:ring-2 focus:ring-indigo-400/10"
            />
            <datalist id="admin-skill-categories">
              {knownCategories.map((value) => <option key={value} value={value} />)}
            </datalist>
          </label>

          <label className="text-xs font-semibold text-slate-400">
            Visibility status
            <select
              value={activeFilter}
              onChange={(event) => { setPage(1); setActiveFilter(event.target.value); }}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#080c18] px-3 text-sm text-slate-100 outline-none focus:border-indigo-400/40 focus:ring-2 focus:ring-indigo-400/10"
            >
              <option value="">All statuses</option>
              <option value="true">Active only</option>
              <option value="false">Inactive only</option>
            </select>
          </label>

          <AdminButton type="submit" icon={Search} className="self-end">Search</AdminButton>
          <AdminButton variant="secondary" className="self-end" onClick={clearFilters}>Clear filters</AdminButton>
        </form>
      </section>

      {viewState === 'error' ? (
        <AdminNotice type="error">
          {error}
          <button
            type="button"
            onClick={() => setRetryCount((value) => value + 1)}
            className="ml-2 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
          >
            Retry
          </button>
        </AdminNotice>
      ) : viewState === 'loading' ? (
        <AdminLoadingState label="Loading skills..." />
      ) : viewState === 'empty' ? (
        <AdminEmptyState
          title={hasFilters ? 'No skills match these filters' : 'No skills in the database yet'}
          description={hasFilters
            ? 'Try another search query or clear the active filters.'
            : 'Add technical skills to replace the preserved portfolio fallback with database-managed entries.'}
          icon={Layers}
          action={hasFilters
            ? <AdminButton variant="secondary" onClick={clearFilters}>Clear filters</AdminButton>
            : <AdminButton icon={Plus} onClick={openCreate}>Add skill</AdminButton>}
        />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
            <p>{pagination?.total ?? skills.length} skill{(pagination?.total ?? skills.length) === 1 ? '' : 's'}</p>
            <p>Ordered by display order, category, and name; inactive skills stay hidden from visitors.</p>
          </div>

          <section aria-label="Managed skills" className="space-y-3">
            {skills.map((skill) => (
              <SkillRow
                key={skill.id}
                skill={skill}
                isBusy={busySkillId === skill.id}
                onEdit={openEdit}
                onToggleActive={toggleSkillActive}
                onDelete={openDelete}
              />
            ))}
          </section>

          {pagination && pagination.totalPages > 1 && (
            <nav aria-label="Admin skill pages" className="mt-5 flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0d1222] px-3 py-2">
              <AdminButton
                variant="secondary"
                icon={ChevronLeft}
                disabled={!pagination.canPrevious || isLoading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </AdminButton>
              <span className="text-xs text-slate-400">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <AdminButton
                variant="secondary"
                icon={ChevronRight}
                disabled={!pagination.canNext || isLoading}
                onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
              >
                Next
              </AdminButton>
            </nav>
          )}
        </>
      )}

      {editLoadState && (
        <AdminModal
          title={editLoadState.status === 'loading' ? 'Loading skill...' : 'Unable to load skill'}
          description={editLoadState.skill?.name}
          onClose={closeEditLoader}
          size="max-w-lg"
        >
          <div className="space-y-5 px-5 py-5 sm:px-6">
            {editLoadState.status === 'loading' ? (
              <AdminLoadingState label="Fetching skill details..." />
            ) : (
              <>
                <AdminNotice type="error">{editLoadState.error}</AdminNotice>
                <div className="flex flex-col-reverse justify-end gap-2 border-t border-white/[0.06] pt-4 sm:flex-row">
                  <AdminButton variant="secondary" onClick={closeEditLoader}>Cancel</AdminButton>
                  <AdminButton onClick={() => void loadSkillForEdit(editLoadState.skill)}>Retry</AdminButton>
                </div>
              </>
            )}
          </div>
        </AdminModal>
      )}

      {formState && (
        <SkillFormModal
          key={`${formState.mode}-${formState.skill?.id ?? 'new'}`}
          skill={formState.skill}
          categorySuggestions={knownCategories}
          onClose={closeForm}
          onSave={saveSkill}
        />
      )}

      {deleteTarget && (
        <AdminModal
          title="Delete skill?"
          description="This permanently removes the skill record from the database."
          onClose={closeDelete}
          size="max-w-lg"
        >
          <div className="space-y-5 px-5 py-5 sm:px-6">
            <p className="break-words text-sm text-slate-300">
              Delete <span className="font-semibold text-white">{deleteTarget.name}</span>?
            </p>
            {deleteState.error && <AdminNotice type="error">{deleteState.error}</AdminNotice>}
            <div className="flex flex-col-reverse justify-end gap-2 border-t border-white/[0.06] pt-4 sm:flex-row">
              <AdminButton variant="secondary" disabled={deleteState.pending} onClick={closeDelete}>Cancel</AdminButton>
              <AdminButton
                variant="danger"
                icon={Trash2}
                disabled={deleteState.pending}
                aria-busy={deleteState.pending}
                onClick={() => void confirmDelete()}
              >
                {deleteState.pending ? 'Deleting...' : 'Delete skill'}
              </AdminButton>
            </div>
          </div>
        </AdminModal>
      )}
    </>
  );
}
