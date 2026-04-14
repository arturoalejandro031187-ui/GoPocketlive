const ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function normalizeYouTubeHost(hostname: string): string {
    return hostname.replace(/^www\./i, '').toLowerCase();
}

/**
 * Extrae el ID de video de YouTube (11 caracteres) desde una URL o ID suelto.
 * Cubre: watch?v=, youtu.be, /embed/, /v/, /shorts/, /live/, m.youtube.com, music.youtube.com.
 * Sirve para videos normales y envíos en vivo (el embed usa la misma URL base).
 */
export function extractYouTubeId(raw: string): string | null {
    const s = String(raw ?? '').trim();
    if (!s) return null;
    if (ID_RE.test(s)) return s;

    let u: URL;
    try {
        u = new URL(s.includes('://') ? s : `https://${s}`);
    } catch {
        return null;
    }

    const host = normalizeYouTubeHost(u.hostname);

    if (host === 'youtu.be') {
        const id = u.pathname.split('/').filter(Boolean)[0];
        return id && ID_RE.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
        const v = u.searchParams.get('v');
        if (v && ID_RE.test(v)) return v;

        const parts = u.pathname.split('/').filter(Boolean);
        for (const seg of ['embed', 'v', 'shorts', 'live'] as const) {
            const i = parts.indexOf(seg);
            if (i >= 0 && parts[i + 1] && ID_RE.test(parts[i + 1])) {
                return parts[i + 1];
            }
        }
    }

    return null;
}

/**
 * URL del iframe de YouTube con autoplay silenciado (políticas de navegador exigen mute).
 * `playsinline` evita fullscreen forzado en iOS.
 */
export function youtubeIframeEmbedSrc(videoId: string): string {
    const params = new URLSearchParams({
        autoplay: '1',
        mute: '1',
        playsinline: '1',
        rel: '0',
        modestbranding: '1',
    });
    return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}
