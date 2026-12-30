import { useEffect, useRef, useState } from 'react';
import { FaGraduationCap, FaBriefcase, FaCode, FaCheckCircle, FaAward, FaGithub } from 'react-icons/fa';
import SectionHeading from './SectionHeading.jsx';
import { useGitHubProfile } from '../hooks/useGitHubProfile.js';
import { resolveAboutGitHubStat } from '../services/githubUiState.js';

const staticStats = [
  { id: 'projects', count: 12, suffix: '+', label: 'Projects Completed', icon: <FaCode className="text-cyan-400" /> },
  { id: 'certifications', count: 4, suffix: '+', label: 'Certifications', icon: <FaAward className="text-purple-400" /> },
  { id: 'dedication', count: 100, suffix: '%', label: 'Code Dedication', icon: <FaCheckCircle className="text-emerald-400" /> },
];

const highlights = [
  {
    title: 'Modern Architecture',
    desc: 'Component-driven frontend design using React, state management, modular components, and reusable UI systems.',
  },
  {
    title: 'Pixel-Perfect Execution',
    desc: 'Translating Figma & UI mockups into clean, fluid, responsive layouts optimized for all device breakpoints.',
  },
  {
    title: 'Full-Stack Proficiency',
    desc: 'Connecting intuitive frontend interfaces with Node.js, Express, MongoDB REST APIs, and database models.',
  },
  {
    title: 'Continuous Learner',
    desc: 'Currently studying B.Sc. in CSE, continuously mastering modern web engineering patterns and best practices.',
  },
];

