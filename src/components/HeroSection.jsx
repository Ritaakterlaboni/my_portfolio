import { FaGithub, FaLinkedinIn, FaFacebookF, FaEnvelope, FaCode, FaArrowRight } from 'react-icons/fa';
import { SiReact, SiTailwindcss, SiNodedotjs, SiMongodb } from 'react-icons/si';
import TypewriterEffect from './TypewriterEffect';

const roles = [
  'MERN Stack Developer.',
  'Frontend Engineer.',
  'React.js Specialist.',
  'UI/UX Designer.',
];

export default function HeroSection() {
  return (
    <section id="home" className="relative min-h-screen flex items-center pt-28 pb-16 sm:pb-24 overflow-hidden mesh-bg">
      {/* Background Glowing Ambient Orbs */}
      <div className="absolute top-20 left-10 w-[450px] h-[450px] rounded-full bg-blue-600/15 blur-[130px] pointer-events-none animate-pulse-glow" />
      <div className="absolute bottom-10 right-10 w-[500px] h-[500px] rounded-full bg-purple-600/15 blur-[140px] pointer-events-none animate-float-slow" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] rounded-full bg-indigo-600/10 blur-[150px] pointer-events-none" />

      {/* Grid Pattern Overlay */}
      <div className="absolute inset-0 grid-bg opacity-40 pointer-events-none" />

      <div className="relative mx-auto w-[min(1240px,92%)] z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          
          {/* Left Column: Intro Content */}
          <div className="lg:col-span-7 flex flex-col items-start">
            {/* Availability Pill */}
            <div className="inline-flex items-center gap-2.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)] mb-6 backdrop-blur-md">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span>Available for Full-time Roles & Contracts</span>
            </div>

            {/* Greeting */}
            <p className="font-mono text-sm sm:text-base font-semibold uppercase tracking-[0.25em] text-cyan-400 mb-2">
              Hello World, I'm
            </p>

            {/* Main Headline */}
            <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-[1.08] mb-4">
              Rita Akter <br />
              <span className="gradient-text">Laboni.</span>
            </h1>

            {/* Dynamic Typewriter Heading with Zero Layout Shift */}
            <div className="flex flex-wrap items-baseline gap-x-2.5 text-lg sm:text-2xl lg:text-3xl font-semibold text-slate-300 min-h-[44px]">
              <span className="text-slate-400 shrink-0">Creative</span>
              <TypewriterEffect
                roles={roles}
                typeSpeed={85}
                deleteSpeed={42}
                pauseEnd={2000}
                pauseStart={360}
                className="border-b-2 border-indigo-500/80 pb-0.5"
              />
            </div>

            {/* Professional Summary */}
            <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl font-normal">
              Passionate <strong className="text-white font-semibold">MERN Stack & Frontend Developer</strong> dedicated to engineering intuitive, high-performance web applications. I transform complex problems and Figma ideas into pixel-perfect, accessible digital products with modern React, Tailwind CSS, and Node.js.
            </p>

            {/* Action Buttons */}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href="#portfolio"
                className="group inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-7 py-3.5 text-sm font-semibold text-white shadow-glow-indigo transition-all duration-300 hover:scale-105 hover:from-blue-500 hover:to-purple-500 active:scale-95"
              >
                <span>View Selected Works</span>
                <FaArrowRight className="text-xs transition-transform duration-300 group-hover:translate-x-1" />
              </a>

              <a
                href="#contact"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-slate-200 backdrop-blur-md transition-all duration-300 hover:bg-white/10 hover:border-white/30 hover:text-white"
              >
                <span>Get in Touch</span>
              </a>
            </div>

            {/* Social Links & Highlights */}
            <div className="mt-10 pt-8 border-t border-white/10 w-full flex flex-wrap items-center justify-between gap-6">
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono uppercase tracking-wider text-slate-400">Connect:</span>
                <a
                  href="https://github.com/Ritaakterlaboni/"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="GitHub Profile"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-dark-900/80 text-slate-300 transition-all hover:border-indigo-500 hover:bg-indigo-600 hover:text-white hover:scale-110"
                >
                  <FaGithub className="text-base" />
                </a>
                <a
                  href="https://www.linkedin.com/in/rita-akter-laboni-56a66237a/"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="LinkedIn Profile"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-dark-900/80 text-slate-300 transition-all hover:border-indigo-500 hover:bg-indigo-600 hover:text-white hover:scale-110"
                >
                  <FaLinkedinIn className="text-base" />
                </a>
                <a
                  href="https://www.facebook.com/Rita Akter"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook Profile"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-dark-900/80 text-slate-300 transition-all hover:border-indigo-500 hover:bg-indigo-600 hover:text-white hover:scale-110"
                >
                  <FaFacebookF className="text-base" />
                </a>
                <a
                  href="mailto:ritaakterlaboni4@gmail.com"
                  aria-label="Send Email"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-dark-900/80 text-slate-300 transition-all hover:border-indigo-500 hover:bg-indigo-600 hover:text-white hover:scale-110"
                >
                  <FaEnvelope className="text-base" />
                </a>
              </div>

              {/* Quick Tech Pill Stack */}
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-dark-900/80 px-2.5 py-1 text-xs text-slate-300">
                  <SiReact className="text-[#61dafb]" /> React
                </span>
                <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-dark-900/80 px-2.5 py-1 text-xs text-slate-300">
                  <SiTailwindcss className="text-[#38bdf8]" /> Tailwind
                </span>
                <span className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-dark-900/80 px-2.5 py-1 text-xs text-slate-300">
                  <SiNodedotjs className="text-[#68a063]" /> Node
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Creative Interactive Developer Studio Showcase */}
          <div className="lg:col-span-5 relative flex justify-center">
            {/* Glowing Backdrop Frame */}
            <div className="relative w-full max-w-[460px]">
              
              {/* Outer Glass Card */}
              <div className="relative rounded-3xl border border-white/15 bg-gradient-to-b from-dark-850/90 to-dark-950/95 p-6 backdrop-blur-2xl shadow-glass">
                
                {/* Window Header */}
                <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-5">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full bg-rose-500/80" />
                    <span className="h-3 w-3 rounded-full bg-amber-500/80" />
                    <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
                    <span className="ml-2 font-mono text-[11px] text-slate-400">rita-developer-profile.tsx</span>
                  </div>
                  <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-300">
                    v2.5.0
                  </span>
                </div>

                {/* Profile Visual Banner */}
                <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-950/60 via-dark-900 to-purple-950/60 p-5 mb-5">
                  <div className="flex items-center gap-4">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border-2 border-indigo-400/50 bg-dark-950 shadow-glow-indigo">
                      <img
                        src="/images/mylogo-removebg-preview.png"
                        alt="Rita Akter Laboni Logo"
                        className="h-full w-full object-contain p-1"
                      />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-white">Rita Akter Laboni</h2>
                      <p className="text-xs text-slate-300 mt-0.5">B.Sc. in Computer Science & Eng.</p>
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] font-mono text-cyan-300">
                        <FaCode className="text-indigo-400" />
                        <span>Frontend & MERN Engineer</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Simulated Code Snippet */}
                <div className="rounded-xl border border-white/5 bg-dark-950/90 p-4 font-mono text-xs leading-relaxed shadow-inner">
                  <div className="text-slate-400">
                    <span className="text-purple-400">const</span> developer = {'{'}
                  </div>
                  <div className="pl-4 text-slate-300">
                    <span className="text-indigo-300">name</span>: <span className="text-emerald-300">'Rita Akter Laboni'</span>,
                  </div>
                  <div className="pl-4 text-slate-300">
                    <span className="text-indigo-300">coreStack</span>: [<span className="text-emerald-300">'React'</span>, <span className="text-emerald-300">'Node'</span>, <span className="text-emerald-300">'MongoDB'</span>],
                  </div>
                  <div className="pl-4 text-slate-300">
                    <span className="text-indigo-300">passion</span>: <span className="text-cyan-300">'Building Ultra-Modern UI/UX'</span>,
                  </div>
                  <div className="pl-4 text-slate-300">
                    <span className="text-indigo-300">status</span>: <span className="text-emerald-400">'Ready for Impact'</span>
                  </div>
                  <div className="text-slate-400">{'}'};</div>
                </div>

                {/* Floating Micro Feature Cards */}
                <div className="mt-5 grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-xl border border-white/5 bg-white/[0.03] p-3 backdrop-blur-sm">
                    <div className="font-display text-xl font-bold text-white">12+</div>
                    <div className="text-[11px] text-slate-400">Personal Projects</div>
                  </div>
                  <div className="rounded-xl border border-white/5 bg-white/[0.03] p-3 backdrop-blur-sm">
                    <div className="font-display text-xl font-bold text-cyan-300">73+</div>
                    <div className="text-[11px] text-slate-400">GitHub Repos</div>
                  </div>
                </div>
              </div>

              {/* Decorative Floating Tech Badges */}
              <div className="absolute -top-5 -right-4 rounded-2xl border border-indigo-500/40 bg-dark-900/90 p-3 shadow-glow-indigo backdrop-blur-xl animate-float-slow">
                <SiReact className="text-2xl text-[#61dafb]" />
              </div>
              <div className="absolute -bottom-4 -left-4 rounded-2xl border border-purple-500/40 bg-dark-900/90 p-3 shadow-glow-purple backdrop-blur-xl animate-float-reverse">
                <SiMongodb className="text-2xl text-[#47a248]" />
              </div>

            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
