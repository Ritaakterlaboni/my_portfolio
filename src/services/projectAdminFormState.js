import { getSafeProjectImage, getSafeProjectLink } from './projectUiState.js';

let fallbackGalleryId = 0;

function createGalleryClientId() {
  return globalThis.crypto?.randomUUID?.()
    ?? `gallery-${Date.now()}-${fallbackGalleryId += 1}`;
}

export function createGalleryFormImage(image = {}) {
  return {
    clientId: typeof image.clientId === 'string' && image.clientId
      ? image.clientId
      : createGalleryClientId(),
    url: image.url ?? '',
    altText: image.altText ?? '',
    publicId: image.publicId ?? '',
    uploadToken: image.uploadToken ?? '',
  };
}

export function updateGalleryFormImage(images, clientId, field, value) {
  return images.map((image) => image.clientId === clientId
    ? {
      ...image,
      [field]: value,
      ...(field === 'url' ? { publicId: '', uploadToken: '' } : {}),
    }
    : image);
}

export function replaceGalleryFormImage(images, clientId, uploadedImage) {
  return images.map((image) => image.clientId === clientId
    ? { ...createGalleryFormImage({ ...uploadedImage, altText: image.altText, clientId: image.clientId }) }
    : image);
}

export function removeGalleryFormImage(images, clientId) {
  return images.filter((image) => image.clientId !== clientId);
}

export function slugifyProjectTitle(title) {
  return String(title ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z\d]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140)
    .replace(/-+$/g, '');
}

export function createProjectFormValues(project = null) {
  return {
    title: project?.title ?? '',
    slug: project?.slug ?? '',
    shortDescription: project?.shortDescription ?? '',
    description: project?.description ?? '',
    category: project?.category ?? '',
    thumbnailUrl: project?.thumbnail?.url ?? '',
    thumbnailAltText: project?.thumbnail?.altText ?? '',
    thumbnailPublicId: project?.thumbnail?.publicId ?? '',
    thumbnailUploadToken: '',
    tags: Array.isArray(project?.tags) ? project.tags.join(', ') : '',
    technologies: Array.isArray(project?.technologies) ? project.technologies.join(', ') : '',
    featured: Boolean(project?.featured),
    displayOrder: String(project?.displayOrder ?? 0),
    status: project?.status ?? 'draft',
    liveUrl: project?.liveUrl ?? '',
    githubUrl: project?.githubUrl ?? '',
    architectureNotes: project?.architectureNotes ?? '',
    challenges: Array.isArray(project?.challenges) ? project.challenges.join('\n') : '',
    galleryImages: Array.isArray(project?.galleryImages)
      ? project.galleryImages.map((image) => createGalleryFormImage({ ...image, uploadToken: '' }))
      : [],
  };
}

function parseDelimitedList(value) {
  return String(value ?? '').split(/[\n,]/).map((item) => item.trim()).filter(Boolean);
}

function parseLineList(value) {
  return String(value ?? '').split('\n').map((item) => item.trim()).filter(Boolean);
}

export function parseGalleryFormValue(value) {
  return parseLineList(value).map((line) => {
    const separator = line.indexOf('|');
    if (separator < 0) return { url: line, altText: '' };
    return { url: line.slice(0, separator).trim(), altText: line.slice(separator + 1).trim() };
  });
}