export function AboutSectionView({
  profileState = { status: 'loading', profile: null, error: '' },
  staticCounts = staticStats.map((stat) => stat.count),
  animatedRepoCount,
  statsRef,
}) {
  const githubStat = resolveAboutGitHubStat(profileState);
  const displayedRepoCount = animatedRepoCount !== undefined ? animatedRepoCount : githubStat.count;

  const cards = [
    {
      key: staticStats[0].id,
      icon: staticStats[0].icon,
      label: staticStats[0].label,
      content: (
        <>
          {staticCounts[0] ?? 0}
          <span className="text-cyan-400">{staticStats[0].suffix}</span>
        </>
      ),
    },
    {
      key: 'public-github-repos',
      icon: <FaGithub className="text-indigo-400" />,
      label: 'Public GitHub Repos',
      content: githubStat.mode === 'loading' ? (
        <span
          role="status"
          aria-label="Loading public repository count"
          className="inline-block h-8 sm:h-9 w-16 animate-pulse rounded-lg bg-white/10 align-middle motion-reduce:animate-none"
        />
      ) : githubStat.mode === 'ready' ? (
        <span>{displayedRepoCount}</span>
      ) : (
        <span className="text-base sm:text-xl font-semibold text-slate-400">Unavailable</span>
      ),
    },
    {
      key: staticStats[1].id,
      icon: staticStats[1].icon,
      label: staticStats[1].label,
      content: (
        <>
          {staticCounts[1] ?? 0}
          <span className="text-cyan-400">{staticStats[1].suffix}</span>
        </>
      ),
    },
    {
      key: staticStats[2].id,
      icon: staticStats[2].icon,
      label: staticStats[2].label,
      content: (
        <>
          {staticCounts[2] ?? 0}
          <span className="text-cyan-400">{staticStats[2].suffix}</span>
        </>
      ),
    },
  ];

  return (
    <section id="about" className="relative py-16 sm:py-32 overflow-hidden">
      {/* Background Subtle Mesh */}
      <div className="absolute top-1/2 left-0 w-[450px] h-[450px] bg-blue-600/10 blur-[130px] pointer-events-none rounded-full" />
      <div className="absolute bottom-0 right-0 w-[450px] h-[450px] bg-purple-600/10 blur-[130px] pointer-events-none rounded-full" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        {/* Section Heading */}
        <SectionHeading
          eyebrow="01. About Me"
          title="Bridging Design &"
          highlight="Engineering"
          description="Crafting engaging digital journeys with modern technologies, meticulous attention to detail, and a passion for exceptional user experiences."
          center={true}
        />

        {/* Main Grid: Visual Bio Card & Details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          
          {/* Left Column: Interactive Visual Showcase */}
          <div className="about-left-showcase lg:col-span-5 flex flex-col justify-between min-w-0">
            <div className="relative h-full overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-dark-850/80 to-dark-900/90 p-5 sm:p-7 backdrop-blur-xl shadow-glass flex flex-col justify-between">
              
              {/* Top Accent Pill */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                <span className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-300">
                  <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                  Frontend Engineering
                </span>
                <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] text-slate-300">
                  MERN Core
                </span>
              </div>

              {/* Center Abstract Code Card */}
              <div className="my-6 sm:my-8 overflow-x-auto rounded-2xl border border-indigo-500/30 bg-dark-950/80 p-4 sm:p-5 shadow-glow-indigo">
                <div className="mb-3 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-yellow-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-green-400/80" />
                  <span className="text-[10px] font-mono text-slate-400 ml-2">DeveloperPhilosophy.js</span>
                </div>
                <div className="space-y-1.5 font-mono text-[11px] sm:text-xs text-slate-300">
                  <p className="text-slate-400">// Clean, scalable, high-performance code</p>
                  <p><span className="text-purple-400">const</span> <span className="text-cyan-300">passion</span> = <span className="text-emerald-300">"Interactive UX"</span>;</p>
                  <p><span className="text-purple-400">const</span> <span className="text-cyan-300">quality</span> = <span className="text-emerald-300">"Zero Compromise"</span>;</p>
                  <p><span className="text-purple-400">return</span> <span className="text-indigo-300">createDelightfulExperience()</span>;</p>
                </div>
              </div>

              {/* Education & Internship Badges */}
              <div className="space-y-3">
                <div className="flex items-start gap-3.5 rounded-2xl border border-white/5 bg-white/[0.03] p-4 transition-colors hover:border-indigo-500/30">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 text-lg">
                    <FaGraduationCap />
                  </div>
                  <div>
                    <h4 className="font-display text-sm font-bold text-white">B.Sc. in Computer Science & Eng.</h4>
                    <p className="text-xs text-slate-400">Uttara University — Running (2025)</p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-2xl border border-white/5 bg-white/[0.03] p-4 transition-colors hover:border-cyan-500/30">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 text-lg">
                    <FaBriefcase />
                  </div>
                  <div>
                    <h4 className="font-display text-sm font-bold text-white">Frontend Developer Intern</h4>
                    <p className="text-xs text-slate-400">Hands-on experience converting Figma into clean, responsive web apps</p>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Right Column: Bio Narrative & Core Highlights */}
          <div className="lg:col-span-7 flex flex-col justify-between min-w-0">
            <div className="rounded-3xl border border-white/10 bg-dark-900/70 p-5 sm:p-9 backdrop-blur-xl shadow-glass">
              
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-white mb-4">
                Hi, I'm <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-indigo-400">Rita Akter Laboni</span>
              </h3>

              <div className="space-y-4 text-slate-300 text-sm sm:text-base leading-relaxed">
                <p>
                  I am a passionate <strong className="text-white font-semibold">MERN Stack Developer</strong> currently pursuing my B.Sc. in Computer Science and Engineering at Uttara University. Having successfully completed a frontend development internship, I possess deep hands-on expertise turning complex UI/UX designs into responsive, blazing-fast web applications.
                </p>
                <p>
                  My core technology arsenal encompasses <span className="text-cyan-300 font-medium">React.js</span>, <span className="text-cyan-300 font-medium">JavaScript (ES6+)</span>, <span className="text-cyan-300 font-medium">Tailwind CSS</span>, <span className="text-cyan-300 font-medium">Node.js</span>, <span className="text-cyan-300 font-medium">Express.js</span>, and <span className="text-cyan-300 font-medium">MongoDB</span>. I thrive on engineering clean, scalable code architectures and building digital interfaces that prioritize intuitive usability and client satisfaction.
                </p>
              </div>

              {/* 4 Feature Cards */}
              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {highlights.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white/5 bg-white/[0.02] p-4 transition-all duration-300 hover:border-indigo-500/40 hover:bg-white/[0.04] hover:-translate-y-1"
                  >
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                      <h4 className="font-display text-sm font-bold text-white">{item.title}</h4>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>

              {/* Mini CTA Row */}
              <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                  <span className="text-cyan-400 font-bold">Location:</span>
                  <span>Demra, Dhaka, Bangladesh</span>
                </div>
                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300 hover:text-cyan-300 transition-colors"
                >
                  <span>Let’s Build Something Together &rarr;</span>
                </a>
              </div>

            </div>
          </div>

        </div>

        {/* Animated Statistics Counter Section */}
        <div ref={statsRef} className="mt-12 sm:mt-16 grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6">
          {cards.map((card) => (
            <div
              key={card.key}
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-dark-900/60 p-4 sm:p-6 text-center backdrop-blur-xl shadow-glass transition-all duration-300 hover:-translate-y-1.5 hover:border-indigo-500/40 hover:shadow-card-hover"
            >
              <div className="mx-auto mb-3 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-lg sm:text-xl transition-transform duration-300 group-hover:scale-110">
                {card.icon}
              </div>
              <div className="font-display text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight">
                {card.content}
              </div>
              <p className="mt-1 text-[11px] sm:text-sm font-medium text-slate-400">{card.label}</p>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}

export default function AboutSection() {
  const profileState = useGitHubProfile();
  const [staticCounts, setStaticCounts] = useState(() => staticStats.map(() => 0));
  const [animatedRepoCount, setAnimatedRepoCount] = useState(null);
  const [hasIntersected, setHasIntersected] = useState(false);
  const statsRef = useRef(null);
  const animatedStaticRef = useRef(false);
  const animatedRepoDoneRef = useRef(false);

  const githubStat = resolveAboutGitHubStat(profileState);

  useEffect(() => {
    const node = statsRef.current;
    if (!node) return undefined;

    if (typeof IntersectionObserver === 'undefined') {
      setHasIntersected(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasIntersected(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!hasIntersected || animatedStaticRef.current) return undefined;
    animatedStaticRef.current = true;

    const timers = [];
    staticStats.forEach((stat, idx) => {
      const duration = 1800;
      const steps = 40;
      const stepVal = stat.count / steps;
      let current = 0;
      const timer = setInterval(() => {
        current += stepVal;
        if (current >= stat.count) {
          current = stat.count;
          clearInterval(timer);
        }
        setStaticCounts((prev) => {
          const next = [...prev];
          next[idx] = Math.floor(current);
          return next;
        });
      }, duration / steps);
      timers.push(timer);
    });

    return () => {
      timers.forEach((timer) => clearInterval(timer));
    };
  }, [hasIntersected]);

  useEffect(() => {
    if (!hasIntersected || githubStat.mode !== 'ready') return undefined;

    const targetCount = githubStat.count;
    if (animatedRepoDoneRef.current) {
      setAnimatedRepoCount(targetCount);
      return undefined;
    }
    if (targetCount === 0) {
      animatedRepoDoneRef.current = true;
      setAnimatedRepoCount(0);
      return undefined;
    }

    const duration = 1400;
    const steps = 32;
    const stepVal = targetCount / steps;
    let current = 0;
    setAnimatedRepoCount(0);
    const timer = setInterval(() => {
      current += stepVal;
      if (current >= targetCount) {
        current = targetCount;
        animatedRepoDoneRef.current = true;
        clearInterval(timer);
      }
      setAnimatedRepoCount(Math.floor(current));
    }, duration / steps);

    return () => clearInterval(timer);
  }, [hasIntersected, githubStat.mode, githubStat.count]);

  return (
    <AboutSectionView
      profileState={profileState}
      staticCounts={staticCounts}
      animatedRepoCount={githubStat.mode === 'ready' ? (animatedRepoCount ?? githubStat.count) : null}
      statsRef={statsRef}
    />
  );
}



