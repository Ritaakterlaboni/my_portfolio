import { useState, useRef, useEffect } from 'react';
import { FaGraduationCap, FaBriefcase, FaCalendarAlt, FaMapMarkerAlt, FaCode } from 'react-icons/fa';
import SectionHeading from './SectionHeading';

const timelineEvents = [
  {
    type: 'education',
    range: '2025 – Present (Running)',
    title: 'B.Sc. in Computer Science & Engineering',
    institution: 'Uttara University',
    location: 'Dhaka, Bangladesh',
    description:
      'Pursuing advanced computer science studies with emphasis on algorithms, data structures, software engineering patterns, and modern web application development.',
    badge: 'Undergraduate Degree',
    highlight: true,
  },
  {
    type: 'experience',
    range: 'May 2024 – August 2025',
    title: 'Frontend Developer Intern',
    institution: 'Frontend Development Studio',
    location: 'Dhaka, Bangladesh',
    description:
      'Engineered responsive web applications from complex Figma mockups into clean, modular code using HTML5, CSS3, modern JavaScript, Tailwind CSS, and Bootstrap. Collaborated closely with senior developers and improved cross-browser compatibility.',
    badge: 'Professional Experience',
    highlight: true,
  },
  {
    type: 'education',
    range: '2020 – 2024',
    title: 'Diploma in Computer Science & Engineering',
    institution: 'NIET (Narayanganj)',
    location: 'Narayanganj, Bangladesh',
    description:
      'Completed a 4-year technical diploma covering programming fundamentals, database architecture, network systems, and practical web design principles.',
    badge: 'Technical Diploma',
    highlight: false,
  },
  {
    type: 'experience',
    range: '2025 – Present (Running)',
    title: 'MERN Stack Development Training',
    institution: 'Creative IT Institute',
    location: 'Dhaka, Bangladesh',
    description:
      'Intensive professional immersion mastering full-stack MERN engineering: React SPA architectures, Node.js server engines, Express middleware, and MongoDB database modeling.',
    badge: 'Professional Training',
    highlight: false,
  },
];

export default function ResumeSection() {
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'experience' | 'education'
  const [revealedIndices, setRevealedIndices] = useState([]);
  const timelineRef = useRef(null);

  const filteredEvents = activeTab === 'all'
    ? timelineEvents
    : timelineEvents.filter((e) => e.type === activeTab);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          timelineEvents.forEach((_, idx) => {
            setTimeout(() => {
              setRevealedIndices((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
            }, idx * 220);
          });
        }
      },
      { threshold: 0.15 }
    );

    if (timelineRef.current) observer.observe(timelineRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="resume" className="relative py-16 sm:py-32 overflow-hidden">
      {/* Background Glows */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[350px] bg-indigo-600/10 blur-[150px] pointer-events-none rounded-full" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        {/* Section Heading */}
        <SectionHeading
          eyebrow="04. Experience & Education"
          title="My Academic &"
          highlight="Professional Journey"
          description="A timeline of continuous learning, hands-on frontend engineering, and academic achievements shaping my developer career."
          center={true}
        />

        {/* Tab Filters */}
        <div className="mb-10 sm:mb-12 flex items-center justify-center gap-2">
          <div className="flex flex-wrap justify-center gap-1 sm:inline-flex rounded-2xl sm:rounded-full border border-white/10 bg-dark-900/80 p-1.5 backdrop-blur-xl shadow-glass">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`rounded-full px-3.5 sm:px-5 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'all'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-glow-indigo'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              All Milestones
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('experience')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 sm:px-5 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'experience'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-glow-indigo'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FaBriefcase className="text-xs" />
              <span>Experience</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('education')}
              className={`flex items-center gap-1.5 rounded-full px-3.5 sm:px-5 py-2 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'education'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-glow-indigo'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FaGraduationCap className="text-xs" />
              <span>Education</span>
            </button>
          </div>
        </div>

        {/* Timeline Container */}
        <div ref={timelineRef} className="relative mx-auto max-w-4xl">
          {/* Vertical Glowing Spine (visible on desktop) */}
          <div className="absolute left-4 md:left-1/2 top-4 bottom-4 w-0.5 -translate-x-1/2 bg-gradient-to-b from-cyan-400 via-indigo-500 to-purple-600 shadow-[0_0_12px_rgba(99,102,241,0.5)]" />

          {/* Timeline Items */}
          <div className="space-y-8 sm:space-y-12">
            {filteredEvents.map((item, index) => {
              const isEven = index % 2 === 0;
              const isRevealed = revealedIndices.includes(index);

              return (
                <div
                  key={`${item.title}-${index}`}
                  className={`relative flex flex-col md:flex-row items-start transition-all duration-700 ease-out ${
                    isRevealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
                  } ${isEven ? 'md:flex-row' : 'md:flex-row-reverse'}`}
                >
                  {/* Content Card Side */}
                  <div className={`pl-10 md:pl-0 md:w-1/2 md:px-8 w-full min-w-0 ${!isEven ? 'md:translate-x-8' : ''}`}>
                    <article className="group relative overflow-hidden rounded-3xl border border-white/10 bg-dark-900/70 p-5 sm:p-7 backdrop-blur-xl shadow-glass transition-all duration-300 hover:-translate-y-2 hover:border-indigo-500/50 hover:shadow-card-hover">
                      
                      {/* Top Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-mono font-semibold text-cyan-300">
                          <FaCalendarAlt className="text-[10px]" />
                          {item.range}
                        </span>
                        <span className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                          {item.badge}
                        </span>
                      </div>

                      {/* Title */}
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white group-hover:text-cyan-300 transition-colors">
                        {item.title}
                      </h3>

                      {/* Institution & Location */}
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-indigo-300 font-medium">
                        <span className="flex items-center gap-1">
                          {item.type === 'experience' ? <FaBriefcase /> : <FaGraduationCap />}
                          {item.institution}
                        </span>
                        <span className="flex items-center gap-1 text-slate-400">
                          <FaMapMarkerAlt />
                          {item.location}
                        </span>
                      </div>

                      {/* Description */}
                      <p className="mt-3.5 text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
                        {item.description}
                      </p>
                    </article>
                  </div>

                  {/* Center Node Pin */}
                  <div className="absolute left-4 md:left-1/2 top-6 -translate-x-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full border-2 border-cyan-400 bg-dark-950 shadow-[0_0_16px_#22d3ee] transition-transform duration-300 hover:scale-125">
                    {item.type === 'experience' ? (
                      <FaBriefcase className="text-xs text-cyan-300" />
                    ) : (
                      <FaGraduationCap className="text-xs text-indigo-300" />
                    )}
                  </div>

                  {/* Empty Spacer Side on Desktop */}
                  <div className="hidden md:block md:w-1/2" />
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </section>
  );
}
