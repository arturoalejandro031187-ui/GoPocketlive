import { sniffImageMime } from '@/lib/og/fetchImageAsDataUrlForOg';
import { loadPublicPostForOg } from '@/lib/og/socialPostForOg';
import { fetchVideoThumbnailFromTranscoder } from '@/lib/social/triggerPostVideoTranscodeServer';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const OG_W = 1200;
const OG_H = 630;

const FETCH_ACCEPT =
    'image/avif,image/webp,image/apng,image/jpeg,image/png,image/gif,image/*;q=0.8,*/*;q=0.5';

const UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const OG_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

/** URL de imagen de marca para videos sin poster o posts de solo texto. */
const BRANDED_FALLBACK_URL = 'https://live.gopocket.com.mx/og-default.jpg';

function wsrvJpegForOg(url: string): string {
    return `https://wsrv.nl/?url=${encodeURIComponent(url)}&output=jpg&w=${OG_W}&h=${OG_H}&fit=contain&cbg=black&q=82`;
}

/**
 * Rechaza explícitamente extensiones de video para no pasar MP4/MOV a wsrv.nl.
 * Para URLs sin extensión (R2 con UUID) intenta descarga igual.
 */
function looksLikeImageUrl(url: string): boolean {
    const base = url.toLowerCase().split('?')[0];
    if (/\.(mp4|mov|m4v|3gp|3gpp|3g2|webm|ogg|ogv|avi|mkv|flv)$/.test(base)) return false;
    return true;
}

async function fetchOgSourceImageBytes(url: string): Promise<{ buf: ArrayBuffer; contentType: string } | null> {
    const u = url.trim();
    if (!/^https?:\/\//i.test(u)) return null;
    if (!looksLikeImageUrl(u)) return null;

    const tryFetch = async (
        fetchUrl: string
    ): Promise<{ buf: ArrayBuffer; contentType: string; sourceType: string } | null> => {
        try {
            const res = await fetch(fetchUrl, {
                headers: { Accept: FETCH_ACCEPT, 'User-Agent': UA },
                redirect: 'follow',
                signal: AbortSignal.timeout(12_000),
            });
            if (!res.ok) return null;
            const buf = await res.arrayBuffer();
            if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) return null;

            const headerCt = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
            const sniffed = sniffImageMime(buf);
            let contentType = '';
            if (sniffed && OG_IMAGE_TYPES.has(sniffed)) {
                contentType = sniffed;
            } else if (headerCt.startsWith('image/') && OG_IMAGE_TYPES.has(headerCt)) {
                contentType = headerCt;
            }
            if (OG_IMAGE_TYPES.has(contentType)) {
                return { buf, contentType, sourceType: contentType };
            }
        } catch { /* continuar */ }
        return null;
    };

    let r = await tryFetch(u);
    if (r) {
        // Convertir WebP/AVIF a JPEG para máxima compatibilidad con scrapers.
        if (r.sourceType === 'image/webp' || r.sourceType === 'image/avif') {
            const jpg = await tryFetch(wsrvJpegForOg(u));
            if (jpg) return { buf: jpg.buf, contentType: 'image/jpeg' };
        }
        return { buf: r.buf, contentType: r.contentType };
    }

    const lower = u.toLowerCase();
    if (lower.includes('.webp') || lower.includes('.avif')) {
        r = await tryFetch(wsrvJpegForOg(u));
        if (r) return { buf: r.buf, contentType: 'image/jpeg' };
        return null;
    }

    // Último intento: wsrv.nl como proxy para URLs sin extensión (R2, etc.)
    if (!u.includes('wsrv.nl')) {
        r = await tryFetch(wsrvJpegForOg(u));
        if (r) return { buf: r.buf, contentType: 'image/jpeg' };
    }

    return null;
}

/** Elimina parámetros internos del sistema de la URL antes de descargar. */
function cleanMediaUrl(url: string): string {
    try {
        const u = new URL(url);
        u.searchParams.delete('gpVideoPoster');
        return u.toString();
    } catch {
        return url;
    }
}

export async function GET(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const postId = (searchParams.get('post') || '').trim();
        const imgIdxRaw = searchParams.get('imgIdx');
        const imgIdx = imgIdxRaw ? parseInt(imgIdxRaw, 10) : undefined;

        const model = await loadPublicPostForOg(postId, imgIdx);

        // Sin post público → imagen de marca genérica.
        if (!model) {
            return Response.redirect(BRANDED_FALLBACK_URL, 302);
        }

        // Limpiar URL interna del poster (quitar ?gpVideoPoster=1).
        const rawMediaUrl = model.mediaUrl ? cleanMediaUrl(model.mediaUrl) : null;

        // Si hay imagen directa → devolver bytes reales con Content-Type correcto.
        // looksLikeImageUrl() evita que URLs de video (.mp4) pasen a wsrv.nl.
        if (rawMediaUrl && looksLikeImageUrl(rawMediaUrl)) {
            const fetched = await fetchOgSourceImageBytes(rawMediaUrl);
            if (fetched) {
                return new Response(fetched.buf, {
                    status: 200,
                    headers: {
                        'Content-Type': fetched.contentType,
                        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
                    },
                });
            }
        }

        // Sin poster registrado pero hay videoUrl (videos subidos desde móvil):
        // intentar obtener un frame JPEG del servidor de transcodificación Hetzner.
        // Si el servidor no tiene el endpoint /thumbnail o el video aún no procesó → cae al fallback.
        if (model.media === 'video' && model.videoUrl && !rawMediaUrl) {
            const thumbBuf = await fetchVideoThumbnailFromTranscoder(model.videoUrl);
            if (thumbBuf) {
                return new Response(thumbBuf, {
                    status: 200,
                    headers: {
                        'Content-Type': 'image/jpeg',
                        'Cache-Control': 'public, max-age=3600, s-maxage=86400',
                    },
                });
            }
        }

        // Sin imagen disponible (video móvil sin poster y Hetzner no disponible):
        // redirigir a imagen de marca estática — siempre mejor que la foto de perfil.
        return Response.redirect(BRANDED_FALLBACK_URL, 302);

    } catch (e) {
        console.error('[og/perfil-post] GET fatal', e);
        return Response.redirect(BRANDED_FALLBACK_URL, 302);
    }
}
