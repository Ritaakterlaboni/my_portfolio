import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FaArrowRight, FaBookOpen, FaCalendarAlt, FaClock, FaPlus, FaSearch, FaTag, FaTimes, FaUser } from 'react-icons/fa';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { getPublicBlogPosts, getSafeBlogError } from '../services/blogService.js';
import {
  BLOG_DEFAULT_PAGE_SIZE,
  buildBlogSearchParams,
  formatBlogCategoryLabel,
  formatBlogDate,
  formatReadingTime,
  getBlogPaginationState,
  getSafeBlogImage,
  hasActiveBlogFilters,
  mergeDiscoveredBlogFacets,
  normalizeBlogFilters,
  parseBlogSearchParams,
  splitFeaturedBlogPost,
} from '../services/blogUiState.js';
import { restoreDefaultMetadata, setDocumentMetadata } from '../services/documentMetadata.js';
import { createLatestRequestSequence } from '../services/messageUiState.js';

const SEARCH_DEBOUNCE_MS = 350;

function BlogCardSkeleton({ featured = false }) {
  if (featured) {
    return (
      <div className="blog-card mb-8 grid animate-pulse overflow-hidden rounded-2xl border lg:grid-cols-12 motion-reduce:animate-none">
        <div className="blog-skeleton-block aspect-[16/10] w-full lg:col-span-6 lg:aspect-auto lg:min-h-[300px]" />
        <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="blog-skeleton-block h-6 w-20 rounded-md" />
              <div className="blog-skeleton-block h-6 w-24 rounded-md" />
            </div>
            <div className="blog-skeleton-block h-7 w-4/5 rounded-lg" />
            <div className="blog-skeleton-block h-4 w-full rounded" />
            <div className="blog-skeleton-block h-4 w-3/4 rounded" />
          </div>
          <div className="mt-6 flex items-center justify-between pt-4">
            <div className="blog-skeleton-block h-4 w-36 rounded" />
            <div className="blog-skeleton-block h-9 w-28 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="blog-card flex h-full animate-pulse flex-col overflow-hidden rounded-2xl border motion-reduce:animate-none">
      <div className="blog-skeleton-block aspect-[16/10] w-full" />
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="blog-skeleton-block h-5 w-20 rounded-md" />
        <div className="blog-skeleton-block mt-3 h-6 w-11/12 rounded-lg" />
        <div className="blog-skeleton-block mt-3 h-4 w-full rounded" />
        <div className="blog-skeleton-block mt-2 h-4 w-5/6 rounded" />
        <div className="mt-auto pt-5">
          <div className="blog-skeleton-block h-4 w-2/3 rounded" />
        </div>
      </div>
    </div>
  );
}

function ArticleCover({ post, featured = false }) {
  const safeImage = getSafeBlogImage(post?.coverImage?.url);
  if (safeImage) {
    return (
      <img
        src={safeImage}
        alt={post?.coverImage?.altText || post?.title || 'Blog article cover'}
        loading={featured ? 'eager' : 'lazy'}
        decoding="async"
        className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="blog-cover-placeholder flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center"
    >
      <FaBookOpen className="text-2xl opacity-55" />
      <span className="font-mono text-[11px] uppercase tracking-[0.18em] opacity-70">
        {formatBlogCategoryLabel(post?.category)}
      </span>
    </div>
  );
}

function BlogArticleCard({ post }) {
  const publishedLabel = formatBlogDate(post.publishedAt || post.createdAt);
  const tags = Array.isArray(post.tags) ? post.tags : [];

  return (
    <article className="blog-card group flex h-full flex-col overflow-hidden rounded-2xl border transition-[transform,border-color,box-shadow] duration-300 ease-out hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <Link
        to={`/blog/${encodeURIComponent(post.slug)}`}
        className="relative block aspect-[16/10] w-full overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
      >
        <ArticleCover post={post} />
        <div className="absolute left-3.5 top-3.5 z-10 flex flex-wrap items-center gap-1.5">
          <span className="blog-overlay-pill inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
            {formatBlogCategoryLabel(post.category)}
          </span>
          {post.featured && (
            <span className="blog-featured-pill inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
              Featured
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs blog-muted">
          {publishedLabel && (
            <span className="inline-flex items-center gap-1.5">
              <FaCalendarAlt className="text-[11px] text-indigo-400" aria-hidden="true" />
              <time dateTime={post.publishedAt || post.createdAt}>{publishedLabel}</time>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <FaClock className="text-[11px] text-indigo-400" aria-hidden="true" />
            <span>{formatReadingTime(post.readingTimeMinutes)}</span>
          </span>
        </div>

        <h2 className="mt-3 font-display text-lg font-bold leading-snug sm:text-xl blog-heading">
          <Link
            to={`/blog/${encodeURIComponent(post.slug)}`}
            className="rounded-sm transition-colors duration-200 hover:text-indigo-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          >
            {post.title}
          </Link>
        </h2>

        <p className="mt-2.5 flex-1 text-sm leading-relaxed blog-body-text line-clamp-3">
          {post.excerpt}
        </p>

        {tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="blog-chip rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium"
              >
                #{tag}
              </span>
            ))}
            {tags.length > 4 && (
              <span className="blog-chip rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium">
                +{tags.length - 4}
              </span>
            )}
          </div>
        )}

        <div className="blog-divider mt-4 flex items-center justify-between gap-3 border-t pt-4">
          <span className="inline-flex min-w-0 items-center gap-1.5 text-xs blog-muted">
            <FaUser className="shrink-0 text-[11px] text-indigo-400" aria-hidden="true" />
            <span className="truncate">{post.author}</span>
          </span>

          <Link
            to={`/blog/${encodeURIComponent(post.slug)}`}
            className="blog-read-link inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          >
            <span>Read article</span>
            <FaArrowRight className="text-[10px] transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

function FeaturedArticleCard({ post }) {
  const publishedLabel = formatBlogDate(post.publishedAt || post.createdAt);
  const tags = Array.isArray(post.tags) ? post.tags : [];

  return (
    <article className="blog-card blog-featured-card group mb-8 grid overflow-hidden rounded-2xl border transition-[transform,border-color,box-shadow] duration-300 ease-out hover:-translate-y-1 lg:grid-cols-12 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <Link
        to={`/blog/${encodeURIComponent(post.slug)}`}
        className="relative block aspect-[16/10] w-full overflow-hidden lg:col-span-6 lg:aspect-auto lg:min-h-[320px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
      >
        <ArticleCover post={post} featured />
        <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2">
          <span className="blog-featured-pill inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
            Featured Article
          </span>
          <span className="blog-overlay-pill inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider">
            {formatBlogCategoryLabel(post.category)}
          </span>
        </div>
      </Link>

      <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
        <div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs blog-muted">
            {publishedLabel && (
              <span className="inline-flex items-center gap-1.5">
                <FaCalendarAlt className="text-[11px] text-indigo-400" aria-hidden="true" />
                <time dateTime={post.publishedAt || post.createdAt}>{publishedLabel}</time>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <FaClock className="text-[11px] text-indigo-400" aria-hidden="true" />
              <span>{formatReadingTime(post.readingTimeMinutes)}</span>
            </span>
          </div>

          <h2 className="mt-3.5 font-display text-2xl font-bold leading-snug sm:text-3xl blog-heading">
            <Link
              to={`/blog/${encodeURIComponent(post.slug)}`}
              className="rounded-sm transition-colors duration-200 hover:text-indigo-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              {post.title}
            </Link>
          </h2>

          <p className="mt-3.5 text-sm leading-relaxed sm:text-base blog-body-text line-clamp-3">
            {post.excerpt}
          </p>

          {tags.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {tags.slice(0, 5).map((tag) => (
                <span
                  key={tag}
                  className="blog-chip rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-medium"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="blog-divider mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
          <span className="inline-flex min-w-0 items-center gap-2 text-xs font-medium blog-muted">
            <FaUser className="shrink-0 text-[11px] text-indigo-400" aria-hidden="true" />
            <span className="truncate">{post.author}</span>
          </span>

          <Link
            to={`/blog/${encodeURIComponent(post.slug)}`}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:from-blue-500 hover:to-purple-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
          >
            <span>Read featured article</span>
            <FaArrowRight className="text-[11px] transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function BlogListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = parseBlogSearchParams(searchParams);

  const [searchDraft, setSearchDraft] = useState(initialQuery.filters.search);
  const [tagDraft, setTagDraft] = useState('');
  const [facets, setFacets] = useState({ categories: [], tags: [] });
  const [retryKey, setRetryKey] = useState(0);
  const [listing, setListing] = useState({
    status: 'loading',
    posts: [],
    pagination: null,
    error: '',
  });

  const requestSequenceRef = useRef(null);
  if (!requestSequenceRef.current) requestSequenceRef.current = createLatestRequestSequence();

  const searchKey = searchParams.toString();
  const { page, filters } = useMemo(() => parseBlogSearchParams(searchKey), [searchKey]);
  const filterSignature = `${filters.search}::${filters.category}::${filters.tags.join(',')}`;
  const filtersActive = hasActiveBlogFilters(filters);

  useEffect(() => {
    window.scrollTo(0, 0);
    setDocumentMetadata({
      title: 'Blog & Engineering Notes — Rita Akter Laboni',
      description: 'Technical articles on React, frontend architecture, MERN stack engineering, and responsive web development by Rita Akter Laboni.',
    });
    return () => restoreDefaultMetadata();
  }, []);

  // Keep search input synchronized with URL query changes (e.g., Clear filters / Back button).
  useEffect(() => {
    setSearchDraft(filters.search);
  }, [filters.search]);

  // Debounce search text into URL query parameters (and reset to page 1).
  useEffect(() => {
    const normalizedDraft = searchDraft.trim().slice(0, 100);
    if (normalizedDraft === filters.search) return undefined;

    const timer = setTimeout(() => {
      const nextParams = buildBlogSearchParams({ ...filters, search: normalizedDraft }, 1);
      setSearchParams(nextParams, { replace: true, preventScrollReset: true });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [searchDraft, filters, setSearchParams]);

  // Fetch published posts from GET /api/blog whenever filters, page, or retryKey change.
  useEffect(() => {
    let active = true;
    const sequence = requestSequenceRef.current;
    const requestId = sequence.begin();
    const activeFilters = normalizeBlogFilters(filters);

    setListing((previous) => ({ ...previous, status: 'loading', error: '' }));

    getPublicBlogPosts({
      page,
      limit: BLOG_DEFAULT_PAGE_SIZE,
      search: activeFilters.search,
      category: activeFilters.category,
      tags: activeFilters.tags,
    })
      .then((response) => {
        if (!active || !sequence.isCurrent(requestId)) return;
        const posts = Array.isArray(response?.data?.posts) ? response.data.posts : [];
        const pagination = getBlogPaginationState(response?.data?.pagination);

        if (pagination.totalPages > 0 && pagination.page !== page) {
          setSearchParams(buildBlogSearchParams(activeFilters, pagination.page), {
            replace: true,
            preventScrollReset: true,
          });
          return;
        }

        setFacets((previous) => mergeDiscoveredBlogFacets(previous, posts, activeFilters));
        setListing({
          status: 'success',
          posts,
          pagination,
          error: '',
        });
      })
      .catch((error) => {
        if (!active || !sequence.isCurrent(requestId)) return;
        setFacets((previous) => mergeDiscoveredBlogFacets(previous, [], activeFilters));
        setListing({
          status: 'error',
          posts: [],
          pagination: null,
          error: getSafeBlogError(error),
        });
      });

    return () => {
      active = false;
      sequence.invalidate();
    };
  }, [page, filterSignature, retryKey, filters, setSearchParams]);

  const applyFilterUpdate = (nextFilters, nextPage = 1) => {
    const normalized = normalizeBlogFilters(nextFilters);
    setSearchParams(buildBlogSearchParams(normalized, nextPage), { preventScrollReset: true });
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const normalizedSearch = searchDraft.trim().slice(0, 100);
    if (normalizedSearch !== filters.search) {
      applyFilterUpdate({ ...filters, search: normalizedSearch }, 1);
    }
  };

  const handleCategorySelect = (category) => {
    const nextCategory = filters.category === category ? '' : category;
    applyFilterUpdate({ ...filters, category: nextCategory }, 1);
  };

  const handleToggleTag = (tag) => {
    const exists = filters.tags.includes(tag);
    const nextTags = exists
      ? filters.tags.filter((item) => item !== tag)
      : [...filters.tags, tag];
    applyFilterUpdate({ ...filters, tags: nextTags }, 1);
  };

  const handleAddTagSubmit = (event) => {
    event.preventDefault();
    const addedTags = normalizeBlogFilters({ tags: tagDraft }).tags;
    if (!addedTags.length) {
      setTagDraft('');
      return;
    }
    const merged = [...filters.tags, ...addedTags];
    setTagDraft('');
    applyFilterUpdate({ ...filters, tags: merged }, 1);
  };

  const clearAllFilters = () => {
    setSearchDraft('');
    setTagDraft('');
    setSearchParams(new URLSearchParams(), { preventScrollReset: true });
  };

  const handlePageChange = (nextPage) => {
    applyFilterUpdate(filters, nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const { featuredPost, gridPosts } = useMemo(
    () => splitFeaturedBlogPost(listing.posts, { page, activeFilters: filters }),
    [listing.posts, page, filters]
  );

  return (
    <div className="blog-page-shell relative min-h-screen overflow-x-hidden bg-[#050713] text-slate-100 selection:bg-indigo-500/30 selection:text-cyan-200">
      <div className="pointer-events-none fixed left-1/3 top-0 -z-10 h-[380px] w-[540px] rounded-full bg-indigo-600/10 blur-[140px]" />

      <Navbar />

      <main id="main-content" className="mx-auto w-[min(1240px,92%)] pt-28 pb-16 sm:pt-36 sm:pb-24">
        {/* Blog Header */}
        <header className="mb-10 sm:mb-12 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-300">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" aria-hidden="true" />
            <span>Engineering Journal</span>
          </div>

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl leading-[1.12]">
            Articles &amp;{' '}
            <span className="blog-title-accent bg-clip-text text-transparent">
              Technical Notes
            </span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg">
            Deep dives into React interfaces, MERN stack architecture, security practices, and lessons learned building production web applications.
          </p>
        </header>

        {/* Search, Category & Tag Filters */}
        <section
          aria-label="Filter articles"
          className="blog-surface mb-10 rounded-2xl border p-4 sm:p-6"
        >
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
            <form onSubmit={handleSearchSubmit} className="min-w-0">
              <label htmlFor="blog-search-input" className="mb-1.5 block text-xs font-medium blog-muted">
                Search articles
              </label>
              <div className="relative flex items-center">
                <FaSearch className="pointer-events-none absolute left-3.5 text-xs blog-muted" aria-hidden="true" />
                <input
                  id="blog-search-input"
                  type="search"
                  value={searchDraft}
                  onChange={(event) => setSearchDraft(event.target.value)}
                  placeholder="Search by title, topic, or keyword..."
                  maxLength={100}
                  className="blog-input min-h-11 w-full rounded-xl border pl-9 pr-10 text-sm outline-none transition focus:border-indigo-400"
                />
                {searchDraft && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchDraft('');
                      if (filters.search) applyFilterUpdate({ ...filters, search: '' }, 1);
                    }}
                    aria-label="Clear search query"
                    className="blog-muted absolute right-2 inline-flex h-8 w-8 items-center justify-center rounded-lg hover:text-indigo-400"
                  >
                    <FaTimes className="text-xs" aria-hidden="true" />
                  </button>
                )}
              </div>
            </form>

            <form onSubmit={handleAddTagSubmit} className="flex min-w-0 gap-2">
              <div className="min-w-0 flex-1 sm:w-56">
                <label htmlFor="blog-tag-input" className="mb-1.5 block text-xs font-medium blog-muted">
                  Add tag filter (matches any)
                </label>
                <div className="relative flex items-center">
                  <FaTag className="pointer-events-none absolute left-3.5 text-[11px] blog-muted" aria-hidden="true" />
                  <input
                    id="blog-tag-input"
                    type="text"
                    value={tagDraft}
                    onChange={(event) => setTagDraft(event.target.value)}
                    placeholder="e.g. react, api"
                    maxLength={120}
                    className="blog-input min-h-11 w-full rounded-xl border pl-9 pr-3 text-sm outline-none transition focus:border-indigo-400"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="blog-secondary-btn inline-flex min-h-11 shrink-0 self-end items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition"
              >
                <FaPlus className="text-[10px]" aria-hidden="true" />
                <span>Add</span>
              </button>
            </form>
          </div>

          {/* Dynamic Category Pills */}
          <div className="blog-divider mt-4 border-t pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-medium blog-muted">Category:</span>
              <button
                type="button"
                onClick={() => applyFilterUpdate({ ...filters, category: '' }, 1)}
                aria-pressed={!filters.category}
                className={`blog-filter-pill inline-flex min-h-9 items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  !filters.category ? 'blog-filter-pill-active' : ''
                }`}
              >
                All
              </button>
              {facets.categories.map((category) => {
                const isSelected = filters.category === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => handleCategorySelect(category)}
                    aria-pressed={isSelected}
                    className={`blog-filter-pill inline-flex min-h-9 items-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      isSelected ? 'blog-filter-pill-active' : ''
                    }`}
                  >
                    {formatBlogCategoryLabel(category)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Multi-Tag Chips */}
          {facets.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium blog-muted">Tags (any match):</span>
              {facets.tags.map((tag) => {
                const isSelected = filters.tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleToggleTag(tag)}
                    aria-pressed={isSelected}
                    className={`blog-tag-filter inline-flex min-h-8 items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                      isSelected ? 'blog-tag-filter-active' : ''
                    }`}
                  >
                    <span>#{tag}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Results Bar & Clear Action */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs blog-muted" aria-live="polite">
              {listing.status === 'success' && listing.pagination
                ? `${listing.pagination.total} ${listing.pagination.total === 1 ? 'article' : 'articles'} found`
                : listing.status === 'loading'
                  ? 'Loading articles…'
                  : 'Browse published articles'}
            </p>

            {filtersActive && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="blog-secondary-btn inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
              >
                <FaTimes className="text-[10px]" aria-hidden="true" />
                <span>Clear filters</span>
              </button>
            )}
          </div>
        </section>

        {/* Loading Skeletons */}
        {listing.status === 'loading' && (
          <div role="status" aria-live="polite">
            <span className="sr-only">Loading published articles…</span>
            {!filtersActive && page === 1 && <BlogCardSkeleton featured />}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              <BlogCardSkeleton />
              <BlogCardSkeleton />
              <BlogCardSkeleton />
            </div>
          </div>
        )}

        {/* Error State with Retry */}
        {listing.status === 'error' && (
          <div className="blog-error-card rounded-2xl border p-8 text-center" role="alert">
            <p className="blog-error-text text-sm">{listing.error}</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setRetryKey((value) => value + 1)}
                className="min-h-11 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
              >
                Retry
              </button>
              {filtersActive && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="blog-secondary-btn min-h-11 rounded-xl border px-4 py-2.5 text-sm font-semibold transition"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>
        )}

        {/* Empty State */}
        {listing.status === 'success' && listing.posts.length === 0 && (
          <div className="blog-surface rounded-2xl border p-12 text-center">
            <FaBookOpen className="mx-auto text-3xl text-indigo-400 opacity-80" aria-hidden="true" />
            <h2 className="mt-4 font-display text-xl font-bold blog-heading">
              {filtersActive ? 'No matching articles' : 'No published articles yet'}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm blog-muted">
              {filtersActive
                ? 'Try adjusting your search keywords, category, or selected tags.'
                : 'Published engineering articles and tutorials will appear here soon.'}
            </p>
            {filtersActive && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {/* Featured Article + Article Grid */}
        {listing.status === 'success' && listing.posts.length > 0 && (
          <>
            {featuredPost && <FeaturedArticleCard post={featuredPost} />}

            {gridPosts.length > 0 && (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {gridPosts.map((post) => (
                  <BlogArticleCard key={post.id || post.slug} post={post} />
                ))}
              </div>
            )}

            {listing.pagination?.totalPages > 1 && (
              <nav aria-label="Blog pages" className="mt-10 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={!listing.pagination.canPrevious}
                  onClick={() => handlePageChange(listing.pagination.page - 1)}
                  className="blog-secondary-btn min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-sm blog-muted" aria-live="polite">
                  Page {listing.pagination.page} of {listing.pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={!listing.pagination.canNext}
                  onClick={() => handlePageChange(listing.pagination.page + 1)}
                  className="blog-secondary-btn min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
