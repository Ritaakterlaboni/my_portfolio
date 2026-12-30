export const RECENT_CONTENT_LIMIT = 5;

const TYPE_CONFIG = Object.freeze({
  project: {
    label: 'Project',
    defaultTitle: 'Untitled project',
    destination: '/admin/projects',
    destinationLabel: 'Manage projects',
    badgeClassName: 'border-indigo-400/20 bg-indigo-400/[0.08] text-indigo-300',
  },
  blogPost: {
    label: 'Blog',
    defaultTitle: 'Untitled blog post',
    destination: '/admin/blog',
    destinationLabel: 'Manage blog',
    badgeClassName: 'border-cyan-400/20 bg-cyan-400/[0.08] text-cyan-300',
  },
  message: {
    label: 'Message',
    defaultTitle: 'Untitled message',
    destination: '/admin/messages',
    destinationLabel: 'Open inbox',
    badgeClassName: 'border-amber-400/20 bg-amber-400/[0.08] text-amber-300',
  },
});

export function normalizeCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

export function formatAnalyticsTimestamp(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function getRecentStatusInfo(type, record) {
  if (type === 'project' || type === 'blogPost') {
    if (record?.status === 'published') {
      return {
        label: 'Published',
        badgeClassName: 'border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-300',
      };
    }
    if (record?.status === 'draft') {
      return {
        label: 'Draft',
        badgeClassName: 'border-amber-400/15 bg-amber-400/[0.08] text-amber-300',
      };
    }
    return {
      label: 'Status unavailable',
      badgeClassName: 'border-white/10 bg-white/[0.04] text-slate-400',
    };
  }

  if (type === 'message') {
    if (record?.isRead === true) {
      return {
        label: 'Read',
        badgeClassName: 'border-white/10 bg-white/[0.05] text-slate-400',
      };
    }
    if (record?.isRead === false) {
      return {
        label: 'Unread',
        badgeClassName: 'border-rose-400/20 bg-rose-400/[0.09] text-rose-300',
      };
    }
    return {
      label: 'Status unavailable',
      badgeClassName: 'border-white/10 bg-white/[0.04] text-slate-400',
    };
  }

  return {
    label: 'Status unavailable',
    badgeClassName: 'border-white/10 bg-white/[0.04] text-slate-400',
  };
}

/**
 * Normalizes a single recent-content item without retaining any private
 * message fields (such as sender name, email address, or message body).
 */
export function normalizeRecentContentItem(record, index = 0) {
  if (!record || typeof record !== 'object') return null;

  const rawType = typeof record.type === 'string' ? record.type.trim() : '';
  const typeMeta = TYPE_CONFIG[rawType] ?? null;

  const rawTitle = typeof record.title === 'string' ? record.title.trim() : '';
  const title = rawTitle || typeMeta?.defaultTitle || 'Untitled item';
  const statusInfo = getRecentStatusInfo(rawType, record);
  const formattedTimestamp = formatAnalyticsTimestamp(record.timestamp);
  const rawTimestamp = typeof record.timestamp === 'string'
    ? record.timestamp
    : (record.timestamp instanceof Date && !Number.isNaN(record.timestamp.getTime())
      ? record.timestamp.toISOString()
      : '');
  const category = (rawType === 'project' || rawType === 'blogPost') && typeof record.category === 'string'
    ? record.category.trim()
    : '';
  const id = record.id ? String(record.id) : `${rawType || 'content'}-${index}`;

  return {
    id,
    type: rawType || 'unknown',
    typeLabel: typeMeta?.label ?? 'Content',
    typeBadgeClassName: typeMeta?.badgeClassName ?? 'border-white/10 bg-white/[0.05] text-slate-300',
    title,
    category,
    statusLabel: statusInfo.label,
    statusBadgeClassName: statusInfo.badgeClassName,
    timestamp: rawTimestamp,
    formattedTimestamp: formattedTimestamp || 'Date unavailable',
    destination: typeMeta?.destination ?? null,
    destinationLabel: typeMeta?.destinationLabel ?? '',
  };
}

export function normalizeRecentContentList(records) {
  if (!Array.isArray(records)) return [];
  return records
    .map((record, index) => normalizeRecentContentItem(record, index))
    .filter(Boolean)
    .slice(0, RECENT_CONTENT_LIMIT);
}

export function normalizeAnalyticsOverview(data = {}) {
  const source = data && typeof data === 'object' ? data : {};
  return {
    projects: {
      total: normalizeCount(source.projects?.total),
      published: normalizeCount(source.projects?.published),
      draft: normalizeCount(source.projects?.draft),
    },
    blogPosts: {
      total: normalizeCount(source.blogPosts?.total),
      published: normalizeCount(source.blogPosts?.published),
      draft: normalizeCount(source.blogPosts?.draft),
    },
    messages: {
      total: normalizeCount(source.messages?.total),
      read: normalizeCount(source.messages?.read),
      unread: normalizeCount(source.messages?.unread),
    },
    pageViews: {
      total: normalizeCount(source.pageViews?.total),
    },
    mostViewedProjects: normalizeMostViewedProjects(source.mostViewedProjects),
    recentContent: normalizeRecentContentList(source.recentContent),
  };
}

export function normalizeMostViewedProjects(records) {
  if (!Array.isArray(records)) return [];
  return records
    .filter((record) => record && typeof record === 'object' && !Array.isArray(record))
    .map((record) => ({
      id: typeof record.id === 'string' ? record.id : '',
      title: typeof record.title === 'string' ? record.title.trim() : '',
      slug: typeof record.slug === 'string' ? record.slug.trim() : '',
      viewCount: normalizeCount(record.viewCount),
    }))
    .filter((record) => record.id && record.title && /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(record.slug))
    .slice(0, 5);
}

export function buildAnalyticsMetricGroups(analytics = null, { unavailable = false } = {}) {
  const formatMetric = (value) => (unavailable ? '—' : normalizeCount(value));

  return [
    {
      id: 'pageViews',
      title: 'Traffic',
      sectionLabel: 'Public page view summary',
      destination: '/',
      destinationLabel: 'View portfolio',
      metrics: [
        {
          id: 'page-views',
          label: 'Total Page Views',
          value: formatMetric(analytics?.pageViews?.total),
          note: 'Aggregate public views',
          tone: 'total',
        },
      ],
    },
    {
      id: 'projects',
      title: 'Projects',
      sectionLabel: 'Projects summary',
      destination: '/admin/projects',
      destinationLabel: 'Manage projects',
      metrics: [
        {
          id: 'projects-total',
          label: 'Total Projects',
          value: formatMetric(analytics?.projects?.total),
          note: 'All entries',
          tone: 'total',
        },
        {
          id: 'projects-published',
          label: 'Published Projects',
          value: formatMetric(analytics?.projects?.published),
          note: 'Live',
          tone: 'published',
        },
        {
          id: 'projects-draft',
          label: 'Draft Projects',
          value: formatMetric(analytics?.projects?.draft),
          note: 'Drafts',
          tone: 'draft',
        },
      ],
    },
    {
      id: 'blogPosts',
      title: 'Blog Posts',
      sectionLabel: 'Blog posts summary',
      destination: '/admin/blog',
      destinationLabel: 'Manage blog',
      metrics: [
        {
          id: 'blog-total',
          label: 'Total Blog Posts',
          value: formatMetric(analytics?.blogPosts?.total),
          note: 'All articles',
          tone: 'total',
        },
        {
          id: 'blog-published',
          label: 'Published Blog Posts',
          value: formatMetric(analytics?.blogPosts?.published),
          note: 'Live',
          tone: 'published',
        },
        {
          id: 'blog-draft',
          label: 'Draft Blog Posts',
          value: formatMetric(analytics?.blogPosts?.draft),
          note: 'Drafts',
          tone: 'draft',
        },
      ],
    },
    {
      id: 'messages',
      title: 'Messages',
      sectionLabel: 'Contact message summary',
      destination: '/admin/messages',
      destinationLabel: 'Open inbox',
      metrics: [
        {
          id: 'messages-total',
          label: 'Total Messages',
          value: formatMetric(analytics?.messages?.total),
          note: 'All inquiries',
          tone: 'total',
        },
        {
          id: 'messages-read',
          label: 'Read Messages',
          value: formatMetric(analytics?.messages?.read),
          note: 'Reviewed',
          tone: 'published',
        },
        {
          id: 'messages-unread',
          label: 'Unread Messages',
          value: formatMetric(analytics?.messages?.unread),
          note: 'Needs review',
          tone: 'unread',
        },
      ],
    },
  ];
}
