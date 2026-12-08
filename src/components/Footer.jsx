import { FaGithub, FaLinkedinIn, FaFacebookF, FaEnvelope, FaArrowUp, FaHeart } from 'react-icons/fa';

export default function Footer() {
  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  return (
    <footer className="relative border-t border-white/10 bg-dark-950 pt-16 pb-12 overflow-hidden">
      {/* Subtle Bottom Ambient Glow */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[600px] h-[250px] bg-indigo-600/10 blur-[130px] pointer-events-none rounded-full" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        <div className="flex flex-col md:flex-row items-center justify-between gap-8 pb-12 border-b border-white/10">
          
          {/* Brand Info */}
          <div className="flex flex-col items-center md:items-start text-center md:text-left">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-display font-bold shadow-glow-indigo">
                R
              </div>
              <span className="font-display text-xl font-bold text-white tracking-tight">
                Rita Akter Laboni
              </span>
            </div>
            <p className="mt-2 text-xs sm:text-sm text-slate-400 max-w-sm">
              Creative MERN Stack & Frontend Developer crafting scalable web apps and delightful user interfaces.
            </p>
          </div>

          {/* Quick Nav Anchor Links */}
          <nav aria-label="Footer Navigation">
            <ul className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium text-slate-400">
              {['Home', 'About', 'Skills', 'Services', 'Resume', 'Portfolio', 'Contact'].map((item) => (
                <li key={item}>
                  <a
                    href={`#${item.toLowerCase()}`}
                    className="transition-colors hover:text-cyan-300"
                  >
                    {item === 'Resume' ? 'Experience' : item === 'Portfolio' ? 'Projects' : item}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Social Icons & Back to Top */}
          <div className="flex items-center gap-3">
            <a
              href="https://github.com/Ritaakterlaboni/"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-400 transition-all hover:bg-indigo-600 hover:text-white hover:border-indigo-500"
            >
              <FaGithub className="text-sm" />
            </a>
            <a
              href="https://www.linkedin.com/in/rita-akter-laboni-56a66237a/"
              target="_blank"
              rel="noreferrer"
              aria-label="LinkedIn"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-400 transition-all hover:bg-indigo-600 hover:text-white hover:border-indigo-500"
            >
              <FaLinkedinIn className="text-sm" />
            </a>
            <a
              href="https://www.facebook.com/Rita Akter"
              target="_blank"
              rel="noreferrer"
              aria-label="Facebook"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-400 transition-all hover:bg-indigo-600 hover:text-white hover:border-indigo-500"
            >
              <FaFacebookF className="text-sm" />
            </a>
            <a
              href="mailto:ritaakterlaboni4@gmail.com"
              aria-label="Email"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-400 transition-all hover:bg-indigo-600 hover:text-white hover:border-indigo-500"
            >
              <FaEnvelope className="text-sm" />
            </a>

            {/* Scroll to Top Button */}
            <button
              type="button"
              onClick={scrollToTop}
              title="Scroll to Top"
              className="ml-2 flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/40 bg-indigo-600/30 text-cyan-300 transition-all hover:bg-indigo-600 hover:text-white hover:scale-110 shadow-glow-indigo"
            >
              <FaArrowUp className="text-xs" />
            </button>
          </div>

        </div>

        {/* Bottom Copyright & Credit */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left text-xs text-slate-400">
          <p>
            &copy; {new Date().getFullYear()} Rita Akter Laboni. All rights reserved.
          </p>
          <p className="flex items-center gap-1.5">
            Designed & Engineered with <FaHeart className="text-rose-500 text-[10px]" /> in React & Tailwind CSS.
          </p>
        </div>

      </div>
    </footer>
  );
}
