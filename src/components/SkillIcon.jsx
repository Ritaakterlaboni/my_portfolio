import {
  FaBootstrap,
  FaCode,
  FaCss3Alt,
  FaDatabase,
  FaDocker,
  FaFigma,
  FaGitAlt,
  FaGithub,
  FaGlobe,
  FaHtml5,
  FaJs,
  FaLinux,
  FaNodeJs,
  FaPython,
  FaReact,
  FaServer,
  FaTools,
} from 'react-icons/fa';
import {
  SiExpress,
  SiFirebase,
  SiGraphql,
  SiMongodb,
  SiNextdotjs,
  SiPostgresql,
  SiPostman,
  SiRedux,
  SiTailwindcss,
  SiTypescript,
  SiVite,
} from 'react-icons/si';

const SKILL_ICON_COMPONENTS = {
  react: FaReact,
  reactjs: FaReact,
  javascript: FaJs,
  js: FaJs,
  typescript: SiTypescript,
  ts: SiTypescript,
  'tailwind-css': SiTailwindcss,
  tailwindcss: SiTailwindcss,
  html5: FaHtml5,
  html: FaHtml5,
  css3: FaCss3Alt,
  css: FaCss3Alt,
  bootstrap: FaBootstrap,
  nextjs: SiNextdotjs,
  'next-js': SiNextdotjs,
  redux: SiRedux,
  nodejs: FaNodeJs,
  'node-js': FaNodeJs,
  node: FaNodeJs,
  express: SiExpress,
  expressjs: SiExpress,
  mongodb: SiMongodb,
  firebase: SiFirebase,
  postgresql: SiPostgresql,
  postgres: SiPostgresql,
  graphql: SiGraphql,
  python: FaPython,
  git: FaGitAlt,
  github: FaGithub,
  vite: SiVite,
  postman: SiPostman,
  docker: FaDocker,
  figma: FaFigma,
  linux: FaLinux,
  code: FaCode,
  database: FaDatabase,
  server: FaServer,
  tools: FaTools,
  globe: FaGlobe,
};

const CATEGORY_ICON_COMPONENTS = {
  frontend: FaCode,
  backend: FaDatabase,
  tools: FaTools,
};

export function resolveSkillIconComponent({ iconKey = '', category = '' } = {}) {
  const normalizedKey = String(iconKey ?? '').trim().toLowerCase();
  if (normalizedKey && SKILL_ICON_COMPONENTS[normalizedKey]) {
    return SKILL_ICON_COMPONENTS[normalizedKey];
  }
  const normalizedCategory = String(category ?? '').trim().toLowerCase();
  return CATEGORY_ICON_COMPONENTS[normalizedCategory] || FaCode;
}

export function SkillIcon({ iconKey = '', category = '', className = '' }) {
  const IconComponent = resolveSkillIconComponent({ iconKey, category });
  return <IconComponent className={className} aria-hidden="true" />;
}

export function SkillCategoryIcon({ category = '', className = '' }) {
  const normalizedCategory = String(category ?? '').trim().toLowerCase();
  const IconComponent = CATEGORY_ICON_COMPONENTS[normalizedCategory] || FaCode;
  return <IconComponent className={className} aria-hidden="true" />;
}
