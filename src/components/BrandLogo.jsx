export function BrandMark({ className = '' }) {
  return (
    <img
      src="/images/mylogo-removebg-preview.png"
      alt="Rita Akter Laboni logo"
      draggable="false"
      className={`brand-logo-mark h-full w-full select-none object-contain ${className}`}
    />
  );
}

export default function BrandLogo({
  href = '#home',
  onClick,
  ariaLabel = 'Rita Akter Laboni Portfolio',
  className = '',
  showStatusDot = true,
}) {
  return (
    <a
      href={href}
      onClick={onClick}
      aria-label={ariaLabel}
      className={`brand-logo-link group inline-flex items-center gap-3 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500 ${className}`}
    >
      <span className="brand-logo-tile relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-[border-color,box-shadow,background-color] duration-200 sm:h-11 sm:w-11">
        <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-[15px]">
          <BrandMark />
        </span>
        {showStatusDot && (
          <span
            aria-hidden="true"
            className="brand-logo-dot absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400"
          />
        )}
      </span>
      <span className="flex flex-col text-left">
        <span className="brand-logo-title font-display text-base font-bold leading-tight tracking-tight transition-colors duration-200 sm:text-lg">
          Rita Akter
        </span>
        <span className="brand-logo-subtitle mt-0.5 font-mono text-[10px] font-medium uppercase leading-none tracking-[0.18em]">
          MERN Developer
        </span>
      </span>
    </a>
  );
}
