import React, { useEffect, useMemo, useState } from 'react';
import Slider from 'react-slick';
import { FaGithub, FaExternalLinkAlt, FaChevronLeft, FaChevronRight, FaThLarge, FaSlidersH } from 'react-icons/fa';
import SectionHeading from './SectionHeading';

// Original project data with accurate URLs, screenshot images, and rich metadata
const projectsData = [
  {
    id: 'orebi-main',
    title: 'Orebi E-Commerce Platform',
    category: 'E-commerce',
    filters: ['ecommerce', 'fullstack'],
    description: 'A comprehensive modern e-commerce storefront with dynamic product filtering, cart drawer, live price calculation, and responsive mobile-first UX.',
    img: '/images/Screenshot (46).png',
    liveUrl: 'https://orebi-ecom-theta.vercel.app/',
    githubUrl: 'https://github.com/Ritaakterlaboni/OrebiEcom',
    tags: ['React', 'Tailwind CSS', 'Redux', 'Vite'],
    featured: true,
  },
  {
    id: 'cyber-security',
    title: 'Cyber Security Intelligence Portal',
    category: 'Web Design',
    filters: ['web-design'],
    description: 'High-tech cybersecurity web portal with interactive threat protection showcase, futuristic dark UI, and smooth responsive architecture.',
    img: '/images/Screenshot (43).png',
    liveUrl: 'https://cyber-security-gold.vercel.app/',
    githubUrl: 'https://github.com/Ritaakterlaboni/',
    tags: ['React', 'Tailwind CSS', 'Vite', 'Modern UI'],
    featured: true,
  },
  {
    id: 'furnior-decor',
    title: 'Furnior Luxury Furniture & Decor',
    category: 'Graphic Design',
    filters: ['web-design', 'graphic-design'],
    description: 'Elegant online furniture and interior decor showcase with catalog browsing, interactive filtering, and clean minimalist aesthetics.',
    img: '/images/Screenshot (45).png',
    liveUrl: 'https://ritaakterlaboni.github.io/Furnior/',
    githubUrl: 'https://github.com/Ritaakterlaboni/Furnior',
    tags: ['HTML5', 'CSS3', 'Bootstrap 5', 'JavaScript'],
    featured: true,
  },
  {
    id: 'jera-portfolio',
    title: 'Jera Creative Agency & Portfolio',
    category: 'Web Design',
    filters: ['web-design'],
    description: 'Creative digital agency and portfolio website featuring sleek typography, responsive grid layouts, and interactive client showcase sections.',
    img: '/images/Screenshot (41).png',
    liveUrl: 'https://ritaakterlaboni.github.io/Jera_protfolio/',
    githubUrl: 'https://github.com/Ritaakterlaboni/Jera_protfolio',
    tags: ['HTML5', 'CSS3', 'JavaScript', 'Responsive'],
    featured: false,
  },
  {
    id: 'orebi-store',
    title: 'Orebi Brand Retail Experience',
    category: 'E-commerce',
    filters: ['ecommerce'],
    description: 'High-converting luxury retail storefront built with responsive grid systems, rich product showcases, and seamless shopping micro-interactions.',
    img: '/images/Screenshot (48).png',
    liveUrl: 'https://orebi-ecom-theta.vercel.app/',
    githubUrl: 'https://github.com/Ritaakterlaboni/OrebiEcom',
    tags: ['React', 'Tailwind CSS', 'JavaScript', 'REST API'],
    featured: false,
  },
  {
    id: 'orebi-app',
    title: 'Orebi Modern Web Store',
    category: 'E-commerce',
    filters: ['ecommerce', 'fullstack'],
    description: 'End-to-end shopping application featuring interactive category navigation, wishlist management, robust state handling, and mobile-optimized checkout.',
    img: '/images/Screenshot (49).png',
    liveUrl: 'https://orebi-ecom-theta.vercel.app/',
    githubUrl: 'https://github.com/Ritaakterlaboni/OrebiEcom',
    tags: ['React', 'Tailwind CSS', 'Node.js', 'Vite'],
    featured: false,
  },
];

