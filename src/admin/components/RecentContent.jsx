import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  Clock,
  FolderKanban,
  Layers,
  MessageSquare,
} from 'lucide-react';
import { AdminEmptyState, AdminNotice } from './AdminUI';

const TYPE_ICONS = {
  project: { icon: FolderKanban, iconClassName: 'bg-indigo-400/[0.1] text-indigo-300' },
  blogPost: { icon: BookOpen, iconClassName: 'bg-cyan-400/[0.1] text-cyan-300' },
  message: { icon: MessageSquare, iconClassName: 'bg-amber-400/[0.1] text-amber-300' },
};

function RecentContentSkeleton() {
  return (
    <div className="divide-y divide-white/[0.05]" role="status" aria-live="polite">
      <span className="sr-only">Loading recent content...</span>
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex animate-pulse items-center justify-between gap-4 px-5 py-4 sm:px-6 motion-reduce:animate-none"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <div className="h-10 w-10 shrink-0 rounded-xl bg-white/[0.06]" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex gap-2">
                <div className="h-4 w-14 rounded-md bg-white/[0.07]" />
                <div className="h-4 w-16 rounded-full bg-white/[0.06]" />
              </div>
              <div className="h-4 w-3/5 rounded bg-white/[0.07]" />
            </div>
          </div>
          <div className="hidden h-4 w-24 shrink-0 rounded bg-white/[0.05] sm:block" />
        </div>
      ))}
    </div>
  );
}

function RecentContentRowContent({ item }) {
  const iconConfig = TYPE_ICONS[item.type] ?? {
    icon: Layers,
    iconClassName: 'bg-white/[0.06] text-slate-300',
  };
  const Icon = iconConfig.icon;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-1 items-start gap-3.5">
        <div className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconConfig.iconClassName}`}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${item.typeBadgeClassName}`}>
              {item.typeLabel}
            </span>
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${item.statusBadgeClassName}`}>
              {item.statusLabel}
            </span>
            {item.category && (
              <span className="truncate rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-0.5 text-[10px] text-slate-400">
                {item.category}
              </span>
            )}
          </div>

          <p className="mt-1.5 truncate text-sm font-semibold text-slate-100">
            {item.title}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 pl-[54px] text-xs text-slate-500 sm:shrink-0 sm:justify-end sm:pl-0">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          <time dateTime={item.timestamp || undefined}>{item.formattedTimestamp}</time>
        </span>

        {item.destination && (
          <span className="inline-flex items-center gap-1 font-semibold text-indigo-300 transition group-hover:text-indigo-200">
            <span className="sr-only">{item.destinationLabel}</span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
    </div>
  );
}

export default function RecentContent({
  items = [],
  isLoading = false,
  error = '',
  onRetry,
}) {
  return (
    <section
      aria-labelledby="recent-content-heading"
      className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0d1222]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4 sm:px-6">
        <div>
          <h2 id="recent-content-heading" className="text-sm font-semibold text-slate-100">
            Recent Content
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Latest projects, blog posts, and messages across your portfolio
          </p>
        </div>
      </div>

      {isLoading ? (
        <RecentContentSkeleton />
      ) : error ? (
        <div className="p-4 sm:p-5">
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
      ) : items.length === 0 ? (
        <div className="p-4 sm:p-5">
          <AdminEmptyState
            title="No recent content yet"
            description="New projects, blog posts, and contact messages will appear here."
            icon={Layers}
          />
        </div>
      ) : (
        <div className="divide-y divide-white/[0.05]">
          {items.map((item) => (
            item.destination ? (
              <Link
                key={`${item.type}-${item.id}`}
                to={item.destination}
                className="group block px-5 py-4 transition hover:bg-white/[0.025] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-400 sm:px-6"
              >
                <RecentContentRowContent item={item} />
              </Link>
            ) : (
              <div
                key={`${item.type}-${item.id}`}
                className="px-5 py-4 sm:px-6"
              >
                <RecentContentRowContent item={item} />
              </div>
            )
          ))}
        </div>
      )}
    </section>
  );
}
