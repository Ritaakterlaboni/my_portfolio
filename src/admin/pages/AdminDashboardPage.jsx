import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  FileEdit,
  FolderKanban,
  Eye,
  Mail,
  MailOpen,
  MessageSquare,
} from 'lucide-react';
import DashboardStatCard, { DashboardStatCardSkeleton } from '../components/DashboardStatCard';
import RecentContent from '../components/RecentContent';
import { AdminNotice } from '../components/AdminUI';
import { getAdminAnalytics, getSafeAnalyticsError } from '../../services/analyticsService.js';
import {
  buildAnalyticsMetricGroups,
  normalizeAnalyticsOverview,
} from '../../services/analyticsUiState.js';
import { createLatestRequestSequence } from '../../services/messageUiState.js';

const METRIC_VISUALS = {
  'page-views': {
    icon: Eye,
    accent: 'bg-violet-400/[0.1] text-violet-300',
    noteClassName: 'border-violet-400/15 bg-violet-400/[0.08] text-violet-300',
  },
  'projects-total': {
    icon: FolderKanban,
    accent: 'bg-indigo-400/[0.1] text-indigo-300',
    noteClassName: 'border-indigo-400/15 bg-indigo-400/[0.08] text-indigo-300',
  },
  'projects-published': {
    icon: CheckCircle2,
    accent: 'bg-emerald-400/[0.1] text-emerald-300',
    noteClassName: 'border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-300',
  },
  'projects-draft': {
    icon: FileEdit,
    accent: 'bg-amber-400/[0.1] text-amber-300',
    noteClassName: 'border-amber-400/15 bg-amber-400/[0.08] text-amber-300',
  },
  'blog-total': {
    icon: BookOpen,
    accent: 'bg-cyan-400/[0.1] text-cyan-300',
    noteClassName: 'border-cyan-400/15 bg-cyan-400/[0.08] text-cyan-300',
  },
  'blog-published': {
    icon: CheckCircle2,
    accent: 'bg-emerald-400/[0.1] text-emerald-300',
    noteClassName: 'border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-300',
  },
  'blog-draft': {
    icon: FileEdit,
    accent: 'bg-amber-400/[0.1] text-amber-300',
    noteClassName: 'border-amber-400/15 bg-amber-400/[0.08] text-amber-300',
  },
  'messages-total': {
    icon: MessageSquare,
    accent: 'bg-indigo-400/[0.1] text-indigo-300',
    noteClassName: 'border-indigo-400/15 bg-indigo-400/[0.08] text-indigo-300',
  },
  'messages-read': {
    icon: MailOpen,
    accent: 'bg-emerald-400/[0.1] text-emerald-300',
    noteClassName: 'border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-300',
  },
  'messages-unread': {
    icon: Mail,
    accent: 'bg-rose-400/[0.1] text-rose-300',
    noteClassName: 'border-rose-400/15 bg-rose-400/[0.08] text-rose-300',
  },
};

