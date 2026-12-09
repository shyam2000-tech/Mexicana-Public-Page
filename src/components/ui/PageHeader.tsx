import type { ReactNode } from 'react';
import { PageContainer } from './PageContainer';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  meta?: string;
  children?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  meta,
  children,
  className = '',
}: PageHeaderProps) {
  return (
    <header
      className={`border-b border-[#292929]/70 pt-20 pb-6 md:pt-24 md:pb-8 ${className}`}
    >
      <PageContainer>
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#F5F3EC] sm:text-4xl">
                {title}
              </h1>
              {meta ? (
                <span className="font-mono text-xs text-[#A3A3A3] tabular-nums">
                  {meta}
                </span>
              ) : null}
            </div>
            {subtitle ? (
              <p className="max-w-xl text-sm text-[#A3A3A3] sm:text-[15px]">
                {subtitle}
              </p>
            ) : null}
          </div>

          {children ? (
            <div className="w-full md:w-auto md:shrink-0">{children}</div>
          ) : null}
        </div>
      </PageContainer>
    </header>
  );
}
