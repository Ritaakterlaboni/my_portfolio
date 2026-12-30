import { useCallback, useEffect, useRef, useState } from 'react';
import { FaGithub } from 'react-icons/fa';
import {
  ArrowUpRight,
  ExternalLink,
  FolderGit2,
  GitFork,
  RefreshCw,
  Star,
} from 'lucide-react';
import SectionHeading from './SectionHeading';
import { useGitHubProfile } from '../hooks/useGitHubProfile.js';
import {
  DEFAULT_GITHUB_REPOS_LIMIT,
  getGitHubRepositories,
  getSafeGitHubError,
} from '../services/githubService.js';
import {
  DEFAULT_GITHUB_PROFILE_URL,
  mergeGitHubRepositoriesPage,
  normalizeCountOrNull,
  normalizeGitHubProfile,
  normalizeGitHubRepository,
} from '../services/githubUiState.js';
import { createLatestRequestSequence } from '../services/messageUiState.js';

function GitHubProfileSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-8 rounded-3xl border border-white/10 bg-dark-900/75 p-5 sm:p-7 backdrop-blur-xl shadow-glass"
    >
      <span className="sr-only">Loading GitHub profile…</span>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4 min-w-0 flex-1">
          <div className="h-16 w-16 shrink-0 animate-pulse rounded-2xl bg-white/[0.07] motion-reduce:animate-none" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="h-5 w-44 max-w-full animate-pulse rounded-lg bg-white/[0.08] motion-reduce:animate-none" />
            <div className="h-3.5 w-32 animate-pulse rounded bg-white/[0.06] motion-reduce:animate-none" />
            <div className="h-4 w-3/4 max-w-md animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
          </div>
        </div>
        <div className="h-11 w-44 shrink-0 animate-pulse rounded-xl bg-white/[0.07] motion-reduce:animate-none" />
      </div>
    </div>
  );
}

