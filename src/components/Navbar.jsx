import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FaFacebookF, FaBars, FaTimes, FaArrowRight } from 'react-icons/fa';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider';
import BrandLogo from './BrandLogo';
import {
  focusDialogStart,
  keepFocusInsideDialog,
  restoreDialogTriggerFocus,
  trapDialogKeyboard,
} from '../services/dialogFocus.js';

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
      className={className}>
      {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
    </button>
  );
}

export default function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const mobileMenuTriggerRef = useRef(null);
  const mobileDrawerRef = useRef(null);
  const hasOpenedMobileMenuRef = useRef(false);
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthRoute = location.pathname === '/login';
  const isBlogRoute = location.pathname === '/blog' || location.pathname.startsWith('/blog/');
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

  useEffect(() => {
    if (!isMobileMenuOpen) {
      if (hasOpenedMobileMenuRef.current) {
        hasOpenedMobileMenuRef.current = false;
        restoreDialogTriggerFocus(mobileMenuTriggerRef.current);
      }
      return undefined;
    }

    hasOpenedMobileMenuRef.current = true;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    const drawer = mobileDrawerRef.current;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const handleKeyDown = (event) => {
      trapDialogKeyboard(event, drawer, document.activeElement, () => setIsMobileMenuOpen(false));
    };

    const handleFocusIn = (event) => {
      keepFocusInsideDialog(drawer, event.target);
    };

    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsMobileMenuOpen(false);
      }
    };

    focusDialogStart(drawer);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('focusin', handleFocusIn, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('focusin', handleFocusIn, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isMobileMenuOpen]);

  const scrollTo = (id) => {
    const wasOpen = isMobileMenuOpen;
    setIsMobileMenuOpen(false);
    if (location.pathname !== '/') {
      navigate('/', { state: { scrollTo: id } });
      return;
    }
    const performScroll = () => {
      const element = document.getElementById(id);
      if (element) {
        const headerBar = document.querySelector('header > div');
        const topOffset = headerBar ? headerBar.getBoundingClientRect().height + 29 : 96;
        const elementPosition = element.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - topOffset;
        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth',
        });
      }
    };
    if (wasOpen) {
      requestAnimationFrame(() => requestAnimationFrame(performScroll));
    } else {
      performScroll();
    }
  };

  return (
    <header
      className={`navbar-header fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled
          ? 'navbar-scrolled py-3.5'
          : 'py-5'
      }`}
    >
      <div className="mx-auto flex w-[min(1240px,92%)] items-center justify-between">
        {/* Brand Logo */}
        <BrandLogo
          className="shrink-0"
          onClick={(e) => {
            e.preventDefault();
            scrollTo('home');
          }}
        />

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
                    className={`relative whitespace-nowrap rounded-full px-2 xl:px-3.5 py-2 text-xs font-semibold tracking-wide transition-all duration-300 ${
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
                to="/blog"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-current={isBlogRoute ? 'page' : undefined}
                className={`relative block whitespace-nowrap rounded-full px-2 xl:px-3.5 py-2 text-xs font-semibold tracking-wide transition-all duration-300 ${
                  isBlogRoute
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {isBlogRoute && (
                  <span className="absolute inset-0 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 shadow-glow-indigo -z-10" />
                )}
                Blog
              </Link>
            </li>
            <li>
              <Link
                to="/admin/dashboard"
                onClick={() => setIsMobileMenuOpen(false)}
                className={`relative block whitespace-nowrap rounded-full px-2 xl:px-3.5 py-2 text-xs font-semibold tracking-wide transition-all duration-300 ${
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
                className={`relative block whitespace-nowrap rounded-full px-2 xl:px-3.5 py-2 text-xs font-semibold tracking-wide transition-all duration-300 ${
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
        <div className="hidden lg:flex shrink-0 items-center gap-3 xl:gap-4">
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


       {/* Mobile Theme Toggle + Hamburger */}
        <div className="flex lg:hidden shrink-0 items-center gap-2">
        <ThemeToggle className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-dark-900/80 text-slate-200 shadow-sm backdrop-blur-md transition-colors hover:text-white hover:border-white/20" />

        <button
        ref={mobileMenuTriggerRef}
        type="button"
        onClick={() => setIsMobileMenuOpen((open) => !open)}
        aria-label={isMobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
        aria-expanded={isMobileMenuOpen}
        aria-controls="mobile-navigation-drawer"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-dark-900/80 text-slate-200 shadow-sm backdrop-blur-md transition-colors hover:text-white hover:border-white/20"
        >
        {isMobileMenuOpen ? <FaTimes className="text-base" /> : <FaBars className="text-base" />}
        </button>
          {/* Mobile Hamburger Button */}
        </div>
      </div>

      {/* Full-Viewport Mobile Navigation Drawer (portaled outside header stacking context) */}
      {isMobileMenuOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={mobileDrawerRef}
          id="mobile-navigation-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="mobile-drawer fixed inset-0 z-[100] flex flex-col lg:hidden"
        >
          {/* Drawer Header */}
          <div className="mobile-drawer-header shrink-0">
            <div className="mx-auto flex w-[min(1240px,92%)] items-center justify-between py-4">
              <BrandLogo
                onClick={(e) => {
                  e.preventDefault();
                  scrollTo('home');
                }}
              />
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close Navigation Menu"
                className="mobile-drawer-close flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
              >
                <FaTimes className="text-base" />
              </button>
            </div>
          </div>

          {/* Scrollable Navigation Links */}
          <nav
            aria-label="Mobile Navigation"
            className="mobile-drawer-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain"
          >
            <div className="mx-auto w-[min(1240px,92%)] py-5">
              <ul className="flex flex-col gap-2">
                {navItems.map((item) => {
                  const isActive = activeSection === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => scrollTo(item.id)}
                        aria-current={isActive ? 'true' : undefined}
                        className={`mobile-drawer-link flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm transition-colors ${
                          isActive ? 'mobile-drawer-link-active font-semibold' : 'font-medium'
                        }`}
                      >
                        <span>{item.label}</span>
                        {isActive && (
                          <span aria-hidden="true" className="mobile-drawer-dot h-2 w-2 rounded-full" />
                        )}
                      </button>
                    </li>
                  );
                })}
                <li>
                  <Link
                    to="/blog"
                    onClick={() => setIsMobileMenuOpen(false)}
                    aria-current={isBlogRoute ? 'page' : undefined}
                    className={`mobile-drawer-link flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm transition-colors ${
                      isBlogRoute ? 'mobile-drawer-link-active font-semibold' : 'font-medium'
                    }`}
                  >
                    <span>Blog</span>
                    {isBlogRoute && (
                      <span aria-hidden="true" className="mobile-drawer-dot h-2 w-2 rounded-full" />
                    )}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin/dashboard"
                    onClick={() => setIsMobileMenuOpen(false)}
                    aria-current={isDashboardRoute ? 'page' : undefined}
                    className={`mobile-drawer-link flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm transition-colors ${
                      isDashboardRoute ? 'mobile-drawer-link-active font-semibold' : 'font-medium'
                    }`}
                  >
                    <span>Dashboard</span>
                    {isDashboardRoute && (
                      <span aria-hidden="true" className="mobile-drawer-dot h-2 w-2 rounded-full" />
                    )}
                  </Link>
                </li>
                <li>
                  <Link
                    to="/login"
                    onClick={() => setIsMobileMenuOpen(false)}
                    aria-current={isAuthRoute ? 'page' : undefined}
                    className={`mobile-drawer-link flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm transition-colors ${
                      isAuthRoute ? 'mobile-drawer-link-active font-semibold' : 'font-medium'
                    }`}
                  >
                    <span>Login</span>
                    {isAuthRoute && (
                      <span aria-hidden="true" className="mobile-drawer-dot h-2 w-2 rounded-full" />
                    )}
                  </Link>
                </li>
              </ul>
            </div>
          </nav>

          {/* Drawer Footer Actions (pinned inside drawer) */}
          <div className="mobile-drawer-footer shrink-0">
            <div className="mx-auto flex w-[min(1240px,92%)] items-center gap-3 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div className="flex items-center gap-2">
                <ThemeToggle className="mobile-drawer-action-btn flex h-11 w-11 items-center justify-center rounded-xl transition-colors" />
                <a
                  href="https://www.facebook.com/ritaakterlaboni"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook"
                  className="mobile-drawer-action-btn flex h-11 w-11 items-center justify-center rounded-xl transition-colors"
                >
                  <FaFacebookF className="text-sm" />
                </a>
              </div>

              <button
                type="button"
                onClick={() => scrollTo('contact')}
                className="flex-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-5 py-3 text-sm font-semibold text-white shadow-glow-indigo transition-all hover:from-blue-500 hover:to-purple-500 active:scale-[0.98]"
              >
                <span>Get in Touch</span>
                <FaArrowRight className="text-[11px]" />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </header>
  );
}
