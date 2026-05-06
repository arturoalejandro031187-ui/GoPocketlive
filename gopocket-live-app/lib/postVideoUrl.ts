/** Paridad con `lib/social/postAttachmentMedia.ts` del sitio (URLs de vídeo en posts). */
export function isPostVideoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.toLowerCase();
    if (/\.(mp4|webm|ogg|ogv)$/.test(path)) return true;
    const ct = (parsed.searchParams.get('content-type') || parsed.searchParams.get('contentType') || '').toLowerCase();
    return ct.startsWith('video/');
  } catch {
    const raw = String(url || '').toLowerCase();
    const noHash = raw.split('#')[0] || raw;
    const noQuery = noHash.split('?')[0] || noHash;
    return /\.(mp4|webm|ogg|ogv)$/.test(noQuery);
  }
}
