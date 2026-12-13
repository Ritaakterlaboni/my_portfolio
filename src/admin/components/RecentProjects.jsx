import { ArrowUpRight, FolderKanban } from 'lucide-react';

const projects = [
  {
    name: 'Portfolio Website',
    category: 'Web Design',
    updated: 'Today',
    status: 'Published',
    initials: 'PW',
    color: 'from-indigo-500/25 to-blue-500/10 text-indigo-200',
  },
  {
    name: 'E-commerce Dashboard',
    category: 'React Application',
    updated: 'Yesterday',
    status: 'Published',
    initials: 'ED',
    color: 'from-cyan-500/20 to-teal-500/10 text-cyan-200',
  },
  {
    name: 'Travel Booking App',
    category: 'Full-stack Project',
    updated: 'Dec 06, 2026',
    status: 'Draft',
    initials: 'TB',
    color: 'from-purple-500/20 to-fuchsia-500/10 text-purple-200',
  },
];

export default function RecentProjects() {
  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0d1222]">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Recent Projects</h2>
          <p className="mt-1 text-xs text-slate-500">Your latest portfolio work</p>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 transition hover:text-indigo-200"
        >
          View all <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="divide-y divide-white/[0.05]">
        {projects.map((project) => (
          <article
            key={project.name}
            className="flex items-center gap-3 px-5 py-4 transition hover:bg-white/[0.02] sm:gap-4 sm:px-6"
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-bold ${project.color}`}
            >
              {project.initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-200 sm:text-sm">
                {project.name}
              </p>
              <p className="mt-1 truncate text-[11px] text-slate-500">{project.category}</p>
            </div>
            <p className="hidden shrink-0 text-xs text-slate-500 md:block">{project.updated}</p>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                project.status === 'Published'
                  ? 'bg-emerald-400/[0.09] text-emerald-300'
                  : 'bg-amber-400/[0.09] text-amber-300'
              }`}
            >
              {project.status}
            </span>
          </article>
        ))}
      </div>

      <div className="border-t border-white/[0.06] px-5 py-3.5 sm:px-6">
        <p className="flex items-center gap-2 text-[11px] text-slate-500">
          <FolderKanban className="h-3.5 w-3.5" />
          Demo project activity
        </p>
      </div>
    </section>
  );
}
