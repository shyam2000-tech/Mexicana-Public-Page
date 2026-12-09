import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

interface BackNavigationProps {
  to: string;
  label: string;
  className?: string;
}

export function BackNavigation({
  to,
  label,
  className = '',
}: BackNavigationProps) {
  return (
    <Link
      to={to}
      className={`group inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#A3A3A3] transition-colors duration-150 hover:text-[#F5F3EC] whitespace-nowrap ${className}`}
    >
      <ArrowLeft
        className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5"
        aria-hidden="true"
      />
      <span>{label}</span>
    </Link>
  );
}
