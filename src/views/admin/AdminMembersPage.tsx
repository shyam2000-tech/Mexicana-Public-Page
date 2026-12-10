import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from '@/src/lib/router';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  GripVertical,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { useAdminPageMeta } from '../../components/admin/AdminLayout';
import {
  AdminPreviewModal,
  type AdminPreviewTarget,
} from '../../components/admin/AdminPreviewModal';
import {
  AdminLoadingSkeleton,
  AdminMediaThumb,
  AdminPageHeader,
  FormError,
  StatusIndicator,
} from '../../components/admin/AdminUiPrimitives';
import { ConfirmationDialog } from '../../components/admin/ConfirmationDialog';
import { MemberFormModal } from '../../components/admin/MemberFormModal';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import { syncPublicWebsiteCache } from '../../services/adminSync';
import {
  deleteMemberWithCleanupAdmin,
  fetchAllMembersAdmin,
  reorderMembersAdmin,
} from '../../services/membersService';
import type { Member } from '../../types';
import { reorderList } from '../../utils/adminHelpers';

export default function AdminMembersPage() {
  useAdminPageMeta('Members', [
    { label: 'Dashboard', to: '/admin' },
    { label: 'Members' },
  ]);

  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast } = useToast();

  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllMembersAdmin();
      setMembers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  // Respect Dashboard quick action `/admin/members?action=add`
  useEffect(() => {
    if (searchParams.get('action') === 'add') {
      setEditingMember(null);
      setModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const persistOrder = async (nextMembers: Member[]) => {
    const previous = members;
    const normalized = nextMembers.map((m, idx) => ({ ...m, displayOrder: idx + 1 }));
    setMembers(normalized);
    setReordering(true);
    try {
      await reorderMembersAdmin(normalized.map((m) => m.id));
      syncPublicWebsiteCache('members');
      showToast('Member display order updated.', 'success');
    } catch (err) {
      setMembers(previous);
      showToast(
        err instanceof Error ? err.message : 'Could not update member order.',
        'error'
      );
    } finally {
      setReordering(false);
    }
  };

  const handleMove = (fromIndex: number, toIndex: number) => {
    if (reordering || toIndex < 0 || toIndex >= members.length) return;
    const reordered = reorderList(members, fromIndex, toIndex);
    void persistOrder(reordered);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteMemberWithCleanupAdmin(deleteTarget);
      syncPublicWebsiteCache('members');
      setMembers((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      if (result.cleanupWarning) {
        showToast(
          `Member deleted, but profile photo cleanup reported: ${result.cleanupWarning}`,
          'info'
        );
      } else {
        showToast(`${deleteTarget.fullName} deleted. Tagged posts remain intact.`, 'success');
      }
      setDeleteTarget(null);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to delete member.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const activeCount = members.filter((m) => m.isActive !== false).length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Members"
        countLabel={`${members.length} total`}
        subtitle={`${activeCount} active on the public Gang page. Reorder profiles using arrows or drag-and-drop.`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadMembers()}
              disabled={loading || reordering}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#292929] bg-[#181818] px-3 text-xs font-medium text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingMember(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Member</span>
            </Button>
          </div>
        }
      />

      <FormError message={error} />

      {loading ? (
        <AdminLoadingSkeleton rows={6} />
      ) : members.length === 0 ? (
        <div className="rounded-md border border-[#292929] bg-[#181818] px-5 py-12 text-center">
          <Users className="mx-auto h-7 w-7 text-[#525252]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#F5F3EC]">
            No gang members added yet
          </p>
          <p className="mt-1 text-xs text-[#8A8A8A]">
            Add the MEXICANA crew profiles so they appear in the Gang directory and can be tagged in posts.
          </p>
          <div className="mt-4">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingMember(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add First Member</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-md border border-[#292929] bg-[#181818]">
          <div className="hidden grid-cols-[40px_1fr_110px_110px_190px] items-center gap-3 border-b border-[#292929] bg-[#141414] px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-[#8A8A8A] md:grid">
            <span>#</span>
            <span>Member</span>
            <span>Status</span>
            <span>Order</span>
            <span className="text-right">Actions</span>
          </div>

          <ul className="divide-y divide-[#242424]">
            {members.map((member, index) => {
              const active = member.isActive !== false;
              return (
                <li
                  key={member.id}
                  draggable={!reordering}
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== index) {
                      handleMove(dragIndex, index);
                    }
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-[#1E1E1E] md:grid md:grid-cols-[40px_1fr_110px_110px_190px] md:items-center ${
                    dragIndex === index ? 'opacity-50' : ''
                  }`}
                >
                  <div className="hidden items-center gap-1 text-xs text-[#737373] md:flex">
                    <GripVertical
                      className="h-3.5 w-3.5 cursor-grab text-[#525252]"
                      aria-hidden="true"
                    />
                    <span className="tabular-nums">{index + 1}</span>
                  </div>

                  <div className="flex min-w-0 items-center gap-3">
                    <AdminMediaThumb
                      media={member.avatar}
                      sizeClass="h-11 w-11 shrink-0"
                      alt={member.fullName}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate text-sm font-medium text-[#F5F3EC]">
                          {member.fullName}
                        </span>
                        {member.nickname ? (
                          <span className="truncate text-xs text-[#A3A3A3]">
                            “{member.nickname}”
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#8A8A8A]">
                        {member.shortBio ? (
                          <span className="line-clamp-1 max-w-md">{member.shortBio}</span>
                        ) : (
                          <span>No bio added</span>
                        )}
                        {member.birthday ? (
                          <span className="inline-flex items-center gap-1 text-[#A3A3A3]">
                            {!member.showBirthday ? (
                              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            ) : null}
                            Bday {member.birthday}
                            {member.showBirthday ? ' (public)' : ' (private)'}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:block">
                    <StatusIndicator status={active ? 'active' : 'inactive'} />

                    <div className="flex items-center gap-1 md:hidden">
                      <button
                        type="button"
                        disabled={reordering || index === 0}
                        onClick={() => handleMove(index, index - 1)}
                        aria-label={`Move ${member.fullName} up`}
                        className="flex h-8 w-8 items-center justify-center rounded border border-[#292929] bg-[#141414] text-[#A3A3A3] hover:text-[#F5F3EC] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={reordering || index === members.length - 1}
                        onClick={() => handleMove(index, index + 1)}
                        aria-label={`Move ${member.fullName} down`}
                        className="flex h-8 w-8 items-center justify-center rounded border border-[#292929] bg-[#141414] text-[#A3A3A3] hover:text-[#F5F3EC] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="hidden items-center gap-1 md:flex">
                    <button
                      type="button"
                      disabled={reordering || index === 0}
                      onClick={() => handleMove(index, index - 1)}
                      aria-label={`Move ${member.fullName} up`}
                      className="flex h-7 w-7 items-center justify-center rounded border border-[#292929] bg-[#141414] text-[#A3A3A3] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={reordering || index === members.length - 1}
                      onClick={() => handleMove(index, index + 1)}
                      aria-label={`Move ${member.fullName} down`}
                      className="flex h-7 w-7 items-center justify-center rounded border border-[#292929] bg-[#141414] text-[#A3A3A3] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewTarget({ kind: 'member', member })}
                      className="inline-flex h-8 items-center gap-1 rounded border border-[#292929] bg-[#141414] px-2.5 text-xs text-[#D4D2CC] transition-colors hover:bg-[#202020] hover:text-[#F5F3EC]"
                      title="Preview member card"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sm:hidden lg:inline">Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMember(member);
                        setModalOpen(true);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded border border-[#292929] bg-[#202020] px-2.5 text-xs font-medium text-[#F5F3EC] transition-colors hover:bg-[#2A2A2A]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(member)}
                      aria-label={`Delete ${member.fullName}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#292929] bg-[#141414] text-[#8A8A8A] transition-colors hover:border-[#E64C36]/40 hover:text-[#E64C36]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <MemberFormModal
        open={modalOpen}
        member={editingMember}
        defaultDisplayOrder={members.length + 1}
        onClose={() => setModalOpen(false)}
        onSaved={loadMembers}
      />

      <AdminPreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.fullName ?? 'member'}?`}
        description="This removes the member profile and cleans up their unreferenced profile photo. Posts where this member was tagged will never be deleted or broken."
        confirmLabel="Delete Member"
        destructive
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
