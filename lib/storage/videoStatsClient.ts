import { normalizePublicVideoUrl } from '@/lib/storage/normalizeVideoPublicUrl';

const SESSION_VIEW = 'gp_vid_view_';
const SESSION_PLAY = 'gp_vid_play_';

function sessionViewKeyForUrl(url: string): string {
    const n = normalizePublicVideoUrl(url);
    return `${SESSION_VIEW}url:${n}`;
}

function sessionPlayKeyForUrl(url: string): string {
    const n = normalizePublicVideoUrl(url);
    return `${SESSION_PLAY}url:${n}`;
}

export type VideoStatsPayload = { view_count: number; play_count: number };

/** PostgREST / JSON a veces devuelve bigint como string. */
export function parseVideoStatsFromJson(j: unknown): VideoStatsPayload | null {
    if (!j || typeof j !== 'object') return null;
    const o = j as Record<string, unknown>;
    const rawV = o.view_count;
    const rawP = o.play_count;
    const view =
        typeof rawV === 'number'
            ? rawV
            : typeof rawV === 'string'
              ? Number(rawV)
              : NaN;
    const play =
        typeof rawP === 'number'
            ? rawP
            : typeof rawP === 'string'
              ? Number(rawP)
              : NaN;
    if (!Number.isFinite(view) || !Number.isFinite(play)) return null;
    return {
        view_count: Math.max(0, Math.trunc(view)),
        play_count: Math.max(0, Math.trunc(play)),
    };
}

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
            const parsed = parseVideoStatsFromJson(j);
            if (!parsed) {
                try {
                    sessionStorage.removeItem(sessionKey);
                } catch {
                    /* ignore */
                }
            }
            return parsed;
        })
        .catch(() => null);
}

/**
 * Reproducción: una vez por sesión de navegador (sessionStorage).
 * El evento nativo `play` se dispara en cada reanudación, bucle, autoplay al scroll, etc.;
 * sin deduplicación el contador subía de forma artificial (p. ej. miles por un solo visionado).
 */
export function recordUserVideoPlay(opts: { fileId?: string | null; url?: string | null }): Promise<VideoStatsPayload | null> {
    if (typeof window === 'undefined') return Promise.resolve(null);

    let sessionKey: string;
    let path: string;
    let body: Record<string, unknown>;

    if (opts.fileId && /^[0-9a-f-]{36}$/i.test(opts.fileId)) {
        sessionKey = `${SESSION_PLAY}id:${opts.fileId.toLowerCase()}`;
        path = `/api/storage/video/${encodeURIComponent(opts.fileId)}/stats`;
        body = { event: 'play' };
    } else if (opts.url) {
        sessionKey = sessionPlayKeyForUrl(opts.url);
        path = '/api/storage/video/stats-by-url';
        body = { url: opts.url, event: 'play' };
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
            const parsed = parseVideoStatsFromJson(j);
            if (!parsed) {
                try {
                    sessionStorage.removeItem(sessionKey);
                } catch {
                    /* ignore */
                }
            }
            return parsed;
        })
        .catch(() => null);
}
