import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Slider from 'react-slick';
import { FaGithub, FaExternalLinkAlt, FaChevronLeft, FaChevronRight, FaThLarge, FaSlidersH } from 'react-icons/fa';
import SectionHeading from './SectionHeading';
import ProjectDetailModal from './ProjectDetailModal';
import { useGitHubProfile } from '../hooks/useGitHubProfile.js';
import { getPublicProjects, getSafeProjectError } from '../services/projectService.js';
import { resetPublicProjectViewTracking } from '../services/publicViewService.js';
import {
  getProjectPaginationState,
  getProjectSliderSettings,
  getProjectSliderTier,
  getProjectThumbnail,
  getSafeProjectLink,
} from '../services/projectUiState.js';

const PROJECT_PAGE_SIZE = 6;
const EMPTY_FILTERS = { search: '', category: '', tags: '' };

// Custom Arrow Buttons for Slick Slider
function PrevArrow({ className, style, onClick }) {
  const disabled = className?.includes('slick-disabled') ?? false;
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-label="Previous projects"
      disabled={disabled}
      style={style}
      className={`group absolute -left-2 sm:-left-4 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-2xl border border-white/10 bg-dark-900 text-slate-300 shadow-glow-indigo transition-all duration-300 hover:border-indigo-500/50 hover:bg-indigo-600 hover:text-white hover:scale-105 active:scale-95 disabled:opacity-30 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 motion-reduce:transition-none`}
    >
      <FaChevronLeft className="text-sm transition-transform duration-200 group-hover:-translate-x-0.5 m-auto" />
    </button>
  );
}

function NextArrow({ className, style, onClick }) {
  const disabled = className?.includes('slick-disabled') ?? false;
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-label="Next projects"
      disabled={disabled}
      style={style}
      className="group absolute -right-2 sm:-right-4 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-2xl border border-white/10 bg-dark-900 text-slate-300 shadow-glow-indigo transition-all duration-300 hover:border-indigo-500/50 hover:bg-indigo-600 hover:text-white hover:scale-105 active:scale-95 disabled:opacity-30 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 motion-reduce:transition-none"
    >
      <FaChevronRight className="text-sm transition-transform duration-200 group-hover:translate-x-0.5 m-auto" />
    </button>
  );
}

