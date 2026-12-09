import { useMemo } from 'react';
import type { ViewerMediaItem } from '../../context/MediaViewerContext';
import { useMediaViewer } from '../../hooks/useMediaViewer';
import type { GalleryMediaEntry } from '../../types';
import { GalleryItem } from './GalleryItem';

interface MediaGridProps {
  items: GalleryMediaEntry[];
  /** Optional full filtered collection so the full-screen viewer navigates across all matching items. */
  viewerCollection?: GalleryMediaEntry[];
  showAlbumLabel?: boolean;
  denseDesktop?: boolean;
}

export function MediaGrid({
  items,
  viewerCollection,
  showAlbumLabel = true,
  denseDesktop = true,
}: MediaGridProps) {
  const { openViewer } = useMediaViewer();

  const sourceCollection = viewerCollection ?? items;

  const viewerItems: ViewerMediaItem[] = useMemo(
    () =>
      sourceCollection.map((entry) => ({
        id: entry.key,
        media: entry.media,
        caption: entry.postCaption,
        memoryDate: entry.memoryDate,
        location: entry.location,
        postId: entry.postId,
        albumTitle: entry.albumTitle,
      })),
    [sourceCollection]
  );

  const handleSelect = (entryKey: string, triggerElement: HTMLElement) => {
    const idx = viewerItems.findIndex((item) => item.id === entryKey);
    openViewer({
      items: viewerItems,
      initialIndex: idx >= 0 ? idx : 0,
      triggerElement,
    });
  };

  return (
    <div
      className={
        denseDesktop
          ? 'columns-2 gap-3 sm:gap-4 md:columns-3 lg:columns-4 xl:columns-5'
          : 'columns-2 gap-3 sm:gap-4 md:columns-3 lg:columns-4'
      }
    >
      {items.map((entry) => (
        <GalleryItem
          key={entry.key}
          entry={entry}
          showAlbumLabel={showAlbumLabel}
          onSelect={(triggerEl) => handleSelect(entry.key, triggerEl)}
        />
      ))}
    </div>
  );
}