const categoryFilters = [
  { id: 'all', label: 'All Projects' },
  { id: 'ecommerce', label: 'E-Commerce' },
  { id: 'web-design', label: 'Web Design' },
  { id: 'graphic-design', label: 'Graphic Design' },
];

// Custom Arrow Buttons for Slick Slider
function PrevArrow({ className, style, onClick }) {
  const disabled = className?.includes('slick-disabled') ?? false;
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-label="Previous projects"
      disabled={disabled}
      style={style}
      className={`group absolute -left-3 sm:-left-5 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-2xl border border-white/10 bg-dark-900 text-slate-300 shadow-glow-indigo transition-all duration-300 hover:border-indigo-500/50 hover:bg-indigo-600 hover:text-white hover:scale-105 active:scale-95 disabled:opacity-30 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none`}
    >
      <FaChevronLeft className="text-sm transition-transform duration-200 group-hover:-translate-x-0.5 m-auto" />
    </button>
  );
}

function NextArrow({ className, style, onClick }) {
  const disabled = className?.includes('slick-disabled') ?? false;
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-label="Next projects"
      disabled={disabled}
      style={style}
      className="group absolute -right-3 sm:-right-5 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-2xl border border-white/10 bg-dark-900 text-slate-300 shadow-glow-indigo transition-all duration-300 hover:border-indigo-500/50 hover:bg-indigo-600 hover:text-white hover:scale-105 active:scale-95 disabled:opacity-30 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
    >
      <FaChevronRight className="text-sm transition-transform duration-200 group-hover:translate-x-0.5 m-auto" />
    </button>
  );
}

