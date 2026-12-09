import { RotateCcw } from 'lucide-react';
import type { Album, MediaFilter } from '../../types';

export interface FilterOption {
  value: MediaFilter;
  label: string;
}

interface FilterBarProps {
  options: FilterOption[];
  value: MediaFilter;
  onChange: (value: MediaFilter) => void;
  albums?: Album[];
  selectedAlbumId?: string;
  onAlbumChange?: (albumId: string) => void;
  showReset?: boolean;
  onReset?: () => void;
  ariaLabel?: string;
}

export function FilterBar({
  options,
  value,
  onChange,
  albums,
  selectedAlbumId = '',
  onAlbumChange,
  showReset = false,
  onReset,
  ariaLabel = 'Filter media',
}: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
      <div
        role="group"
        aria-label={ariaLabel}
        className="no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-md border border-[#292929] bg-[#181818] p-1"
      >
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt.value)}
              className={[
                'min-h-[36px] rounded px-3 py-1.5 text-xs sm:text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer',
                active
                  ? 'bg-[#E64C36] text-[#F5F3EC]'
                  : 'text-[#A3A3A3] hover:text-[#F5F3EC] hover:bg-[#202020]',
              ].join(' ')}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {albums && onAlbumChange ? (
        <label className="inline-flex items-center">
          <span className="sr-only">Filter by album</span>
          <select
            value={selectedAlbumId}
            onChange={(e) => onAlbumChange(e.target.value)}
            aria-label="Filter by album"
            className="min-h-[44px] max-w-[200px] rounded-md border border-[#292929] bg-[#181818] px-3 py-2 text-xs sm:text-[13px] font-medium text-[#F5F3EC] transition-colors hover:border-[#3D3D3D] focus-visible:outline-2 focus-visible:outline-[#E64C36] cursor-pointer"
          >
            <option value="">All Albums</option>
            {albums.map((album) => (
              <option key={album.id} value={album.id}>
                {album.title}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {showReset && onReset ? (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[#292929] bg-transparent px-3 py-2 text-xs font-medium text-[#A3A3A3] transition-colors hover:border-[#3D3D3D] hover:bg-[#181818] hover:text-[#F5F3EC] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      ) : null}
    </div>
  );
}
