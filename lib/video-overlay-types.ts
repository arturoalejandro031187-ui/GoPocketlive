/** Overlays PNG sobre el video (podcast / beneficencia) — posición en % del contenedor del video */

export type VideoOverlayItem = {
    id: string;
    url: string;
    /** % desde la izquierda (0–100) */
    x: number;
    /** % desde arriba (0–100) */
    y: number;
    /** ancho % del contenedor */
    w: number;
    /** alto % del contenedor */
    h: number;
};

const MAX_OVERLAYS = 12;

function clampNum(v: unknown, min: number, max: number): number {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
}

export function parsePodcastVideoOverlays(raw: unknown): VideoOverlayItem[] {
    if (!Array.isArray(raw)) return [];
    const out: VideoOverlayItem[] = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const o = item as Record<string, unknown>;
        const id = typeof o.id === 'string' ? o.id : '';
        const url = typeof o.url === 'string' ? o.url : '';
        if (!id || !url) continue;
        out.push({
            id,
            url,
            x: clampNum(o.x, 0, 100),
            y: clampNum(o.y, 0, 100),
            w: clampNum(o.w, 5, 100),
            h: clampNum(o.h, 5, 100),
        });
    }
    return out.slice(0, MAX_OVERLAYS);
}

export function defaultNewOverlay(url: string): VideoOverlayItem {
    return {
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ov-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        url,
        x: 8,
        y: 8,
        w: 32,
        h: 32,
    };
}
