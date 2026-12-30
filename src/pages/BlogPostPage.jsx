import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FaArrowLeft, FaCalendarAlt, FaClock, FaEye, FaUser } from 'react-icons/fa';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MarkdownArticle from '../components/MarkdownArticle';
import {
  getPublishedBlogPostBySlug,
  getSafeBlogError,
  recordBlogPostView,
} from '../services/blogService.js';
import {
  formatBlogCategoryLabel,
  formatBlogDate,
  formatReadingTime,
  getBlogPostAvailabilityError,
  getSafeArticleViewCount,
  getSafeBlogImage,
  trackArticleViewOnce,
} from '../services/blogUiState.js';
import { restoreDefaultMetadata, setDocumentMetadata } from '../services/documentMetadata.js';
import { createLatestRequestSequence } from '../services/messageUiState.js';

function ArticleDetailSkeleton() {
  return (
    <div className="mx-auto max-w-3xl animate-pulse motion-reduce:animate-none" role="status" aria-live="polite">
      <span className="sr-only">Loading article…</span>
      <div className="flex gap-2">
        <div className="blog-skeleton-block h-6 w-24 rounded-md" />
        <div className="blog-skeleton-block h-6 w-20 rounded-md" />
      </div>
      <div className="blog-skeleton-block mt-4 h-10 w-11/12 rounded-xl" />
      <div className="blog-skeleton-block mt-3 h-5 w-4/5 rounded-lg" />
      <div className="mt-5 flex flex-wrap gap-4">
        <div className="blog-skeleton-block h-4 w-28 rounded" />
        <div className="blog-skeleton-block h-4 w-24 rounded" />
        <div className="blog-skeleton-block h-4 w-20 rounded" />
      </div>
      <div className="blog-skeleton-block mt-8 aspect-[16/9] w-full rounded-2xl" />
      <div className="mt-8 space-y-4">
        <div className="blog-skeleton-block h-4 w-full rounded" />
        <div className="blog-skeleton-block h-4 w-11/12 rounded" />
        <div className="blog-skeleton-block h-4 w-5/6 rounded" />
        <div className="blog-skeleton-block h-4 w-full rounded" />
      </div>
    </div>
  );
}

