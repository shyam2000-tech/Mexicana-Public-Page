import { useEffect } from 'react';

export interface PageSeoOptions {
  title: string;
  description?: string;
  robots?: 'index, follow' | 'noindex, nofollow' | 'noindex, follow';
  ogType?: 'website' | 'article';
  ogImage?: string | null;
}

function upsertMeta(attrName: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

/**
 * Synchronizes document title, meta description, robots directive, canonical URL,
 * and OpenGraph / Twitter metadata cleanly during client-side SPA navigation.
 */
export function usePageSeo({
  title,
  description,
  robots = 'index, follow',
  ogType = 'website',
  ogImage,
}: PageSeoOptions) {
  useEffect(() => {
    document.title = title;
    upsertMeta('name', 'robots', robots);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('name', 'twitter:title', title);

    if (description) {
      upsertMeta('name', 'description', description);
      upsertMeta('property', 'og:description', description);
      upsertMeta('name', 'twitter:description', description);
    }

    if (typeof window !== 'undefined') {
      const canonical = `${window.location.origin}${window.location.pathname}`;
      upsertCanonical(canonical);
      upsertMeta('property', 'og:url', canonical);
    }

    if (ogImage && ogImage.startsWith('https://')) {
      upsertMeta('property', 'og:image', ogImage);
      upsertMeta('name', 'twitter:image', ogImage);
      upsertMeta('name', 'twitter:card', 'summary_large_image');
    }
  }, [title, description, robots, ogType, ogImage]);
}
