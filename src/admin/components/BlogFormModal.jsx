import { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Code,
  Columns2,
  Eye,
  FileCode2,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  PencilLine,
  Quote,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AdminButton, AdminModal, AdminNotice } from './AdminUI';
import MarkdownArticle from '../../components/MarkdownArticle';
import { useAuth } from '../../context/AuthContext';
import { getSafeBlogError } from '../../services/blogService.js';
import { formatReadingTime, getSafeBlogImage } from '../../services/blogUiState.js';
import { createNativeFilePickerLifecycle } from '../../services/filePickerLifecycle.js';
import {
  cleanupStagedBlogCovers,
  getSafeBlogCoverUploadError,
  blogImageUploadService,
  validateBlogCoverFile,
} from '../../services/blogImageUploadService.js';
import {
  BLOG_LIMITS,
  applyMarkdownToolbarAction,
  countCodePoints,
  createBlogFormValues,
  estimateMarkdownReadingTime,
  serializeBlogForm,
  slugifyBlogTitle,
  validateBlogForm,
} from '../../services/blogAdminFormState.js';

const inputClass = 'mt-1.5 min-h-11 w-full rounded-xl border border-white/[0.09] bg-[#080c18] px-3.5 py-2.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-indigo-400/50 focus:ring-2 focus:ring-indigo-400/10 disabled:opacity-60';
const textareaClass = `${inputClass} min-h-24 resize-y leading-relaxed`;

const toolbarActions = [
  { id: 'h2', label: 'Heading 2', icon: Heading2 },
  { id: 'h3', label: 'Heading 3', icon: Heading3 },
  { id: 'bold', label: 'Bold', icon: Bold },
  { id: 'italic', label: 'Italic', icon: Italic },
  { id: 'code', label: 'Inline code', icon: Code },
  { id: 'codeblock', label: 'Code block', icon: FileCode2 },
  { id: 'link', label: 'Link', icon: Link2 },
  { id: 'quote', label: 'Blockquote', icon: Quote },
  { id: 'list', label: 'Bullet list', icon: List },
  { id: 'table', label: 'Table', icon: Table2 },
];

function FieldError({ error }) {
  return error ? <p className="mt-1.5 text-xs text-rose-300" role="alert">{error}</p> : null;
}

function CharacterCount({ value, limit }) {
  const count = countCodePoints(value);
  const over = count > limit;
  return (
    <span className={`font-mono text-[11px] font-normal ${over ? 'text-rose-300' : 'text-slate-500'}`}>
      {count.toLocaleString('en-US')} / {limit.toLocaleString('en-US')}
    </span>
  );
}

function CoverPreview({ url, altText, title }) {
  const safeUrl = getSafeBlogImage(url);
  if (!safeUrl) return null;
  return (
    <img
      src={safeUrl}
      alt={altText || `${title} cover preview`}
      className="mt-3 max-h-56 w-full rounded-xl border border-white/[0.08] bg-[#080c18] object-contain"
    />
  );
}

function CoverFilePickerButton({ label, accept, disabled, className, onFileSelected, onPickerStart, onPickerComplete }) {
  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const lifecycleRef = useRef(null);
  const callbacksRef = useRef({ onFileSelected, onPickerStart, onPickerComplete });
  callbacksRef.current = { onFileSelected, onPickerStart, onPickerComplete };

  useEffect(() => {
    if (!inputRef.current) return undefined;
    const lifecycle = createNativeFilePickerLifecycle({
      windowObject: window,
      documentObject: document,
      input: inputRef.current,
      onStart: () => callbacksRef.current.onPickerStart?.(),
      onComplete: (files) => {
        triggerRef.current?.focus({ preventScroll: true });
        callbacksRef.current.onPickerComplete?.();
        if (files[0]) callbacksRef.current.onFileSelected?.(files[0]);
      },
    });
    lifecycleRef.current = lifecycle;
    return () => {
      lifecycle.dispose();
      lifecycleRef.current = null;
    };
  }, []);

  return (
    <>
      <button ref={triggerRef} type="button" className={className} disabled={disabled} onClick={() => lifecycleRef.current?.open()}>
        {label}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        disabled={disabled}
        aria-hidden="true"
        tabIndex={-1}
      />
    </>
  );
}

