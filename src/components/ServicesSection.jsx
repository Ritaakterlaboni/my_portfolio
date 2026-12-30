import {
  FaLaptopCode,
  FaServer,
  FaFigma,
  FaRocket,
  FaShieldAlt,
  FaHeadset,
  FaArrowRight,
} from 'react-icons/fa';
import SectionHeading from './SectionHeading';

const services = [
  {
    icon: <FaLaptopCode />,
    title: 'Frontend Development',
    category: 'React & UI Architecture',
    text: 'Building responsive, accessible, and ultra-fast user interfaces using React, Tailwind CSS, and modern JavaScript with smooth micro-interactions.',
    tags: ['React.js', 'Tailwind CSS', 'Vite', 'SPA'],
    glow: 'from-blue-600/20 to-cyan-600/10',
  },
  {
    icon: <FaServer />,
    title: 'Full-Stack MERN Solutions',
    category: 'Backend & Database',
    text: 'Developing end-to-end web applications with Express.js, Node.js, and MongoDB. Secure RESTful API endpoints, CRUD operations, and authentication.',
    tags: ['Node.js', 'Express.js', 'MongoDB', 'REST API'],
    glow: 'from-indigo-600/20 to-purple-600/10',
  },
  {
    icon: <FaFigma />,
    title: 'Figma to Pixel-Perfect Code',
    category: 'Design Engineering',
    text: 'Transforming complex Figma wireframes and UI designs into clean, modular, mobile-first code with flawless accuracy across all device screen sizes.',
    tags: ['Figma', 'Pixel Perfect', 'Responsive', 'CSS Grid'],
    glow: 'from-purple-600/20 to-pink-600/10',
  },
  {
    icon: <FaRocket />,
    title: 'Performance & SEO Optimization',
    category: 'Speed & Standards',
    text: 'Auditing and optimizing web apps for blazing load speeds, semantic HTML5 structure, clean SEO metadata, and high Google Lighthouse scores.',
    tags: ['Core Web Vitals', 'SEO', 'Semantic HTML', 'Minification'],
    glow: 'from-cyan-600/20 to-emerald-600/10',
  },
  {
    icon: <FaShieldAlt />,
    title: 'Clean Architecture & Refactoring',
    category: 'Code Quality',
    text: 'Writing documented, scalable, and modular codebases that are easy to maintain, extend, and collaborate on in team Git repositories.',
    tags: ['Clean Code', 'Modular CSS', 'Scalability', 'Git'],
    glow: 'from-emerald-600/20 to-teal-600/10',
  },
  {
    icon: <FaHeadset />,
    title: 'Ongoing Support & Integration',
    category: 'Reliable Delivery',
    text: 'Dependable communication, bug fixing, third-party API integration, continuous refinement, and client satisfaction from concept to deployment.',
    tags: ['Bug Fixing', 'API Integration', 'Consulting', '24/7 Delivery'],
    glow: 'from-blue-600/20 to-indigo-600/10',
  },
];

export default function ServicesSection() {
  return (
    <section id="services" className="relative py-16 sm:py-32 overflow-hidden">
      {/* Background Glows */}
      <div className="absolute top-1/4 left-10 w-[450px] h-[450px] bg-purple-600/10 blur-[140px] pointer-events-none rounded-full" />
      <div className="absolute bottom-10 right-10 w-[450px] h-[450px] bg-blue-600/10 blur-[140px] pointer-events-none rounded-full" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        {/* Section Heading */}
        <SectionHeading
          eyebrow="03. My Capabilities"
          title="Services &"
          highlight="Expertise"
          description="High-impact engineering solutions tailored to build seamless user journeys, robust web apps, and modern digital identities."
          center={true}
        />

        {/* Services Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-8">
          {services.map((service, index) => (
            <article
              key={service.title}
              className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/10 bg-dark-900/70 p-6 sm:p-8 backdrop-blur-xl shadow-glass transition-all duration-500 hover:-translate-y-2.5 hover:border-indigo-500/50 hover:shadow-card-hover"
            >
              {/* Subtle Card Ambient Background Gradient */}
              <div
                className={`absolute inset-0 bg-gradient-to-br ${service.glow} opacity-0 transition-opacity duration-500 group-hover:opacity-100 pointer-events-none`}
              />

              <div className="relative z-10">
                {/* Card Header: Icon & Index */}
                <div className="flex items-center justify-between mb-6">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-dark-950 text-2xl text-cyan-400 shadow-glow-indigo transition-transform duration-300 group-hover:scale-110 group-hover:text-white group-hover:bg-indigo-600">
                    {service.icon}
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-400">
                    0{index + 1}.
                  </span>
                </div>

                {/* Subtitle / Category */}
                <span className="text-[11px] font-mono uppercase tracking-wider text-indigo-300">
                  {service.category}
                </span>

                {/* Service Title */}
                <h3 className="mt-1 font-display text-xl font-bold text-white transition-colors group-hover:text-indigo-300">
                  {service.title}
                </h3>

                {/* Description */}
                <p className="mt-3 text-sm leading-relaxed text-slate-300 font-normal">
                  {service.text}
                </p>
              </div>

              {/* Tags and Action */}
              <div className="relative z-10 mt-6 pt-5 border-t border-white/10">
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {service.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-white/5 bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-slate-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <a
                  href="#contact"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 transition-colors group-hover:text-indigo-300"
                >
                  <span>Discuss This Service</span>
                  <FaArrowRight className="text-[10px] transition-transform duration-300 group-hover:translate-x-1" />
                </a>
              </div>
            </article>
          ))}
        </div>

      </div>
    </section>
  );
}
