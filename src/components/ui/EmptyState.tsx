import { Images } from 'lucide-react';
import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionTo?: string;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  actionTo,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-[#292929] bg-[#181818]/60 px-6 py-14 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-md border border-[#292929] bg-[#101010] text-[#737373]">
        <Images className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="mt-4 font-display text-lg font-semibold text-[#F5F3EC]">
        {title}
      </h2>
      <p className="mt-1.5 max-w-sm text-sm text-[#A3A3A3]">{description}</p>
      {actionLabel && actionTo ? (
        <div className="mt-5">
          <Button to={actionTo} variant="secondary" size="sm">
            {actionLabel}
          </Button>
        </div>
      ) : null}
      {actionLabel && onAction && !actionTo ? (
        <div className="mt-5">
          <Button onClick={onAction} variant="secondary" size="sm">
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
