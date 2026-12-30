import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaExternalLinkAlt, FaGithub, FaTimes } from 'react-icons/fa';
import { getPublishedProjectBySlug, getSafeProjectError } from '../services/projectService.js';
import { recordPublicProjectView } from '../services/publicViewService.js';
import { getProjectDetailContent, getProjectThumbnail, getSafeProjectImage } from '../services/projectUiState.js';

export default function ProjectDetailModal({ slug, onClose, returnFocusRef, fallbackFocusRef }) {
  const [state, setState] = useState({ status: 'loading', project: null, error: '' });
  const [retry, setRetry] = useState(0);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    let current = true;
    setState({ status: 'loading', project: null, error: '' });
    getPublishedProjectBySlug(slug)
      .then((response) => {
        if (!current) return;
        const project = response?.data?.project;
        if (!project || project.slug !== slug) {
          setState({ status: 'error', project: null, error: 'This project is no longer available.' });
          return;
        }
        setState({ status: 'success', project, error: '' });
        void recordPublicProjectView(project.slug);
      })
      .catch((error) => {
        if (current) setState({ status: 'error', project: null, error: getSafeProjectError(error) });
      });

    return () => { current = false; };
  }, [slug, retry]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = [...(dialogRef.current?.querySelectorAll(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ) ?? [])].filter((element) => !element.hasAttribute('hidden'));
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }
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

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      const returnTarget = returnFocusRef?.current;
      if (returnTarget?.isConnected) returnTarget.focus();
      else if (fallbackFocusRef?.current?.isConnected) fallbackFocusRef.current.focus();
    };
  }, [onClose, returnFocusRef, fallbackFocusRef]);

  const project = state.project;
  const detail = project ? getProjectDetailContent(project) : {};
  const thumbnail = project ? getProjectThumbnail(project) : '';

  return createPortal((
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex min-h-full items-start justify-center py-3 sm:items-center sm:py-8">
        <section
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-detail-title"
          tabIndex={-1}
          className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-dark-900 text-slate-100 shadow-2xl outline-none"
        >
          <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-7">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
                {project?.category || 'Project details'}
              </p>
              <h2 id="project-detail-title" className="mt-1 font-display text-xl font-bold sm:text-2xl">
                {project?.title || (state.status === 'loading' ? 'Loading project' : 'Project details')}
              </h2>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close project details"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition hover:border-indigo-400/50 hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
            >
              <FaTimes aria-hidden="true" />
            </button>
          </div>

          {state.status === 'loading' && (
            <div className="p-8 text-center" role="status" aria-live="polite">
              <span className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
              <p className="mt-3 text-sm text-slate-300">Loading project details…</p>
            </div>
          )}

          {state.status === 'error' && (
            <div className="p-7 text-center" role="alert">
              <p className="text-sm text-rose-200">{state.error}</p>
              <button
                type="button"
                onClick={() => setRetry((value) => value + 1)}
                className="mt-4 min-h-11 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300"
              >
                Retry
              </button>
            </div>
          )}

          {project && state.status === 'success' && (
            <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto p-5 sm:p-7">
              {thumbnail && (
                <img
                  src={thumbnail}
                  alt={project.thumbnail?.altText || project.title}
                  className="mb-6 max-h-[min(48vh,28rem)] w-full rounded-xl border border-white/10 bg-dark-950 object-contain"
                />
              )}

              {project.shortDescription && (
                <p className="text-base leading-relaxed text-slate-200">{project.shortDescription}</p>
              )}
              {detail.description && detail.description !== project.shortDescription?.trim() && (
                <section className="mt-6">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-indigo-200">About this project</h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-300">{detail.description}</p>
                </section>
              )}

              {detail.galleryImages && (
                <section className="mt-7">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-indigo-200">Gallery</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {detail.galleryImages.map((image, index) => (
                      <img
                        key={`${image.url}-${index}`}
                        src={getSafeProjectImage(image.url)}
                        alt={image.altText || `${project.title} gallery image ${index + 1}`}
                        loading="lazy"
                        className="max-h-80 w-full rounded-lg border border-white/10 bg-dark-950 object-contain"
                      />
                    ))}
                  </div>
                </section>
              )}

              {(detail.tags || detail.technologies) && (
                <section className="mt-7 grid gap-5 sm:grid-cols-2">
                  {detail.technologies && (
                    <div>
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-indigo-200">Technologies</h3>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {detail.technologies.map((technology) => (
                          <span key={technology} className="rounded-md border border-indigo-400/20 bg-indigo-500/10 px-2.5 py-1 text-xs text-indigo-100">{technology}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {detail.tags && (
                    <div>
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-indigo-200">Tags</h3>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {detail.tags.map((tag) => (
                          <span key={tag} className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200">{tag}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {detail.architectureNotes && (
                <section className="mt-7">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-indigo-200">Architecture</h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-300">{detail.architectureNotes}</p>
                </section>
              )}

              {detail.challenges && (
                <section className="mt-7">
                  <h3 className="text-sm font-semibold uppercase tracking-wider text-indigo-200">Challenges</h3>
                  <ul className="mt-2 list-inside list-disc space-y-2 text-sm leading-6 text-slate-300">
                    {detail.challenges.map((challenge, index) => <li key={`${challenge}-${index}`}>{challenge}</li>)}
                  </ul>
                </section>
              )}

              {(detail.liveUrl || detail.githubUrl) && (
                <div className="mt-8 flex flex-wrap gap-3 border-t border-white/10 pt-5">
                  {detail.liveUrl && (
                    <a href={detail.liveUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300">
                      Live demo <FaExternalLinkAlt aria-hidden="true" className="text-xs" />
                    </a>
                  )}
                  {detail.githubUrl && (
                    <a href={detail.githubUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300">
                      <FaGithub aria-hidden="true" /> Source code <FaExternalLinkAlt aria-hidden="true" className="text-xs" />
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  ), document.body);
}
