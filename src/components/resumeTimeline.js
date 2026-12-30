export const timelineEvents = [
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

export function getTimelineStartYear(event) {
  const match = String(event?.range ?? '').match(/\b(?:19|20)\d{2}\b/);
  return match ? Number(match[0]) : null;
}

export function sortTimelineChronologically(events) {
  return events
    .map((event, originalIndex) => ({ event, originalIndex, startYear: getTimelineStartYear(event) }))
    .sort((left, right) => {
      if (left.startYear === null && right.startYear !== null) return 1;
      if (left.startYear !== null && right.startYear === null) return -1;
      return (right.startYear ?? 0) - (left.startYear ?? 0) || left.originalIndex - right.originalIndex;
    })
    .map(({ event }) => event);
}

export function getTimelineEventKey(event) {
  return `${event.type}-${event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

export function toggleTimelineDetails(expandedByKey, eventKey) {
  return { ...expandedByKey, [eventKey]: !expandedByKey[eventKey] };
}
