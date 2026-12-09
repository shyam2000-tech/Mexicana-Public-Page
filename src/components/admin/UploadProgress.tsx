interface UploadProgressProps {
  percent: number;
  label?: string;
}

export function UploadProgress({ percent, label }: UploadProgressProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="truncate text-[#A3A3A3]">{label || 'Uploading...'}</span>
        <span className="font-mono text-[#F5F3EC] tabular-nums">{clamped}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 w-full overflow-hidden rounded-full bg-[#262626]"
      >
        <div
          className="h-full bg-[#E64C36] transition-[width] duration-150"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
