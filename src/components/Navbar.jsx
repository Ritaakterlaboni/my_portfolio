import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FaFacebookF, FaBars, FaTimes, FaArrowRight } from 'react-icons/fa';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider';

const navItems = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'skills', label: 'Skills' },
  { id: 'services', label: 'Services' },
  { id: 'resume', label: 'Experience' },
  { id: 'portfolio', label: 'Projects' },
  { id: 'contact', label: 'Contact' },
];

function ThemeToggle({ className }) {
  const { theme, toggleTheme } = useTheme();
  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={theme === 'light'}
      title={label}
      className={className}
    >
      {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
    </button>
  );
}

export default function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthRoute = location.pathname === '/login' || location.pathname === '/signup';
  const isDashboardRoute = location.pathname === '/admin/dashboard';

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);

      if (location.pathname !== '/') {
        setActiveSection('');
        return;
      }

      // Detect active section on scroll
      const sections = navItems.map((item) => document.getElementById(item.id));
      const scrollPosition = window.scrollY + 200;

      for (let i = sections.length - 1; i >= 0; i--) {
        const section = sections[i];
        if (section && section.offsetTop <= scrollPosition) {
          setActiveSection(navItems[i].id);
          break;
        }
      }
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  const scrollTo = (id) => {
    setIsMobileMenuOpen(false);
    if (location.pathname !== '/') {
      navigate('/', { state: { scrollTo: id } });
      return;
    }
    const element = document.getElementById(id);
    if (element) {
      const topOffset = document.querySelector('header > div').getBoundingClientRect().height + 29;
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - topOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth',
      });
    }
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled
          ? 'bg-transparent py-3.5'
          : 'bg-transparent py-5  border-transparent !important'
      }`}
    >
      <div className="mx-auto flex w-[min(1240px,92%)] items-center justify-between">
        {/* Brand Logo */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            scrollTo('home');
          }}
          className="group flex items-center gap-3"
          aria-label="Rita Akter Laboni Portfolio"
        >
          <div className="relative flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-2xl bg-transparent p-[1.5px] shadow-glow-indigo transition-transform duration-300 group-hover:scale-105">
            <div className="flex h-full w-full items-center justify-center rounded-[14px] bg-dark-950 font-display text-lg font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-indigo-300">
              R
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-dark-950 bg-emerald-400" />
          </div>
          <div className="flex flex-col">
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white group-hover:text-cyan-300 transition-colors">
              Rita Akter
            </span>
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
              MERN Developer
            </span>
          </div>
        </a>

        {/* Desktop Navigation Links */}
        <nav className="hidden lg:block">
          <ul className="flex items-center gap-0.5 xl:gap-1 rounded-full border border-white/10 bg-dark-900/60 p-1.5 backdrop-blur-xl shadow-glass">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => scrollTo(item.id)}
                    className={`relative rounded-full px-3 xl:px-4 py-2 text-xs font-semibold tracking-wide transition-all duration-300 ${
                      isActive
                        ? 'text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 shadow-glow-indigo -z-10" />
                    )}
                    {item.label}
                  </button>
                </li>
              );
            })}
            <li>
              <Link
                to="/admin/dashboard"
                onClick={() => setIsMobileMenuOpen(false)}
                className={`relative block rounded-full px-3 xl:px-4 py-2 text-xs font-semibold tracking-wide transition-all duration-300 ${
                  isDashboardRoute
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {isDashboardRoute && (
                  <span className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 shadow-glow-indigo -z-10" />
                )}
                Dashboard
              </Link>
            </li>
            <li>
              <Link
                to="/login"
                onClick={() => setIsMobileMenuOpen(false)}
                className={`relative block rounded-full px-3 xl:px-4 py-2 text-xs font-semibold tracking-wide transition-all duration-300 ${
                  isAuthRoute
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {isAuthRoute && (
                  <span className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 shadow-glow-indigo -z-10" />
                )}
                Login
              </Link>
            </li>
          </ul>
        </nav>

        {/* Header Right Actions */}
        <div className="hidden lg:flex items-center gap-4">
          <div className="flex items-center gap-2 border-r border-white/10 pr-4">
            <ThemeToggle className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-dark-900/80 text-slate-400 transition-all hover:border-indigo-500/40 hover:bg-indigo-600/20 hover:text-white hover:scale-105" />
          </div>

          <button
            type="button"
            onClick={() => scrollTo('contact')}
            className="group relative inline-flex items-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-5 py-2.5 text-xs font-semibold text-white shadow-glow-indigo transition-all duration-300 hover:scale-105 hover:from-blue-500 hover:to-purple-500 active:scale-95"
          >
            <span>Hire Me</span>
            <FaArrowRight className="text-[10px] transition-transform duration-300 group-hover:translate-x-1" />
          </button>
        </div>

        {/* Mobile Hamburger Button */}
        <button
          type="button"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          aria-label="Toggle Navigation Menu"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-dark-900/80 text-slate-200 shadow-sm backdrop-blur-md lg:hidden transition-colors hover:text-white hover:border-white/20"
        >
          {isMobileMenuOpen ? <FaTimes className="text-base" /> : <FaBars className="text-base" />}
        </button>
      </div>

      {/* Mobile Drawer Menu */}
      <div
        className={`lg:hidden transition-all duration-300 ${
          isMobileMenuOpen ? 'max-h-[85vh] overflow-y-auto border-b border-white/10 bg-dark-950/95 backdrop-blur-2xl shadow-elevated' : 'max-h-0 overflow-hidden'
        }`}
      >
        <div className="mx-auto w-[min(1240px,92%)] py-5">
          <ul className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => scrollTo(item.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-blue-600/20 to-indigo-600/20 text-cyan-300 border border-indigo-500/30 font-semibold'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    {isActive && <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />}
                  </button>
                </li>
              );
            })}
            <li>
              <Link
                to="/admin/dashboard"
                onClick={() => setIsMobileMenuOpen(false)}
                className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition-all ${
                  isDashboardRoute
                    ? 'bg-gradient-to-r from-blue-600/20 to-indigo-600/20 text-cyan-300 border border-indigo-500/30 font-semibold'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span>Dashboard</span>
                {isDashboardRoute && <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />}
              </Link>
            </li>
            <li>
              <Link
                to="/login"
                onClick={() => setIsMobileMenuOpen(false)}
                className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition-all ${
                  isAuthRoute
                    ? 'bg-gradient-to-r from-blue-600/20 to-indigo-600/20 text-cyan-300 border border-indigo-500/30 font-semibold'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span>Login</span>
                {isAuthRoute && <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />}
              </Link>
            </li>
          </ul>

          <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ThemeToggle className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white" />
              <a
                href="https://www.facebook.com/Rita Akter"
                target="_blank"
                rel="noreferrer"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300"
              >
                <FaFacebookF />
              </a>
            </div>

            <button
              type="button"
              onClick={() => scrollTo('contact')}
              className="flex-1 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-3 text-center text-xs font-semibold text-white shadow-glow-indigo"
            >
              Get in Touch
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