export default function BlogFormModal({ post, onClose, onSave }) {
  const { user } = useAuth();
  const [values, setValues] = useState(() => createBlogFormValues(post));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [pending, setPending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [coverProgress, setCoverProgress] = useState(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [editorMode, setEditorMode] = useState(() => (
    typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'split' : 'write'
  ));

  const hadInitialCover = Boolean(post?.coverImage?.url);
  const initialValuesRef = useRef(JSON.stringify(values));
  const slugTouchedRef = useRef(Boolean(post?.slug));
  const contentRef = useRef(null);
  const scrollAreaRef = useRef(null);
  const filePickerScrollTopRef = useRef(0);
  const orphanedStagedCoversRef = useRef([]);
  const activeUploadXhrRef = useRef(null);
  const titleRef = useRef(null);
  const markdownTextareaRef = useRef(null);
  const discardButtonRef = useRef(null);

  const isDirty = JSON.stringify(values) !== initialValuesRef.current;

  const rememberFilePickerScroll = () => {
    filePickerScrollTopRef.current = scrollAreaRef.current?.scrollTop ?? 0;
  };

  const restoreFilePickerScroll = () => {
    window.requestAnimationFrame(() => {
      if (scrollAreaRef.current) scrollAreaRef.current.scrollTop = filePickerScrollTopRef.current;
    });
  };

  useEffect(() => {
    const focusFrame = window.requestAnimationFrame(() => {
      if (confirmDiscard) discardButtonRef.current?.focus();
      else titleRef.current?.focus();
    });
    const trapTab = (event) => {
      if (event.key !== 'Tab') return;
      const dialog = contentRef.current?.closest('[role="dialog"]');
      const focusable = [...(dialog?.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ) ?? [])].filter((element) => !element.hasAttribute('hidden'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', trapTab);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', trapTab);
    };
  }, [confirmDiscard]);

  const requestClose = () => {
    if (pending || isUploading) return;
    if (isDirty || orphanedStagedCoversRef.current.length > 0) setConfirmDiscard(true);
    else onClose();
  };

  const updateField = (field, value) => {
    if (field === 'slug') slugTouchedRef.current = true;
    setValues((current) => {
      const next = { ...current, [field]: value };
      if (field === 'title' && !slugTouchedRef.current) next.slug = slugifyBlogTitle(value);
      return next;
    });
    setErrors((current) => {
      if (!current[field] && !(field === 'title' && current.slug)) return current;
      const next = { ...current };
      delete next[field];
      if (field === 'title' && !slugTouchedRef.current) delete next.slug;
      return next;
    });
    setSubmitError('');
  };

  const discardAndClose = async () => {
    if (pending || isUploading) return;
    setIsUploading(true);
    setSubmitError('');
    try {
      const cleaned = await cleanupStagedBlogCovers([
        { publicId: values.coverPublicId, uploadToken: values.coverUploadToken },
        ...orphanedStagedCoversRef.current,
      ], blogImageUploadService);
      if (!cleaned) {
        setSubmitError('A staged blog cover upload could not be cleaned up yet. Check the connection and retry.');
        return;
      }
      orphanedStagedCoversRef.current = [];
      onClose();
    } finally {
      setIsUploading(false);
    }
  };

  const uploadCover = async (file) => {
    if (!file) return;
    const validationError = validateBlogCoverFile(file);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    setIsUploading(true);
    setCoverProgress(0);
    setSubmitError('');
    try {
      const uploaded = await blogImageUploadService.uploadCoverToCloudinary(
        file,
        setCoverProgress,
        (xhr) => { activeUploadXhrRef.current = xhr; }
      );
      const current = { publicId: values.coverPublicId, uploadToken: values.coverUploadToken };
      if (current.uploadToken) {
        try {
          const cleaned = await cleanupStagedBlogCovers([current], blogImageUploadService);
          if (!cleaned) throw new Error('cleanup pending');
        } catch {
          const replacementCleaned = await cleanupStagedBlogCovers([uploaded], blogImageUploadService);
          if (!replacementCleaned) orphanedStagedCoversRef.current.push(uploaded);
          throw new Error('The previous staged blog cover could not be removed. Try uploading again.');
        }
      }
      setValues((previous) => ({
        ...previous,
        coverUrl: uploaded.url,
        coverPublicId: uploaded.publicId,
        coverUploadToken: uploaded.uploadToken,
      }));
      setErrors((previous) => ({ ...previous, coverUrl: undefined }));
    } catch (error) {
      setSubmitError(error?.code ? getSafeBlogCoverUploadError(error) : (error?.message || getSafeBlogCoverUploadError(error)));
    } finally {
      activeUploadXhrRef.current = null;
      setCoverProgress(null);
      setIsUploading(false);
    }
  };

  const cancelInFlightUpload = () => {
    activeUploadXhrRef.current?.abort?.();
  };

  const changeCoverUrl = (url) => {
    if (values.coverUploadToken) return;
    setValues((current) => ({
      ...current,
      coverUrl: url,
      coverPublicId: '',
      coverUploadToken: '',
    }));
    setErrors((current) => ({ ...current, coverUrl: undefined, coverAltText: undefined }));
    setSubmitError('');
  };

  const clearCoverImage = async () => {
    if (pending || isUploading) return;
    if (values.coverUploadToken) {
      setIsUploading(true);
      setSubmitError('');
      try {
        const cleaned = await cleanupStagedBlogCovers([{
          publicId: values.coverPublicId,
          uploadToken: values.coverUploadToken,
        }], blogImageUploadService);
        if (!cleaned) {
          setSubmitError('The staged blog cover could not be removed yet. Try again.');
          return;
        }
      } catch (error) {
        setSubmitError(getSafeBlogCoverUploadError(error));
        return;
      } finally {
        setIsUploading(false);
      }
    }
    setValues((current) => ({
      ...current,
      coverUrl: '',
      coverAltText: '',
      coverPublicId: '',
      coverUploadToken: '',
    }));
    setErrors((current) => ({ ...current, coverUrl: undefined, coverAltText: undefined }));
  };

  const handleToolbarInsert = (actionId) => {
    const textarea = markdownTextareaRef.current;
    const selectionStart = textarea?.selectionStart ?? values.content.length;
    const selectionEnd = textarea?.selectionEnd ?? values.content.length;
    const result = applyMarkdownToolbarAction({
      content: values.content,
      selectionStart,
      selectionEnd,
      action: actionId,
    });
    updateField('content', result.content);
    window.requestAnimationFrame(() => {
      if (!markdownTextareaRef.current) return;
      markdownTextareaRef.current.focus();
      markdownTextareaRef.current.setSelectionRange(result.nextSelectionStart, result.nextSelectionEnd);
    });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (pending || isUploading) return;
    const validationErrors = validateBlogForm(values);
    setErrors(validationErrors);
    setSubmitError('');

    if (Object.keys(validationErrors).length) {
      const firstInvalidField = Object.keys(validationErrors)[0];
      if (firstInvalidField === 'content' && editorMode === 'preview') setEditorMode('write');
      window.requestAnimationFrame(() => {
        contentRef.current?.querySelector(`[name="${firstInvalidField}"]`)?.focus();
      });
      return;
    }

    setPending(true);
    try {
      const orphanedCleaned = await cleanupStagedBlogCovers(
        orphanedStagedCoversRef.current,
        blogImageUploadService
      );
      if (!orphanedCleaned) {
        setSubmitError('An earlier staged cover cleanup is still pending. Retry saving or discard.');
        setPending(false);
        return;
      }
      orphanedStagedCoversRef.current = [];
      await onSave(serializeBlogForm(values, { hadCover: hadInitialCover }));
    } catch (error) {
      setSubmitError(getSafeBlogError(error, 'Article could not be saved. Review the fields and try again.'));
      setPending(false);
    }
  };

  const busy = pending || isUploading;
  const authorDisplay = post?.author || user?.name || 'Derived automatically from your admin account';
  const estimatedReadMinutes = estimateMarkdownReadingTime(values.content);

  return (
    <AdminModal
      title={confirmDiscard ? 'Discard unsaved changes?' : (post ? 'Edit article' : 'Write new article')}
      description={confirmDiscard
        ? 'Your unsaved article edits will be lost if you close the editor.'
        : 'Compose Markdown articles with live preview and managed cover images.'}
      onClose={requestClose}
      size="max-w-6xl"
    >
      {confirmDiscard ? (
        <div ref={contentRef} className="space-y-5 px-5 py-5 sm:px-6">
          {submitError && <AdminNotice type="error">{submitError}</AdminNotice>}
          {!submitError && (
            <AdminNotice type="error">
              This editor has unsaved changes. Any newly staged cover uploads will be cleaned up before closing.
            </AdminNotice>
          )}
          <div className="flex flex-col-reverse justify-end gap-2 border-t border-white/[0.06] pt-4 sm:flex-row">
            <AdminButton variant="secondary" disabled={isUploading} onClick={() => { setConfirmDiscard(false); setSubmitError(''); }}>
              Keep editing
            </AdminButton>
            <button
              ref={discardButtonRef}
              type="button"
              disabled={isUploading}
              onClick={() => void discardAndClose()}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 disabled:opacity-50 sm:text-sm"
            >
              {isUploading ? 'Cleaning uploads...' : 'Discard changes'}
            </button>
          </div>
        </div>
      ) : (
        <form ref={contentRef} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div ref={scrollAreaRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            {submitError && <AdminNotice type="error">{submitError}</AdminNotice>}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-300">
                <span className="flex items-center justify-between gap-2">
                  <span>Title <span className="text-rose-300" aria-hidden="true">*</span></span>
                  <CharacterCount value={values.title} limit={BLOG_LIMITS.title} />
                </span>
                <input
                  ref={titleRef}
                  name="title"
                  value={values.title}
                  maxLength={BLOG_LIMITS.title}
                  onChange={(event) => updateField('title', event.target.value)}
                  className={inputClass}
                  placeholder="Building Resilient React Interfaces"
                  autoComplete="off"
                  disabled={busy}
                />
                <FieldError error={errors.title} />
              </label>

              <label className="text-xs font-semibold text-slate-300">
                <span className="flex items-center justify-between gap-2">
                  <span>Slug <span className="text-rose-300" aria-hidden="true">*</span></span>
                  <CharacterCount value={values.slug} limit={BLOG_LIMITS.slug} />
                </span>
                <input
                  name="slug"
                  value={values.slug}
                  maxLength={BLOG_LIMITS.slug}
                  onChange={(event) => updateField('slug', event.target.value)}
                  className={inputClass}
                  placeholder="building-resilient-react-interfaces"
                  autoComplete="off"
                  disabled={busy}
                />
                <FieldError error={errors.slug} />
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-300">
              <span className="flex items-center justify-between gap-2">
                <span>Excerpt <span className="text-rose-300" aria-hidden="true">*</span></span>
                <CharacterCount value={values.excerpt} limit={BLOG_LIMITS.excerpt} />
              </span>
              <textarea
                name="excerpt"
                value={values.excerpt}
                maxLength={BLOG_LIMITS.excerpt}
                rows={2}
                onChange={(event) => updateField('excerpt', event.target.value)}
                className={`${textareaClass} min-h-20`}
                placeholder="A concise summary shown on blog cards and meta descriptions."
                disabled={busy}
              />
              <FieldError error={errors.excerpt} />
            </label>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="text-xs font-semibold text-slate-300">
                <span className="flex items-center justify-between gap-2">
                  <span>Category <span className="text-rose-300" aria-hidden="true">*</span></span>
                  <CharacterCount value={values.category} limit={BLOG_LIMITS.category} />
                </span>
                <input
                  name="category"
                  value={values.category}
                  maxLength={BLOG_LIMITS.category}
                  onChange={(event) => updateField('category', event.target.value)}
                  className={inputClass}
                  placeholder="e.g. architecture, react"
                  disabled={busy}
                />
                <FieldError error={errors.category} />
              </label>

              <label className="text-xs font-semibold text-slate-300">
                Tags <span className="font-normal text-slate-500">(comma separated, max 20)</span>
                <input
                  name="tags"
                  value={values.tags}
                  onChange={(event) => updateField('tags', event.target.value)}
                  className={inputClass}
                  placeholder="react, express, mongodb"
                  disabled={busy}
                />
                <FieldError error={errors.tags} />
              </label>

              <div className="text-xs font-semibold text-slate-300">
                <span>Author <span className="font-normal text-slate-500">(server-derived)</span></span>
                <input
                  type="text"
                  value={authorDisplay}
                  readOnly
                  aria-readonly="true"
                  className={`${inputClass} cursor-default opacity-80`}
                />
              </div>
            </div>

            {/* Cover Image Section */}
            <section aria-labelledby="blog-cover-heading" className="rounded-2xl border border-white/[0.08] bg-[#080c18] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 id="blog-cover-heading" className="text-xs font-semibold text-slate-200">
                    Cover image <span className="font-normal text-slate-500">(optional)</span>
                  </h3>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Upload to Cloudinary or enter a trusted HTTPS URL / local path. Descriptive alt text is required when set.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CoverFilePickerButton
                    label={<><Upload className="h-4 w-4" />Upload cover</>}
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={busy}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
                    onPickerStart={rememberFilePickerScroll}
                    onPickerComplete={restoreFilePickerScroll}
                    onFileSelected={(file) => { void uploadCover(file); }}
                  />
                  {values.coverUrl && (
                    <AdminButton
                      variant="danger"
                      icon={Trash2}
                      disabled={busy}
                      onClick={() => void clearCoverImage()}
                    >
                      {values.coverUploadToken ? 'Remove staged cover' : 'Remove cover'}
                    </AdminButton>
                  )}
                </div>
              </div>

              {coverProgress !== null && (
                <div className="mt-3 rounded-xl border border-white/[0.07] bg-[#0d1222] p-3" role="status" aria-live="polite">
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-slate-300">
                    <span>Uploading cover image… {coverProgress}%</span>
                    <button
                      type="button"
                      onClick={cancelInFlightUpload}
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                      Cancel upload
                    </button>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Uploading cover image"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={coverProgress}
                    className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]"
                  >
                    <div className="h-full rounded-full bg-indigo-400 transition-[width]" style={{ width: `${coverProgress}%` }} />
                  </div>
                </div>
              )}

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-300">
                  Cover URL or path
                  <input
                    name="coverUrl"
                    type="text"
                    value={values.coverUrl}
                    maxLength={BLOG_LIMITS.coverUrl}
                    onChange={(event) => changeCoverUrl(event.target.value)}
                    placeholder="https://… or /images/cover.png"
                    readOnly={Boolean(values.coverUploadToken)}
                    disabled={busy}
                    className={inputClass}
                  />
                  <FieldError error={errors.coverUrl} />
                </label>

                <label className="text-xs font-semibold text-slate-300">
                  <span className="flex items-center justify-between gap-2">
                    <span>
                      Cover alt text{' '}
                      {values.coverUrl.trim() && <span className="text-rose-300" aria-hidden="true">*</span>}
                    </span>
                    <CharacterCount value={values.coverAltText} limit={BLOG_LIMITS.coverAltText} />
                  </span>
                  <input
                    name="coverAltText"
                    type="text"
                    value={values.coverAltText}
                    maxLength={BLOG_LIMITS.coverAltText}
                    onChange={(event) => updateField('coverAltText', event.target.value)}
                    placeholder="Describe what the cover image shows"
                    disabled={busy}
                    className={inputClass}
                  />
                  <FieldError error={errors.coverAltText} />
                </label>
              </div>

              <CoverPreview url={values.coverUrl} altText={values.coverAltText} title={values.title || 'Article'} />
            </section>

            {/* Markdown Content Editor & Live Preview */}
            <section aria-labelledby="blog-markdown-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 id="blog-markdown-heading" className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                    <span>Markdown Content <span className="text-rose-300" aria-hidden="true">*</span></span>
                    <CharacterCount value={values.content} limit={BLOG_LIMITS.content} />
                    <span className="font-mono text-[11px] font-normal text-slate-500">
                      • Est. {formatReadingTime(estimatedReadMinutes)}
                    </span>
                  </h3>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Supports headings, GFM tables, lists, links, blockquotes, and fenced code blocks. Raw HTML is disabled.
                  </p>
                </div>

                <div role="group" aria-label="Editor view mode" className="inline-flex rounded-xl border border-white/[0.09] bg-[#080c18] p-1">
                  <button
                    type="button"
                    aria-pressed={editorMode === 'write'}
                    onClick={() => setEditorMode('write')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      editorMode === 'write' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <PencilLine className="h-3.5 w-3.5" />
                    <span>Write</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={editorMode === 'split'}
                    onClick={() => setEditorMode('split')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      editorMode === 'split' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    <span>Split</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={editorMode === 'preview'}
                    onClick={() => setEditorMode('preview')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      editorMode === 'preview' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Preview</span>
                  </button>
                </div>
              </div>

              {editorMode !== 'preview' && (
                <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.08] bg-[#080c18] p-1.5" role="toolbar" aria-label="Markdown formatting helpers">
                  {toolbarActions.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      disabled={busy}
                      title={label}
                      aria-label={`Insert ${label}`}
                      onClick={() => handleToolbarInsert(id)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{label}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className={`grid gap-4 ${editorMode === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
                {editorMode !== 'preview' && (
                  <div className="min-w-0">
                    <textarea
                      ref={markdownTextareaRef}
                      name="content"
                      aria-label="Markdown content"
                      value={values.content}
                      maxLength={BLOG_LIMITS.content}
                      rows={16}
                      onChange={(event) => updateField('content', event.target.value)}
                      placeholder={'## Overview\n\nWrite your article in Markdown...\n\n```js\nconsole.log("Clean code blocks supported");\n```'}
                      disabled={busy}
                      className={`${inputClass} mt-0 min-h-[22rem] resize-y font-mono text-[13px] leading-6`}
                    />
                    <FieldError error={errors.content} />
                  </div>
                )}

                {editorMode !== 'write' && (
                  <div
                    aria-label="Live Markdown preview"
                    className="admin-blog-preview min-h-[22rem] min-w-0 max-h-[34rem] overflow-y-auto overflow-x-hidden rounded-xl border border-white/[0.09] bg-[#080c18] p-4 sm:p-5"
                  >
                    {values.content.trim() ? (
                      <MarkdownArticle content={values.content} />
                    ) : (
                      <p className="text-xs leading-relaxed text-slate-500">
                        Live preview will appear here using the public article Markdown renderer.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {editorMode === 'preview' && errors.content && <FieldError error={errors.content} />}
            </section>

            {/* Publication & Featured Controls */}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-300">
                Publication status
                <select
                  name="status"
                  value={values.status}
                  onChange={(event) => updateField('status', event.target.value)}
                  className={inputClass}
                  disabled={busy}
                >
                  <option value="draft">Draft (hidden from public blog)</option>
                  <option value="published">Published (visible publicly)</option>
                </select>
                <FieldError error={errors.status} />
              </label>

              <label className="flex min-h-11 items-center gap-3 self-end rounded-xl border border-white/[0.09] bg-[#080c18] px-3.5 py-2.5 text-sm text-slate-300">
                <input
                  name="featured"
                  type="checkbox"
                  checked={values.featured}
                  onChange={(event) => updateField('featured', event.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-slate-900 text-indigo-500 focus:ring-indigo-400"
                  disabled={busy}
                />
                Featured article (pinned at top of blog listing)
              </label>
            </div>
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-white/[0.07] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <AdminButton variant="secondary" disabled={busy} onClick={requestClose}>Cancel</AdminButton>
            <AdminButton type="submit" disabled={busy} aria-busy={busy}>
              {pending
                ? 'Saving...'
                : isUploading
                  ? 'Uploading...'
                  : (post ? 'Save article' : (values.status === 'published' ? 'Publish article' : 'Save draft'))}
            </AdminButton>
          </div>
        </form>
      )}
    </AdminModal>
  );
}
