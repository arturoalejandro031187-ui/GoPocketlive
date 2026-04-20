import { normalizePublicVideoUrl } from '@/lib/storage/normalizeVideoPublicUrl';

const SESSION_VIEW = 'gp_vid_view_';

function sessionViewKeyForUrl(url: string): string {
    const n = normalizePublicVideoUrl(url);
    return `${SESSION_VIEW}url:${n}`;
}

export type VideoStatsPayload = { view_count: number; play_count: number };

/**
 * Vista: una vez por sesión de navegador (sessionStorage).
 */
export function recordUserVideoView(
    opts: { fileId?: string | null; url?: string | null },
): Promise<VideoStatsPayload | null> {
    if (typeof window === 'undefined') return Promise.resolve(null);

    let sessionKey: string;
    let path: string;
    let body: Record<string, unknown>;

    if (opts.fileId && /^[0-9a-f-]{36}$/i.test(opts.fileId)) {
        sessionKey = `${SESSION_VIEW}id:${opts.fileId.toLowerCase()}`;
        path = `/api/storage/video/${encodeURIComponent(opts.fileId)}/stats`;
        body = { event: 'view' };
    } else if (opts.url) {
        sessionKey = sessionViewKeyForUrl(opts.url);
        path = '/api/storage/video/stats-by-url';
        body = { url: opts.url, event: 'view' };
    } else {
        return Promise.resolve(null);
    }

    try {
        if (sessionStorage.getItem(sessionKey)) return Promise.resolve(null);
        sessionStorage.setItem(sessionKey, '1');
    } catch {
        /* private mode */
    }

    return fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
        .then(async (r) => {
            const j = await r.json().catch(() => ({}));
            if (!r.ok) {
                try {
                    sessionStorage.removeItem(sessionKey);
                } catch {
                    /* ignore */
                }
                return null;
            }
            if (typeof j.view_count === 'number' && typeof j.play_count === 'number') {
                return { view_count: j.view_count, play_count: j.play_count };
            }
            return null;
        })
        .catch(() => null);
}

/** Reproducción: cada evento `play` del reproductor. */
export function recordUserVideoPlay(opts: { fileId?: string | null; url?: string | null }): Promise<VideoStatsPayload | null> {
    if (typeof window === 'undefined') return Promise.resolve(null);

    let path: string;
    let body: Record<string, unknown>;

    if (opts.fileId && /^[0-9a-f-]{36}$/i.test(opts.fileId)) {
        path = `/api/storage/video/${encodeURIComponent(opts.fileId)}/stats`;
        body = { event: 'play' };
    } else if (opts.url) {
        path = '/api/storage/video/stats-by-url';
        body = { url: opts.url, event: 'play' };
    } else {
        return Promise.resolve(null);
    }

    return fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    })
        .then(async (r) => {
            const j = await r.json().catch(() => ({}));
            if (!r.ok) return null;
            if (typeof j.view_count === 'number' && typeof j.play_count === 'number') {
                return { view_count: j.view_count, play_count: j.play_count };
            }
            return null;
        })
        .catch(() => null);
}