function RepositoriesSkeletonGrid() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading public GitHub repositories…</span>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="flex h-full flex-col justify-between rounded-2xl border border-white/10 bg-dark-900/75 p-5 shadow-glass"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="h-5 w-40 animate-pulse rounded-md bg-white/[0.08] motion-reduce:animate-none" />
                <div className="h-5 w-16 animate-pulse rounded-full bg-white/[0.06] motion-reduce:animate-none" />
              </div>
              <div className="mt-3.5 space-y-2">
                <div className="h-3.5 w-full animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
                <div className="h-3.5 w-5/6 animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
              </div>
            </div>
            <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
              <div className="h-4 w-24 animate-pulse rounded bg-white/[0.06] motion-reduce:animate-none" />
              <div className="h-8 w-24 animate-pulse rounded-lg bg-white/[0.07] motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GitHubProfileSummary({ profileState, onRetryProfile }) {
  const status = profileState?.status ?? 'idle';
  if (status === 'loading' || status === 'idle') {
    return <GitHubProfileSkeleton />;
  }

  const profile = status === 'success'
    ? normalizeGitHubProfile(profileState?.profile)
    : null;

  if (!profile) {
    return (
      <div className="mb-8 flex flex-col gap-4 rounded-3xl border border-white/10 bg-dark-900/75 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6 backdrop-blur-xl shadow-glass">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-xl text-indigo-300">
            <FaGithub aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-white">GitHub Profile</p>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              {profileState?.error || 'Profile details are temporarily unavailable.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
          {onRetryProfile && (
            <button
              type="button"
              onClick={onRetryProfile}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-indigo-400/40 hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
          <a
            href={DEFAULT_GITHUB_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-4 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-600 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
          >
            <span>View GitHub Profile</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  const publicReposCount = normalizeCountOrNull(profile.publicRepos);
  const profileLink = profile.profileUrl || DEFAULT_GITHUB_PROFILE_URL;

  return (
    <div className="mb-8 rounded-3xl border border-white/10 bg-dark-900/75 p-5 sm:p-7 backdrop-blur-xl shadow-glass">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4 min-w-0">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={`${profile.displayName} GitHub avatar`}
              loading="lazy"
              decoding="async"
              className="h-16 w-16 shrink-0 rounded-2xl border border-white/15 object-cover bg-dark-950"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] text-2xl text-indigo-300">
              <FaGithub aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <h3 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                {profile.displayName}
              </h3>
              {profile.username && (
                <span className="font-mono text-xs text-slate-400">@{profile.username}</span>
              )}
              {publicReposCount !== null && (
                <span className="inline-flex items-center rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                  {publicReposCount} Public {publicReposCount === 1 ? 'Repository' : 'Repositories'}
                </span>
              )}
            </div>

            {profile.bio && (
              <p className="mt-2 max-w-2xl text-xs sm:text-sm leading-relaxed text-slate-300">
                {profile.bio}
              </p>
            )}
          </div>
        </div>

        <a
          href={profileLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-5 py-2.5 text-xs sm:text-sm font-semibold text-indigo-200 transition hover:bg-indigo-600 hover:border-indigo-500 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
        >
          <FaGithub className="text-sm shrink-0" aria-hidden="true" />
          <span>View GitHub Profile</span>
          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

function RepositoryCard({ repo }) {
  return (
    <article className="github-repo-card group flex h-full flex-col justify-between rounded-2xl border border-white/10 bg-dark-900/75 p-5 shadow-glass">
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-indigo-300">
              <FolderGit2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <h4 className="min-w-0 truncate font-display text-base font-bold text-white">
              <a
                href={repo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="transition-colors hover:text-indigo-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
              >
                {repo.name}
              </a>
            </h4>
          </div>

          {repo.language && (
            <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-cyan-300">
              {repo.language}
            </span>
          )}
        </div>

        {repo.description && (
          <p className="mt-3 line-clamp-3 text-xs sm:text-sm leading-relaxed text-slate-300">
            {repo.description}
          </p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
        <div className="flex items-center gap-4 text-xs text-slate-400">
          {repo.stars !== null && (
            <span className="inline-flex items-center gap-1.5" title="Stars">
              <Star className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>{repo.stars}</span>
              <span className="sr-only">stars</span>
            </span>
          )}
          {repo.forks !== null && (
            <span className="inline-flex items-center gap-1.5" title="Forks">
              <GitFork className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
              <span>{repo.forks}</span>
              <span className="sr-only">forks</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <a
            href={repo.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${repo.name} repository on GitHub`}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:border-indigo-400/40 hover:bg-indigo-600/20 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
          >
            <FaGithub className="text-xs shrink-0" aria-hidden="true" />
            <span>Repository</span>
          </a>

          {repo.homepage && (
            <a
              href={repo.homepage}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${repo.name} homepage`}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20 hover:border-cyan-400/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            >
              <span>Live</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export function GitHubSectionView({
  profileState = { status: 'loading', profile: null, error: '' },
  repoState = {
    status: 'loading',
    repositories: [],
    pagination: null,
    error: '',
    isLoadingMore: false,
    loadMoreError: '',
  },
  onRetryProfile,
  onRetryRepos,
  onLoadMore,
}) {
  const repositories = Array.isArray(repoState?.repositories)
    ? repoState.repositories.map(normalizeGitHubRepository).filter(Boolean)
    : [];
  const hasNextPage = Boolean(repoState?.pagination?.hasNextPage);
  const isLoading = repoState?.status === 'loading' || repoState?.status === 'idle';
  const isError = repoState?.status === 'error';

  return (
    <section
      id="github"
      aria-label="GitHub profile and public repositories"
      className="relative py-16 sm:py-24 overflow-hidden"
    >
      <div className="pointer-events-none absolute top-1/4 left-10 h-[360px] w-[360px] rounded-full bg-indigo-600/10 blur-[140px]" />
      <div className="pointer-events-none absolute bottom-10 right-10 h-[340px] w-[340px] rounded-full bg-cyan-500/10 blur-[140px]" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        <SectionHeading
          eyebrow="Open Source"
          title="GitHub Profile &"
          highlight="Public Repositories"
          description="Browse public repositories directly from GitHub, ordered by most recent repository update."
          center={true}
        />

        <GitHubProfileSummary
          profileState={profileState}
          onRetryProfile={onRetryProfile}
        />

        {isLoading && repositories.length === 0 && <RepositoriesSkeletonGrid />}

        {isError && repositories.length === 0 && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center"
          >
            <p className="text-sm font-medium text-rose-300">
              {repoState.error || 'Public repositories are temporarily unavailable. Try again shortly.'}
            </p>
            {onRetryRepos && (
              <button
                type="button"
                onClick={onRetryRepos}
                className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {repoState?.status === 'success' && repositories.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-dark-900/65 p-10 text-center shadow-glass">
            <p className="text-sm text-slate-300">No public repositories are available right now.</p>
          </div>
        )}

        {repositories.length > 0 && (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {repositories.map((repo) => (
                <RepositoryCard key={repo.id} repo={repo} />
              ))}
            </div>

            {repoState?.loadMoreError && (
              <div
                role="alert"
                className="mt-6 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-center"
              >
                <span className="text-xs sm:text-sm text-rose-300">{repoState.loadMoreError}</span>
                {onLoadMore && (
                  <button
                    type="button"
                    onClick={onLoadMore}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            <div className="mt-8 flex flex-col items-center gap-3">
              {hasNextPage && onLoadMore && (
                <button
                  type="button"
                  onClick={onLoadMore}
                  disabled={Boolean(repoState?.isLoadingMore)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-6 py-2.5 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-600 hover:border-indigo-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
                >
                  {repoState?.isLoadingMore ? 'Loading more repositories…' : 'Load more repositories'}
                </button>
              )}
              <p className="text-xs text-slate-400">
                Showing {repositories.length} public {repositories.length === 1 ? 'repository' : 'repositories'}
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default function GitHubSection() {
  const profileState = useGitHubProfile();
  const [repoState, setRepoState] = useState({
    status: 'loading',
    repositories: [],
    pagination: null,
    error: '',
    isLoadingMore: false,
    loadMoreError: '',
  });
  const sequenceRef = useRef(null);
  if (!sequenceRef.current) sequenceRef.current = createLatestRequestSequence();
  const repoStateRef = useRef(repoState);
  repoStateRef.current = repoState;
  const loadMorePendingRef = useRef(false);

  const loadInitialRepositories = useCallback(async () => {
    const sequence = sequenceRef.current;
    const requestId = sequence.begin();
    loadMorePendingRef.current = false;
    setRepoState({
      status: 'loading',
      repositories: [],
      pagination: null,
      error: '',
      isLoadingMore: false,
      loadMoreError: '',
    });

    try {
      const response = await getGitHubRepositories({
        page: 1,
        limit: DEFAULT_GITHUB_REPOS_LIMIT,
        sort: 'updated',
        direction: 'desc',
      });
      if (!sequence.isCurrent(requestId)) return;
      const merged = mergeGitHubRepositoriesPage([], response);
      setRepoState({
        status: 'success',
        repositories: merged.repositories,
        pagination: merged.pagination,
        error: '',
        isLoadingMore: false,
        loadMoreError: '',
      });
    } catch (error) {
      if (!sequence.isCurrent(requestId)) return;
      setRepoState({
        status: 'error',
        repositories: [],
        pagination: null,
        error: getSafeGitHubError(error),
        isLoadingMore: false,
        loadMoreError: '',
      });
    }
  }, []);

  const loadMoreRepositories = useCallback(async () => {
    const current = repoStateRef.current;
    if (loadMorePendingRef.current || !current.pagination?.hasNextPage) return;

    const sequence = sequenceRef.current;
    const requestId = sequence.begin();
    const nextPage = (current.pagination?.page ?? 1) + 1;
    loadMorePendingRef.current = true;

    setRepoState((previous) => ({
      ...previous,
      isLoadingMore: true,
      loadMoreError: '',
    }));

    try {
      const response = await getGitHubRepositories({
        page: nextPage,
        limit: current.pagination?.limit ?? DEFAULT_GITHUB_REPOS_LIMIT,
        sort: current.pagination?.sort ?? 'updated',
        direction: current.pagination?.direction ?? 'desc',
      });
      if (!sequence.isCurrent(requestId)) return;
      setRepoState((previous) => {
        const merged = mergeGitHubRepositoriesPage(previous.repositories, response);
        return {
          status: 'success',
          repositories: merged.repositories,
          pagination: merged.pagination,
          error: '',
          isLoadingMore: false,
          loadMoreError: '',
        };
      });
    } catch (error) {
      if (!sequence.isCurrent(requestId)) return;
      setRepoState((previous) => ({
        ...previous,
        isLoadingMore: false,
        loadMoreError: getSafeGitHubError(error),
      }));
    } finally {
      loadMorePendingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const sequence = sequenceRef.current;
    void loadInitialRepositories();
    return () => {
      loadMorePendingRef.current = false;
      sequence.invalidate();
    };
  }, [loadInitialRepositories]);

  return (
    <GitHubSectionView
      profileState={profileState}
      repoState={repoState}
      onRetryProfile={() => void profileState.retry()}
      onRetryRepos={() => void loadInitialRepositories()}
      onLoadMore={() => void loadMoreRepositories()}
    />
  );
}