export default function PortfolioSection() {
  const { safeProfileUrl } = useGitHubProfile({ autoFetch: false });
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedSlug = searchParams.get('project');
  const returnFocusRef = useRef(null);
  const sectionRef = useRef(null);
  const [draftFilters, setDraftFilters] = useState(EMPTY_FILTERS);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const [viewMode, setViewMode] = useState('slider'); // 'slider' | 'grid'
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() => (
    typeof window !== 'undefined' ? window.innerWidth : 1280
  ));
  const [listing, setListing] = useState({ status: 'loading', projects: [], pagination: null, error: '' });

  const appliedQuery = useMemo(() => ({ ...filters, page, limit: PROJECT_PAGE_SIZE }), [filters, page]);

  useEffect(() => {
    let current = true;
    setListing((previous) => ({ ...previous, status: 'loading', error: '' }));
    getPublicProjects(appliedQuery)
      .then((response) => {
        if (!current) return;
        const projects = Array.isArray(response?.data?.projects) ? response.data.projects : [];
        const pagination = getProjectPaginationState(response?.data?.pagination);
        if (pagination.page !== page) {
          setPage(pagination.page);
          return;
        }
        setListing({ status: 'success', projects, pagination, error: '' });
      })
      .catch((error) => {
        if (current) {
          setListing({ status: 'error', projects: [], pagination: null, error: getSafeProjectError(error) });
        }
      });
    return () => { current = false; };
  }, [appliedQuery, page, retryKey]);

  useEffect(() => {
    if (!selectedSlug) resetPublicProjectViewTracking();
  }, [selectedSlug]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);

    updatePreference();
    mediaQuery.addEventListener('change', updatePreference);
    return () => mediaQuery.removeEventListener('change', updatePreference);
  }, []);

  useEffect(() => {
    const syncViewportTier = () => {
      const nextWidth = window.innerWidth;
      setViewportWidth((currentWidth) => (
        getProjectSliderTier(currentWidth) === getProjectSliderTier(nextWidth) ? currentWidth : nextWidth
      ));
    };

    syncViewportTier();
    window.addEventListener('resize', syncViewportTier, { passive: true });
    window.addEventListener('orientationchange', syncViewportTier, { passive: true });
    return () => {
      window.removeEventListener('resize', syncViewportTier);
      window.removeEventListener('orientationchange', syncViewportTier);
    };
  }, []);

  const projects = listing.projects;

  const applyFilters = (event) => {
    event.preventDefault();
    setFilters({
      search: draftFilters.search.trim(),
      category: draftFilters.category.trim(),
      tags: draftFilters.tags.split(',').map((tag) => tag.trim()).filter(Boolean).join(','),
    });
    setPage(1);
  };

  const clearFilters = () => {
    setDraftFilters(EMPTY_FILTERS);
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const openProject = (project, event) => {
    returnFocusRef.current = event.currentTarget;
    const next = new URLSearchParams(searchParams);
    next.set('project', project.slug);
    setSearchParams(next, { preventScrollReset: true });
  };

  const closeProject = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('project');
    setSearchParams(next, { replace: true, preventScrollReset: true });
  }, [searchParams, setSearchParams]);

  // Compute responsive slider settings directly from viewport tier so async mounts start accurate.
  const { tier: sliderTier, ...resolvedSliderSettings } = useMemo(
    () => getProjectSliderSettings({
      viewportWidth,
      projectCount: projects.length,
      prefersReducedMotion,
    }),
    [viewportWidth, projects.length, prefersReducedMotion]
  );

  const sliderSettings = useMemo(() => ({
    ...resolvedSliderSettings,
    prevArrow: <PrevArrow />,
    nextArrow: <NextArrow />,
  }), [resolvedSliderSettings]);

  const categories = useMemo(
    () => [...new Set(projects.map((project) => project.category).filter(Boolean))],
    [projects]
  );

  return (
    <section id="portfolio" ref={sectionRef} tabIndex={-1} className="relative py-16 sm:py-32 overflow-hidden outline-none">
      {/* Background Ambient Glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-indigo-600/10 blur-[140px] pointer-events-none rounded-full" />
      <div className="absolute bottom-10 right-10 w-[400px] h-[300px] bg-cyan-500/10 blur-[130px] pointer-events-none rounded-full" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        {/* Section Header */}
        <SectionHeading
          eyebrow="05. Featured Projects"
          title="Curated Work &"
          highlight="Digital Creations"
          description="A selection of full-stack web applications, e-commerce stores, and responsive interfaces built with performance, usability, and modern aesthetics."
          center={true}
        />

        <div className="mb-8 grid gap-4 border-b border-white/5 pb-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <form onSubmit={applyFilters} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,1.4fr)_minmax(9rem,0.8fr)_minmax(10rem,1fr)_auto_auto]">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-300">
              Search projects
              <input
                type="search"
                value={draftFilters.search}
                onChange={(event) => setDraftFilters((current) => ({ ...current, search: event.target.value }))}
                placeholder="Title or description"
                maxLength={100}
                className="min-h-11 rounded-lg border border-white/10 bg-dark-900 px-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-300">
              Category
              <input
                type="search"
                list="portfolio-project-categories"
                value={draftFilters.category}
                onChange={(event) => setDraftFilters((current) => ({ ...current, category: event.target.value }))}
                placeholder="Any category"
                maxLength={80}
                className="min-h-11 rounded-lg border border-white/10 bg-dark-900 px-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <datalist id="portfolio-project-categories">
                {categories.map((category) => <option key={category} value={category} />)}
              </datalist>
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-300">
              Tags (comma-separated)
              <input
                type="search"
                value={draftFilters.tags}
                onChange={(event) => setDraftFilters((current) => ({ ...current, tags: event.target.value }))}
                placeholder="React, API"
                maxLength={1200}
                className="min-h-11 rounded-lg border border-white/10 bg-dark-900 px-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </label>
            <button type="submit" className="min-h-11 self-end rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300">
              Apply filters
            </button>
            <button type="button" onClick={clearFilters} className="min-h-11 self-end rounded-lg border border-white/10 px-4 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300">
              Clear
            </button>
          </form>

          <div className="flex items-center justify-between gap-3 lg:justify-end">
            {listing.pagination && <p className="text-xs text-slate-400">{listing.pagination.total} projects</p>}
            <div className="flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-dark-900/90 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setViewMode('slider')}
              aria-label="Slider View"
              aria-pressed={viewMode === 'slider'}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                viewMode === 'slider'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FaSlidersH className="text-xs" />
              <span>Slider</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid View"
              aria-pressed={viewMode === 'grid'}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                viewMode === 'grid'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FaThLarge className="text-xs" />
              <span>Grid</span>
            </button>
          </div>
        </div>
        </div>

        {listing.status === 'loading' && (
          <div className="rounded-2xl border border-white/10 bg-dark-900/60 p-12 text-center" role="status" aria-live="polite">
            <span className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
            <p className="mt-3 text-sm text-slate-300">Loading projects…</p>
          </div>
        )}

        {listing.status === 'error' && (
          <div className="rounded-2xl border border-rose-400/20 bg-rose-950/20 p-8 text-center" role="alert">
            <p className="text-sm text-rose-100">{listing.error}</p>
            <button type="button" onClick={() => setRetryKey((value) => value + 1)} className="mt-4 min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300">
              Retry
            </button>
          </div>
        )}

        {listing.status === 'success' && projects.length > 0 && viewMode === 'slider' && (
          <div
            className={`relative ${
              sliderTier === 'tablet-single'
                ? 'mx-auto max-w-[600px] px-8 sm:px-10'
                : 'px-2 sm:px-4'
            }`}
          >
            <Slider key={`${sliderTier}-${page}-${filters.search}-${filters.category}-${filters.tags}`} {...sliderSettings}>
              {projects.map((project) => (
                <div key={project.id || project.slug} className="h-full"><ProjectCard project={project} onOpen={openProject} /></div>
              ))}
            </Slider>
          </div>
        )}

        {listing.status === 'success' && projects.length > 0 && viewMode === 'grid' && (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => <ProjectCard key={project.id || project.slug} project={project} onOpen={openProject} />)}
          </div>
        )}

        {listing.status === 'success' && projects.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-dark-900/60 p-12 text-center">
            <p className="text-slate-300">{listing.pagination?.total === 0 ? 'No published projects are available yet.' : 'No projects match these filters.'}</p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm text-white"
            >
              Clear filters
            </button>
          </div>
        )}

        {listing.status === 'success' && listing.pagination?.totalPages > 1 && (
          <nav aria-label="Project pages" className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button type="button" disabled={!listing.pagination.canPrevious} onClick={() => setPage((value) => value - 1)} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-slate-200 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300">
              Previous
            </button>
            <span className="text-sm text-slate-400" aria-live="polite">Page {listing.pagination.page} of {listing.pagination.totalPages}</span>
            <button type="button" disabled={!listing.pagination.canNext} onClick={() => setPage((value) => value + 1)} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm text-slate-200 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300">
              Next
            </button>
          </nav>
        )}

        {/* Bottom CTA Card */}
        <div className="collaboration-cta relative mt-14 sm:mt-20 overflow-hidden rounded-3xl p-7 sm:p-10 lg:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="relative z-10 min-w-0 max-w-2xl">
            <span className="collaboration-badge inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em]">
              <span className="collaboration-dot h-2 w-2 rounded-full" aria-hidden="true" />
              Open for Collaboration
            </span>
            <h3 className="collaboration-title mt-4 font-display text-2xl sm:text-3xl font-bold leading-tight tracking-tight">
              Have a project in mind or need a frontend specialist?
            </h3>
            <p className="collaboration-desc mt-3 text-sm sm:text-base leading-relaxed">
              I can build high-performance React web applications, custom UI components, and pixel-perfect responsive layouts tailored to your goals.
            </p>
          </div>
          <div className="relative z-10 flex w-full flex-col gap-3 sm:flex-row sm:w-auto lg:shrink-0">
            <a
              href="#contact"
              className="inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-glow-indigo transition-all duration-200 hover:from-blue-500 hover:to-indigo-500 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              Start a Conversation
            </a>
            <a
              href={safeProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="collaboration-btn-secondary inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-3.5 text-sm font-semibold transition-all duration-200 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              <FaGithub className="text-base" />
              <span>Explore GitHub</span>
            </a>
          </div>
        </div>
      </div>
      {selectedSlug && (
        <ProjectDetailModal
          key={selectedSlug}
          slug={selectedSlug}
          onClose={closeProject}
          returnFocusRef={returnFocusRef}
          fallbackFocusRef={sectionRef}
        />
      )}
    </section>
  );
}