export default function BlogPostPage() {
  const { slug = '' } = useParams();
  const [retryKey, setRetryKey] = useState(0);
  const [state, setState] = useState({
    status: 'loading', // 'loading' | 'success' | 'not-found' | 'error'
    post: null,
    viewCount: null,
    error: '',
  });

  const requestSequenceRef = useRef(null);
  if (!requestSequenceRef.current) requestSequenceRef.current = createLatestRequestSequence();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  useEffect(() => {
    let active = true;
    const sequence = requestSequenceRef.current;
    const requestId = sequence.begin();
    const normalizedSlug = String(slug ?? '').trim().toLowerCase();

    if (!normalizedSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(normalizedSlug)) {
      setState({
        status: 'not-found',
        post: null,
        viewCount: null,
        error: 'This article could not be found.',
      });
      return () => {
        active = false;
        sequence.invalidate();
      };
    }

    setState({ status: 'loading', post: null, viewCount: null, error: '' });

    getPublishedBlogPostBySlug(normalizedSlug)
      .then((response) => {
        if (!active || !sequence.isCurrent(requestId)) return;
        const post = response?.data?.post;
        if (!post || post.slug !== normalizedSlug) {
          setState({
            status: 'not-found',
            post: null,
            viewCount: null,
            error: 'This article could not be found.',
          });
          return;
        }

        const initialViewCount = getSafeArticleViewCount(post.viewCount);
        setState({
          status: 'success',
          post,
          viewCount: initialViewCount,
          error: '',
        });

        void trackArticleViewOnce({
          slug: post.slug,
          sendView: (articleSlug) => recordBlogPostView(articleSlug),
        }).then((outcome) => {
          if (!active || !sequence.isCurrent(requestId) || outcome.viewCount === null) return;
          setState((current) => (
            current.post?.slug === post.slug
              ? { ...current, viewCount: outcome.viewCount }
              : current
          ));
        });
      })
      .catch((error) => {
        if (!active || !sequence.isCurrent(requestId)) return;
        const errorType = getBlogPostAvailabilityError(error);
        setState({
          status: errorType,
          post: null,
          viewCount: null,
          error: getSafeBlogError(error, 'This article could not be loaded. Try again shortly.'),
        });
      });

    return () => {
      active = false;
      sequence.invalidate();
    };
  }, [slug, retryKey]);

  useEffect(() => {
    if (state.status === 'success' && state.post) {
      setDocumentMetadata({
        title: `${state.post.title} — Rita Akter Laboni`,
        description: state.post.excerpt,
      });
    } else if (state.status === 'not-found') {
      setDocumentMetadata({
        title: 'Article Not Found — Blog | Rita Akter Laboni',
        description: 'The requested article could not be found.',
      });
    } else {
      setDocumentMetadata({
        title: 'Article — Blog | Rita Akter Laboni',
        description: 'Technical articles on frontend and MERN stack engineering by Rita Akter Laboni.',
      });
    }

    return () => restoreDefaultMetadata();
  }, [state.status, state.post]);

  const post = state.post;
  const coverImageUrl = post ? getSafeBlogImage(post.coverImage?.url) : '';
  const publishedDate = post ? formatBlogDate(post.publishedAt || post.createdAt) : '';
  const safeViewCount = getSafeArticleViewCount(state.viewCount);
  const tags = Array.isArray(post?.tags) ? post.tags : [];

  return (
    <div className="blog-page-shell relative min-h-screen overflow-x-hidden bg-[#050713] text-slate-100 selection:bg-indigo-500/30 selection:text-cyan-200">
      <div className="pointer-events-none fixed left-1/3 top-0 -z-10 h-[360px] w-[520px] rounded-full bg-indigo-600/10 blur-[140px]" />

      <Navbar />

      <main id="main-content" className="mx-auto w-[min(1240px,92%)] pt-28 pb-16 sm:pt-36 sm:pb-24">
        <div className="mx-auto mb-8 max-w-3xl">
          <Link
            to="/blog"
            className="blog-secondary-btn inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition"
          >
            <FaArrowLeft className="text-[11px]" aria-hidden="true" />
            <span>Back to all articles</span>
          </Link>
        </div>

        {state.status === 'loading' && <ArticleDetailSkeleton />}

        {state.status === 'not-found' && (
          <div className="blog-surface mx-auto max-w-2xl rounded-2xl border p-8 text-center sm:p-10">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-indigo-400">
              404 — Article Not Found
            </p>
            <h1 className="mt-3 font-display text-2xl font-bold sm:text-3xl blog-heading">
              We couldn’t find that article
            </h1>
            <p className="mt-3 text-sm leading-relaxed blog-muted">
              It may have been unpublished, renamed, or the URL might be mistyped.
            </p>
            <Link
              to="/blog"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              <FaArrowLeft className="text-xs" aria-hidden="true" />
              <span>Browse all articles</span>
            </Link>
          </div>
        )}

        {state.status === 'error' && (
          <div className="blog-error-card mx-auto max-w-2xl rounded-2xl border p-8 text-center" role="alert">
            <p className="blog-error-text text-sm">{state.error}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setRetryKey((value) => value + 1)}
                className="min-h-11 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
              >
                Retry
              </button>
              <Link
                to="/blog"
                className="blog-secondary-btn inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition"
              >
                Back to Blog
              </Link>
            </div>
          </div>
        )}

        {state.status === 'success' && post && (
          <article className="mx-auto max-w-3xl">
            <header className="blog-divider border-b pb-8">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/blog?category=${encodeURIComponent(post.category)}`}
                  className="blog-filter-pill blog-filter-pill-active inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition hover:opacity-90"
                >
                  {formatBlogCategoryLabel(post.category)}
                </Link>
                {post.featured && (
                  <span className="blog-featured-pill inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold">
                    Featured
                  </span>
                )}
              </div>

              <h1 className="mt-4 font-display text-3xl font-extrabold leading-[1.15] tracking-tight sm:text-4xl lg:text-[2.65rem] blog-heading">
                {post.title}
              </h1>

              {post.excerpt && (
                <p className="mt-4 text-base leading-relaxed sm:text-lg blog-body-text">
                  {post.excerpt}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm blog-muted">
                <span className="inline-flex items-center gap-1.5 font-medium blog-heading">
                  <FaUser className="text-xs text-indigo-400" aria-hidden="true" />
                  <span>{post.author}</span>
                </span>
                {publishedDate && (
                  <span className="inline-flex items-center gap-1.5">
                    <FaCalendarAlt className="text-xs text-indigo-400" aria-hidden="true" />
                    <time dateTime={post.publishedAt || post.createdAt}>{publishedDate}</time>
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <FaClock className="text-xs text-indigo-400" aria-hidden="true" />
                  <span>{formatReadingTime(post.readingTimeMinutes)}</span>
                </span>
                {safeViewCount !== null && (
                  <span className="inline-flex items-center gap-1.5">
                    <FaEye className="text-xs text-indigo-400" aria-hidden="true" />
                    <span>{safeViewCount.toLocaleString('en-US')} {safeViewCount === 1 ? 'view' : 'views'}</span>
                  </span>
                )}
              </div>
            </header>

            {coverImageUrl && (
              <div className="blog-card my-8 overflow-hidden rounded-2xl border">
                <img
                  src={coverImageUrl}
                  alt={post.coverImage?.altText || post.title}
                  className="max-h-[460px] w-full object-cover object-center"
                />
              </div>
            )}

            <div className="mt-8">
              <MarkdownArticle content={post.content} />
            </div>

            <footer className="blog-divider mt-12 border-t pt-8">
              {tags.length > 0 && (
                <div className="mb-6 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium blog-muted">Topics:</span>
                  {tags.map((tag) => (
                    <Link
                      key={tag}
                      to={`/blog?tags=${encodeURIComponent(tag)}`}
                      className="blog-tag-filter inline-flex items-center rounded-md border px-2.5 py-1 font-mono text-xs font-medium transition hover:border-indigo-400/50"
                    >
                      #{tag}
                    </Link>
                  ))}
                </div>
              )}

              <Link
                to="/blog"
                className="blog-secondary-btn inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition"
              >
                <FaArrowLeft className="text-xs" aria-hidden="true" />
                <span>Back to all articles</span>
              </Link>
            </footer>
          </article>
        )}
      </main>

      <Footer />
    </div>
  );
}
