export interface NavItem {
  label: string;
  path: string;
}

export const DESKTOP_NAV_ITEMS: NavItem[] = [
  { label: 'Home', path: '/' },
  { label: 'Feed', path: '/feed' },
  { label: 'Gallery', path: '/gallery' },
  { label: 'Members', path: '/members' },
  { label: 'Albums', path: '/albums' },
  { label: 'Memories', path: '/memories' },
  { label: 'About Us', path: '/about' },
];

export const MORE_SHEET_ITEMS: Array<NavItem & { description: string }> = [
  {
    label: 'Albums',
    path: '/albums',
    description: 'Road trips, nights out, and curated collections',
  },
  {
    label: 'Memories',
    path: '/memories',
    description: 'Our chronological timeline through the years',
  },
  {
    label: 'About Us',
    path: '/about',
    description: 'The story behind MEXICANA and our crew',
  },
];

/**
 * Determines whether a route path should highlight a navigation item as active.
 */
export function isRouteActive(currentPath: string, itemPath: string): boolean {
  const normalizedCurrent = currentPath.replace(/\/+$/, '') || '/';
  const normalizedItem = itemPath.replace(/\/+$/, '') || '/';

  if (normalizedItem === '/') {
    return normalizedCurrent === '/';
  }

  return (
    normalizedCurrent === normalizedItem ||
    normalizedCurrent.startsWith(`${normalizedItem}/`)
  );
}

/**
 * Returns true if the current route belongs inside the mobile "More" drawer.
 */
export function isMoreRouteActive(currentPath: string): boolean {
  return MORE_SHEET_ITEMS.some((item) => isRouteActive(currentPath, item.path));
}