export function validateProjectForm(values) {
  const errors = {};
  const required = ['title', 'slug', 'shortDescription', 'description', 'category', 'thumbnailUrl'];
  for (const field of required) {
    if (!String(values[field] ?? '').trim()) errors[field] = 'This field is required.';
  }

  if (String(values.title ?? '').trim().length > 120) errors.title = 'Use 120 characters or fewer.';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(values.slug ?? '').trim().toLowerCase())) {
    errors.slug = 'Use lowercase letters, numbers, and single hyphens.';
  }
  if (String(values.slug ?? '').trim().length > 140) errors.slug = 'Use 140 characters or fewer.';
  if (String(values.shortDescription ?? '').trim().length > 280) errors.shortDescription = 'Use 280 characters or fewer.';
  if (String(values.description ?? '').trim().length > 10000) errors.description = 'Use 10,000 characters or fewer.';
  if (String(values.category ?? '').trim().length > 80) errors.category = 'Use 80 characters or fewer.';

  if (values.thumbnailUrl?.trim() && !getSafeProjectImage(values.thumbnailUrl)) {
    errors.thumbnailUrl = 'Use a safe root-relative image path or an HTTP(S) URL without credentials.';
  }
  if (String(values.thumbnailUrl ?? '').length > 2048) errors.thumbnailUrl = 'Use 2,048 characters or fewer.';
  if (values.thumbnailUploadToken && !values.thumbnailPublicId) {
    errors.thumbnailUrl = 'The uploaded thumbnail reference is incomplete. Upload it again.';
  }
  if (String(values.thumbnailAltText ?? '').length > 240) errors.thumbnailAltText = 'Use 240 characters or fewer.';

  const tags = parseDelimitedList(values.tags);
  if (tags.length > 20) errors.tags = 'Use 20 tags or fewer.';
  else if (tags.some((tag) => tag.length > 50)) errors.tags = 'Each tag must be 50 characters or fewer.';
  else if (new Set(tags.map((tag) => tag.toLowerCase())).size !== tags.length) errors.tags = 'Tags must be unique.';

  const technologies = parseDelimitedList(values.technologies);
  if (technologies.length > 30) errors.technologies = 'Use 30 technologies or fewer.';
  else if (technologies.some((technology) => technology.length > 60)) errors.technologies = 'Each technology must be 60 characters or fewer.';
  else if (new Set(technologies.map((technology) => technology.toLowerCase())).size !== technologies.length) errors.technologies = 'Technologies must be unique.';

  const challenges = parseLineList(values.challenges);
  if (challenges.length > 20) errors.challenges = 'Use 20 challenge notes or fewer.';
  else if (challenges.some((challenge) => challenge.length > 1000)) errors.challenges = 'Each challenge must be 1,000 characters or fewer.';
  if (String(values.architectureNotes ?? '').length > 5000) errors.architectureNotes = 'Use 5,000 characters or fewer.';

  const galleryImages = Array.isArray(values.galleryImages)
    ? values.galleryImages
    : parseGalleryFormValue(values.galleryImages);
  if (galleryImages.length > 12) errors.galleryImages = 'Use 12 gallery images or fewer.';
  else {
    const invalidImage = galleryImages.find((image) => (
      !image
      || typeof image !== 'object'
      || typeof image.url !== 'string'
      || !getSafeProjectImage(image.url)
      || image.url.length > 2048
      || String(image.altText ?? '').length > 240
      || (image.uploadToken && !image.publicId)
    ));
    if (invalidImage) errors.galleryImages = 'Each gallery image needs a safe URL and alt text of 240 characters or fewer.';
  }

  for (const field of ['liveUrl', 'githubUrl']) {
    const value = String(values[field] ?? '').trim();
    if (value && !getSafeProjectLink(value)) errors[field] = 'Use an HTTP(S) URL without embedded credentials.';
    if (value.length > 2048) errors[field] = 'Use 2,048 characters or fewer.';
  }

  const displayOrder = String(values.displayOrder ?? '').trim();
  if (!/^\d+$/.test(displayOrder) || !Number.isSafeInteger(Number(displayOrder))) {
    errors.displayOrder = 'Enter a whole number of zero or greater.';
  }
  if (!['draft', 'published'].includes(values.status)) errors.status = 'Choose Draft or Published.';
  return errors;
}

export function serializeProjectForm(values) {
  const serializeImage = (image) => ({
    url: String(image.url ?? '').trim(),
    altText: String(image.altText ?? '').trim(),
    ...(image.publicId ? { publicId: image.publicId } : {}),
    ...(image.uploadToken ? { uploadToken: image.uploadToken } : {}),
  });
  const galleryImages = Array.isArray(values.galleryImages)
    ? values.galleryImages
    : parseGalleryFormValue(values.galleryImages).map(createGalleryFormImage);

  return {
    title: String(values.title ?? '').trim(),
    slug: String(values.slug ?? '').trim().toLowerCase(),
    shortDescription: String(values.shortDescription ?? '').trim(),
    description: String(values.description ?? '').trim(),
    category: String(values.category ?? '').trim(),
    thumbnail: serializeImage({
      url: values.thumbnailUrl,
      altText: values.thumbnailAltText,
      publicId: values.thumbnailPublicId,
      uploadToken: values.thumbnailUploadToken,
    }),
    tags: parseDelimitedList(values.tags),
    technologies: parseDelimitedList(values.technologies),
    featured: Boolean(values.featured),
    displayOrder: Number(values.displayOrder),
    status: values.status,
    liveUrl: String(values.liveUrl ?? '').trim(),
    githubUrl: String(values.githubUrl ?? '').trim(),
    architectureNotes: String(values.architectureNotes ?? '').trim(),
    challenges: parseLineList(values.challenges),
    galleryImages: galleryImages.map(serializeImage),
  };
}
