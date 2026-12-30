import { useEffect, useMemo, useRef, useState } from 'react';
import SectionHeading from './SectionHeading';
import { SkillCategoryIcon, SkillIcon } from './SkillIcon';
import { getPublicSkills, getSafeSkillError } from '../services/skillService.js';
import { getSkillIconLightContrastClass, resolvePublicSkillsView } from '../services/skillUiState.js';
import { createLatestRequestSequence } from '../services/messageUiState.js';

function SkillsLoadingSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading skills…</span>
      {/* Skeleton Marquee Ticker */}
      <div className="mb-14 overflow-hidden rounded-2xl border border-white/10 bg-dark-900/60 py-4 px-4 backdrop-blur-xl shadow-glass">
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 7 }, (_, idx) => (
            <div
              key={idx}
              className="h-9 w-28 shrink-0 animate-pulse rounded-full border border-white/10 bg-white/[0.05] motion-reduce:animate-none"
            />
          ))}
        </div>
      </div>

      {/* Skeleton Category Tabs */}
      <div className="mb-8 sm:mb-10 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
        {Array.from({ length: 4 }, (_, idx) => (
          <div
            key={idx}
            className="h-10 w-28 animate-pulse rounded-full border border-white/10 bg-dark-900/80 motion-reduce:animate-none"
          />
        ))}
      </div>

      {/* Skeleton Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
        {Array.from({ length: 8 }, (_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-white/10 bg-dark-900/70 p-5 backdrop-blur-xl shadow-glass"
          >
            <div className="flex items-center justify-between mb-3.5">
              <div className="h-12 w-12 animate-pulse rounded-xl bg-white/[0.07] motion-reduce:animate-none" />
              <div className="h-4 w-9 animate-pulse rounded bg-white/[0.07] motion-reduce:animate-none" />
            </div>
            <div className="h-5 w-2/3 animate-pulse rounded bg-white/[0.07] motion-reduce:animate-none" />
            <div className="mt-2 h-3.5 w-full animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
            <div className="mt-1.5 h-3.5 w-4/5 animate-pulse rounded bg-white/[0.05] motion-reduce:animate-none" />
            <div className="mt-4 h-1.5 w-full animate-pulse rounded-full bg-white/[0.07] motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SkillsSection() {
  const [activeCategory, setActiveCategory] = useState('all');
  const [retryKey, setRetryKey] = useState(0);
  const [listing, setListing] = useState({ status: 'loading', skills: [], error: '' });
  const requestSequenceRef = useRef(null);
  if (!requestSequenceRef.current) requestSequenceRef.current = createLatestRequestSequence();

  useEffect(() => {
    let active = true;
    const sequence = requestSequenceRef.current;
    const requestId = sequence.begin();

    setListing((previous) => ({ ...previous, status: 'loading', error: '' }));

    getPublicSkills()
      .then((response) => {
        if (!active || !sequence.isCurrent(requestId)) return;
        const rows = Array.isArray(response?.data?.skills) ? response.data.skills : [];
        setListing({ status: 'success', skills: rows, error: '' });
      })
      .catch((error) => {
        if (!active || !sequence.isCurrent(requestId)) return;
        setListing({ status: 'error', skills: [], error: getSafeSkillError(error) });
      });

    return () => {
      active = false;
      sequence.invalidate();
    };
  }, [retryKey]);

  const resolved = useMemo(
    () => resolvePublicSkillsView({
      status: listing.status,
      apiSkills: listing.skills,
      activeCategory,
    }),
    [listing.status, listing.skills, activeCategory]
  );

  return (
    <section id="skills" className="relative py-16 sm:py-32 overflow-hidden">
      {/* Background Subtle Gradient */}
      <div className="absolute top-1/3 right-10 w-[500px] h-[400px] bg-indigo-600/10 blur-[140px] pointer-events-none rounded-full" />
      <div className="absolute bottom-10 left-10 w-[400px] h-[350px] bg-cyan-600/10 blur-[140px] pointer-events-none rounded-full" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        {/* Section Heading */}
        <SectionHeading
          eyebrow="02. Technical Arsenal"
          title="Skills, Tools &"
          highlight="Technologies"
          description="A comprehensive toolkit refined through internships, real-world development projects, and rigorous computer science coursework."
          center={true}
        />

        {resolved.view === 'loading' && <SkillsLoadingSkeleton />}

        {resolved.view === 'error' && (
          <div className="rounded-2xl border border-rose-400/20 bg-rose-950/20 p-8 text-center" role="alert">
            <p className="text-sm text-rose-100">{listing.error}</p>
            <button
              type="button"
              onClick={() => setRetryKey((value) => value + 1)}
              className="mt-4 min-h-11 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300"
            >
              Retry
            </button>
          </div>
        )}

        {(resolved.view === 'list' || resolved.view === 'empty') && (
          <>
            {/* Dynamic Infinite Marquee Ticker */}
            {resolved.skills.length > 0 && (
              <div className="mb-14 overflow-hidden rounded-2xl border border-white/10 bg-dark-900/60 py-4 backdrop-blur-xl shadow-glass">
                <div className="flex w-max animate-marquee gap-6 px-4 hover:[animation-play-state:paused]">
                  {[...resolved.skills, ...resolved.skills].map((skill, index) => (
                    <div
                      key={`${skill.id || skill.name}-${index}`}
                      className="flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-slate-300 backdrop-blur-sm transition-all hover:border-indigo-500/50 hover:text-white"
                    >
                      <span
                        className={`text-base ${getSkillIconLightContrastClass(skill)}`}
                        style={{ color: skill.color }}
                      >
                        <SkillIcon iconKey={skill.iconKey} category={skill.category} />
                      </span>
                      <span>{skill.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Category Filter Tabs */}
            {resolved.categories.length > 1 && (
              <div className="mb-8 sm:mb-10 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                {resolved.categories.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setActiveCategory(cat.id)}
                      className={`flex items-center gap-2 rounded-full px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold transition-all duration-300 ${
                        isActive
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-glow-indigo scale-[1.02]'
                          : 'border border-white/10 bg-dark-900/80 text-slate-400 hover:border-indigo-500/30 hover:text-white'
                      }`}
                    >
                      {cat.id !== 'all' && (
                        <span className="text-xs">
                          <SkillCategoryIcon category={cat.id} />
                        </span>
                      )}
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Empty State or Skills Cards Grid */}
            {resolved.view === 'empty' ? (
              <div className="rounded-2xl border border-white/10 bg-dark-900/60 p-10 text-center" role="status" aria-live="polite">
                <p className="text-sm text-slate-300">
                  {activeCategory !== 'all'
                    ? 'No active skills found in this category.'
                    : 'No active skills are available right now.'}
                </p>
                {activeCategory !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setActiveCategory('all')}
                    className="mt-4 min-h-10 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                  >
                    Show all skills
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                {resolved.filteredSkills.map((skill) => {
                  const barColor = skill.progressColor || skill.color || '#6366f1';
                  const levelText = `${skill.proficiency}%`;
                  return (
                    <div
                      key={skill.id || skill.name}
                      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-dark-900/70 p-5 backdrop-blur-xl shadow-glass transition-all duration-300 hover:-translate-y-2 hover:border-indigo-500/40 hover:shadow-card-hover"
                    >
                      {/* Top Row: Icon & Mastery */}
                      <div className="flex items-center justify-between mb-3.5">
                        <div
                          className={`flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-dark-950 text-2xl transition-transform duration-300 group-hover:scale-110 shadow-sm ${getSkillIconLightContrastClass(skill)}`}
                          style={{ color: skill.color }}
                        >
                          <SkillIcon iconKey={skill.iconKey} category={skill.category} />
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-400 group-hover:text-indigo-300 transition-colors">
                          {levelText}
                        </span>
                      </div>

                      {/* Skill Name */}
                      <h3 className="font-display text-base font-bold text-white group-hover:text-indigo-300 transition-colors">
                        {skill.name}
                      </h3>

                      {/* Skill Description */}
                      {skill.description && (
                        <p className="mt-1 text-xs text-slate-400 leading-relaxed line-clamp-2">
                          {skill.description}
                        </p>
                      )}

                      {/* Animated Progress Bar */}
                      <div
                        className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/5"
                        role="progressbar"
                        aria-label={`${skill.name} proficiency`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={skill.proficiency}
                      >
                        <div
                          className="skill-progress-fill h-full rounded-full transition-all duration-1000 ease-out"
                          style={{
                            width: levelText,
                            backgroundColor: barColor,
                            boxShadow: `0 0 10px ${barColor}80`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

      </div>
    </section>
  );
}
