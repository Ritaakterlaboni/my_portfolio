import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Globe,
  GlobeLock,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import {
  AdminButton,
  AdminEmptyState,
  AdminLoadingState,
  AdminModal,
  AdminNotice,
  AdminPageHeader,
} from '../components/AdminUI';
import BlogFormModal from '../components/BlogFormModal';
import {
  createBlogStatusTransitionPayload,
  getAdminBlogViewState,
} from '../../services/blogAdminFormState.js';
import {
  createAdminBlogPost,
  deleteAdminBlogPost,
  getAdminBlogPostById,
  getAdminBlogPosts,
  getBlogAssetCleanupFeedback,
  getSafeBlogError,
  updateAdminBlogPost,
} from '../../services/blogService.js';
import {
  formatBlogCategoryLabel,
  formatBlogDate,
  formatReadingTime,
  getBlogPaginationState,
  getSafeArticleViewCount,
  getSafeBlogImage,
} from '../../services/blogUiState.js';

const PAGE_SIZE = 12;

function StatusBadge({ status }) {
  const published = status === 'published';
  return (
    <span
      className={`inline-flex w-fit rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
        published
          ? 'border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-300'
          : 'border-amber-400/15 bg-amber-400/[0.08] text-amber-200'
      }`}
    >
      {published ? 'Published' : 'Draft'}
    </span>
  );
}

