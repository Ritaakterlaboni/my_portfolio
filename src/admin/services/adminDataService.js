const collectionStorageKeys = {
  projects: 'rita-portfolio.admin.projects.v1',
  skills: 'rita-portfolio.admin.skills.v1',
  education: 'rita-portfolio.admin.education.v1',
  experience: 'rita-portfolio.admin.experience.v1',
  messages: 'rita-portfolio.admin.messages.v1',
};

const demoCollections = {
  projects: [
    {
      id: 'project-portfolio',
      title: 'Portfolio Website',
      description: 'A personal portfolio showcasing selected projects and experience.',
      image: '',
      technologies: ['React', 'Tailwind CSS', 'Vite'],
      githubUrl: 'https://github.com/',
      liveUrl: 'https://example.com/',
      featured: true,
      status: 'Published',
    },
    {
      id: 'project-commerce',
      title: 'E-commerce Dashboard',
      description: 'A responsive dashboard concept for managing an online storefront.',
      image: '',
      technologies: ['React', 'JavaScript', 'CSS'],
      githubUrl: 'https://github.com/',
      liveUrl: '',
      featured: false,
      status: 'Published',
    },
    {
      id: 'project-travel',
      title: 'Travel Booking App',
      description: 'A travel discovery and booking interface concept.',
      image: '',
      technologies: ['React', 'Tailwind CSS'],
      githubUrl: '',
      liveUrl: '',
      featured: false,
      status: 'Draft',
    },
  ],
  skills: [
    { id: 'skill-react', name: 'React', category: 'Frontend', proficiency: 90, icon: 'Code2' },
    { id: 'skill-js', name: 'JavaScript', category: 'Frontend', proficiency: 88, icon: 'Braces' },
    { id: 'skill-node', name: 'Node.js', category: 'Backend', proficiency: 76, icon: 'Database' },
    { id: 'skill-tailwind', name: 'Tailwind CSS', category: 'Design', proficiency: 84, icon: 'Palette' },
  ],
  education: [
    {
      id: 'education-1',
      institution: 'University of Example',
      degree: 'Bachelor of Science',
      department: 'Computer Science',
      startYear: '2019',
      endYear: '2023',
      result: '3.75 / 4.00',
      description: 'Focused on software development, algorithms, and web technologies.',
    },
  ],
  experience: [
    {
      id: 'experience-1',
      jobTitle: 'Frontend Developer',
      organization: 'Creative Studio',
      employmentType: 'Full-time',
      startDate: '2023-06',
      endDate: '',
      current: true,
      description: 'Build accessible, responsive web experiences with React and modern CSS.',
    },
    {
      id: 'experience-2',
      jobTitle: 'Web Development Intern',
      organization: 'Digital Works',
      employmentType: 'Internship',
      startDate: '2022-01',
      endDate: '2022-08',
      current: false,
      description: 'Supported UI implementation and collaborated on frontend projects.',
    },
  ],
  messages: [
    {
      id: 'message-1',
      senderName: 'Ayesha Rahman',
      email: 'ayesha@example.com',
      subject: 'Website redesign inquiry',
      content: 'I would love to discuss a redesign for our company website. Are you available for a short call next week?',
      receivedAt: '2026-12-10T09:42:00.000Z',
      read: false,
    },
    {
      id: 'message-2',
      senderName: 'Daniel Morris',
      email: 'daniel@example.com',
      subject: 'Frontend developer opportunity',
      content: 'Your recent work caught our attention. We have an opening on our frontend team and would like to share more details.',
      receivedAt: '2026-12-09T14:15:00.000Z',
      read: false,
    },
    {
      id: 'message-3',
      senderName: 'Nadia Karim',
      email: 'nadia@example.com',
      subject: 'Project collaboration',
      content: 'Are you available for a quick call this week to discuss a potential project collaboration?',
      receivedAt: '2026-12-08T11:30:00.000Z',
      read: true,
    },
  ],
};

const demoProfile = {
  name: 'Rita Akter Laboni',
  professionalTitle: 'MERN Stack Developer',
  email: 'rita@example.com',
  biography: 'I create thoughtful, responsive web experiences with modern JavaScript and React.',
  profileImage: '',
  githubUrl: 'https://github.com/Ritaakterlaboni',
  linkedinUrl: 'https://www.linkedin.com/',
  websiteUrl: '',
  instagramUrl: '',
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function readCollection(collection) {
  const storageKey = collectionStorageKeys[collection];
  if (!storageKey) {
    throw new Error(`Unknown admin data collection: ${collection}`);
  }

  const stored = window.localStorage.getItem(storageKey);
  if (stored === null) {
    const initialData = demoCollections[collection];
    writeValue(storageKey, initialData);
    return clone(initialData);
  }

  return JSON.parse(stored);
}

function writeValue(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Browser storage is unavailable.';
    throw new Error(`Could not save demo data in this browser: ${reason}`);
  }
}

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function getAdminCollection(collection) {
  return readCollection(collection);
}

export async function saveAdminRecord(collection, record) {
  const records = readCollection(collection);
  const now = new Date().toISOString();
  let savedRecord;

  if (record.id) {
    const index = records.findIndex((item) => item.id === record.id);
    if (index === -1) {
      throw new Error('This demo record no longer exists. Refresh and try again.');
    }
    savedRecord = { ...records[index], ...record, updatedAt: now };
    records[index] = savedRecord;
  } else {
    savedRecord = { ...record, id: createId(), createdAt: now, updatedAt: now };
    records.unshift(savedRecord);
  }

  writeValue(collectionStorageKeys[collection], records);
  return clone(savedRecord);
}

export async function deleteAdminRecord(collection, id) {
  const records = readCollection(collection);
  const remaining = records.filter((item) => item.id !== id);
  if (remaining.length === records.length) {
    throw new Error('This demo record no longer exists. Refresh and try again.');
  }
  writeValue(collectionStorageKeys[collection], remaining);
}

export async function getAdminProfile() {
  const storageKey = 'rita-portfolio.admin.profile.v1';
  const stored = window.localStorage.getItem(storageKey);
  if (stored === null) {
    writeValue(storageKey, demoProfile);
    return clone(demoProfile);
  }
  return JSON.parse(stored);
}

export async function saveAdminProfile(profile) {
  const storageKey = 'rita-portfolio.admin.profile.v1';
  const savedProfile = { ...profile, updatedAt: new Date().toISOString() };
  writeValue(storageKey, savedProfile);
  return clone(savedProfile);
}
