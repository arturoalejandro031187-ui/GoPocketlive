/**
 * Misma lógica que el reproductor HLS: URLs en otro origen pasan por `/api/video-proxy`
 * para evitar CORS en XHR/fetch y en comprobaciones del manifiesto.
 */
export function resolveHlsPlaybackUrl(src: string): string {
    if (!src || src.startsWith('/api/video-proxy')) return src;
    if (typeof window === 'undefined' || !/^https?:\/\//i.test(src)) return src;
    try {
        if (new URL(src, window.location.origin).origin === window.location.origin) {
            return src;
        }
    } catch {
        return src;
    }
    return `/api/video-proxy?url=${encodeURIComponent(src)}`;
}
