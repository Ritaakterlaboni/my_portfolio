const legacyThumbnailByTitle = new Map([
  ['orebi e-commerce platform', '/images/Screenshot (46).png'],
  ['cyber security intelligence portal', '/images/Screenshot (43).png'],
  ['furnior luxury furniture & decor', '/images/Screenshot (45).png'],
  ['jera creative agency & portfolio', '/images/Screenshot (41).png'],
  ['orebi brand retail experience', '/images/Screenshot (48).png'],
  ['orebi modern web store', '/images/Screenshot (49).png'],
]);

export function getProjectPaginationState(pagination = {}) {
  const total = Number.isSafeInteger(pagination.total) && pagination.total >= 0 ? pagination.total : 0;
  const totalPages = Number.isSafeInteger(pagination.totalPages) && pagination.totalPages >= 0
    ? pagination.totalPages
    : 0;
  const requestedPage = Number.isSafeInteger(pagination.page) && pagination.page > 0 ? pagination.page : 1;
  const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);

  return {
    page,
    total,
    totalPages,
    canPrevious: page > 1,
    canNext: totalPages > 0 && page < totalPages,
  };
}

export function getSafeProjectLink(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    return url.href;
  } catch {
    return '';
  }
}

export function getSafeProjectImage(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const trimmed = value.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const path = trimmed.split(/[?#]/, 1)[0];
    return !trimmed.includes('\\') && !path.split('/').includes('..') ? trimmed : '';
  }
  return getSafeProjectLink(trimmed);
}

export function getProjectThumbnail(project) {
  const apiImage = getSafeProjectImage(project?.thumbnail?.url);
  if (apiImage) return apiImage;
  const title = typeof project?.title === 'string' ? project.title.trim().toLowerCase() : '';
  return legacyThumbnailByTitle.get(title) ?? '';
}

export function getProjectDetailContent(project) {
  const content = {};
  const description = typeof project?.description === 'string' ? project.description.trim() : '';
  const architectureNotes = typeof project?.architectureNotes === 'string'
    ? project.architectureNotes.trim()
    : '';
  const challenges = Array.isArray(project?.challenges)
    ? project.challenges.filter((item) => typeof item === 'string' && item.trim())
    : [];
  const tags = Array.isArray(project?.tags)
    ? project.tags.filter((item) => typeof item === 'string' && item.trim())
    : [];
  const technologies = Array.isArray(project?.technologies)
    ? project.technologies.filter((item) => typeof item === 'string' && item.trim())
    : [];
  const galleryImages = Array.isArray(project?.galleryImages)
    ? project.galleryImages.filter((image) => getSafeProjectImage(image?.url))
    : [];
  const liveUrl = getSafeProjectLink(project?.liveUrl);
  const githubUrl = getSafeProjectLink(project?.githubUrl);

  if (description) content.description = description;
  if (architectureNotes) content.architectureNotes = architectureNotes;
  if (challenges.length) content.challenges = challenges;
  if (tags.length) content.tags = tags;
  if (technologies.length) content.technologies = technologies;
  if (galleryImages.length) content.galleryImages = galleryImages;
  if (liveUrl) content.liveUrl = liveUrl;
  if (githubUrl) content.githubUrl = githubUrl;
  return content;
}

export function getProjectSliderTier(width) {
  if (typeof width !== 'number' || !Number.isFinite(width) || width < 768) {
    return 'mobile';
  }
  if (width <= 899) {
    return 'tablet-single';
  }
  if (width <= 1180) {
    return 'tablet-two';
  }
  return 'desktop';
}

export function getProjectSliderSettings({
  viewportWidth = 1280,
  projectCount = 0,
  prefersReducedMotion = false,
} = {}) {
  const tier = getProjectSliderTier(viewportWidth);
  const count = Number.isSafeInteger(projectCount) && projectCount > 0 ? projectCount : 0;

  let slidesToShow = Math.min(3, count || 1);
  let arrows = count > 3;
  let dots = count > 3;
  let infinite = count > 3;

  if (tier === 'mobile') {
    slidesToShow = 1;
    arrows = false;
    dots = count > 1;
    infinite = count > 1;
  } else if (tier === 'tablet-single') {
    slidesToShow = 1;
    arrows = count > 1;
    dots = count > 1;
    infinite = count > 1;
  } else if (tier === 'tablet-two') {
    slidesToShow = Math.min(2, count || 1);
    arrows = count > 2;
    dots = count > 2;
    infinite = count > 2;
  }

  return {
    tier,
    speed: prefersReducedMotion ? 0 : 600,
    slidesToShow,
    slidesToScroll: 1,
    autoplay: !prefersReducedMotion && infinite,
    autoplaySpeed: 4500,
    pauseOnHover: true,
    pauseOnFocus: true,
    arrows,
    dots,
    infinite,
    swipeToSlide: true,
    adaptiveHeight: false,
  };
}
