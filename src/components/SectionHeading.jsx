export default function SectionHeading({
  eyebrow,
  title,
  highlight,
  description,
  center = true,
  className = '',
}) {
  return (
    <div className={`mb-10 sm:mb-16 ${center ? 'text-center' : 'text-left'} ${className}`}>
      {eyebrow && (
        <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 sm:px-4 py-1.5 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] sm:tracking-[0.2em] text-cyan-300 shadow-[0_0_20px_rgba(99,102,241,0.2)] mb-4 backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
          <span>{eyebrow}</span>
        </div>
      )}
      
      <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-[1.15]">
        {title}{' '}
        {highlight && (
          <span className="bg-gradient-to-r from-cyan-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent">
            {highlight}
          </span>
        )}
      </h2>

      {description && (
        <p className={`mt-4 text-base sm:text-lg text-slate-400 leading-relaxed font-normal ${center ? 'mx-auto max-w-2xl' : 'max-w-2xl'}`}>
          {description}
        </p>
      )}

      <div className={`mt-5 flex items-center gap-2 ${center ? 'justify-center' : 'justify-start'}`}>
        <span className="h-1 w-12 rounded-full bg-gradient-to-r from-cyan-400 to-indigo-500" />
        <span className="h-1 w-2 rounded-full bg-purple-500/80" />
      </div>
    </div>
  );
}
