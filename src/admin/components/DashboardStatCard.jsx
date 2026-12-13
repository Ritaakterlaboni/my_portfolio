export default function DashboardStatCard({ label, value, note, icon: Icon, accent }) {
  return (
    <article className="group rounded-2xl border border-white/[0.07] bg-[#0d1222] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-white/[0.12] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}>
          <Icon className="h-[18px] w-[18px]" />
        </div>
        <span className="rounded-full border border-emerald-400/10 bg-emerald-400/[0.07] px-2 py-1 text-[10px] font-semibold text-emerald-300">
          {note}
        </span>
      </div>
      <p className="mt-5 text-2xl font-bold tracking-tight text-white sm:text-[28px]">{value}</p>
      <p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
    </article>
  );
}