function MostViewedProjects({ items = [], isLoading, isError, error, onRetry }) {
  return (
    <section className="rounded-2xl border border-white/[0.07] bg-dark-900/35 p-4 sm:p-5" aria-labelledby="most-viewed-projects-heading">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-300">Project views</p>
          <h2 id="most-viewed-projects-heading" className="mt-1 text-sm font-semibold text-white">Most Viewed Projects</h2>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-2" role="status" aria-label="Loading most viewed projects">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={`most-viewed-skeleton-${index}`} className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      )}

      {!isLoading && isError && (
        <AdminNotice type="error">
          {error || 'Most viewed projects could not be loaded.'}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="ml-2 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
            >
              Retry
            </button>
          )}
        </AdminNotice>
      )}

      {!isLoading && !isError && items.length === 0 && (
        <p className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-sm text-slate-400">
          Project view data will appear after published projects are viewed.
        </p>
      )}

      {!isLoading && !isError && items.length > 0 && (
        <ol className="space-y-2">
          {items.map((project, index) => (
            <li key={project.id} className="flex min-w-0 items-center justify-between gap-4 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5 sm:px-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-400/[0.1] text-xs font-semibold text-violet-200" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-100">{project.title}</p>
                  <p className="truncate text-xs text-slate-500">{project.slug}</p>
                </div>
              </div>
              <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-violet-200" aria-label={`${project.viewCount} views`}>
                {project.viewCount.toLocaleString()} <span className="text-xs font-normal text-slate-500">views</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function AdminDashboardView({
  status = 'loading',
  analytics = null,
  error = '',
  onRetry,
}) {
  const isLoading = status === 'loading';
  const isError = status === 'error';

  const groups = useMemo(
    () => buildAnalyticsMetricGroups(analytics, { unavailable: isError }),
    [analytics, isError]
  );

  return (
    <>
      <div className="mb-7 flex flex-col gap-4 sm:mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-300">Overview</p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Admin dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Projects, blog articles, and contact inbox metrics at a glance.
          </p>
        </div>
      </div>

      {isError && error && (
        <div className="mb-6">
          <AdminNotice type="error">
            {error}
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="ml-2 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
              >
                Retry
              </button>
            )}
          </AdminNotice>
        </div>
      )}

      <div className="space-y-7">
        {groups.map((group) => (
          <section key={group.id} aria-label={group.sectionLabel}>
            <div className="mb-3 flex items-center justify-between gap-3 px-0.5">
              <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">
                {group.title}
              </h2>
              <Link
                to={group.destination}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 transition hover:text-indigo-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
              >
                <span>{group.destinationLabel}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 sm:gap-4">
              {isLoading
                ? Array.from({ length: group.metrics.length }, (_, idx) => (
                    <DashboardStatCardSkeleton key={`${group.id}-skeleton-${idx}`} />
                  ))
                : group.metrics.map((metric) => {
                    const visuals = METRIC_VISUALS[metric.id];
                    return (
                      <DashboardStatCard
                        key={metric.id}
                        label={metric.label}
                        value={metric.value}
                        note={metric.note}
                        icon={visuals.icon}
                        accent={visuals.accent}
                        noteClassName={visuals.noteClassName}
                      />
                    );
                  })}
            </div>
          </section>
        ))}
      </div>

      <section className="mt-8">
        <MostViewedProjects
          items={analytics?.mostViewedProjects ?? []}
          isLoading={isLoading}
          isError={isError}
          error={error}
          onRetry={onRetry}
        />
      </section>

      <section className="mt-8 grid grid-cols-1 gap-5">
        <RecentContent
          items={analytics?.recentContent ?? []}
          isLoading={isLoading}
          error={isError ? error : ''}
          onRetry={onRetry}
        />
      </section>
    </>
  );
}

export default function AdminDashboardPage() {
  const [state, setState] = useState({
    status: 'loading',
    analytics: null,
    error: '',
  });
  const requestSequenceRef = useRef(null);
  if (!requestSequenceRef.current) requestSequenceRef.current = createLatestRequestSequence();

  const loadAnalytics = useCallback(async () => {
    const sequence = requestSequenceRef.current;
    const requestId = sequence.begin();
    setState((previous) => ({ ...previous, status: 'loading', error: '' }));

    try {
      const response = await getAdminAnalytics();
      if (!sequence.isCurrent(requestId)) return;
      setState({
        status: 'success',
        analytics: normalizeAnalyticsOverview(response?.data),
        error: '',
      });
    } catch (error) {
      if (!sequence.isCurrent(requestId)) return;
      setState({
        status: 'error',
        analytics: null,
        error: getSafeAnalyticsError(error),
      });
    }
  }, []);

  useEffect(() => {
    const sequence = requestSequenceRef.current;
    void loadAnalytics();
    return () => sequence.invalidate();
  }, [loadAnalytics]);

  return (
    <AdminDashboardView
      status={state.status}
      analytics={state.analytics}
      error={state.error}
      onRetry={() => void loadAnalytics()}
    />
  );
}
