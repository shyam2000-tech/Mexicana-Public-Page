import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Loader2, Lock, Plus, Trash2, X } from 'lucide-react';
import { syncPublicWebsiteCache } from '../../services/adminSync';
import { deleteCloudinaryMedia } from '../../services/mediaService';
import { createMemberAdmin, updateMemberAdmin } from '../../services/membersService';
import { useToast } from '../../context/ToastContext';
import type { MediaItem, Member, SocialLink } from '../../types';
import {
  generateDocId,
  generateSlug,
  validateMemberFormInput,
} from '../../utils/adminHelpers';
import { Button } from '../ui/Button';
import { AdminPreviewModal, type AdminPreviewTarget } from './AdminPreviewModal';
import { FormError } from './AdminUiPrimitives';
import { SingleImageUploader } from './SingleImageUploader';
import {
  UnsavedChangesDialog,
  useUnsavedChangesWarning,
} from './UnsavedChangesDialog';

interface MemberFormModalProps {
  open: boolean;
  member: Member | null;
  defaultDisplayOrder: number;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function MemberFormModal({
  open,
  member,
  defaultDisplayOrder,
  onClose,
  onSaved,
}: MemberFormModalProps) {
  const { showToast } = useToast();
  const isEdit = Boolean(member);

  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [description, setDescription] = useState('');
  const [avatar, setAvatar] = useState<MediaItem | null>(null);
  const [birthday, setBirthday] = useState('');
  const [showBirthday, setShowBirthday] = useState(false);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [displayOrder, setDisplayOrder] = useState<number>(defaultDisplayOrder);
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(null);

  const originalAvatarRef = useRef<MediaItem | null>(null);
  const sessionUploadsRef = useRef<MediaItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setName(member?.fullName ?? '');
    setNickname(member?.nickname ?? '');
    setDescription(member?.shortBio ?? '');
    setAvatar(member?.avatar ?? null);
    setBirthday(member?.birthday ?? '');
    setShowBirthday(Boolean(member?.showBirthday));
    setSocialLinks(member?.socialLinks ? member.socialLinks.map((l) => ({ ...l })) : []);
    setDisplayOrder(member?.displayOrder ?? defaultDisplayOrder);
    setIsActive(member ? member.isActive !== false : true);
    setError(null);
    setIsDirty(false);
    setConfirmDiscardOpen(false);
    originalAvatarRef.current = member?.avatar ?? null;
    sessionUploadsRef.current = [];
  }, [open, member, defaultDisplayOrder]);

  useUnsavedChangesWarning(open && isDirty);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !previewTarget && !confirmDiscardOpen) {
        if (isDirty) {
          setConfirmDiscardOpen(true);
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, saving, previewTarget, confirmDiscardOpen, isDirty, onClose]);

  const cleanupUnusedSessionUploads = async (keptPublicId: string | null) => {
    const unused = sessionUploadsRef.current.filter(
      (item) => item.publicId && item.publicId !== keptPublicId
    );
    for (const item of unused) {
      await deleteCloudinaryMedia({
        publicId: item.publicId,
        resourceType: item.resourceType,
        deliveryType: item.deliveryType,
      }).catch(() => {});
    }
    sessionUploadsRef.current = [];
  };

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    void cleanupUnusedSessionUploads(originalAvatarRef.current?.publicId ?? null);
    onClose();
  };

  const handleConfirmDiscard = () => {
    setConfirmDiscardOpen(false);
    void cleanupUnusedSessionUploads(originalAvatarRef.current?.publicId ?? null);
    onClose();
  };

  const previewMember = useMemo<Member>(() => {
    const cleanName = name.trim() || 'Member Name';
    return {
      id: member?.id ?? 'preview-member',
      slug: member?.slug ?? generateSlug(cleanName, 'member'),
      fullName: cleanName,
      nickname: nickname.trim(),
      shortBio: description.trim(),
      birthday: showBirthday && birthday.trim() ? birthday.trim() : null,
      showBirthday,
      socialLinks: socialLinks.filter((l) => l.label.trim() && l.url.trim()),
      avatar,
      placeholderNumber: String(Math.max(1, displayOrder)).padStart(2, '0'),
      placeholderTone: member?.placeholderTone ?? 'from-[#2A201E] to-[#171717]',
      isPlaceholderProfile: !avatar,
      displayOrder,
      isActive,
      status: isActive ? 'published' : 'draft',
      createdAt: member?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }, [
    member,
    name,
    nickname,
    description,
    showBirthday,
    birthday,
    socialLinks,
    avatar,
    displayOrder,
    isActive,
  ]);

  const handleAddSocialLink = () => {
    if (socialLinks.length >= 6) return;
    setSocialLinks((prev) => [...prev, { label: prev.length === 0 ? 'Instagram' : '', url: '' }]);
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

    const validation = validateMemberFormInput({
      name,
      nickname,
      description,
      birthday,
      socialLinks,
    });
    if (!validation.valid) {
      setError(validation.error || 'Please review the member details.');
      return;
    }

    setSaving(true);
    try {
      const normalizedOrder = Math.max(0, Math.round(Number(displayOrder) || 0));

      if (isEdit && member) {
        await updateMemberAdmin(member.id, {
          name: name.trim(),
          nickname: nickname.trim(),
          description: description.trim(),
          profileImage: avatar,
          birthday: validation.normalizedBirthday,
          showBirthday,
          socialLinks: validation.socialLinks,
          displayOrder: normalizedOrder,
          isActive,
        });
      } else {
        const id = generateDocId('member');
        const slug = generateSlug(name, 'member');
        await createMemberAdmin({
          id,
          slug,
          name: name.trim(),
          nickname: nickname.trim(),
          description: description.trim(),
          profileImage: avatar,
          birthday: validation.normalizedBirthday,
          showBirthday,
          socialLinks: validation.socialLinks,
          displayOrder: normalizedOrder,
          isActive,
        });
      }

      // Clean up replaced previous avatar only after Firestore write succeeds
      const previousAvatar = originalAvatarRef.current;
      if (
        previousAvatar?.publicId &&
        previousAvatar.publicId.startsWith('mexicana/') &&
        previousAvatar.publicId !== avatar?.publicId
      ) {
        await deleteCloudinaryMedia({
          publicId: previousAvatar.publicId,
          resourceType: previousAvatar.resourceType,
          deliveryType: previousAvatar.deliveryType,
        }).catch(() => {});
      }

      await cleanupUnusedSessionUploads(avatar?.publicId ?? null);

      syncPublicWebsiteCache('members');
      showToast(isEdit ? 'Member profile updated.' : 'Member added to MEXICANA.', 'success');
      setIsDirty(false);
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save member profile. Your inputs have been preserved.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-modal-title"
      >
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-[2px]"
          onClick={requestClose}
          aria-hidden="true"
        />

        <div className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#292929] bg-[#181818] shadow-2xl">
          <div className="flex items-center justify-between gap-3 border-b border-[#292929] px-5 py-3.5">
            <div>
              <h2
                id="member-modal-title"
                className="font-display text-base font-bold text-[#F5F3EC]"
              >
                {isEdit ? 'Edit Member' : 'Add Member'}
              </h2>
              <p className="text-[11px] text-[#8A8A8A]">
                Changes sync directly to the public Gang directory and profile page.
              </p>
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              aria-label="Close member form"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#A3A3A3] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <SingleImageUploader
                label="Profile Photograph"
                helperText="Portrait or square photo recommended (JPEG, PNG, or WebP)."
                folderCategory="member"
                aspectClass="aspect-[4/5]"
                value={avatar}
                disabled={saving}
                onChange={(next, meta) => {
                  if (meta?.newlyUploaded) {
                    sessionUploadsRef.current.push(meta.newlyUploaded);
                  }
                  setAvatar(next);
                  setIsDirty(true);
                }}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="member-name"
                    className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                  >
                    Full Name <span className="text-[#E64C36]">*</span>
                  </label>
                  <input
                    id="member-name"
                    type="text"
                    required
                    maxLength={120}
                    value={name}
                    disabled={saving}
                    onChange={(e) => {
                      setName(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g. Aarav Menon"
                    className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="member-nickname"
                    className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                  >
                    Nickname <span className="text-[#737373]">(optional)</span>
                  </label>
                  <input
                    id="member-nickname"
                    type="text"
                    maxLength={80}
                    value={nickname}
                    disabled={saving}
                    onChange={(e) => {
                      setNickname(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g. Captain"
                    className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="member-description"
                    className="text-xs font-medium text-[#D4D2CC]"
                  >
                    Short Description <span className="text-[#737373]">(optional)</span>
                  </label>
                  <span className="text-[11px] text-[#737373]">
                    {description.length}/600
                  </span>
                </div>
                <textarea
                  id="member-description"
                  rows={3}
                  maxLength={600}
                  value={description}
                  disabled={saving}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="A short note about this friend..."
                  className="w-full rounded-md border border-[#292929] bg-[#141414] px-3 py-2 text-xs leading-relaxed text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none"
                />
              </div>

              <div className="rounded-md border border-[#292929] bg-[#141414] p-3.5 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="member-birthday"
                      className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                    >
                      Birthday <span className="text-[#737373]">(MM-DD, optional)</span>
                    </label>
                    <input
                      id="member-birthday"
                      type="text"
                      maxLength={5}
                      value={birthday}
                      disabled={saving}
                      onChange={(e) => {
                        setBirthday(e.target.value);
                        setIsDirty(true);
                      }}
                      placeholder="03-14"
                      className="h-9 w-full rounded-md border border-[#292929] bg-[#101010] px-3 text-xs text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="member-order"
                      className="mb-1.5 block text-xs font-medium text-[#D4D2CC]"
                    >
                      Display Order
                    </label>
                    <input
                      id="member-order"
                      type="number"
                      min={0}
                      max={1000}
                      value={displayOrder}
                      disabled={saving}
                      onChange={(e) => {
                        setDisplayOrder(Number(e.target.value));
                        setIsDirty(true);
                      }}
                      className="h-9 w-full rounded-md border border-[#292929] bg-[#101010] px-3 text-xs text-[#F5F3EC] focus:border-[#E64C36] focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#D4D2CC]">
                  <input
                    type="checkbox"
                    checked={showBirthday}
                    disabled={saving}
                    onChange={(e) => {
                      setShowBirthday(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-[#3A3A3A] bg-[#101010] accent-[#E64C36]"
                  />
                  <span>
                    <span className="font-medium text-[#F5F3EC]">
                      Show birthday publicly
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] text-[#8A8A8A]">
                      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      When unchecked, the birthday is stored in admin-only private details and never exposed publicly.
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#D4D2CC]">
                  <input
                    type="checkbox"
                    checked={isActive}
                    disabled={saving}
                    onChange={(e) => {
                      setIsActive(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="h-4 w-4 rounded border-[#3A3A3A] bg-[#101010] accent-[#E64C36]"
                  />
                  <span>
                    <span className="font-medium text-[#F5F3EC]">Active member</span>
                    <span className="ml-1.5 text-[11px] text-[#8A8A8A]">
                      (visible on the public Gang page)
                    </span>
                  </span>
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#D4D2CC]">
                    Social Links <span className="text-[#737373]">(optional, up to 6)</span>
                  </span>
                  <button
                    type="button"
                    disabled={saving || socialLinks.length >= 6}
                    onClick={handleAddSocialLink}
                    className="inline-flex items-center gap-1 rounded border border-[#292929] bg-[#202020] px-2.5 py-1 text-[11px] font-medium text-[#F5F3EC] transition-colors hover:bg-[#2A2A2A] disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>Add Link</span>
                  </button>
                </div>

                {socialLinks.length === 0 ? (
                  <p className="text-[11px] text-[#737373]">
                    No social links added yet. You can add Instagram or another approved HTTP/HTTPS profile link.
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
                          aria-label={`Social link ${idx + 1} label`}
                          className="h-9 w-full rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none sm:w-36"
                        />
                        <input
                          type="url"
                          maxLength={500}
                          value={link.url}
                          disabled={saving}
                          onChange={(e) => handleUpdateSocialLink(idx, 'url', e.target.value)}
                          placeholder="https://instagram.com/..."
                          aria-label={`Social link ${idx + 1} URL`}
                          className="h-9 flex-1 rounded-md border border-[#292929] bg-[#141414] px-3 text-xs text-[#F5F3EC] placeholder:text-[#666666] focus:border-[#E64C36] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleRemoveSocialLink(idx)}
                          aria-label={`Remove social link ${idx + 1}`}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#292929] bg-[#141414] text-[#8A8A8A] transition-colors hover:border-[#E64C36]/40 hover:text-[#E64C36]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <FormError message={error} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#292929] bg-[#141414] px-5 py-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setPreviewTarget({ kind: 'member', member: previewMember })}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#292929] bg-[#181818] px-3 text-xs font-medium text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-50"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Preview Card</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={requestClose}
                  className="inline-flex h-9 items-center justify-center rounded-md border border-[#292929] bg-[#181818] px-3.5 text-xs font-medium text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-50"
                >
                  Cancel
                </button>
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : isEdit ? (
                    'Save Changes'
                  ) : (
                    'Add Member'
                  )}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <AdminPreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />

      <UnsavedChangesDialog
        open={confirmDiscardOpen}
        onStay={() => setConfirmDiscardOpen(false)}
        onLeave={handleConfirmDiscard}
      />
    </>
  );
}
