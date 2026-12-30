import Project from '../models/Project.js';
import BlogPost from '../models/BlogPost.js';
import Message from '../models/Message.js';
import AnalyticsCounter, { PUBLIC_PAGE_VIEW_COUNTER_KEY } from '../models/AnalyticsCounter.js';

const RECENT_PER_COLLECTION = 5;
const RECENT_LIMIT = 5;
const MOST_VIEWED_LIMIT = 5;

function toProjectRecentContent(project) {
  return {
    id: String(project._id ?? project.id),
    type: 'project',
    title: project.title,
    slug: project.slug,
    category: project.category,
    status: project.status,
    timestamp: project.updatedAt,
  };
}

function toBlogRecentContent(post) {
  return {
    id: String(post._id ?? post.id),
    type: 'blogPost',
    title: post.title,
    slug: post.slug,
    category: post.category,
    status: post.status,
    timestamp: post.updatedAt,
  };
}

function toMessageRecentContent(message) {
  return {
    id: String(message._id ?? message.id),
    type: 'message',
    title: message.subject,
    isRead: message.isRead,
    timestamp: message.createdAt,
  };
}

function toMostViewedProject(project) {
  return {
    id: String(project._id ?? project.id),
    title: project.title,
    slug: project.slug,
    viewCount: Number.isSafeInteger(project.viewCount) && project.viewCount >= 0 ? project.viewCount : 0,
  };
}

function timestampValue(value) {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

export async function getAdminAnalytics(_request, response) {
  const [
    projectTotal,
    projectPublished,
    projectDraft,
    blogTotal,
    blogPublished,
    blogDraft,
    messageTotal,
    messageRead,
    messageUnread,
    pageViewCounter,
    recentProjects,
    recentBlogPosts,
    recentMessages,
    mostViewedProjects,
  ] = await Promise.all([
    Project.countDocuments({}),
    Project.countDocuments({ status: 'published' }),
    Project.countDocuments({ status: 'draft' }),
    BlogPost.countDocuments({}),
    BlogPost.countDocuments({ status: 'published' }),
    BlogPost.countDocuments({ status: 'draft' }),
    Message.countDocuments({}),
    Message.countDocuments({ isRead: true }),
    Message.countDocuments({ isRead: false }),
    AnalyticsCounter.findOne({ key: PUBLIC_PAGE_VIEW_COUNTER_KEY }).select('total').lean(),
    Project.find({})
      .select('_id title slug category status updatedAt')
      .sort({ updatedAt: -1, _id: -1 })
      .limit(RECENT_PER_COLLECTION)
      .lean(),
    BlogPost.find({})
      .select('_id title slug category status updatedAt')
      .sort({ updatedAt: -1, _id: -1 })
      .limit(RECENT_PER_COLLECTION)
      .lean(),
    Message.find({})
      .select('_id subject isRead createdAt')
      .sort({ createdAt: -1, _id: -1 })
      .limit(RECENT_PER_COLLECTION)
      .lean(),
    Project.find({ status: 'published', viewCount: { $gt: 0 } })
      .select('_id title slug viewCount')
      .sort({ viewCount: -1, updatedAt: -1, _id: 1 })
      .limit(MOST_VIEWED_LIMIT)
      .lean(),
  ]);

  const recentContent = [
    ...recentProjects.map(toProjectRecentContent),
    ...recentBlogPosts.map(toBlogRecentContent),
    ...recentMessages.map(toMessageRecentContent),
  ]
    .sort((left, right) => timestampValue(right.timestamp) - timestampValue(left.timestamp))
    .slice(0, RECENT_LIMIT);

  response.status(200).json({
    success: true,
    data: {
      projects: { total: projectTotal, published: projectPublished, draft: projectDraft },
      blogPosts: { total: blogTotal, published: blogPublished, draft: blogDraft },
      messages: { total: messageTotal, read: messageRead, unread: messageUnread },
      pageViews: {
        total: Number.isSafeInteger(pageViewCounter?.total) && pageViewCounter.total >= 0
          ? pageViewCounter.total
          : 0,
      },
      mostViewedProjects: mostViewedProjects.map(toMostViewedProject),
      recentContent,
    },
  });
}

export {
  MOST_VIEWED_LIMIT,
  RECENT_LIMIT,
  toBlogRecentContent,
  toMessageRecentContent,
  toMostViewedProject,
  toProjectRecentContent,
};





