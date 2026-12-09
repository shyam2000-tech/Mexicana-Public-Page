import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';

interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  actionTo?: string;
  headingId?: string;
  className?: string;
}

export function SectionHeading({
  title,
  subtitle,
  actionLabel,
  actionTo,
  headingId,
  className = '',
}: SectionHeadingProps) {
  return (
    <div
      className={`flex items-end justify-between gap-4 ${className}`}
    >
      <div className="min-w-0 space-y-1">
        <h2
          id={headingId}
          className="font-display text-2xl font-bold tracking-tight text-[#F5F3EC] sm:text-3xl text-balance"
        >
          {title}
        </h2>
        {subtitle ? (
          <p className="text-sm text-[#A3A3A3] sm:text-[15px] max-w-xl">
            {subtitle}
          </p>
        ) : null}
      </div>

      {actionLabel && actionTo ? (
        <Link
          to={actionTo}
          className="group inline-flex min-h-[40px] items-center gap-1 text-xs sm:text-sm font-medium text-[#F5F3EC] transition-colors duration-150 hover:text-[#E64C36] whitespace-nowrap shrink-0"
        >
          <span>{actionLabel}</span>
          <ArrowUpRight
            className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#A3A3A3] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#E64C36]"
            aria-hidden="true"
          />
        </Link>
      ) : null}
    </div>
  );
}
