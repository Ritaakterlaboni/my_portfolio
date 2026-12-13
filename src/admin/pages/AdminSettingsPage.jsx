import { useEffect, useState } from 'react';
import { Save, Settings2, UserRound } from 'lucide-react';
import {
  AdminButton,
  AdminField,
  AdminLoadingState,
  AdminNotice,
  AdminPageHeader,
  ImageUploadField,
} from '../components/AdminUI';
import { getAdminProfile, saveAdminProfile } from '../services/adminDataService';

const emptyProfile = {
  name: '',
  professionalTitle: '',
  email: '',
  biography: '',
  profileImage: '',
  githubUrl: '',
  linkedinUrl: '',
  websiteUrl: '',
  instagramUrl: '',
};

function getErrorMessage(error) {
  return error instanceof Error ? error.message : 'Unable to load or save profile demo data.';
}

export default function AdminSettingsPage() {
  const [profile, setProfile] = useState(emptyProfile);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    getAdminProfile()
      .then((savedProfile) => {
        if (active) setProfile({ ...emptyProfile, ...savedProfile });
      })
      .catch((loadError) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleChange = (event) => {
    setProfile((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleReload = async () => {
    setIsLoading(true);
    setError('');
    try {
      const savedProfile = await getAdminProfile();
      setProfile({ ...emptyProfile, ...savedProfile });
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      const savedProfile = await saveAdminProfile(profile);
      setProfile({ ...emptyProfile, ...savedProfile });
      setNotice('Profile settings saved to this browser’s demo data.');
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <AdminPageHeader
        eyebrow="Admin workspace"
        title="Profile Settings"
        description="Update the profile details and social links used across your portfolio."
      />
      {notice && <AdminNotice onDismiss={() => setNotice('')}>{notice}</AdminNotice>}
      {error && (
        <AdminNotice type="error" onDismiss={() => setError('')}>
          {error}
          <button type="button" onClick={handleReload} className="ml-2 underline underline-offset-2">
            Retry
          </button>
        </AdminNotice>
      )}
      {isLoading ? (
        <AdminLoadingState label="Loading profile settings..." />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <section className="rounded-2xl border border-white/[0.07] bg-[#0d1222] p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-white/[0.06] pb-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-400/[0.1] text-indigo-300">
                <UserRound className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Public profile</h2>
                <p className="mt-1 text-[11px] text-slate-500">Basic information shown on your portfolio.</p>
              </div>
            </div>
            <div className="space-y-4">
              <ImageUploadField
                label="Profile image"
                preview={profile.profileImage}
                onChange={(profileImage) => setProfile((current) => ({ ...current, profileImage }))}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <AdminField label="Name" name="name" value={profile.name} onChange={handleChange} required />
                <AdminField
                  label="Professional title"
                  name="professionalTitle"
                  value={profile.professionalTitle}
                  onChange={handleChange}
                  placeholder="Frontend Developer"
                  required
                />
              </div>
              <AdminField label="Email" name="email" type="email" value={profile.email} onChange={handleChange} required />
              <AdminField
                label="Biography"
                name="biography"
                type="textarea"
                rows={5}
                value={profile.biography}
                onChange={handleChange}
                placeholder="Write a short professional introduction"
              />
            </div>
          </section>

          <section className="rounded-2xl border border-white/[0.07] bg-[#0d1222] p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-white/[0.06] pb-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-400/[0.09] text-cyan-300">
                <Settings2 className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Social links</h2>
                <p className="mt-1 text-[11px] text-slate-500">Add the profiles you want visitors to find.</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <AdminField label="GitHub URL" name="githubUrl" type="url" value={profile.githubUrl} onChange={handleChange} placeholder="https://github.com/username" />
              <AdminField label="LinkedIn URL" name="linkedinUrl" type="url" value={profile.linkedinUrl} onChange={handleChange} placeholder="https://linkedin.com/in/username" />
              <AdminField label="Website URL" name="websiteUrl" type="url" value={profile.websiteUrl} onChange={handleChange} placeholder="https://example.com" />
              <AdminField label="Instagram URL" name="instagramUrl" type="url" value={profile.instagramUrl} onChange={handleChange} placeholder="https://instagram.com/username" />
            </div>
          </section>

          <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
            <p className="text-[11px] text-slate-600">Demo settings are stored only in this browser.</p>
            <AdminButton type="submit" icon={Save} disabled={isSaving}>
              {isSaving ? 'Saving changes...' : 'Save Changes'}
            </AdminButton>
          </div>
        </form>
      )}
    </>
  );
}
