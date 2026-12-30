import { useLocation, useNavigate } from 'react-router-dom';
import {
  FaGithub,
  FaLinkedinIn,
  FaFacebookF,
  FaEnvelope,
  FaArrowUp,
  FaMapMarkerAlt,
} from 'react-icons/fa';
import BrandLogo from './BrandLogo';
import { useGitHubProfile } from '../hooks/useGitHubProfile.js';

const footerNavItems = [
  { id: 'home', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'skills', label: 'Skills' },
  { id: 'services', label: 'Services' },
  { id: 'resume', label: 'Experience' },
  { id: 'portfolio', label: 'Projects' },
  { id: 'contact', label: 'Contact' },
];

const staticSocialLinks = [
  {
    href: 'https://www.linkedin.com/in/rita-akter-laboni-56a66237a/',
    label: 'LinkedIn',
    icon: FaLinkedinIn,
    external: true,
  },
  {
    href: 'https://www.facebook.com/ritaakterlaboni',
    label: 'Facebook',
    icon: FaFacebookF,
    external: true,
  },
  {
    href: 'mailto:ritaakterlaboni4@gmail.com',
    label: 'Email',
    icon: FaEnvelope,
    external: false,
  },
];

export default function Footer() {
  const location = useLocation();
  const navigate = useNavigate();
  const { safeProfileUrl } = useGitHubProfile({ autoFetch: false });

  const socialLinks = [
    {
      href: safeProfileUrl,
      label: 'GitHub',
      icon: FaGithub,
      external: true,
    },
    ...staticSocialLinks,
  ];

  const scrollToSection = (id) => {
    if (location.pathname !== '/') {
      navigate('/', { state: { scrollTo: id } });
      return;
    }

    const element = document.getElementById(id);
    if (element) {
      const headerBar = document.querySelector('header > div');
      const topOffset = headerBar ? headerBar.getBoundingClientRect().height + 29 : 96;
      const offsetPosition = element.getBoundingClientRect().top + window.pageYOffset - topOffset;
      window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="portfolio-footer relative overflow-hidden pt-16 pb-10 sm:pt-20 sm:pb-12">
      <div className="pointer-events-none absolute -bottom-24 left-1/2 h-64 w-[min(640px,90%)] -translate-x-1/2 rounded-full bg-indigo-600/10 blur-[120px] footer-ambient-glow" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        {/* Main Footer Grid */}
        <div className="footer-divider grid grid-cols-1 gap-10 pb-12 md:grid-cols-2 md:gap-x-10 md:gap-y-10 lg:grid-cols-12 lg:gap-12">
          {/* Brand Column */}
          <div className="flex flex-col items-start md:col-span-2 lg:col-span-5">
            <BrandLogo
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('home');
              }}
            />
            <p className="mt-5 max-w-md text-sm leading-relaxed text-slate-400 lg:max-w-sm">
              Creative MERN Stack &amp; Frontend Developer crafting scalable web apps and delightful user interfaces.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 text-xs text-slate-400">
              <FaMapMarkerAlt className="shrink-0 text-indigo-400" aria-hidden="true" />
              <span>Demra, Dhaka, Bangladesh</span>
            </div>
          </div>

          {/* Navigation Column */}
          <div className="md:col-span-1 lg:col-span-3">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              Navigation
            </h3>
            <nav aria-label="Footer Navigation" className="mt-4">
              <ul className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
                {footerNavItems.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        scrollToSection(item.id);
                      }}
                      className="footer-nav-link inline-flex items-center rounded-sm py-0.5 font-medium transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500"
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          {/* Connect Column */}
          <div className="min-w-0 md:col-span-1 lg:col-span-4 lg:justify-self-end">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              Connect
            </h3>
            <p className="mt-4 text-sm text-slate-400">
              Open to full-time roles, freelance projects, and collaborations.
            </p>
            <a
              href="mailto:ritaakterlaboni4@gmail.com"
              className="footer-email-link mt-2.5 inline-flex items-center gap-2 rounded-sm text-sm font-semibold transition-colors duration-200 break-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500"
            >
              <FaEnvelope className="shrink-0 text-xs text-indigo-400" aria-hidden="true" />
              <span>ritaakterlaboni4@gmail.com</span>
            </a>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {socialLinks.map(({ href, label, icon: Icon, external }) => (
                <a
                  key={label}
                  href={href}
                  {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  aria-label={label}
                  className="footer-social-btn flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                >
                  <Icon className="text-sm" />
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="flex flex-col-reverse items-start justify-between gap-4 pt-8 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-400">
            &copy; {new Date().getFullYear()} Rita Akter Laboni. All rights reserved.
          </p>

          <button
            type="button"
            onClick={scrollToTop}
            aria-label="Back to top"
            className="footer-back-to-top group inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          >
            <span>Back to top</span>
            <FaArrowUp className="text-[10px] transition-transform duration-200 group-hover:-translate-y-0.5" />
          </button>
        </div>
      </div>
    </footer>
  );
}
