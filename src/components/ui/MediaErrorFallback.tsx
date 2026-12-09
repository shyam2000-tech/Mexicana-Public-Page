import { Film, ImageOff, RotateCcw } from 'lucide-react';

interface MediaErrorFallbackProps {
  kind?: 'image' | 'video';
  label?: string;
  onRetry?: () => void;
  className?: string;
}

export function MediaErrorFallback({
  kind = 'image',
  label,
  onRetry,
  className = '',
}: MediaErrorFallbackProps) {
  const Icon = kind === 'video' ? Film : ImageOff;
  const fallbackText =
    label ||
    (kind === 'video'
      ? 'This video could not be played right now.'
      : 'This photograph could not be loaded.');

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-[#1C1C1C] to-[#121212] p-5 text-center ${className}`}
      role="img"
      aria-label={fallbackText}
    >
      <Icon className="h-5 w-5 text-[#666666]" aria-hidden="true" />
      <p className="max-w-[220px] text-xs leading-relaxed text-[#A3A3A3]">
        {fallbackText}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRetry();
          }}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded border border-[#292929] bg-[#181818] px-3 py-1.5 text-xs font-medium text-[#F5F3EC] transition-colors hover:border-[#3D3D3D] hover:bg-[#202020] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retry</span>
        </button>
      ) : null}
    </div>
  );
}
