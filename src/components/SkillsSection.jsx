import { useState } from 'react';
import {
  FaReact,
  FaNodeJs,
  FaHtml5,
  FaCss3Alt,
  FaJs,
  FaBootstrap,
  FaGitAlt,
  FaGithub,
  FaCode,
  FaDatabase,
  FaTools,
} from 'react-icons/fa';
import {
  SiTailwindcss,
  SiExpress,
  SiMongodb,
  SiFirebase,
  SiVite,
  SiPostman,
} from 'react-icons/si';
import SectionHeading from './SectionHeading';

const skillCategories = [
  {
    id: 'all',
    label: 'All Skills',
  },
  {
    id: 'frontend',
    label: 'Frontend',
    icon: <FaCode />,
  },
  {
    id: 'backend',
    label: 'Backend & DB',
    icon: <FaDatabase />,
  },
  {
    id: 'tools',
    label: 'Tools & DevOps',
    icon: <FaTools />,
  },
];

const allSkills = [
  // Frontend
  {
    name: 'React.js',
    category: 'frontend',
    icon: <FaReact />,
    color: '#61dafb',
    progressColor: '#38bdf8',
    level: '90%',
    desc: 'Components, Hooks, State Management & SPA Routing',
  },
  {
    name: 'JavaScript (ES6+)',
    category: 'frontend',
    icon: <FaJs />,
    color: '#f7df1e',
    progressColor: '#eab308',
    level: '88%',
    desc: 'Async/Await, DOM Manipulation, Closures, APIs',
  },
  {
    name: 'Tailwind CSS',
    category: 'frontend',
    icon: <SiTailwindcss />,
    color: '#38bdf8',
    progressColor: '#06b6d4',
    level: '92%',
    desc: 'Modern Utility-First Design, Glassmorphism & Custom Themes',
  },
  {
    name: 'HTML5',
    category: 'frontend',
    icon: <FaHtml5 />,
    color: '#e34f26',
    progressColor: '#f97316',
    level: '95%',
    desc: 'Semantic Markup, Accessibility & SEO Optimization',
  },
  {
    name: 'CSS3',
    category: 'frontend',
    icon: <FaCss3Alt />,
    color: '#1572b6',
    progressColor: '#2563eb',
    level: '90%',
    desc: 'Flexbox, CSS Grid, Keyframe Animations & Responsive Layouts',
  },
  {
    name: 'Bootstrap',
    category: 'frontend',
    icon: <FaBootstrap />,
    color: '#7952b3',
    progressColor: '#8b5cf6',
    level: '85%',
    desc: 'Grid Systems, Rapid Prototyping & Reusable Components',
  },

  // Backend & DB
  {
    name: 'Node.js',
    category: 'backend',
    icon: <FaNodeJs />,
    color: '#68a063',
    progressColor: '#22c55e',
    level: '82%',
    desc: 'Event-Driven Server Runtime & REST Microservices',
  },
  {
    name: 'Express.js',
    category: 'backend',
    icon: <SiExpress />,
    color: '#ffffff',
    progressColor: '#64748b',
    level: '85%',
    desc: 'Middleware, Routing & Server-Side API Architecture',
  },
  {
    name: 'MongoDB',
    category: 'backend',
    icon: <SiMongodb />,
    color: '#47a248',
    progressColor: '#10b981',
    level: '84%',
    desc: 'NoSQL Database, Schema Design, Aggregations & Mongoose',
  },
  {
    name: 'Firebase',
    category: 'backend',
    icon: <SiFirebase />,
    color: '#ffca28',
    progressColor: '#eab308',
    level: '80%',
    desc: 'Authentication, Firestore Real-Time DB & Hosting',
  },

  // Tools & Workflow
  {
    name: 'Git',
    category: 'tools',
    icon: <FaGitAlt />,
    color: '#f05032',
    progressColor: '#ef4444',
    level: '88%',
    desc: 'Version Control, Branching, Merging & Rebase',
  },
  {
    name: 'GitHub',
    category: 'tools',
    icon: <FaGithub />,
    color: '#c9d1d9',
    progressColor: '#6366f1',
    level: '90%',
    desc: 'Remote Repositories, Pull Requests & Code Collaboration',
  },
  {
    name: 'Vite',
    category: 'tools',
    icon: <SiVite />,
    color: '#646cff',
    progressColor: '#a855f7',
    level: '88%',
    desc: 'Next-Gen Frontend Tooling & Fast HMR Bundling',
  },
  {
    name: 'Postman',
    category: 'tools',
    icon: <SiPostman />,
    color: '#ff6c37',
    progressColor: '#ec4899',
    level: '85%',
    desc: 'API Testing, Endpoint Mocking & Documentation',
  },
];

export default function SkillsSection() {
  const [activeCategory, setActiveCategory] = useState('all');

  const filteredSkills = activeCategory === 'all'
    ? allSkills
    : allSkills.filter((s) => s.category === activeCategory);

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

        {/* Dynamic Infinite Marquee Ticker */}
        <div className="mb-14 overflow-hidden rounded-2xl border border-white/10 bg-dark-900/60 py-4 backdrop-blur-xl shadow-glass">
          <div className="flex w-max animate-marquee gap-6 px-4 hover:[animation-play-state:paused]">
            {[...allSkills, ...allSkills].map((skill, index) => (
              <div
                key={`${skill.name}-${index}`}
                className="flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-slate-300 backdrop-blur-sm transition-all hover:border-indigo-500/50 hover:text-white"
              >
                <span className="text-base" style={{ color: skill.color }}>
                  {skill.icon}
                </span>
                <span>{skill.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mb-8 sm:mb-10 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          {skillCategories.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`flex items-center gap-2 rounded-full px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold transition-all duration-300 ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-glow-indigo scale-105'
                    : 'border border-white/10 bg-dark-900/80 text-slate-400 hover:border-indigo-500/30 hover:text-white'
                }`}
              >
                {cat.icon && <span className="text-xs">{cat.icon}</span>}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Skills Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
          {filteredSkills.map((skill) => (
            <div
              key={skill.name}
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-dark-900/70 p-5 backdrop-blur-xl shadow-glass transition-all duration-300 hover:-translate-y-2 hover:border-indigo-500/40 hover:shadow-card-hover"
            >
              {/* Top Row: Icon & Mastery */}
              <div className="flex items-center justify-between mb-3.5">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-dark-950 text-2xl transition-transform duration-300 group-hover:scale-110 shadow-sm ${
                    skill.name === 'Express.js' ? 'express-card-icon' : ''
                  }`}
                  style={{ color: skill.color }}
                >
                  {skill.icon}
                </div>
                <span className="font-mono text-xs font-bold text-slate-400 group-hover:text-cyan-300 transition-colors">
                  {skill.level}
                </span>
              </div>

              {/* Skill Name */}
              <h3 className="font-display text-base font-bold text-white group-hover:text-cyan-300 transition-colors">
                {skill.name}
              </h3>

              {/* Skill Description */}
              <p className="mt-1 text-xs text-slate-400 leading-relaxed line-clamp-2">
                {skill.desc}
              </p>

              {/* Animated Progress Bar */}
              <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
                <div
                  className="skill-progress-fill h-full rounded-full transition-all duration-1000 ease-out"
                  style={{
                    width: skill.level,
                    backgroundColor: skill.progressColor || skill.color,
                    boxShadow: `0 0 10px ${(skill.progressColor || skill.color)}80`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
