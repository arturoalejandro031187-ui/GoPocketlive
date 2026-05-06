import { normalizePublicVideoUrl } from '@/lib/storage/normalizeVideoPublicUrl';

/** Tipos de vídeo permitidos en adjuntos de publicaciones (muro). */
const POST_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime', // iOS camera (.mov)
  'video/x-m4v', // iOS/Android variants (.m4v)
  'video/3gpp', // Android legacy (.3gp/.3gpp)
  'video/3gpp2',
]);

export const POST_MEDIA_FILE_ACCEPT =
  'image/*,video/*,.mp4,.mov,.m4v,.3gp,.3gpp,.3g2,.webm,.ogg,.ogv';

const VIDEO_EXT = new Set(['mp4', 'mov', 'm4v', '3gp', '3gpp', '3g2', 'webm', 'ogg', 'ogv']);

export function isPostVideoMime(mime: string): boolean {
  return POST_VIDEO_MIMES.has(mime.toLowerCase());
}

export function postVideoExtensionFromMime(
  mime: string,
): 'mp4' | 'mov' | 'm4v' | '3gp' | '3gpp' | '3g2' | 'webm' | 'ogg' | null {
  const m = mime.toLowerCase();
  if (m === 'video/mp4') return 'mp4';
  if (m === 'video/quicktime') return 'mov';
  if (m === 'video/x-m4v') return 'm4v';
  if (m === 'video/3gpp') return '3gpp';
  if (m === 'video/3gpp2') return '3g2';
  if (m === 'video/webm') return 'webm';
  if (m === 'video/ogg') return 'ogg';
  return null;
}

/** Por nombre de archivo cuando el navegador no informa MIME fiable. */
export function postVideoExtensionFromName(
  name: string,
): 'mp4' | 'mov' | 'm4v' | '3gp' | '3gpp' | '3g2' | 'webm' | 'ogg' | 'ogv' | null {
  const base = name.split(/[/\\]/).pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot < 0) return null;
  const ext = base.slice(dot + 1).toLowerCase();
  if (VIDEO_EXT.has(ext)) return ext as 'mp4' | 'mov' | 'm4v' | '3gp' | '3gpp' | '3g2' | 'webm' | 'ogg' | 'ogv';
  return null;
}

export function postVideoContentTypeFromExt(
  ext: string,
): 'video/mp4' | 'video/quicktime' | 'video/x-m4v' | 'video/3gpp' | 'video/3gpp2' | 'video/webm' | 'video/ogg' {
  const e = ext.toLowerCase().replace(/^\./, '');
  if (e === 'mp4') return 'video/mp4';
  if (e === 'mov') return 'video/quicktime';
  if (e === 'm4v') return 'video/x-m4v';
  if (e === '3gp' || e === '3gpp') return 'video/3gpp';
  if (e === '3g2') return 'video/3gpp2';
  if (e === 'webm') return 'video/webm';
  return 'video/ogg';
}

export function isPostVideoUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.toLowerCase();
    if (/\.(mp4|mov|m4v|3gp|3gpp|3g2|webm|ogg|ogv)$/.test(path)) return true;
    // Fallback defensivo cuando la URL incluye metadata de tipo.
    const ct = (parsed.searchParams.get('content-type') || parsed.searchParams.get('contentType') || '').toLowerCase();
    return ct.startsWith('video/');
  } catch {
    const raw = String(url || '').toLowerCase();
    const noHash = raw.split('#')[0] || raw;
    const noQuery = noHash.split('?')[0] || noHash;
    return /\.(mp4|mov|m4v|3gp|3gpp|3g2|webm|ogg|ogv)$/.test(noQuery);
  }
}

const VIDEO_POSTER_QS_KEY = 'gpVideoPoster';

export function markPostVideoPosterUrl(url: string): string {
  const t = String(url || '').trim();
  if (!t) return '';
  try {
    const u = new URL(t);
    u.searchParams.set(VIDEO_POSTER_QS_KEY, '1');
    return u.toString();
  } catch {
    const hasQ = t.includes('?');
    return `${t}${hasQ ? '&' : '?'}${VIDEO_POSTER_QS_KEY}=1`;
  }
}

export function isPostVideoPosterUrl(url: string): boolean {
  const t = String(url || '').trim();
  if (!t) return false;
  try {
    const u = new URL(t);
    return u.searchParams.get(VIDEO_POSTER_QS_KEY) === '1';
  } catch {
    return /(?:\?|&)gpVideoPoster=1(?:&|$)/.test(t);
  }
}

/**
 * En el array crudo del post, el poster va justo después del vídeo (`markPostVideoPosterUrl`).
 * `stripVideoPosterSidecar` quita el poster de la lista mostrada; el reproductor lo sigue necesitando.
 */
export function getPostVideoPosterUrl(rawImages: string[], videoUrl: string): string | null {
  const key = normalizePublicVideoUrl(videoUrl);
  if (!key) return null;
  for (let i = 0; i < rawImages.length - 1; i++) {
    if (normalizePublicVideoUrl(String(rawImages[i] || '')) !== key) continue;
    const next = String(rawImages[i + 1] || '').trim();
    if (isPostVideoPosterUrl(next)) return next;
  }
  return null;
}

export function isPostImageMime(mime: string): boolean {
  return mime.toLowerCase().startsWith('image/');
}

/** Vista previa local: vídeo por MIME o por extensión si el MIME viene vacío. */
export function isPostVideoFile(file: File): boolean {
  if (isPostVideoMime(file.type)) return true;
  if (isPostImageMime(file.type)) return false;
  return postVideoExtensionFromName(file.name) != null;
}

/** Cliente: mensaje si el archivo no es válido para un post, o null si OK. */
export function validatePostAttachmentFile(file: File): string | null {
  const POST_VIDEO_MAX_BYTES = 300 * 1024 * 1024; // 300MB
  if (isPostImageMime(file.type)) {
    if (file.size > 15 * 1024 * 1024) return 'Imagen demasiado grande (máx 15MB)';
    return null;
  }
  if (isPostVideoMime(file.type)) {
    if (file.size > POST_VIDEO_MAX_BYTES) return 'Vídeo demasiado grande (máx 300MB)';
    return null;
  }
  const ext = postVideoExtensionFromName(file.name);
  if (ext && file.size <= POST_VIDEO_MAX_BYTES) return null;
  return 'Solo imágenes o vídeos MP4, MOV, M4V, 3GP, WEBM u OGG';
}
