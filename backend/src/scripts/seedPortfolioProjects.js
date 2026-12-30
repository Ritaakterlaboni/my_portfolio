import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { configureLocalDnsWorkaround } from '../config/dns.js';

dotenv.config();
configureLocalDnsWorkaround();

const CONFIRMATION_FLAG = '--confirm-seed-projects';
const uri = process.env.MONGODB_URI?.trim();

function getDatabaseName(connectionString) {
  if (typeof connectionString !== 'string') return '';
  const scheme = connectionString.match(/^mongodb(?:\+srv)?:\/\//i)?.[0];
  if (!scheme) return '';
  const slashIndex = connectionString.indexOf('/', scheme.length);
  if (slashIndex < 0) return '';
  const encodedName = connectionString.slice(slashIndex + 1).split(/[?#]/, 1)[0];
  try {
    return decodeURIComponent(encodedName);
  } catch {
    return '';
  }
}

const baseDatabaseName = getDatabaseName(uri);
const projectRecords = [
  {
    title: 'Orebi E-Commerce Platform',
    slug: 'orebi-e-commerce-platform',
    shortDescription: 'A comprehensive modern e-commerce storefront with dynamic product filtering, cart drawer, live price calculation, and responsive mobile-first UX.',
    description: 'A comprehensive modern e-commerce storefront with dynamic product filtering, cart drawer, live price calculation, and responsive mobile-first UX.',
    category: 'E-commerce',
    tags: ['React', 'Tailwind CSS', 'Redux', 'Vite'],
    technologies: ['React', 'Tailwind CSS', 'Redux', 'Vite'],
    thumbnail: { url: '/images/Screenshot (46).png', altText: 'Orebi E-Commerce Platform' },
    liveUrl: 'https://orebi-ecom-theta.vercel.app/',
    githubUrl: 'https://github.com/Ritaakterlaboni/OrebiEcom',
    featured: true,
    displayOrder: 0,
    status: 'published',
  },
  {
    title: 'Cyber Security Intelligence Portal',
    slug: 'cyber-security-intelligence-portal',
    shortDescription: 'High-tech cybersecurity web portal with interactive threat protection showcase, futuristic dark UI, and smooth responsive architecture.',
    description: 'High-tech cybersecurity web portal with interactive threat protection showcase, futuristic dark UI, and smooth responsive architecture.',
    category: 'Web Design',
    tags: ['React', 'Tailwind CSS', 'Vite', 'Modern UI'],
    technologies: ['React', 'Tailwind CSS', 'Vite', 'Modern UI'],
    thumbnail: { url: '/images/Screenshot (43).png', altText: 'Cyber Security Intelligence Portal' },
    liveUrl: 'https://cyber-security-gold.vercel.app/',
    githubUrl: 'https://github.com/Ritaakterlaboni/',
    featured: true,
    displayOrder: 1,
    status: 'published',
  },
  {
    title: 'Furnior Luxury Furniture & Decor',
    slug: 'furnior-luxury-furniture-decor',
    shortDescription: 'Elegant online furniture and interior decor showcase with catalog browsing, interactive filtering, and clean minimalist aesthetics.',
    description: 'Elegant online furniture and interior decor showcase with catalog browsing, interactive filtering, and clean minimalist aesthetics.',
    category: 'Graphic Design',
    tags: ['HTML5', 'CSS3', 'Bootstrap 5', 'JavaScript'],
    technologies: ['HTML5', 'CSS3', 'Bootstrap 5', 'JavaScript'],
    thumbnail: { url: '/images/Screenshot (45).png', altText: 'Furnior Luxury Furniture & Decor' },
    liveUrl: 'https://ritaakterlaboni.github.io/Furnior/',
    githubUrl: 'https://github.com/Ritaakterlaboni/Furnior',
    featured: true,
    displayOrder: 2,
    status: 'published',
  },
  {
    title: 'Jera Creative Agency & Portfolio',
    slug: 'jera-creative-agency-portfolio',
    shortDescription: 'Creative digital agency and portfolio website featuring sleek typography, responsive grid layouts, and interactive client showcase sections.',
    description: 'Creative digital agency and portfolio website featuring sleek typography, responsive grid layouts, and interactive client showcase sections.',
    category: 'Web Design',
    tags: ['HTML5', 'CSS3', 'JavaScript', 'Responsive'],
    technologies: ['HTML5', 'CSS3', 'JavaScript', 'Responsive'],
    thumbnail: { url: '/images/Screenshot (41).png', altText: 'Jera Creative Agency & Portfolio' },
    liveUrl: 'https://ritaakterlaboni.github.io/Jera_protfolio/',
    githubUrl: 'https://github.com/Ritaakterlaboni/Jera_protfolio',
    featured: false,
    displayOrder: 3,
    status: 'published',
  },
  {
    title: 'Orebi Brand Retail Experience',
    slug: 'orebi-brand-retail-experience',
    shortDescription: 'High-converting luxury retail storefront built with responsive grid systems, rich product showcases, and seamless shopping micro-interactions.',
    description: 'High-converting luxury retail storefront built with responsive grid systems, rich product showcases, and seamless shopping micro-interactions.',
    category: 'E-commerce',
    tags: ['React', 'Tailwind CSS', 'JavaScript', 'REST API'],
    technologies: ['React', 'Tailwind CSS', 'JavaScript', 'REST API'],
    thumbnail: { url: '/images/Screenshot (48).png', altText: 'Orebi Brand Retail Experience' },
    liveUrl: 'https://orebi-ecom-theta.vercel.app/',
    githubUrl: 'https://github.com/Ritaakterlaboni/OrebiEcom',
    featured: false,
    displayOrder: 4,
    status: 'published',
  },
  {
    title: 'Orebi Modern Web Store',
    slug: 'orebi-modern-web-store',
    shortDescription: 'End-to-end shopping application featuring interactive category navigation, wishlist management, robust state handling, and mobile-optimized checkout.',
    description: 'End-to-end shopping application featuring interactive category navigation, wishlist management, robust state handling, and mobile-optimized checkout.',
    category: 'E-commerce',
    tags: ['React', 'Tailwind CSS', 'Node.js', 'Vite'],
    technologies: ['React', 'Tailwind CSS', 'Node.js', 'Vite'],
    thumbnail: { url: '/images/Screenshot (49).png', altText: 'Orebi Modern Web Store' },
    liveUrl: 'https://orebi-ecom-theta.vercel.app/',
    githubUrl: 'https://github.com/Ritaakterlaboni/OrebiEcom',
    featured: false,
    displayOrder: 5,
    status: 'published',
  },
];

function isSafeDevelopmentTarget() {
  return process.env.NODE_ENV === 'development'
    && Boolean(uri)
    && /^[a-z\d_-]{1,63}$/i.test(baseDatabaseName)
    && /portfolio/i.test(baseDatabaseName)
    && !/prod(?:uction)?/i.test(baseDatabaseName);
}

const args = process.argv.slice(2);
if (args.length !== 1 || args[0] !== CONFIRMATION_FLAG) {
  console.error(`Project seed refused. Use ${CONFIRMATION_FLAG} only after reviewing the recovered records and target configuration.`);
  process.exitCode = 1;
} else if (!isSafeDevelopmentTarget()) {
  console.error('Project seed refused: the configured target is not a verified development portfolio database.');
  process.exitCode = 1;
} else {
  try {
    const { connectDB, disconnectDB } = await import('../config/db.js');
    const Project = (await import('../models/Project.js')).default;
    await connectDB();

    if (
      mongoose.connection.name !== baseDatabaseName
      || mongoose.connection.db?.databaseName !== baseDatabaseName
    ) {
      throw new Error('Database target verification failed.');
    }

    await Project.init();
    const slugs = projectRecords.map(({ slug }) => slug);
    const existing = await Project.find({ slug: { $in: slugs } }).select('slug status').lean();
    const existingBySlug = new Map(existing.map((project) => [project.slug, project.status]));
    const unpublishedConflicts = existing.filter((project) => project.status !== 'published');
    if (unpublishedConflicts.length) {
      console.error(`Project seed stopped: ${unpublishedConflicts.length} recovered slug(s) already exist unpublished. No project records were written.`);
      process.exitCode = 1;
    } else {
      let created = 0;
      let skipped = 0;
      for (const project of projectRecords) {
        if (existingBySlug.has(project.slug)) {
          skipped += 1;
          continue;
        }
        try {
          await Project.create(project);
          created += 1;
        } catch (error) {
          if (error?.code === 11000 && (error.keyPattern?.slug || error.keyValue?.slug)) {
            skipped += 1;
            continue;
          }
          throw error;
        }
      }
      console.info(`Project seed complete: ${created} created, ${skipped} already present.`);
    }
  } catch (error) {
    const errorName = /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error?.name ?? '') ? error.name : 'Error';
    console.error(`Project seed failed (${errorName}). No credentials or database details were logged.`);
    process.exitCode = 1;
  } finally {
    const { disconnectDB } = await import('../config/db.js');
    try {
      await disconnectDB();
    } catch {
      console.error('Project seed could not close its database connection cleanly.');
      process.exitCode = 1;
    }
  }
}
