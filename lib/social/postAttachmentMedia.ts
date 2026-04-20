/** Tipos de vídeo permitidos en adjuntos de publicaciones (muro). */
const POST_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime', // .mov
  'video/x-m4v', // .m4v
]);

export const POST_MEDIA_FILE_ACCEPT =
  'image/*,video/mp4,video/webm,video/ogg,video/quicktime,video/x-m4v,.mp4,.webm,.ogg,.mov,.m4v';

const VIDEO_EXT = new Set(['mp4', 'webm', 'ogg', 'ogv', 'mov', 'm4v']);

export function isPostVideoMime(mime: string): boolean {
  return POST_VIDEO_MIMES.has(mime.toLowerCase());
}

export function postVideoExtensionFromMime(mime: string): 'mp4' | 'webm' | 'ogg' | 'mov' | 'm4v' | null {
  const m = mime.toLowerCase();
  if (m === 'video/mp4') return 'mp4';
  if (m === 'video/webm') return 'webm';
  if (m === 'video/ogg') return 'ogg';
  if (m === 'video/quicktime') return 'mov';
  if (m === 'video/x-m4v') return 'm4v';
  return null;
}

/** Por nombre de archivo cuando el navegador no informa MIME fiable. */
export function postVideoExtensionFromName(name: string): 'mp4' | 'webm' | 'ogg' | 'ogv' | 'mov' | 'm4v' | null {
  const base = name.split(/[/\\]/).pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot < 0) return null;
  const ext = base.slice(dot + 1).toLowerCase();
  if (VIDEO_EXT.has(ext)) return ext as 'mp4' | 'webm' | 'ogg' | 'ogv' | 'mov' | 'm4v';
  return null;
}

export function isPostVideoUrl(url: string): boolean {
  try {
    const path = url.split('?')[0].toLowerCase();
    return /\.(mp4|webm|ogg|ogv|mov|m4v)$/.test(path);
  } catch {
    return false;
  }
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
  return 'Solo imágenes o vídeos MP4, WEBM, OGG, MOV o M4V';
}
