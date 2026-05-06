/**
 * Enlaces de publicaciones TikTok (cortos vm/vt, web y móvil).
 * El ID numérico del vídeo hace falta para el iframe embed; los cortos requieren resolver vía API.
 */

export function isTiktokPostUrl(raw: string): boolean {
    const s = String(raw ?? '').trim();
    if (!s.startsWith('http')) return false;
    try {
        const h = new URL(s).hostname.toLowerCase();
        if (h === 'tiktok.com' || h.endsWith('.tiktok.com')) {
            if (h.startsWith('ads.') || h.startsWith('business.') || h.startsWith('music.')) return false;
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

/** Solo si la URL ya es canónica tipo /@user/video/1234567890 */
export function extractTiktokVideoIdFromUrl(raw: string): string | null {
    const s = String(raw ?? '').trim();
    const m = s.match(/tiktok\.com\/@[^/]+\/video\/(\d{8,})/i);
    return m?.[1] ?? null;
}

/** URL del iframe embed v2; `autoplay=1` pide inicio automático (mute lo controla TikTok dentro del iframe). */
export function tiktokEmbedIframeSrc(videoId: string, autoplay = true): string {
    const q = new URLSearchParams({
        autoplay: autoplay ? '1' : '0',
        rel: '0',
        description: '0',
        music_info: '0',
    });
    return `https://www.tiktok.com/embed/v2/${encodeURIComponent(videoId)}?${q.toString()}`;
}
