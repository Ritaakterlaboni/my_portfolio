const FALLBACK_SITE_TITLE = 'Rita Akter Laboni — Creative MERN Stack & Frontend Developer';
const FALLBACK_SITE_DESCRIPTION =
  'Award-winning portfolio of Rita Akter Laboni, a creative MERN Stack & Frontend Developer specializing in React, Node.js, Tailwind CSS, and ultra-modern web experiences.';

let baselineMetadata = null;

function readDocumentDescriptionMeta(doc) {
  return doc?.querySelector?.('meta[name="description"]') ?? null;
}

function captureBaselineMetadata(doc) {
  if (baselineMetadata || !doc) return baselineMetadata;
  const metaEl = readDocumentDescriptionMeta(doc);
  baselineMetadata = {
    title: typeof doc.title === 'string' && doc.title.trim() ? doc.title : FALLBACK_SITE_TITLE,
    description: metaEl?.getAttribute?.('content')?.trim() || FALLBACK_SITE_DESCRIPTION,
  };
  return baselineMetadata;
}

function writeDocumentDescription(doc, value) {
  if (!doc) return;
  let metaEl = readDocumentDescriptionMeta(doc);
  if (!metaEl && doc.head && typeof doc.createElement === 'function') {
    metaEl = doc.createElement('meta');
    metaEl.setAttribute('name', 'description');
    doc.head.appendChild(metaEl);
  }
  if (metaEl && typeof metaEl.setAttribute === 'function') {
    metaEl.setAttribute('content', value);
  }
}

export function setDocumentMetadata({ title, description } = {}, doc = globalThis.document) {
  if (!doc) return;
  const baseline = captureBaselineMetadata(doc);
  const nextTitle = typeof title === 'string' && title.trim() ? title.trim() : baseline.title;
  const nextDescription = typeof description === 'string' && description.trim()
    ? description.replace(/\s+/g, ' ').trim()
    : baseline.description;

  doc.title = nextTitle;
  writeDocumentDescription(doc, nextDescription);
}

export function restoreDefaultMetadata(doc = globalThis.document) {
  if (!doc) return;
  const baseline = captureBaselineMetadata(doc);
  doc.title = baseline.title;
  writeDocumentDescription(doc, baseline.description);
}

export function resetCapturedBaselineForTests() {
  baselineMetadata = null;
}
