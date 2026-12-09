export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

/**
 * Generates an absolute, shareable post URL using the active website origin.
 * Never hardcodes localhost or temporary development origins.
 */
export function buildPostShareUrl(postId: string, origin?: string): string {
  const safeId = encodeURIComponent(postId.trim());
  const resolvedOrigin =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '');
  const cleanOrigin = resolvedOrigin.replace(/\/+$/, '');
  return `${cleanOrigin}/feed/${safeId}`;
}

/**
 * Builds a clean share payload featuring the MEXICANA brand and a short excerpt.
 */
export function buildSharePayload(params: {
  postId: string;
  caption: string;
  brandName?: string;
  origin?: string;
}): SharePayload {
  const brand = params.brandName?.trim() || 'MEXICANA';
  const trimmed = params.caption.trim();
  const excerpt =
    trimmed.length > 110 ? `${trimmed.slice(0, 107).trimEnd()}...` : trimmed;
  const url = buildPostShareUrl(params.postId, params.origin);

  return {
    title: `${brand} — Memory`,
    text: excerpt ? `${brand}: ${excerpt}` : `${brand} — More Than Friends.`,
    url,
  };
}

/**
 * Generates a WhatsApp share URL containing the brand message and absolute post URL.
 */
export function buildWhatsAppShareUrl(payload: SharePayload): string {
  const message = `${payload.text}\n${payload.url}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/**
 * Generates a Facebook sharer URL for the given post URL.
 */
export function buildFacebookShareUrl(payload: SharePayload): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    payload.url
  )}`;
}

/**
 * Returns true when an error represents an intentional user cancellation
 * (e.g., dismissing the native Web Share sheet).
 */
export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = 'name' in error ? String(error.name) : '';
  return name === 'AbortError';
}