function BlogPostRow({ post, isBusy, onEdit, onToggleStatus, onDelete }) {
  const coverUrl = getSafeBlogImage(post.coverImage?.url);
  const publishedLabel = post.publishedAt ? formatBlogDate(post.publishedAt) : '';
  const updatedLabel = formatBlogDate(post.updatedAt);
  const viewCount = getSafeArticleViewCount(post.viewCount);
  const isPublished = post.status === 'published';

  return (
    <article className="grid gap-4 rounded-2xl border border-white/[0.07] bg-[#0d1222] p-4 sm:p-5 lg:grid-cols-[9.5rem_minmax(0,1fr)_auto] lg:items-center">
      <div className="aspect-[16/10] overflow-hidden rounded-xl border border-white/[0.06] bg-[#080c18] lg:aspect-[4/3]">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={post.coverImage?.altText || post.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-slate-600">
            <BookOpen className="h-7 w-7" aria-hidden="true" />
          </div>
        )}
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="break-words text-base font-semibold text-white">{post.title}</h2>
          {post.featured && (
            <span className="rounded-full border border-indigo-400/15 bg-indigo-400/[0.08] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-indigo-200">
              Featured
            </span>
          )}
        </div>
        <p className="mt-1 break-all text-xs text-slate-500">/blog/{post.slug}</p>
        <p className="mt-2 line-clamp-2 break-words text-sm leading-relaxed text-slate-400">{post.excerpt}</p>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
          <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-slate-300">
            {formatBlogCategoryLabel(post.category)}
          </span>
          <StatusBadge status={post.status} />
          <span className="inline-flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>{post.author}</span>
          </span>
          {publishedLabel ? (
            <time dateTime={post.publishedAt}>Published {publishedLabel}</time>
          ) : (
            <time dateTime={post.updatedAt}>Updated {updatedLabel || 'recently'}</time>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>{formatReadingTime(post.readingTimeMinutes)}</span>
          </span>
          {viewCount !== null && (
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>{viewCount.toLocaleString('en-US')} {viewCount === 1 ? 'view' : 'views'}</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-white/[0.06] pt-3 lg:border-0 lg:pt-0">
        <AdminButton
          variant="secondary"
          icon={isPublished ? GlobeLock : Globe}
          disabled={isBusy}
          aria-busy={isBusy}
          className="min-h-10 flex-1 sm:flex-none"
          onClick={() => void onToggleStatus(post)}
        >
          {isPublished ? 'Unpublish' : 'Publish'}
        </AdminButton>
        <AdminButton
          variant="secondary"
          icon={Pencil}
          disabled={isBusy}
          className="min-h-10 flex-1 sm:flex-none"
          onClick={(event) => void onEdit(post, event)}
        >
          Edit
        </AdminButton>
        <AdminButton
          variant="danger"
          icon={Trash2}
          disabled={isBusy}
          className="min-h-10 flex-1 sm:flex-none"
          onClick={(event) => onDelete(post, event)}
        >
          Delete
        </AdminButton>
      </div>
    </article>
  );
}

export default function BlogManagementPage() {
  const [posts, setPosts] = useState([]);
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
  const [status, setStatus] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);
  const [formState, setFormState] = useState(null);
  const [editLoadState, setEditLoadState] = useState(null);
  const [busyPostId, setBusyPostId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteState, setDeleteState] = useState({ pending: false, error: '' });

  const requestSequenceRef = useRef(0);
  const editSequenceRef = useRef(0);
  const deleteInFlightRef = useRef(false);
  const formTriggerRef = useRef(null);

  const query = useMemo(() => ({ page, limit: PAGE_SIZE, search, category, status }), [page, search, category, status]);

  useEffect(() => {
    let active = true;
    const requestId = ++requestSequenceRef.current;
    setIsLoading(true);
    setError('');

    getAdminBlogPosts(query)
      .then((response) => {
        if (!active || requestId !== requestSequenceRef.current) return;
        const rows = Array.isArray(response?.data?.posts) ? response.data.posts : [];
        const nextPagination = getBlogPaginationState(response?.data?.pagination);
        if (nextPagination.page !== page) {
          setPage(nextPagination.page);
          return;
        }
        setPosts(rows);
        setPagination(nextPagination);
        setKnownCategories((previous) => {
          const merged = new Set(previous);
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
          setError(getSafeBlogError(requestError, 'Blog articles could not be loaded. Try again.'));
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
    setFormState({ mode: 'create', post: null });
  };

  const loadPostForEdit = useCallback(async (post) => {
    const editId = ++editSequenceRef.current;
    setEditLoadState({ post, status: 'loading', error: '' });
    try {
      const response = await getAdminBlogPostById(post.id);
      if (editId !== editSequenceRef.current) return;
      const fullPost = response?.data?.post;
      if (!fullPost) {
        setEditLoadState({ post, status: 'error', error: 'Article details were not returned.' });
        return;
      }
      setEditLoadState(null);
      setFormState({ mode: 'edit', post: fullPost });
    } catch (requestError) {
      if (editId !== editSequenceRef.current) return;
      setEditLoadState({
        post,
        status: 'error',
        error: getSafeBlogError(requestError, 'Full article content could not be loaded. Try again.'),
      });
    }
  }, []);

  const openEdit = (post, event) => {
    if (busyPostId) return;
    formTriggerRef.current = event.currentTarget;
    setNotice('');
    setActionError('');
    void loadPostForEdit(post);
  };

  const closeEditLoader = () => {
    editSequenceRef.current += 1;
    setEditLoadState(null);
    restoreTriggerFocus();
  };

  const savePost = async (payload) => {
    if (!formState) return;
    if (formState.mode === 'create') {
      await createAdminBlogPost(payload);
      setNotice(payload.status === 'published' ? 'Article published successfully.' : 'Draft saved successfully.');
    } else {
      const response = await updateAdminBlogPost(formState.post.id, payload);
      setNotice(getBlogAssetCleanupFeedback('updated', response?.data?.assetCleanup));
    }
    setFormState(null);
    setRefreshCount((value) => value + 1);
    restoreTriggerFocus();
  };

  const togglePostStatus = async (post) => {
    if (busyPostId || deleteInFlightRef.current) return;
    const transition = createBlogStatusTransitionPayload(post.status);
    setBusyPostId(post.id);
    setActionError('');
    setNotice('');
    try {
      await updateAdminBlogPost(post.id, transition);
      setNotice(transition.status === 'published' ? `"${post.title}" is now published.` : `"${post.title}" moved to drafts.`);
      setRefreshCount((value) => value + 1);
    } catch (requestError) {
      setActionError(getSafeBlogError(requestError, 'Article status could not be updated. Try again.'));
    } finally {
      setBusyPostId('');
    }
  };

  const openDelete = (post, event) => {
    if (deleteInFlightRef.current || busyPostId) return;
    formTriggerRef.current = event.currentTarget;
    setNotice('');
    setActionError('');
    setDeleteState({ pending: false, error: '' });
    setDeleteTarget(post);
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
      const response = await deleteAdminBlogPost(deleteTarget.id);
      setDeleteTarget(null);
      setNotice(getBlogAssetCleanupFeedback('deleted', response?.data?.assetCleanup));
      setRefreshCount((value) => value + 1);
      restoreTriggerFocus();
    } catch (requestError) {
      setDeleteState({
        pending: false,
        error: getSafeBlogError(requestError, 'Article could not be deleted. Try again.'),
      });
    } finally {
      deleteInFlightRef.current = false;
    }
  };

  const clearFilters = () => {
    setDraftSearch('');
    setSearch('');
    setCategory('');
    setStatus('');
    setPage(1);
  };

  const hasFilters = Boolean(search || category || status);
  const viewState = getAdminBlogViewState({ isLoading, error, posts });

  return (
    <>
      <AdminPageHeader
        eyebrow="Blog CMS"
        title="Blog Articles"
        description="Write Markdown posts, manage cover images, and publish or unpublish articles on your public blog."
        action={<AdminButton icon={Plus} onClick={openCreate}>New article</AdminButton>}
      />

      {notice && <AdminNotice onDismiss={() => setNotice('')}>{notice}</AdminNotice>}
      {actionError && <AdminNotice type="error" onDismiss={() => setActionError('')}>{actionError}</AdminNotice>}

      <section aria-label="Blog article search and filters" className="mb-4 grid gap-3 rounded-2xl border border-white/[0.07] bg-[#0d1222] p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(14rem,1.5fr)_minmax(10rem,1fr)_minmax(9rem,0.8fr)_auto_auto]">
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(draftSearch.trim());
          }}
        >
          <label className="text-xs font-semibold text-slate-400">
            Search articles
            <span className="relative mt-1.5 block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={draftSearch}
                onChange={(event) => setDraftSearch(event.target.value)}
                maxLength={100}
                placeholder="Title, excerpt, category, or content"
                className="min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#080c18] pl-9 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-indigo-400/40 focus:ring-2 focus:ring-indigo-400/10"
              />
            </span>
          </label>

          <label className="text-xs font-semibold text-slate-400">
            Category
            <input
              type="search"
              list="admin-blog-categories"
              value={category}
              onChange={(event) => { setPage(1); setCategory(event.target.value); }}
              maxLength={80}
              placeholder="All categories"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#080c18] px-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-indigo-400/40 focus:ring-2 focus:ring-indigo-400/10"
            />
            <datalist id="admin-blog-categories">
              {knownCategories.map((value) => <option key={value} value={value} />)}
            </datalist>
          </label>

          <label className="text-xs font-semibold text-slate-400">
            Publication status
            <select
              value={status}
              onChange={(event) => { setPage(1); setStatus(event.target.value); }}
              className="mt-1.5 min-h-11 w-full rounded-xl border border-white/[0.08] bg-[#080c18] px-3 text-sm text-slate-100 outline-none focus:border-indigo-400/40 focus:ring-2 focus:ring-indigo-400/10"
            >
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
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
        <AdminLoadingState label="Loading blog articles..." />
      ) : viewState === 'empty' ? (
        <AdminEmptyState
          title={hasFilters ? 'No articles match these filters' : 'No blog articles yet'}
          description={hasFilters ? 'Try another search query or clear the active filters.' : 'Create your first Markdown article to publish on your portfolio blog.'}
          icon={BookOpen}
          action={hasFilters
            ? <AdminButton variant="secondary" onClick={clearFilters}>Clear filters</AdminButton>
            : <AdminButton icon={Plus} onClick={openCreate}>New article</AdminButton>}
        />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
            <p>{pagination?.total ?? posts.length} article{(pagination?.total ?? posts.length) === 1 ? '' : 's'}</p>
            <p>Featured articles appear first; drafts stay hidden from public visitors.</p>
          </div>

          <section aria-label="Managed blog articles" className="space-y-3">
            {posts.map((post) => (
              <BlogPostRow
                key={post.id}
                post={post}
                isBusy={busyPostId === post.id}
                onEdit={openEdit}
                onToggleStatus={togglePostStatus}
                onDelete={openDelete}
              />
            ))}
          </section>

          {pagination && pagination.totalPages > 1 && (
            <nav aria-label="Admin blog pages" className="mt-5 flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0d1222] px-3 py-2">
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
          title={editLoadState.status === 'loading' ? 'Loading article...' : 'Unable to load article'}
          description={editLoadState.post?.title}
          onClose={closeEditLoader}
          size="max-w-lg"
        >
          <div className="space-y-5 px-5 py-5 sm:px-6">
            {editLoadState.status === 'loading' ? (
              <AdminLoadingState label="Fetching full Markdown content..." />
            ) : (
              <>
                <AdminNotice type="error">{editLoadState.error}</AdminNotice>
                <div className="flex flex-col-reverse justify-end gap-2 border-t border-white/[0.06] pt-4 sm:flex-row">
                  <AdminButton variant="secondary" onClick={closeEditLoader}>Cancel</AdminButton>
                  <AdminButton onClick={() => void loadPostForEdit(editLoadState.post)}>Retry</AdminButton>
                </div>
              </>
            )}
          </div>
        </AdminModal>
      )}

      {formState && (
        <BlogFormModal
          key={`${formState.mode}-${formState.post?.id ?? 'new'}`}
          post={formState.post}
          onClose={closeForm}
          onSave={savePost}
        />
      )}

      {deleteTarget && (
        <AdminModal
          title="Delete article?"
          description="This permanently removes the article and queues any managed Cloudinary cover image for deletion."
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
              <AdminButton
                variant="danger"
                icon={Trash2}
                disabled={deleteState.pending}
                aria-busy={deleteState.pending}
                onClick={() => void confirmDelete()}
              >
                {deleteState.pending ? 'Deleting...' : 'Delete article'}
              </AdminButton>
            </div>
          </div>
        </AdminModal>
      )}
    </>
  );
}