export default function PortfolioSection() {
  const [activeFilter, setActiveFilter] = useState('all');
  const [viewMode, setViewMode] = useState('slider'); // 'slider' | 'grid'
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);

    updatePreference();
    mediaQuery.addEventListener('change', updatePreference);
    return () => mediaQuery.removeEventListener('change', updatePreference);
  }, []);

  const filteredProjects = useMemo(() => {
    if (activeFilter === 'all') return projectsData;
    return projectsData.filter((project) => project.filters.includes(activeFilter));
  }, [activeFilter]);

  // Keep the slider's controls and autoplay useful at each responsive slide count.
  const sliderSettings = useMemo(() => {
    const projectCount = filteredProjects.length;

    return {
      dots: projectCount > 3,
      infinite: projectCount > 3,
      speed: prefersReducedMotion ? 0 : 600,
      slidesToShow: Math.min(3, projectCount),
      slidesToScroll: 1,
      autoplay: !prefersReducedMotion && projectCount > 3,
      autoplaySpeed: 4500,
      pauseOnHover: true,
      pauseOnFocus: true,
      arrows: projectCount > 3,
      prevArrow: <PrevArrow />,
      nextArrow: <NextArrow />,
      swipeToSlide: true,
      adaptiveHeight: false,
      responsive: [
        {
          breakpoint: 1180,
          settings: {
            slidesToShow: Math.min(2, projectCount),
            slidesToScroll: 1,
            autoplay: !prefersReducedMotion && projectCount > 2,
            arrows: projectCount > 2,
            dots: projectCount > 2,
            infinite: projectCount > 2,
          },
        },
        {
          breakpoint: 768,
          settings: {
            slidesToShow: 1,
            slidesToScroll: 1,
            autoplay: !prefersReducedMotion && projectCount > 1,
            arrows: false,
            dots: projectCount > 1,
            infinite: projectCount > 1,
          },
        },
      ],
    };
  }, [filteredProjects.length, prefersReducedMotion]);

  return (
    <section id="portfolio" className="relative py-16 sm:py-32 overflow-hidden">
      {/* Background Ambient Glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-indigo-600/10 blur-[140px] pointer-events-none rounded-full" />
      <div className="absolute bottom-10 right-10 w-[400px] h-[300px] bg-cyan-500/10 blur-[130px] pointer-events-none rounded-full" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        {/* Section Header */}
        <SectionHeading
          eyebrow="05. Featured Projects"
          title="Curated Work &"
          highlight="Digital Creations"
          description="A selection of full-stack web applications, e-commerce stores, and responsive interfaces built with performance, usability, and modern aesthetics."
          center={true}
        />

        {/* Filter Controls & Layout Toggle */}
        <div className="mb-12 flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-white/5 pb-6">
          {/* Category Filter Pills */}
          <div className="flex w-full flex-wrap items-center justify-center gap-2 sm:w-auto sm:gap-2.5">
            {categoryFilters.map((filter) => {
              const isActive = activeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => {
                    setActiveFilter(filter.id);
                  }}
                  aria-pressed={isActive}
                  className={`relative rounded-full px-4 py-2 text-xs sm:text-sm font-medium transition-all duration-300 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-glow-indigo'
                      : 'border border-white/10 bg-dark-900/80 text-slate-400 hover:border-indigo-500/40 hover:text-white'
                  } focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none`}
                >
                  {filter.label}
                  {isActive && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 h-1 w-4 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Slider vs Grid Switcher */}
          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-dark-900/90 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setViewMode('slider')}
              aria-label="Slider View"
              aria-pressed={viewMode === 'slider'}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                viewMode === 'slider'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FaSlidersH className="text-xs" />
              <span>Slider</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid View"
              aria-pressed={viewMode === 'grid'}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                viewMode === 'grid'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FaThLarge className="text-xs" />
              <span>Grid</span>
            </button>
          </div>
        </div>

        {/* Project Content: Slider or Grid */}
        {viewMode === 'slider' && filteredProjects.length > 0 ? (
          <div className="relative px-2 sm:px-4">
            <Slider key={activeFilter} {...sliderSettings}>
              {filteredProjects.map((project) => (
                <div key={project.id} className="h-full">
                  <ProjectCard project={project} />
                </div>
              ))}
            </Slider>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredProjects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}

        {/* Empty Filter State (if ever 0 items) */}
        {filteredProjects.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-dark-900/60 p-12 text-center">
            <p className="text-slate-400">No projects found in this category.</p>
            <button
              type="button"
              onClick={() => setActiveFilter('all')}
              className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm text-white"
            >
              View All Projects
            </button>
          </div>
        )}

        {/* Bottom CTA Card */}
        <div className="mt-12 sm:mt-20 rounded-3xl border border-indigo-500/20 bg-gradient-to-r from-indigo-950/40 via-dark-900/80 to-purple-950/40 p-6 sm:p-10 backdrop-blur-xl shadow-glass flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
              Open for Collaboration
            </span>
            <h3 className="mt-2 font-display text-xl sm:text-3xl font-bold text-white">
              Have a project in mind or need a frontend specialist?
            </h3>
            <p className="mt-2 text-sm sm:text-base text-slate-300 max-w-xl">
              I can build high-performance React web applications, custom UI components, and pixel-perfect responsive layouts tailored to your goals.
            </p>
          </div>
          <div className="flex w-full md:w-auto shrink-0 flex-wrap gap-3">
            <a
              href="#contact"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-glow-indigo transition-all duration-300 hover:scale-105 hover:from-blue-500 hover:to-indigo-500 active:scale-95"
            >
              Start a Conversation
            </a>
            <a
              href="https://github.com/Ritaakterlaboni/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3.5 text-sm font-semibold text-slate-200 transition-all duration-300 hover:bg-white/10 hover:text-white"
            >
              <FaGithub className="text-base" />
              <span>Explore GitHub</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

// ───── Dedicated Project Card Component ─────
function ProjectCard({ project }) {
  return (
    <article className="group relative isolate flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-dark-900/95 shadow-glass transition-[transform,border-color,box-shadow] duration-300 ease-out hover:-translate-y-2 hover:border-indigo-500/40 hover:shadow-card-hover motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      {/* 1. Project Screenshot at Top with Hover Overlay */}
      <div className="group/image relative isolate aspect-[16/10] w-full overflow-hidden rounded-t-[15px] bg-dark-950">
        <img
          src={project.img}
          alt={project.title}
          loading="lazy"
          decoding="async"
          draggable="false"
          className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 ease-out group-hover/image:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover/image:scale-100"
        />

        {/* A plain translucent gradient avoids filtered-surface seams during image transforms. */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-dark-950/70 via-dark-950/25 to-transparent opacity-0 transition-opacity duration-300 group-hover/image:opacity-100 motion-reduce:transition-none" />

        {/* Category Pill Tag (top-left) */}
        <div className="absolute left-3.5 top-3.5 z-10">
          <span className="inline-flex items-center rounded-lg border border-white/15 bg-dark-950/90 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-300 shadow-sm">
            {project.category}
          </span>
        </div>

        {/* Desktop Hover Action Buttons */}
        <div className="portfolio-hover-actions pointer-events-none absolute inset-0 z-20 flex translate-y-2 items-center justify-center gap-3 p-4 opacity-0 transition-[opacity,transform] duration-300 ease-out group-hover/image:pointer-events-auto group-hover/image:translate-y-0 group-hover/image:opacity-100 group-focus-within/image:pointer-events-auto group-focus-within/image:translate-y-0 group-focus-within/image:opacity-100 motion-reduce:transition-none">
          {/* GitHub Code Button */}
          {project.githubUrl && (
            <a
              href={project.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View source code for ${project.title} on GitHub`}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-dark-950/95 px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition-all duration-300 hover:border-white/40 hover:bg-slate-900 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
            >
              <FaGithub className="text-sm text-slate-200" />
              <span>GitHub Code</span>
            </a>
          )}

          {/* Live Preview Button */}
          <a
            href={project.liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open live preview for ${project.title}`}
            className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-4 py-2.5 text-xs font-semibold text-white shadow-glow-indigo transition-all duration-300 hover:from-blue-500 hover:to-purple-500 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 motion-reduce:transition-none"
          >
            <span>Live Preview</span>
            <FaExternalLinkAlt className="text-xs" />
          </a>
        </div>
      </div>

      {/* 2 & 3 & 4. Project Card Body */}
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {/* Project Title */}
        <h3 className="font-display text-lg sm:text-xl font-bold text-white transition-colors duration-200 group-hover:text-cyan-300">
          <a href={project.liveUrl} target="_blank" rel="noopener noreferrer" className="rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300">
            {project.title}
          </a>
        </h3>

        {/* Short Project Description */}
        <p className="mt-2.5 flex-1 text-xs sm:text-sm leading-relaxed text-slate-300 line-clamp-3">
          {project.description}
        </p>

        {/* Technology Stack Badges */}
        <div className="mt-4 pt-4 border-t border-white/5">
          <div className="flex flex-wrap gap-1.5">
            {project.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-white/5 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] font-medium text-slate-300 transition-colors group-hover:border-indigo-500/30 group-hover:text-indigo-200"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* Touch-Friendly Persistent Mobile & Tablet Action Bar */}
        <div className="mt-4 flex lg:hidden items-center justify-between gap-2 border-t border-white/5 pt-3">
          {project.githubUrl && (
            <a
              href={project.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View source code for ${project.title} on GitHub`}
              className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-xs font-medium text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              <FaGithub className="text-xs" />
              <span>GitHub</span>
            </a>
          )}
          <a
            href={project.liveUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open live preview for ${project.title}`}
            className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600/90 px-2 py-2 text-xs font-medium text-white shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            <span>Live Demo</span>
            <FaExternalLinkAlt className="text-[10px]" />
          </a>
        </div>
      </div>
    </article>
  );
}