export function PostCardSkeleton() {
  return (
    <div className="animate-pulse space-y-3" aria-hidden="true">
      <div className="aspect-[4/3] w-full rounded-md bg-[#181818]" />
      <div className="space-y-2 px-0.5">
        <div className="h-3 w-32 rounded bg-[#202020]" />
        <div className="h-4 w-full rounded bg-[#181818]" />
        <div className="h-4 w-3/4 rounded bg-[#181818]" />
      </div>
    </div>
  );
}

export function MemberCardSkeleton() {
  return (
    <div className="animate-pulse space-y-2.5" aria-hidden="true">
      <div className="aspect-[3/4] w-full rounded-md bg-[#181818]" />
      <div className="space-y-1.5">
        <div className="h-3.5 w-24 rounded bg-[#202020]" />
        <div className="h-3 w-16 rounded bg-[#181818]" />
      </div>
    </div>
  );
}

export function AlbumCardSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden="true">
      <div className="aspect-[4/5] w-full rounded-md bg-[#181818]" />
    </div>
  );
}

export function MediaSkeleton({
  aspectClass = 'aspect-[4/3]',
}: {
  aspectClass?: string;
}) {
  return (
    <div
      className={`w-full animate-pulse rounded-md bg-[#181818] ${aspectClass}`}
      aria-hidden="true"
    />
  );
}

export function GallerySkeleton({ count = 6 }: { count?: number }) {
  const aspects = [
    'aspect-[4/3]',
    'aspect-[3/4]',
    'aspect-square',
    'aspect-[16/10]',
    'aspect-[3/4]',
    'aspect-[4/3]',
  ];

  return (
    <div
      className="mt-4 columns-2 gap-3 sm:gap-4 md:columns-3 lg:columns-4 xl:columns-5"
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="mb-3 break-inside-avoid sm:mb-4">
          <div
            className={`w-full animate-pulse rounded-md border border-[#292929]/50 bg-[#181818] ${
              aspects[index % aspects.length]
            }`}
          />
        </div>
      ))}
    </div>
  );
}

