// Exact copy of the preserved public portfolio skill records. Keep this
// migration source self-contained so the backend does not depend on frontend
// source files at runtime.
export const SKILL_SEED_RECORDS = Object.freeze([
  { name: 'React.js', category: 'frontend', proficiency: 90, displayOrder: 0, description: 'Components, Hooks, State Management & SPA Routing', iconKey: 'react', color: '#61dafb', progressColor: '#38bdf8', active: true },
  { name: 'JavaScript (ES6+)', category: 'frontend', proficiency: 88, displayOrder: 1, description: 'Async/Await, DOM Manipulation, Closures, APIs', iconKey: 'javascript', color: '#f7df1e', progressColor: '#eab308', active: true },
  { name: 'Tailwind CSS', category: 'frontend', proficiency: 92, displayOrder: 2, description: 'Modern Utility-First Design, Glassmorphism & Custom Themes', iconKey: 'tailwind-css', color: '#38bdf8', progressColor: '#06b6d4', active: true },
  { name: 'HTML5', category: 'frontend', proficiency: 95, displayOrder: 3, description: 'Semantic Markup, Accessibility & SEO Optimization', iconKey: 'html5', color: '#e34f26', progressColor: '#f97316', active: true },
  { name: 'CSS3', category: 'frontend', proficiency: 90, displayOrder: 4, description: 'Flexbox, CSS Grid, Keyframe Animations & Responsive Layouts', iconKey: 'css3', color: '#1572b6', progressColor: '#2563eb', active: true },
  { name: 'Bootstrap', category: 'frontend', proficiency: 85, displayOrder: 5, description: 'Grid Systems, Rapid Prototyping & Reusable Components', iconKey: 'bootstrap', color: '#7952b3', progressColor: '#8b5cf6', active: true },
  { name: 'Node.js', category: 'backend', proficiency: 82, displayOrder: 6, description: 'Event-Driven Server Runtime & REST Microservices', iconKey: 'nodejs', color: '#68a063', progressColor: '#22c55e', active: true },
  { name: 'Express.js', category: 'backend', proficiency: 85, displayOrder: 7, description: 'Middleware, Routing & Server-Side API Architecture', iconKey: 'express', color: '#ffffff', progressColor: '#64748b', active: true },
  { name: 'MongoDB', category: 'backend', proficiency: 84, displayOrder: 8, description: 'NoSQL Database, Schema Design, Aggregations & Mongoose', iconKey: 'mongodb', color: '#47a248', progressColor: '#10b981', active: true },
  { name: 'Firebase', category: 'backend', proficiency: 80, displayOrder: 9, description: 'Authentication, Firestore Real-Time DB & Hosting', iconKey: 'firebase', color: '#ffca28', progressColor: '#eab308', active: true },
  { name: 'Git', category: 'tools', proficiency: 88, displayOrder: 10, description: 'Version Control, Branching, Merging & Rebase', iconKey: 'git', color: '#f05032', progressColor: '#ef4444', active: true },
  { name: 'GitHub', category: 'tools', proficiency: 90, displayOrder: 11, description: 'Remote Repositories, Pull Requests & Code Collaboration', iconKey: 'github', color: '#c9d1d9', progressColor: '#6366f1', active: true },
  { name: 'Vite', category: 'tools', proficiency: 88, displayOrder: 12, description: 'Next-Gen Frontend Tooling & Fast HMR Bundling', iconKey: 'vite', color: '#646cff', progressColor: '#a855f7', active: true },
  { name: 'Postman', category: 'tools', proficiency: 85, displayOrder: 13, description: 'API Testing, Endpoint Mocking & Documentation', iconKey: 'postman', color: '#ff6c37', progressColor: '#ec4899', active: true },
]);

export const SKILL_SEED_FIELDS = Object.freeze([
  'name',
  'category',
  'proficiency',
  'displayOrder',
  'description',
  'iconKey',
  'color',
  'progressColor',
  'active',
]);
