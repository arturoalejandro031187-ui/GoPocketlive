import { extractYouTubeId } from '@/lib/utils/youtube';
import { isTiktokPostUrl } from '@/lib/utils/tiktok';
import { isFacebookVideoEmbedUrl } from '@/lib/utils/facebookVideo';

const URL_IN_TEXT_RE = /https?:\/\/[^\s<>"')]+/gi;

function isDirectMediaUrl(u: string): boolean {
    return /\.(mp4|webm|ogg|mp3|wav)(\?|#|$)/i.test(u);
}

/**
 * Primer enlace del texto apto para tarjeta OG (se omiten embeds ya cubiertos por el feed).
 */
export function extractFirstUnfurlUrl(text: string | null | undefined): string | null {
    if (!text || typeof text !== 'string') return null;
    const matches = text.match(URL_IN_TEXT_RE);
    if (!matches?.length) return null;
    for (const raw of matches) {
        let u = raw.replace(/[),.;]+$/g, '');
        try {
            // eslint-disable-next-line no-new
            new URL(u);
        } catch {
            continue;
        }
        if (extractYouTubeId(u)) continue;
        if (isTiktokPostUrl(u)) continue;
        if (isFacebookVideoEmbedUrl(u)) continue;
        if (isDirectMediaUrl(u)) continue;
        return u;
    }
    return null;
}
