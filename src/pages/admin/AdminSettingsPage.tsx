import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  Loader2,
  LogOut,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAdminPageMeta } from '../../components/admin/AdminLayout';
import {
  AdminPreviewModal,
  type AdminPreviewTarget,
} from '../../components/admin/AdminPreviewModal';
import {
  AdminLoadingSkeleton,
  AdminPageHeader,
  FormError,
} from '../../components/admin/AdminUiPrimitives';
import { SingleImageUploader } from '../../components/admin/SingleImageUploader';
import {
  UnsavedChangesDialog,
  useUnsavedChangesWarning,
} from '../../components/admin/UnsavedChangesDialog';
import { Button } from '../../components/ui/Button';
import { useAdminAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { useToast } from '../../context/ToastContext';
import { formatAdminFirestoreError } from '../../lib/firestoreErrors';
import { syncPublicWebsiteCache } from '../../services/adminSync';
import { deleteCloudinaryMedia } from '../../services/mediaService';
import {
  fetchWebsiteSettings,
  updateWebsiteSettingsAdmin,
} from '../../services/settingsService';
import type { MediaItem, SiteSettings, SocialLink } from '../../types';
import { sanitizeSocialLinksInput } from '../../utils/adminHelpers';

export default function AdminSettingsPage() {
  useAdminPageMeta('Website Settings', [
    { label: 'Dashboard', to: '/admin' },
    { label: 'Settings' },
  ]);

  const navigate = useNavigate();
  const { user, logoutAdmin } = useAdminAuth();
  const { refresh: refreshGlobalSettings } = useSiteSettings();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(null);

  // Branding
  const [brandName, setBrandName] = useState('MEXICANA');
  const [tagline, setTagline] = useState('More Than Friends.');
  const [logo, setLogo] = useState<MediaItem | null>(null);

  // Homepage Hero
  const [heroPhoto, setHeroPhoto] = useState<MediaItem | null>(null);
  const [heroTitle, setHeroTitle] = useState('MEXICANA');
  const [heroSupportingText, setHeroSupportingText] = useState('');

  // About Us & Editorial Copy
  const [aboutIntro, setAboutIntro] = useState('');
  const [storyTitle, setStoryTitle] = useState('');
  const [storyParagraphsText, setStoryParagraphsText] = useState('');
  const [closingStatement, setClosingStatement] = useState('');
  const [groupPhoto, setGroupPhoto] = useState<MediaItem | null>(null);
  const [statementQuote, setStatementQuote] = useState('');
  const [statementPhoto, setStatementPhoto] = useState<MediaItem | null>(null);
  const [gangSubtitle, setGangSubtitle] = useState('');
  const [footerNote, setFooterNote] = useState('');

  // Social Links
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);

  // Track original media for safe post-save cleanup of replaced assets
  const originalMediaRef = useRef<Array<MediaItem | null>>([]);
  const sessionUploadsRef = useRef<MediaItem[]>([]);

  useUnsavedChangesWarning(isDirty);

  const populateForm = useCallback((data: SiteSettings) => {
    setBrandName(data.brandName || 'MEXICANA');
    setTagline(data.tagline || 'More Than Friends.');
    setLogo(data.logo ?? null);
    setHeroPhoto(data.heroPhoto ?? null);
    setHeroTitle(data.heroTitle || data.brandName || 'MEXICANA');
    setHeroSupportingText(data.heroSupportingText || '');
    setAboutIntro(data.aboutContent.intro || '');
    setStoryTitle(data.aboutContent.storyTitle || '');
    setStoryParagraphsText((data.aboutContent.storyParagraphs ?? []).join('\n\n'));
    setClosingStatement(data.aboutContent.closingStatement || '');
    setGroupPhoto(data.aboutContent.groupPhoto ?? null);
    setStatementQuote(data.statementQuote || '');
    setStatementPhoto(data.statementPhoto ?? null);
    setGangSubtitle(data.gangSubtitle || '');
    setFooterNote(data.footerNote || '');
    setSocialLinks((data.socialLinks ?? []).map((l) => ({ ...l })));

    originalMediaRef.current = [
      data.logo ?? null,
      data.heroPhoto ?? null,
      data.aboutContent.groupPhoto ?? null,
      data.statementPhoto ?? null,
    ];
    sessionUploadsRef.current = [];
    setIsDirty(false);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    syncPublicWebsiteCache('settings');
    fetchWebsiteSettings()
      .then((data) => {
        if (active) populateForm(data);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load website settings.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [populateForm]);

  const parsedParagraphs = useMemo(
    () =>
      storyParagraphsText
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .slice(0, 10),
    [storyParagraphsText]
  );

  const previewSettings = useMemo<SiteSettings>(
    () => ({
      brandName: brandName.trim() || 'MEXICANA',
      tagline: tagline.trim() || 'More Than Friends.',
      logo,
      heroTitle: heroTitle.trim() || brandName.trim() || 'MEXICANA',
      heroSupportingText: heroSupportingText.trim(),
      heroPhoto,
      statementQuote: statementQuote.trim(),
      statementPhoto,
      gangSubtitle: gangSubtitle.trim(),
      footerNote: footerNote.trim(),
      aboutContent: {
        intro: aboutIntro.trim(),
        storyTitle: storyTitle.trim(),
        storyParagraphs: parsedParagraphs,
        closingStatement: closingStatement.trim(),
        groupPhoto,
        isPlaceholderCopy: false,
      },
      socialLinks: socialLinks.filter((l) => l.label.trim() && l.url.trim()),
    }),
    [
      brandName,
      tagline,
      logo,
      heroTitle,
      heroSupportingText,
      heroPhoto,
      statementQuote,
      statementPhoto,
      gangSubtitle,
      footerNote,
      aboutIntro,
      storyTitle,
      parsedParagraphs,
      closingStatement,
      groupPhoto,
      socialLinks,
    ]
  );

  const handleAddSocialLink = () => {
    if (socialLinks.length >= 8) return;
    setSocialLinks((prev) => [
      ...prev,
      { label: prev.length === 0 ? 'Instagram' : '', url: '' },
    ]);
    setIsDirty(true);
  };

  const handleUpdateSocialLink = (index: number, field: keyof SocialLink, value: string) => {
    setSocialLinks((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
    setIsDirty(true);
  };

  const handleRemoveSocialLink = (index: number) => {
    setSocialLinks((prev) => prev.filter((_, idx) => idx !== index));
    setIsDirty(true);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);

    if (!brandName.trim()) {
      setError('Gang name is required.');
      return;
    }
    if (!tagline.trim()) {
      setError('Tagline is required.');
      return;
    }

    const linksResult = sanitizeSocialLinksInput(socialLinks, 8);
    if (!linksResult.valid) {
      setError(linksResult.error || 'Please check your social media links.');
      return;
    }

    setSaving(true);
    try {
      await updateWebsiteSettingsAdmin({
        brandName: brandName.trim(),
        tagline: tagline.trim(),
        logo,
        heroTitle: heroTitle.trim() || brandName.trim(),
        heroSupportingText: heroSupportingText.trim(),
        heroPhoto,
        statementQuote: statementQuote.trim(),
        statementPhoto,
        gangSubtitle: gangSubtitle.trim(),
        footerNote: footerNote.trim(),
        aboutContent: {
          intro: aboutIntro.trim(),
          storyTitle: storyTitle.trim(),
          storyParagraphs: parsedParagraphs,
          closingStatement: closingStatement.trim(),
          groupPhoto,
          isPlaceholderCopy: false,
        },
        socialLinks: linksResult.links,
      });

      // Clean up replaced branding images only after Firestore save succeeds
      const keptPublicIds = new Set(
        [logo, heroPhoto, groupPhoto, statementPhoto]
          .map((item) => item?.publicId)
          .filter((id): id is string => Boolean(id))
      );

      const candidatesToCleanup = [
        ...originalMediaRef.current,
        ...sessionUploadsRef.current,
      ];
      const cleaned = new Set<string>();
      for (const item of candidatesToCleanup) {
        if (
          item?.publicId &&
          item.publicId.startsWith('mexicana/') &&
          !keptPublicIds.has(item.publicId) &&
          !cleaned.has(item.publicId)
        ) {
          cleaned.add(item.publicId);
          await deleteCloudinaryMedia({
            publicId: item.publicId,
            resourceType: item.resourceType,
            deliveryType: item.deliveryType,
          }).catch(() => {});
        }
      }

      originalMediaRef.current = [logo, heroPhoto, groupPhoto, statementPhoto];
      sessionUploadsRef.current = [];
      setSocialLinks(linksResult.links);
      setIsDirty(false);

      syncPublicWebsiteCache('settings');
      await refreshGlobalSettings();
      showToast('Website settings saved and synced to the public site.', 'success');
    } catch (err) {
      const friendlyMessage = await formatAdminFirestoreError(
        err,
        'Failed to save settings. Your edits are preserved so you can retry.'
      );
      setError(friendlyMessage);
    } finally {
      setSaving(false);
    }
  };

  const performSignOut = async () => {
    setSigningOut(true);
    try {
      await logoutAdmin();
      navigate('/admin/login', { replace: true });
    } catch {
      showToast('Could not sign out cleanly. Please try again.', 'error');
      setSigningOut(false);
    }
  };

  const handleSignOutClick = () => {
    if (isDirty) {
      setPendingLeaveAction(() => () => void performSignOut());
      return;
    }
    void performSignOut();
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <AdminPageHeader title="Website Settings" />
        <AdminLoadingSkeleton rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Website Settings"
        subtitle="Manage MEXICANA branding, homepage hero, About Us editorial copy, social links, and administrator session."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewTarget({ kind: 'hero', settings: previewSettings })}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#292929] bg-[#181818] px-3 text-xs font-medium text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview Hero</span>
            </button>
            <Button
              type="submit"
              form="admin-settings-form"
              variant="primary"
              size="sm"
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Settings</span>
                </>
              )}
            </Button>
          </div>
        }
      />

      <FormError message={error} />

      <form id="admin-settings-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Section A: Branding */}
        <section className="rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5 space-y-4">
          <div className="border-b border-[#242424] pb-2.5">
            <h2 className="font-display text-sm font-bold text-[#F5F3EC]">
              Branding
            </h2>
            <p className="text-[11px] text-[#8A8A8A]">
              Core identity shown across the navigation bar, footer, and metadata.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-brand-name"
                className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
              >
                Gang Name <span className="text-[#E64C36]">*</span>
              </label>
              <input
                id="settings-brand-name"
                type="text"
                required
                maxLength={80}
                value={brandName}
                disabled={saving}
                onChange={(e) => {
                  setBrandName(e.target.value);
                  setIsDirty(true);
                }}
                className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-tagline"
                className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
              >
                Tagline <span className="text-[#E64C36]">*</span>
              </label>
              <input
                id="settings-tagline"
                type="text"
                required
                maxLength={160}
                value={tagline}
                disabled={saving}
                onChange={(e) => {
                  setTagline(e.target.value);
                  setIsDirty(true);
                }}
                className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
              />
            </div>
          </div>

          <SingleImageUploader
            label="Website Logo (optional)"
            helperText="Optional mark stored in Cloudinary branding folder. Text wordmark remains active if omitted."
            folderCategory="branding"
            aspectClass="aspect-square"
            value={logo}
            disabled={saving}
            onChange={(next, meta) => {
              if (meta?.newlyUploaded) sessionUploadsRef.current.push(meta.newlyUploaded);
              setLogo(next);
              setIsDirty(true);
            }}
          />
        </section>

        {/* Section B: Homepage Hero */}
        <section className="rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#242424] pb-2.5">
            <div>
              <h2 className="font-display text-sm font-bold text-[#F5F3EC]">
                Homepage Hero
              </h2>
              <p className="text-[11px] text-[#8A8A8A]">
                Hero photograph, headline, and supporting text at the top of the public homepage.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewTarget({ kind: 'hero', settings: previewSettings })}
              className="inline-flex h-8 items-center gap-1 rounded border border-[#292929] bg-[#141414] px-2.5 text-xs text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview</span>
            </button>
          </div>

          <SingleImageUploader
            label="Hero Photograph"
            helperText="Wide editorial landscape group photograph (16:9 recommended)."
            folderCategory="branding"
            aspectClass="aspect-[16/9]"
            value={heroPhoto}
            disabled={saving}
            onChange={(next, meta) => {
              if (meta?.newlyUploaded) sessionUploadsRef.current.push(meta.newlyUploaded);
              setHeroPhoto(next);
              setIsDirty(true);
            }}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-hero-title"
                className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
              >
                Hero Title
              </label>
              <input
                id="settings-hero-title"
                type="text"
                maxLength={120}
                value={heroTitle}
                disabled={saving}
                onChange={(e) => {
                  setHeroTitle(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="MEXICANA"
                className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-hero-subtitle"
                className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
              >
                Supporting Text
              </label>
              <input
                id="settings-hero-subtitle"
                type="text"
                maxLength={240}
                value={heroSupportingText}
                disabled={saving}
                onChange={(e) => {
                  setHeroSupportingText(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="A public home for our crew, memories, trips, and moments."
                className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Section C: About Us & Editorial Copy */}
        <section className="rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5 space-y-4">
          <div className="border-b border-[#242424] pb-2.5">
            <h2 className="font-display text-sm font-bold text-[#F5F3EC]">
              About Us &amp; Editorial Copy
            </h2>
            <p className="text-[11px] text-[#8A8A8A]">
              Text and photography displayed on the About Us page, Gang directory header, and footer.
            </p>
          </div>

          <div>
            <label
              htmlFor="settings-about-intro"
              className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
            >
              Friendship Introduction
            </label>
            <textarea
              id="settings-about-intro"
              rows={2}
              maxLength={600}
              value={aboutIntro}
              disabled={saving}
              onChange={(e) => {
                setAboutIntro(e.target.value);
                setIsDirty(true);
              }}
              className="w-full rounded-md border border-[#292929] bg-[#141414] px-3 py-2 text-xs leading-relaxed text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="settings-story-title"
              className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
            >
              Story Section Title
            </label>
            <input
              id="settings-story-title"
              type="text"
              maxLength={120}
              value={storyTitle}
              disabled={saving}
              onChange={(e) => {
                setStoryTitle(e.target.value);
                setIsDirty(true);
              }}
              className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="settings-story-paragraphs"
                className="text-xs font-medium text-[#D4D2CC]"
              >
                Our Story Paragraphs
              </label>
              <span className="text-[11px] text-[#8A8A8A]">
                Separate paragraphs with a blank line ({parsedParagraphs.length}/10)
              </span>
            </div>
            <textarea
              id="settings-story-paragraphs"
              rows={5}
              value={storyParagraphsText}
              disabled={saving}
              onChange={(e) => {
                setStoryParagraphsText(e.target.value);
                setIsDirty(true);
              }}
              className="w-full rounded-md border border-[#292929] bg-[#141414] px-3 py-2 text-xs leading-relaxed text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-statement-quote"
                className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
              >
                Friendship Statement Quote
              </label>
              <input
                id="settings-statement-quote"
                type="text"
                maxLength={240}
                value={statementQuote}
                disabled={saving}
                onChange={(e) => {
                  setStatementQuote(e.target.value);
                  setIsDirty(true);
                }}
                className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-closing-statement"
                className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
              >
                About Closing Statement
              </label>
              <input
                id="settings-closing-statement"
                type="text"
                maxLength={300}
                value={closingStatement}
                disabled={saving}
                onChange={(e) => {
                  setClosingStatement(e.target.value);
                  setIsDirty(true);
                }}
                className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-gang-subtitle"
                className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
              >
                Gang Section Subtitle
              </label>
              <input
                id="settings-gang-subtitle"
                type="text"
                maxLength={180}
                value={gangSubtitle}
                disabled={saving}
                onChange={(e) => {
                  setGangSubtitle(e.target.value);
                  setIsDirty(true);
                }}
                className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-footer-note"
                className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
              >
                Footer Note
              </label>
              <input
                id="settings-footer-note"
                type="text"
                maxLength={240}
                value={footerNote}
                disabled={saving}
                onChange={(e) => {
                  setFooterNote(e.target.value);
                  setIsDirty(true);
                }}
                className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SingleImageUploader
              label="About Us Group Photograph"
              folderCategory="branding"
              aspectClass="aspect-[16/10]"
              value={groupPhoto}
              disabled={saving}
              onChange={(next, meta) => {
                if (meta?.newlyUploaded) sessionUploadsRef.current.push(meta.newlyUploaded);
                setGroupPhoto(next);
                setIsDirty(true);
              }}
            />
            <SingleImageUploader
              label="Homepage Statement Photograph"
              folderCategory="branding"
              aspectClass="aspect-[16/10]"
              value={statementPhoto}
              disabled={saving}
              onChange={(next, meta) => {
                if (meta?.newlyUploaded) sessionUploadsRef.current.push(meta.newlyUploaded);
                setStatementPhoto(next);
                setIsDirty(true);
              }}
            />
          </div>
        </section>

        {/* Section D: Social Media Links */}
        <section className="rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#242424] pb-2.5">
            <div>
              <h2 className="font-display text-sm font-bold text-[#F5F3EC]">
                Social Media Links
              </h2>
              <p className="text-[11px] text-[#8A8A8A]">
                Public links displayed in the footer (HTTP/HTTPS only, up to 8 links).
              </p>
            </div>
            <button
              type="button"
              disabled={saving || socialLinks.length >= 8}
              onClick={handleAddSocialLink}
              className="inline-flex h-8 items-center gap-1 rounded border border-[#292929] bg-[#202020] px-2.5 text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#2A2A2A] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Link</span>
            </button>
          </div>

          {socialLinks.length === 0 ? (
            <p className="text-xs text-[#737373]">
              No public social media links configured yet.
            </p>
          ) : (
            <div className="space-y-2">
              {socialLinks.map((link, idx) => (
                <div key={idx} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    maxLength={40}
                    value={link.label}
                    disabled={saving}
                    onChange={(e) => handleUpdateSocialLink(idx, 'label', e.target.value)}
                    placeholder="Label (e.g. Instagram)"
                    aria-label={`Website social link ${idx + 1} label`}
                    className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none sm:w-40"
                  />
                  <input
                    type="url"
                    maxLength={500}
                    value={link.url}
                    disabled={saving}
                    onChange={(e) => handleUpdateSocialLink(idx, 'url', e.target.value)}
                    placeholder="https://instagram.com/..."
                    aria-label={`Website social link ${idx + 1} URL`}
                    className="h-9 flex-1 rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleRemoveSocialLink(idx)}
                    aria-label={`Remove website social link ${idx + 1}`}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#292929] bg-[#141414] text-[#8A8A8A] transition-colors hover:border-[#E64C36]/40 hover:text-[#E64C36]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom Save Bar */}
        <div className="flex items-center justify-between gap-3 rounded-md border border-[#292929] bg-[#141414] px-4 py-3">
          <span className="text-xs text-[#8A8A8A]">
            {isDirty ? 'You have unsaved changes.' : 'All website settings are up to date.'}
          </span>
          <Button type="submit" variant="primary" size="sm" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Settings</span>
              </>
            )}
          </Button>
        </div>
      </form>

      {/* Section E: Administrator Account */}
      <section className="rounded-md border border-[#292929] bg-[#181818] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#292929] bg-[#141414] text-[#E64C36]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-[#F5F3EC]">
                Administrator Account
              </h2>
              <p className="mt-0.5 text-xs text-[#A3A3A3]">
                Signed in as{' '}
                <span className="font-medium text-[#F5F3EC]">
                  {user?.email || 'Authorized Administrator'}
                </span>
              </p>
              <p className="mt-0.5 text-[11px] text-[#737373]">
                Single-administrator access is enforced by Firebase Authentication and Firestore security rules.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOutClick}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#292929] bg-[#141414] px-3.5 text-xs font-medium text-[#D4D2CC] transition-colors hover:border-[#E64C36]/40 hover:bg-[#202020] hover:text-[#E64C36] disabled:opacity-50"
          >
            {signingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Sign Out</span>
          </button>
        </div>
      </section>

      <AdminPreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />

      <UnsavedChangesDialog
        open={Boolean(pendingLeaveAction)}
        onStay={() => setPendingLeaveAction(null)}
        onLeave={() => {
          const fn = pendingLeaveAction;
          setPendingLeaveAction(null);
          fn?.();
        }}
      />
    </div>
  );
}
