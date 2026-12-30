import { useState, useRef, useEffect } from 'react';
import { FaGraduationCap, FaBriefcase, FaCalendarAlt, FaMapMarkerAlt, FaDownload, FaPrint, FaChevronDown, FaChevronUp } from 'react-icons/fa';
import SectionHeading from './SectionHeading';
import { RESUME_DOWNLOAD_LINK_PROPS } from '../services/resumeDownload.js';
import { RESUME_PRINT_BUTTON_PROPS, triggerResumePrint } from '../services/resumePrint.js';
import {
  getTimelineEventKey,
  sortTimelineChronologically,
  timelineEvents,
  toggleTimelineDetails,
} from './resumeTimeline.js';

const chronologicalTimelineEvents = sortTimelineChronologically(timelineEvents);

export default function ResumeSection() {
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'experience' | 'education'
  const [revealedEventKeys, setRevealedEventKeys] = useState([]);
  const [expandedDetails, setExpandedDetails] = useState({});
  const timelineRef = useRef(null);

  const filteredEvents = activeTab === 'all'
    ? chronologicalTimelineEvents
    : chronologicalTimelineEvents.filter((event) => event.type === activeTab);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      setRevealedEventKeys(chronologicalTimelineEvents.map(getTimelineEventKey));
      return undefined;
    }

    let revealTimers = [];
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          revealTimers = chronologicalTimelineEvents.map((event, index) => setTimeout(() => {
            const eventKey = getTimelineEventKey(event);
            setRevealedEventKeys((previous) => (previous.includes(eventKey) ? previous : [...previous, eventKey]));
          }, index * 220));
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );

    if (timelineRef.current) observer.observe(timelineRef.current);
    return () => {
      observer.disconnect();
      revealTimers.forEach(clearTimeout);
    };
  }, []);

  return (
    <section id="resume" className="relative py-16 sm:py-32 overflow-hidden">
      {/* Background Glows */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[350px] bg-indigo-600/10 blur-[150px] pointer-events-none rounded-full" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        {/* Print-only applicant header */}
        <div className="resume-print-header hidden">
          <p className="font-display text-xl font-bold text-slate-900">Rita Akter Laboni</p>
          <p className="mt-0.5 text-xs font-medium text-slate-600">
            MERN Stack &amp; Frontend Developer &middot; ritaakterlaboni4@gmail.com &middot; Demra, Dhaka, Bangladesh
          </p>
        </div>

        {/* Section Heading */}
        <SectionHeading
          eyebrow="04. Experience & Education"
          title="My Academic &"
          highlight="Professional Journey"
          description="A timeline of continuous learning, hands-on frontend engineering, and academic achievements shaping my developer career."
          center={true}
        />

        {/* Tab Filters */}
        <div className="resume-no-print mb-10 sm:mb-12 flex items-center justify-center gap-2">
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
        <div ref={timelineRef} className="resume-timeline-container relative mx-auto max-w-4xl">
          {/* Vertical Glowing Spine (visible on desktop) */}
          <div className="resume-timeline-spine absolute left-4 md:left-1/2 top-4 bottom-4 w-0.5 -translate-x-1/2 bg-gradient-to-b from-cyan-400 via-indigo-500 to-purple-600 shadow-[0_0_12px_rgba(99,102,241,0.5)]" />

          {/* Timeline Items */}
          <div className="resume-timeline-list space-y-8 sm:space-y-12">
            {filteredEvents.map((item, index) => {
              const isEven = index % 2 === 0;
              const eventKey = getTimelineEventKey(item);
              const detailsId = `${eventKey}-details`;
              const isExpanded = Boolean(expandedDetails[eventKey]);
              const isRevealed = revealedEventKeys.includes(eventKey);

              return (
                <div
                  key={`${item.title}-${index}`}
                  className={`resume-timeline-item relative flex flex-col md:flex-row items-start transition-all duration-700 ease-out ${
                    isRevealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
                  } ${isEven ? 'md:flex-row' : 'md:flex-row-reverse'}`}
                >
                  {/* Content Card Side */}
                  <div className={`w-full min-w-0 pl-10 md:w-1/2 ${isEven ? 'md:pl-0 md:pr-8' : 'md:pl-8 md:pr-0'}`}>
                    <article className="resume-timeline-card group relative overflow-hidden rounded-3xl border border-white/10 bg-dark-900/70 p-5 sm:p-7 backdrop-blur-xl shadow-glass transition-all duration-300 hover:-translate-y-1.5 hover:border-indigo-500/40 hover:shadow-card-hover">
                      
                      {/* Top Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <span className="resume-timeline-badge inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-mono font-semibold text-cyan-300">
                          <FaCalendarAlt className="text-[10px]" />
                          {item.range}
                        </span>
                        <span className="resume-timeline-pill rounded-lg border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                          {item.badge}
                        </span>
                      </div>

                      {/* Title */}
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white group-hover:text-indigo-300 transition-colors">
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

                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={detailsId}
                        aria-label={`${isExpanded ? 'Hide' : 'Show'} details for ${item.title}`}
                        onClick={() => setExpandedDetails((current) => toggleTimelineDetails(current, eventKey))}
                        className="resume-no-print mt-4 inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-xs font-semibold text-indigo-200 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
                      >
                        <span>{isExpanded ? 'Hide details' : 'Show details'}</span>
                        {isExpanded ? <FaChevronUp aria-hidden="true" className="text-[10px]" /> : <FaChevronDown aria-hidden="true" className="text-[10px]" />}
                      </button>

                      <div id={detailsId} className="resume-timeline-details" hidden={!isExpanded}>
                        <p className="mt-3.5 text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
                          {item.description}
                        </p>
                      </div>
                    </article>
                  </div>

                  {/* Center Node Pin */}
                  <div className="timeline-node absolute left-4 md:left-1/2 top-6 -translate-x-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full border-2 border-indigo-400 bg-dark-950 transition-transform duration-300 hover:scale-110">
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

        {/* Resume Actions */}
        <div className="resume-no-print mt-10 sm:mt-12 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <a
            {...RESUME_DOWNLOAD_LINK_PROPS}
            className="inline-flex min-h-11 items-center justify-center gap-2.5 rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-6 py-3 text-xs sm:text-sm font-semibold text-indigo-100 backdrop-blur-md transition-all duration-300 hover:bg-indigo-500/20 hover:border-indigo-400/50 hover:text-white active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          >
            <FaDownload className="text-xs shrink-0" aria-hidden="true" />
            <span>Download Resume</span>
          </a>

          <button
            {...RESUME_PRINT_BUTTON_PROPS}
            onClick={() => triggerResumePrint()}
            className="inline-flex min-h-11 items-center justify-center gap-2.5 rounded-xl border border-white/15 bg-white/5 px-6 py-3 text-xs sm:text-sm font-semibold text-slate-200 backdrop-blur-md transition-all duration-300 hover:bg-white/10 hover:border-indigo-400/50 hover:text-white active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          >
            <FaPrint className="text-xs shrink-0" aria-hidden="true" />
            <span>Print Resume</span>
          </button>
        </div>

      </div>
    </section>
  );
}
