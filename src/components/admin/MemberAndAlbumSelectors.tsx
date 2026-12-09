import { Check } from 'lucide-react';
import type { Album, Member } from '../../types';

interface MemberSelectorProps {
  members: Member[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  disabled?: boolean;
}

export function MemberSelector({
  members,
  selectedIds,
  onChange,
  disabled = false,
}: MemberSelectorProps) {
  const toggle = (memberId: string) => {
    if (disabled) return;
    if (selectedIds.includes(memberId)) {
      onChange(selectedIds.filter((id) => id !== memberId));
    } else if (selectedIds.length < 20) {
      onChange([...selectedIds, memberId]);
    }
  };

  if (members.length === 0) {
    return (
      <p className="rounded-md border border-[#292929] bg-[#141414] px-3 py-2.5 text-xs text-[#8A8A8A]">
        No members added yet. You can add gang members in the Members section anytime.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {members.map((member) => {
        const isSelected = selectedIds.includes(member.id);
        return (
          <button
            key={member.id}
            type="button"
            disabled={disabled}
            aria-pressed={isSelected}
            onClick={() => toggle(member.id)}
            className={`flex min-h-[40px] items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-[#E64C36] disabled:opacity-50 ${
              isSelected
                ? 'border-[#E64C36] bg-[#E64C36]/12 text-[#F5F3EC]'
                : 'border-[#292929] bg-[#141414] text-[#A3A3A3] hover:border-[#3A3A3A] hover:text-[#F5F3EC]'
            }`}
          >
            <span className="truncate font-medium">
              {member.fullName}
              {member.nickname ? (
                <span className="ml-1 text-[#8A8A8A]">({member.nickname})</span>
              ) : null}
            </span>
            {isSelected ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-[#E64C36]" aria-hidden="true" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

interface AlbumSelectorProps {
  albums: Album[];
  value: string | null;
  onChange: (albumId: string | null) => void;
  disabled?: boolean;
  id?: string;
}

export function AlbumSelector({
  albums,
  value,
  onChange,
  disabled = false,
  id = 'post-album-select',
}: AlbumSelectorProps) {
  return (
    <select
      id={id}
      disabled={disabled}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value ? e.target.value : null)}
      className="h-10 w-full rounded-md border border-[#292929] bg-[#101010] px-3 text-sm text-[#F5F3EC] transition-colors focus:border-[#E64C36] focus:outline-none disabled:opacity-50"
    >
      <option value="">No album</option>
      {albums.map((album) => (
        <option key={album.id} value={album.id}>
          {album.title}
          {album.status === 'draft' ? ' (Draft)' : ''}
        </option>
      ))}
    </select>
  );
}
