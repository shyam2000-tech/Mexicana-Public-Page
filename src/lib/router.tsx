'use client';

import NextLink from 'next/link';
import {
  useParams as useNextParams,
  usePathname,
  useRouter,
  useSearchParams as useNextSearchParams,
} from 'next/navigation';
import { useCallback, useEffect, type ComponentProps, type ReactNode } from 'react';

export interface LinkProps extends Omit<ComponentProps<typeof NextLink>, 'href'> {
  to: string;
  state?: unknown;
}

export function Link({ to, state: _state, ...rest }: LinkProps) {
  return <NextLink href={to} {...rest} />;
}

export interface NavLinkProps extends Omit<LinkProps, 'className' | 'children'> {
  end?: boolean;
  className?: string | ((props: { isActive: boolean }) => string);
  children?: ReactNode | ((props: { isActive: boolean }) => ReactNode);
}

export function NavLink({ to, end = false, className, children, ...rest }: NavLinkProps) {
  const pathname = usePathname() || '/';
  const isActive = end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`);
  const resolvedClassName =
    typeof className === 'function' ? className({ isActive }) : className;
  const resolvedChildren =
    typeof children === 'function' ? children({ isActive }) : children;
  return (
    <NextLink href={to} className={resolvedClassName} {...rest}>
      {resolvedChildren}
    </NextLink>
  );
}

export interface NavigateOptions {
  replace?: boolean;
  state?: unknown;
}

export function useNavigate() {
  const router = useRouter();
  return useCallback(
    (to: string | number, options?: NavigateOptions) => {
      if (typeof to === 'number') {
        router.back();
        return;
      }
      if (options?.replace) {
        router.replace(to);
      } else {
        router.push(to);
      }
    },
    [router]
  );
}

export function useLocation() {
  const pathname = usePathname() || '/';
  const searchParams = useNextSearchParams();
  const searchStr = searchParams?.toString();
  return {
    pathname,
    search: searchStr ? `?${searchStr}` : '',
    hash: '',
    state: null as Record<string, unknown> | null,
  };
}

export function useSearchParams(): [
  URLSearchParams,
  (nextInit: URLSearchParams | Record<string, string>, options?: { replace?: boolean }) => void
] {
  const searchParams = useNextSearchParams();
  const pathname = usePathname() || '/';
  const router = useRouter();

  const current = new URLSearchParams(searchParams?.toString() ?? '');
  const setSearchParams = useCallback(
    (
      nextInit: URLSearchParams | Record<string, string>,
      options?: { replace?: boolean }
    ) => {
      const next =
        nextInit instanceof URLSearchParams
          ? nextInit
          : new URLSearchParams(nextInit);
      const qs = next.toString();
      const target = qs ? `${pathname}?${qs}` : pathname;
      if (options?.replace) {
        router.replace(target);
      } else {
        router.push(target);
      }
    },
    [pathname, router]
  );

  return [current, setSearchParams];
}

export function useNavigationType(): 'POP' | 'PUSH' | 'REPLACE' {
  return 'PUSH';
}

export function useParams<T extends Record<string, string | string[]> = Record<string, string>>(): T {
  return (useNextParams() ?? {}) as T;
}

export function Navigate({
  to,
  replace = false,
}: {
  to: string;
  replace?: boolean;
  state?: unknown;
}) {
  const router = useRouter();
  useEffect(() => {
    if (replace) {
      router.replace(to);
    } else {
      router.push(to);
    }
  }, [router, to, replace]);
  return null;
}

export function Outlet({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}
