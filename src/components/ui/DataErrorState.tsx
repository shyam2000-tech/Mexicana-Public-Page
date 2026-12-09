import { AlertCircle, RefreshCw } from 'lucide-react';
import type { AppDataError } from '../../types';
import { Button } from './Button';

interface DataErrorStateProps {
  error: AppDataError;
  onRetry?: () => void;
  compact?: boolean;
}

export function DataErrorState({
  error,
  onRetry,
  compact = false,
}: DataErrorStateProps) {
  return (
    <div
      role="alert"
      className={`rounded-md border border-[#292929] bg-[#141414] text-center ${
        compact ? 'px-5 py-8' : 'px-6 py-12'
      }`}
    >
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[#292929] bg-[#181818] text-[#E64C36]">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="mt-3 font-display text-base font-bold text-[#F5F3EC]">
        Unable to load content
      </p>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#A3A3A3] sm:text-sm">
        {error.userMessage}
      </p>
      {error.retryable && onRetry ? (
        <div className="mt-5">
          <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Try Again</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
