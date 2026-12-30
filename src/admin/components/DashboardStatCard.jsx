const DEFAULT_NOTE_CLASS = 'border-emerald-400/10 bg-emerald-400/[0.07] text-emerald-300';

export function DashboardStatCardSkeleton() {
  return (
    <article
      aria-hidden="true"
      className="animate-pulse rounded-2xl border border-white/[0.07] bg-[#0d1222] p-4 sm:p-5 motion-reduce:animate-none"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="h-10 w-10 rounded-xl bg-white/[0.06]" />
        <div className="h-5 w-16 rounded-full bg-white/[0.06]" />
      </div>
      <div className="mt-5 h-7 w-14 rounded-lg bg-white/[0.08]" />
      <div className="mt-2 h-4 w-28 rounded bg-white/[0.05]" />
    </article>
  );
}

export default function DashboardStatCard({
  label,
  value,
  note,
  icon: Icon,
  accent,
  noteClassName = DEFAULT_NOTE_CLASS,
}) {
  return (
    <article className="group rounded-2xl border border-white/[0.07] bg-[#0d1222] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-white/[0.12] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accent}`}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </div>
        <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${noteClassName}`}>
          {note}
        </span>
      </div>
      <p className="mt-5 text-2xl font-bold tracking-tight text-white sm:text-[28px]">{value}</p>
      <p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
    </article>
  );
}
