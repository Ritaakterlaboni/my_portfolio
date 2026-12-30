import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import { AdminButton, AdminModal, AdminNotice } from './AdminUI';
import { getSafeProjectError } from '../../services/projectService.js';
import { getSafeProjectImage } from '../../services/projectUiState.js';
import { createNativeFilePickerLifecycle } from '../../services/filePickerLifecycle.js';
import {
  cleanupStagedProjectImages,
  getSafeProjectImageUploadError,
  projectImageUploadService,
  validateProjectImageFile,
} from '../../services/projectImageUploadService.js';
import {
  createGalleryFormImage,
  createProjectFormValues,
  removeGalleryFormImage,
  replaceGalleryFormImage,
  serializeProjectForm,
  slugifyProjectTitle,
  updateGalleryFormImage,
  validateProjectForm,
} from '../../services/projectAdminFormState.js';

const inputClass = 'mt-1.5 min-h-11 w-full rounded-xl border border-white/[0.09] bg-[#080c18] px-3.5 py-2.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-indigo-400/50 focus:ring-2 focus:ring-indigo-400/10 disabled:opacity-60';
const textareaClass = `${inputClass} min-h-28 resize-y leading-relaxed`;

function FieldError({ error }) {
  return error ? <p className="mt-1.5 text-xs text-rose-300" role="alert">{error}</p> : null;
}

function ImagePreview({ image, title }) {
  const safeImage = getSafeProjectImage(image?.url);
  if (!safeImage) return null;
  return (
    <img
      src={safeImage}
      alt={image?.altText || `${title} preview`}
      className="mt-3 max-h-52 w-full rounded-xl border border-white/[0.08] bg-[#080c18] object-contain"
    />
  );
}

function UploadProgress({ label, value }) {
  if (value === null || value === undefined) return null;
  return (
    <div className="mt-2" role="status" aria-live="polite">
      <div className="mb-1 flex justify-between text-[11px] text-slate-400">
        <span>{label}</span><span>{value}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]"
      >
        <div className="h-full rounded-full bg-indigo-400 transition-[width]" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function FilePickerButton({ label, accept, multiple = false, disabled, className, onFilesSelected, onPickerStart, onPickerComplete }) {
  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const lifecycleRef = useRef(null);
  const callbacksRef = useRef({ onFilesSelected, onPickerStart, onPickerComplete });
  callbacksRef.current = { onFilesSelected, onPickerStart, onPickerComplete };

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
        if (files.length) callbacksRef.current.onFilesSelected?.(files);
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
        multiple={multiple}
        accept={accept}
        className="sr-only"
        disabled={disabled}
        aria-hidden="true"
        tabIndex={-1}
      />
    </>
  );
}