// ───── Dedicated Project Card Component ─────
function ProjectCard({ project, onOpen }) {
  const image = getProjectThumbnail(project);
  const liveUrl = getSafeProjectLink(project.liveUrl);
  const githubUrl = getSafeProjectLink(project.githubUrl);
  const technologies = Array.isArray(project.technologies) && project.technologies.length
    ? project.technologies
    : (Array.isArray(project.tags) ? project.tags : []);
  const shortDescription = project.shortDescription || project.description || '';

  return (
    <article className="group relative isolate flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-dark-900/95 shadow-glass transition-[transform,border-color,box-shadow] duration-300 ease-out hover:-translate-y-2 hover:border-indigo-500/40 hover:shadow-card-hover motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      {/* 1. Project Screenshot at Top with Hover Overlay */}
      <div className="group/image relative isolate aspect-[16/10] w-full overflow-hidden rounded-t-[15px] bg-dark-950">
        {image && <img
          src={image}
          alt={project.thumbnail?.altText || project.title}
          loading="lazy"
          decoding="async"
          draggable="false"
          className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover/image:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover/image:scale-100"
        />}

        {/* A plain translucent gradient avoids filtered-surface seams during image transforms. */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-dark-950/70 via-dark-950/25 to-transparent opacity-0 transition-opacity duration-300 group-hover/image:opacity-100 motion-reduce:transition-none" />

        {/* Category Pill Tag (top-left) */}
        <div className="absolute left-3.5 top-3.5 z-10">
          <span className="inline-flex items-center rounded-lg border border-white/15 bg-dark-950/90 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-300 shadow-sm">
            {project.category || 'Project'}
          </span>
        </div>

        {/* Desktop Hover Action Buttons */}
        <div className="portfolio-hover-actions pointer-events-none absolute inset-0 z-20 flex translate-y-2 items-center justify-center gap-2.5 p-3 opacity-0 transition-[opacity,transform] duration-300 ease-out group-hover/image:pointer-events-auto group-hover/image:translate-y-0 group-hover/image:opacity-100 group-focus-within/image:pointer-events-auto group-focus-within/image:translate-y-0 group-focus-within/image:opacity-100 motion-reduce:transition-none">
          {/* GitHub Code Button */}
          <button
            type="button"
            onClick={(event) => onOpen(project, event)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 bg-dark-950/95 px-2.5 py-2.5 text-xs font-semibold text-white shadow-lg transition-all duration-300 hover:border-white/40 hover:bg-slate-900 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
          >
            Project details
          </button>
          {githubUrl && (
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View source code for ${project.title} on GitHub`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/20 bg-dark-950/95 px-3 py-2.5 text-xs font-semibold text-white shadow-lg transition-all duration-300 hover:border-white/40 hover:bg-slate-900 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
            >
              <FaGithub className="text-sm text-slate-200" />
              <span>GitHub Code</span>
            </a>
          )}

          {/* Live Preview Button */}
          {liveUrl && <a
            href={liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open live preview for ${project.title}`}
            className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-3 py-2.5 text-xs font-semibold text-white shadow-glow-indigo transition-all duration-300 hover:from-blue-500 hover:to-purple-500 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
          >
            <span>Live Preview</span>
            <FaExternalLinkAlt className="text-xs" />
          </a>}
        </div>
      </div>

      {/* 2 & 3 & 4. Project Card Body */}
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {/* Project Title */}
        <h3 className="font-display text-lg sm:text-xl font-bold text-white transition-colors duration-200 group-hover:text-indigo-300">
          <button type="button" onClick={(event) => onOpen(project, event)} className="rounded-sm text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500">
            {project.title}
          </button>
        </h3>

        {/* Short Project Description */}
        <p className="mt-2.5 flex-1 text-xs sm:text-sm leading-relaxed text-slate-300 line-clamp-3">
          {shortDescription}
        </p>

        {/* Technology Stack Badges */}
        {technologies.length > 0 && <div className="mt-4 border-t border-white/5 pt-4">
          <div className="flex flex-wrap gap-1.5">
            {technologies.map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-white/5 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] font-medium text-slate-300 transition-colors group-hover:border-indigo-500/30 group-hover:text-indigo-200"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>}

        {/* Touch-Friendly Persistent Mobile & Tablet Action Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3 lg:hidden">
          <button type="button" onClick={(event) => onOpen(project, event)} aria-label={`View details for ${project.title}`} className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-2 md:px-0.5 lg:px-2 py-2 text-xs font-semibold text-indigo-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300">
            Details
          </button>
          {githubUrl && (
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View source code for ${project.title} on GitHub`}
              className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-xs font-medium text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              <FaGithub className="text-xs" />
              <span>GitHub</span>
            </a>
          )}
          {liveUrl && <a
            href={liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open live preview for ${project.title}`}
            className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600/90 px-2 py-2 text-xs font-medium text-white shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            <span>Live Demo</span>
            <FaExternalLinkAlt className="text-[10px]" />
          </a>}
        </div>
      </div>
    </article>
  );
}
