/**
 * Creativos de publicidad: `content_url` puede ser imagen **o** vídeo (p. ej. MP4 sin miniatura).
 * Resolución de URLs pensada para cliente y servidor (Next).
 */

import { normalizeSupabaseUrl } from '@/lib/supabase/normalize-url';

const VIDEO_EXT_RE = /\.(mp4|m4v|webm|ogg|mov|mkv)(\?|#|$)/i;

function supabasePublicBase(): string {
    const live = normalizeSupabaseUrl((process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE || '').trim());
    const main = normalizeSupabaseUrl((process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim());
    return (live || main).replace(/\/+$/, '');
}

/** Rutas `/storage/v1/...` sin host: no deben resolverse contra el dominio del sitio. */
function absolutizeSupabaseStoragePath(t: string): string | null {
    const raw = t.trim();
    if (!raw) return null;
    const base = supabasePublicBase();
    if (!base) return null;
    const path = raw.startsWith('/') ? raw : `/${raw}`;
    if (!path.startsWith('/storage/v1/')) return null;
    return `${base}${path}`;
}

/** Heurística para usar `<video>` en lugar de `<img>`. */
export function isLikelyVideoCreativeUrl(url: string): boolean {
    const t = (url || '').trim().toLowerCase();
    if (!t) return false;
    if (VIDEO_EXT_RE.test(t)) return true;
    return false;
}

/**
 * URL usable en el navegador: rutas relativas y `//` → absolutas.
 * Firefox es más estricto con mixed content: forzamos `https` para evitar creativos en blanco.
 */
export function absolutizePublicMediaUrl(url: string): string {
    const t = (url || '').trim();
    if (!t) return '';
    if (t.startsWith('https://')) {
        try {
            const u = new URL(t);
            const base = supabasePublicBase();
            if (base && u.pathname.startsWith('/storage/v1/') && !u.hostname.toLowerCase().endsWith('.supabase.co')) {
                return `${base}${u.pathname}${u.search}${u.hash}`;
            }
        } catch {
            /* URL inválida: devolver tal cual */
        }
        return t;
    }
    if (t.startsWith('http://')) {
        try {
            const u = new URL(t);
            if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return t;
        } catch {
            /* seguir con upgrade */
        }
        return `https://${t.slice('http://'.length)}`;
    }
    if (t.startsWith('//')) return `https:${t}`;
    const fromStorage = absolutizeSupabaseStoragePath(t);
    if (fromStorage) return fromStorage;
    const base =
        typeof window !== 'undefined'
            ? window.location.origin
            : (process.env.NEXT_PUBLIC_SITE_URL || 'https://live.gopocket.com.mx').replace(/\/+$/, '');
    if (t.startsWith('/')) return `${base}${t}`;
    return `${base}/${t}`;
}