export default function ProjectFormModal({ project, onClose, onSave }) {
  const [values, setValues] = useState(() => createProjectFormValues(project));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [pending, setPending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [thumbnailProgress, setThumbnailProgress] = useState(null);
  const [galleryProgress, setGalleryProgress] = useState([]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const initialValuesRef = useRef(JSON.stringify(values));
  const slugTouchedRef = useRef(Boolean(project?.slug));
  const contentRef = useRef(null);
  const scrollAreaRef = useRef(null);
  const filePickerScrollTopRef = useRef(0);
  const orphanedStagedImagesRef = useRef([]);
  const titleRef = useRef(null);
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
    if (isDirty) setConfirmDiscard(true);
    else onClose();
  };

  const updateField = (field, value) => {
    if (field === 'slug') slugTouchedRef.current = true;
    setValues((current) => {
      const next = { ...current, [field]: value };
      if (field === 'title' && !slugTouchedRef.current) next.slug = slugifyProjectTitle(value);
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

  const cleanupStagedImages = async (images) => {
    return cleanupStagedProjectImages(images, projectImageUploadService);
  };

  const discardAndClose = async () => {
    if (pending || isUploading) return;
    setIsUploading(true);
    setSubmitError('');
    try {
      const cleaned = await cleanupStagedImages([
        { publicId: values.thumbnailPublicId, uploadToken: values.thumbnailUploadToken },
        ...values.galleryImages,
        ...orphanedStagedImagesRef.current,
      ]);
      if (!cleaned) {
        setSubmitError('A staged upload could not be cleaned up. Check the connection and retry before discarding.');
        return;
      }
      orphanedStagedImagesRef.current = [];
      onClose();
    } finally {
      setIsUploading(false);
    }
  };

  const uploadThumbnail = async (file) => {
    if (!file) return;
    const validationError = validateProjectImageFile(file);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }
    setIsUploading(true);
    setThumbnailProgress(0);
    setSubmitError('');
    try {
      const uploaded = await projectImageUploadService.uploadToCloudinary(file, setThumbnailProgress);
      const current = { publicId: values.thumbnailPublicId, uploadToken: values.thumbnailUploadToken };
      if (current.uploadToken) {
        try {
          const cleaned = await cleanupStagedImages([current]);
          if (!cleaned) throw new Error('cleanup pending');
        } catch {
          const replacementCleaned = await cleanupStagedImages([uploaded]);
          if (!replacementCleaned) orphanedStagedImagesRef.current.push(uploaded);
          throw new Error('The previous staged thumbnail could not be cleaned up. Try again.');
        }
      }
      setValues((previous) => ({
        ...previous,
        thumbnailUrl: uploaded.url,
        thumbnailPublicId: uploaded.publicId,
        thumbnailUploadToken: uploaded.uploadToken,
      }));
      setErrors((previous) => ({ ...previous, thumbnailUrl: undefined }));
    } catch (error) {
      setSubmitError(error instanceof Error && error.name === 'Error'
        ? error.message
        : getSafeProjectImageUploadError(error));
    } finally {
      setThumbnailProgress(null);
      setIsUploading(false);
    }
  };

  const changeThumbnailUrl = (url) => {
    if (values.thumbnailUploadToken) return;
    setValues((current) => ({ ...current, thumbnailUrl: url, thumbnailPublicId: '', thumbnailUploadToken: '' }));
  };

  const replaceThumbnailWithUrl = async () => {
    if (!values.thumbnailUploadToken) return;
    setIsUploading(true);
    try {
      const cleaned = await cleanupStagedImages([{
        publicId: values.thumbnailPublicId,
        uploadToken: values.thumbnailUploadToken,
      }]);
      if (!cleaned) {
        setSubmitError('The staged thumbnail could not be removed yet. Try again.');
        return;
      }
      setValues((current) => ({ ...current, thumbnailUrl: '', thumbnailPublicId: '', thumbnailUploadToken: '' }));
    } catch (error) {
      setSubmitError(getSafeProjectImageUploadError(error));
    } finally {
      setIsUploading(false);
    }
  };

  const uploadGalleryFiles = async (files) => {
    const selected = [...files];
    if (!selected.length) return;
    if (values.galleryImages.length + selected.length > 12) {
      setErrors((current) => ({ ...current, galleryImages: 'A project can contain at most 12 gallery images.' }));
      return;
    }
    const invalidFile = selected.find((file) => validateProjectImageFile(file));
    if (invalidFile) {
      setSubmitError(validateProjectImageFile(invalidFile));
      return;
    }

    setIsUploading(true);
    setGalleryProgress(selected.map((file) => ({ name: file.name, progress: 0 })));
    setSubmitError('');
    try {
      for (let index = 0; index < selected.length; index += 1) {
        const uploaded = await projectImageUploadService.uploadToCloudinary(selected[index], (progress) => {
          setGalleryProgress((current) => current.map((item, itemIndex) => (
            itemIndex === index ? { ...item, progress } : item
          )));
        });
        setValues((current) => ({
          ...current,
          galleryImages: [...current.galleryImages, createGalleryFormImage(uploaded)],
        }));
      }
    } catch (error) {
      setSubmitError(getSafeProjectImageUploadError(error));
    } finally {
      setGalleryProgress([]);
      setIsUploading(false);
    }
  };

  const replaceGalleryImageWithUrl = async (clientId) => {
    const image = values.galleryImages.find((entry) => entry.clientId === clientId);
    if (!image?.uploadToken) return;
    setIsUploading(true);
    try {
      const cleaned = await cleanupStagedImages([image]);
      if (!cleaned) {
        setSubmitError('The staged image could not be removed yet. Try again.');
        return;
      }
      setValues((current) => ({
        ...current,
        galleryImages: current.galleryImages.map((entry) => entry.clientId === clientId
          ? { ...entry, url: '', publicId: '', uploadToken: '' }
          : entry),
      }));
    } catch (error) {
      setSubmitError(getSafeProjectImageUploadError(error));
    } finally {
      setIsUploading(false);
    }
  };

  const addGalleryUrl = () => {
    if (values.galleryImages.length >= 12) {
      setErrors((current) => ({ ...current, galleryImages: 'A project can contain at most 12 gallery images.' }));
      return;
    }
    setValues((current) => ({
      ...current,
      galleryImages: [...current.galleryImages, createGalleryFormImage()],
    }));
    setErrors((current) => ({ ...current, galleryImages: undefined }));
  };

  const replaceGalleryImage = async (clientId, file) => {
    if (!file) return;
    const validationError = validateProjectImageFile(file);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }
    const previousImage = values.galleryImages.find((entry) => entry.clientId === clientId);
    if (!previousImage) return;

    setIsUploading(true);
    setSubmitError('');
    try {
      const uploaded = await projectImageUploadService.uploadToCloudinary(file);
      if (previousImage.uploadToken) {
        try {
          const cleaned = await cleanupStagedImages([previousImage]);
          if (!cleaned) throw new Error('cleanup pending');
        } catch {
          const replacementCleaned = await cleanupStagedImages([uploaded]);
          if (!replacementCleaned) orphanedStagedImagesRef.current.push(uploaded);
          setSubmitError('The previous staged image could not be cleaned up. The replacement was discarded; try again.');
          return;
        }
      }
      setValues((current) => ({
        ...current,
        galleryImages: replaceGalleryFormImage(current.galleryImages, clientId, uploaded),
      }));
    } catch (error) {
      setSubmitError(getSafeProjectImageUploadError(error));
    } finally {
      setIsUploading(false);
    }
  };

  const updateGalleryImage = (clientId, field, value) => {
    const image = values.galleryImages.find((entry) => entry.clientId === clientId);
    if (!image || (field === 'url' && image.uploadToken)) return;
    setValues((current) => ({
      ...current,
      galleryImages: updateGalleryFormImage(current.galleryImages, clientId, field, value),
    }));
  };

  const removeGalleryImage = async (clientId) => {
    const image = values.galleryImages.find((entry) => entry.clientId === clientId);
    if (!image) return;
    if (image?.uploadToken) {
      setIsUploading(true);
      try {
        const cleaned = await cleanupStagedImages([image]);
        if (!cleaned) {
          setSubmitError('The staged image could not be removed yet. Try again.');
          setIsUploading(false);
          return;
        }
      } catch (error) {
        setSubmitError(getSafeProjectImageUploadError(error));
        setIsUploading(false);
        return;
      }
      setIsUploading(false);
    }
    setValues((current) => ({
      ...current,
      galleryImages: removeGalleryFormImage(current.galleryImages, clientId),
    }));
    setErrors((current) => ({ ...current, galleryImages: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (pending || isUploading) return;
    const validationErrors = validateProjectForm(values);
    setErrors(validationErrors);
    setSubmitError('');
    if (Object.keys(validationErrors).length) {
      const firstInvalidField = Object.keys(validationErrors)[0];
      contentRef.current?.querySelector(`[name="${firstInvalidField}"]`)?.focus();
      return;
    }

    setPending(true);
    try {
      const orphanedUploadsCleaned = await cleanupStagedImages(orphanedStagedImagesRef.current);
      if (!orphanedUploadsCleaned) {
        setSubmitError('A staged replacement image could not be cleaned up yet. Retry or discard the form before saving.');
        setPending(false);
        return;
      }
      orphanedStagedImagesRef.current = [];
      await onSave(serializeProjectForm(values));
    } catch (error) {
      setSubmitError(getSafeProjectError(error, 'Project could not be saved. Review the fields and try again.'));
      setPending(false);
    }
  };

  const busy = pending || isUploading;
  const thumbnailPreview = {
    url: values.thumbnailUrl,
    altText: values.thumbnailAltText,
  };

  return (
    <AdminModal
      title={confirmDiscard ? 'Discard unsaved changes?' : (project ? 'Edit project' : 'Create project')}
      description={confirmDiscard
        ? 'Your unsaved project changes will be lost if you leave this form.'
        : 'Manage the project fields used by the public portfolio.'}
      onClose={requestClose}
      size="max-w-4xl"
    >
      {confirmDiscard ? (
        <div ref={contentRef} className="space-y-5 px-5 py-5 sm:px-6">
          {submitError && <AdminNotice type="error">{submitError}</AdminNotice>}
          {!submitError && <AdminNotice type="error">This form contains unsaved changes. Newly staged uploads will be removed before discarding.</AdminNotice>}
          <div className="flex flex-col-reverse justify-end gap-2 border-t border-white/[0.06] pt-4 sm:flex-row">
            <AdminButton variant="secondary" disabled={isUploading} onClick={() => { setConfirmDiscard(false); setSubmitError(''); }}>Keep editing</AdminButton>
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
                Title <span className="text-rose-300" aria-hidden="true">*</span>
                <input ref={titleRef} name="title" value={values.title} maxLength={120} onChange={(event) => updateField('title', event.target.value)} className={inputClass} autoComplete="off" disabled={busy} />
                <FieldError error={errors.title} />
              </label>
              <label className="text-xs font-semibold text-slate-300">
                Slug <span className="text-rose-300" aria-hidden="true">*</span>
                <input name="slug" value={values.slug} maxLength={140} onChange={(event) => updateField('slug', event.target.value)} className={inputClass} autoComplete="off" disabled={busy} />
                <FieldError error={errors.slug} />
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-300">
              Short description <span className="text-rose-300" aria-hidden="true">*</span>
              <textarea name="shortDescription" value={values.shortDescription} maxLength={280} rows={2} onChange={(event) => updateField('shortDescription', event.target.value)} className={`${textareaClass} min-h-20`} disabled={busy} />
              <FieldError error={errors.shortDescription} />
            </label>

            <label className="block text-xs font-semibold text-slate-300">
              Full description <span className="text-rose-300" aria-hidden="true">*</span>
              <textarea name="description" value={values.description} maxLength={10000} rows={5} onChange={(event) => updateField('description', event.target.value)} className={textareaClass} disabled={busy} />
              <FieldError error={errors.description} />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-300">
                Category <span className="text-rose-300" aria-hidden="true">*</span>
                <input name="category" value={values.category} maxLength={80} onChange={(event) => updateField('category', event.target.value)} className={inputClass} disabled={busy} />
                <FieldError error={errors.category} />
              </label>
              <label className="text-xs font-semibold text-slate-300">
                Thumbnail URL/path
                <input name="thumbnailUrl" type="text" value={values.thumbnailUrl} maxLength={2048} onChange={(event) => changeThumbnailUrl(event.target.value)} className={inputClass} placeholder="/images/project.png or https://…" readOnly={Boolean(values.thumbnailUploadToken)} disabled={busy} />
                <FieldError error={errors.thumbnailUrl} />
                {values.thumbnailUploadToken && (
                  <button type="button" onClick={() => void replaceThumbnailWithUrl()} disabled={busy} className="mt-2 text-xs font-semibold text-indigo-300 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:opacity-50">
                    Replace upload with URL/path
                  </button>
                )}
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <label className="text-xs font-semibold text-slate-300">
                Thumbnail alt text
                <input name="thumbnailAltText" value={values.thumbnailAltText} maxLength={240} onChange={(event) => updateField('thumbnailAltText', event.target.value)} className={inputClass} disabled={busy} />
                <FieldError error={errors.thumbnailAltText} />
              </label>
              <FilePickerButton
                label={<><Upload className="h-4 w-4" />Upload thumbnail</>}
                accept="image/jpeg,image/png,image/webp,image/avif"
                disabled={busy}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-4 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
                onPickerStart={rememberFilePickerScroll}
                onPickerComplete={restoreFilePickerScroll}
                onFilesSelected={(files) => { void uploadThumbnail(files[0]); }}
              />
            </div>
            <UploadProgress label="Uploading thumbnail" value={thumbnailProgress} />
            <ImagePreview image={thumbnailPreview} title={values.title || 'Project'} />

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-300">
                Tags <span className="font-normal text-slate-500">(comma or line separated, up to 20)</span>
                <textarea name="tags" value={values.tags} rows={3} onChange={(event) => updateField('tags', event.target.value)} className={textareaClass} disabled={busy} />
                <FieldError error={errors.tags} />
              </label>
              <label className="text-xs font-semibold text-slate-300">
                Technologies <span className="font-normal text-slate-500">(comma or line separated)</span>
                <textarea name="technologies" value={values.technologies} rows={3} onChange={(event) => updateField('technologies', event.target.value)} className={textareaClass} disabled={busy} />
                <FieldError error={errors.technologies} />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-300">
                Live demo URL
                <input name="liveUrl" type="url" value={values.liveUrl} maxLength={2048} onChange={(event) => updateField('liveUrl', event.target.value)} className={inputClass} placeholder="https://…" disabled={busy} />
                <FieldError error={errors.liveUrl} />
              </label>
              <label className="text-xs font-semibold text-slate-300">
                GitHub URL
                <input name="githubUrl" type="url" value={values.githubUrl} maxLength={2048} onChange={(event) => updateField('githubUrl', event.target.value)} className={inputClass} placeholder="https://…" disabled={busy} />
                <FieldError error={errors.githubUrl} />
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-300">
              Architecture notes
              <textarea name="architectureNotes" value={values.architectureNotes} maxLength={5000} rows={4} onChange={(event) => updateField('architectureNotes', event.target.value)} className={textareaClass} disabled={busy} />
              <FieldError error={errors.architectureNotes} />
            </label>

            <label className="block text-xs font-semibold text-slate-300">
              Challenges <span className="font-normal text-slate-500">(one note per line)</span>
              <textarea name="challenges" value={values.challenges} rows={3} onChange={(event) => updateField('challenges', event.target.value)} className={textareaClass} disabled={busy} />
              <FieldError error={errors.challenges} />
            </label>

            <section aria-labelledby="project-gallery-heading" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 id="project-gallery-heading" className="text-xs font-semibold text-slate-300">Gallery images</h3>
                  <p className="mt-1 text-[11px] text-slate-500">Upload images or keep using local and external image URLs. Maximum 12.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <AdminButton variant="secondary" icon={ImagePlus} disabled={busy || values.galleryImages.length >= 12} onClick={addGalleryUrl}>Add URL</AdminButton>
                  <FilePickerButton
                    label={<><Upload className="h-4 w-4" />Upload gallery images</>}
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={busy || values.galleryImages.length >= 12}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-4 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
                    onPickerStart={rememberFilePickerScroll}
                    onPickerComplete={restoreFilePickerScroll}
                    onFilesSelected={(files) => { void uploadGalleryFiles(files); }}
                  />
                </div>
              </div>
              {galleryProgress.map((item, index) => (
                <UploadProgress key={`${item.name}-${index}`} label={`Uploading ${item.name}`} value={item.progress} />
              ))}
              <FieldError error={errors.galleryImages} />
              {values.galleryImages.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-5 text-center text-xs text-slate-500">No gallery images added.</p>
              ) : (
                <div className="space-y-3">
                  {values.galleryImages.map((image, index) => (
                    <div key={image.clientId} className="rounded-xl border border-white/[0.07] bg-[#080c18] p-3 sm:p-4">
                      <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
                        <label className="text-xs font-semibold text-slate-300">
                          Image URL/path {index + 1}
                          <input name={index === 0 ? 'galleryImages' : undefined} value={image.url} maxLength={2048} onChange={(event) => updateGalleryImage(image.clientId, 'url', event.target.value)} className={inputClass} readOnly={Boolean(image.uploadToken)} disabled={busy} />
                        </label>
                        <label className="text-xs font-semibold text-slate-300">
                          Alt text
                          <input value={image.altText} maxLength={240} onChange={(event) => updateGalleryImage(image.clientId, 'altText', event.target.value)} className={inputClass} disabled={busy} />
                        </label>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {image.uploadToken && (
                          <button type="button" onClick={() => void replaceGalleryImageWithUrl(image.clientId)} disabled={busy} className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-semibold text-indigo-300 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:opacity-50">
                            Use URL/path instead
                          </button>
                        )}
                        <FilePickerButton
                          label={<><Upload className="h-4 w-4" />Replace upload</>}
                          accept="image/jpeg,image/png,image/webp,image/avif"
                          disabled={busy}
                          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
                          onPickerStart={rememberFilePickerScroll}
                          onPickerComplete={restoreFilePickerScroll}
                          onFilesSelected={(files) => { void replaceGalleryImage(image.clientId, files[0]); }}
                        />
                        <AdminButton variant="danger" icon={Trash2} disabled={busy} aria-label={`Remove gallery image ${index + 1}`} onClick={() => void removeGalleryImage(image.clientId)}>
                          Remove
                        </AdminButton>
                      </div>
                      <ImagePreview image={image} title={`${values.title || 'Project'} gallery image ${index + 1}`} />
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_1.2fr]">
              <label className="text-xs font-semibold text-slate-300">
                Display order
                <input name="displayOrder" type="number" min="0" step="1" value={values.displayOrder} onChange={(event) => updateField('displayOrder', event.target.value)} className={inputClass} disabled={busy} />
                <FieldError error={errors.displayOrder} />
              </label>
              <label className="text-xs font-semibold text-slate-300">
                Publication status
                <select name="status" value={values.status} onChange={(event) => updateField('status', event.target.value)} className={inputClass} disabled={busy}>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
                <FieldError error={errors.status} />
              </label>
              <label className="flex min-h-11 items-center gap-3 self-end rounded-xl border border-white/[0.09] bg-[#080c18] px-3.5 py-2.5 text-sm text-slate-300">
                <input name="featured" type="checkbox" checked={values.featured} onChange={(event) => updateField('featured', event.target.checked)} className="h-4 w-4 rounded border-white/20 bg-slate-900 text-indigo-500 focus:ring-indigo-400" disabled={busy} />
                Featured project
              </label>
            </div>
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-white/[0.07] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            <AdminButton variant="secondary" disabled={busy} onClick={requestClose}>Cancel</AdminButton>
            <AdminButton type="submit" disabled={busy} aria-busy={busy}>
              {pending ? 'Saving...' : (isUploading ? 'Uploading...' : (project ? 'Save project' : 'Create project'))}
            </AdminButton>
          </div>
        </form>
      )}
    </AdminModal>
  );
}
