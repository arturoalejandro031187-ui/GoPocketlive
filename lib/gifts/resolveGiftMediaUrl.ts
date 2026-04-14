/**
 * Regalos: si en BD guardas rutas relativas (/regalos-gopocketlive/...),
 * con GIFTS_CDN_BASE (Cloudflare R2, Workers, Images, etc.) el API devuelve URL absoluta al CDN.
 * Si media_url ya es https://, no se modifica.
 * Codifica cada segmento del path (espacios, $, etc.) para nombres tipo "CORONA DE AURA $5.00.png".
 */
export function resolveGiftMediaUrl(url: string | null | undefined): string | null {
  if (url == null || typeof url !== 'string') return null;
  const t = url.trim();
  if (!t) return null;
  const lower = t.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://')) return t;

  const rawPath = t.startsWith('/') ? t : `/${t}`;
  const encodedPath =
    '/' +
    rawPath
      .split('/')
      .filter(Boolean)
      .map((seg) => encodeURIComponent(seg))
      .join('/');

  const base = (process.env.GIFTS_CDN_BASE || process.env.NEXT_PUBLIC_GIFTS_CDN_BASE || '')
    .trim()
    .replace(/\/$/, '');
  if (!base) return encodedPath;

  return `${base}${encodedPath}`;
}
