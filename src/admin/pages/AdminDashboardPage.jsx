import {
  BriefcaseBusiness,
  GraduationCap,
  MessageSquare,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import DashboardStatCard from '../components/DashboardStatCard';
import RecentMessages from '../components/RecentMessages';
import RecentProjects from '../components/RecentProjects';

const stats = [
  {
    label: 'Total Projects',
    value: '12',
    note: '+2 this month',
    icon: BriefcaseBusiness,
    accent: 'bg-indigo-400/[0.11] text-indigo-300',
  },
  {
    label: 'Total Skills',
    value: '18',
    note: 'Across 4 categories',
    icon: Wrench,
    accent: 'bg-cyan-400/[0.1] text-cyan-300',
  },
  {
    label: 'Total Education',
    value: '2',
    note: 'Qualifications',
    icon: GraduationCap,
    accent: 'bg-violet-400/[0.11] text-violet-300',
  },
  {
    label: 'Total Experience',
    value: '4',
    note: 'Roles listed',
    icon: TrendingUp,
    accent: 'bg-emerald-400/[0.1] text-emerald-300',
  },
  {
    label: 'Total Messages',
    value: '8',
    note: '2 unread',
    icon: MessageSquare,
    accent: 'bg-amber-400/[0.1] text-amber-300',
  },
];

export default function AdminDashboardPage() {
  return (
    <>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:mb-8 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-300">
            Overview
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Welcome back, Rita
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Here&apos;s what&apos;s happening with your portfolio today.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start rounded-xl border border-white/[0.07] bg-[#0d1222] px-3.5 py-2.5 sm:self-auto">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="text-xs font-medium text-slate-400">Portfolio is live</span>
        </div>
      </div>

      <section aria-label="Portfolio summary" className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-5">
        {stats.map((stat) => (
          <DashboardStatCard key={stat.label} {...stat} />
        ))}
      </section>

      <section className="mt-8 grid grid-cols-1 gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <RecentProjects />
        <RecentMessages />
      </section>

      <p className="mt-6 text-center text-[11px] text-slate-600">
        Dashboard preview · Summary values and activity are demo data
      </p>
    </>
  );
}
