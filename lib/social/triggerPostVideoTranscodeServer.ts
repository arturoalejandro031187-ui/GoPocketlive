/**
 * Cola de transcodificación en servidor propio (p. ej. Hetzner).
 * Debe coincidir con POST /transcode-async del transcode-server.
 *
 * Variables opcionales en Vercel:
 * - TRANSCODE_SERVER_URL (sin barra final), ej. https://transcode.tudominio.com
 * - TRANSCODE_TOKEN (mismo valor que x-transcode-token en el servidor)
 */
const DEFAULT_TRANSCODE_URL = 'http://178.156.237.229:3333';

/** Extensiones que el worker Hetzner puede normalizar a H.264/AAC (mismo key en R2). */
export function shouldTranscodePostVideoKey(key: string): boolean {
    const k = key.trim().toLowerCase();
    return /\.(mp4|mov|m4v|3gp|3gpp|3g2|webm|ogg|ogv)$/.test(k);
}

export async function triggerPostVideoTranscode(inputUrl: string, outputKey: string): Promise<void> {
    const base = (process.env.TRANSCODE_SERVER_URL || DEFAULT_TRANSCODE_URL).replace(/\/$/, '');
    const token = process.env.TRANSCODE_TOKEN || 'gp_transcode_2024_xK9mNpQr7vWz';

    try {
        const res = await fetch(`${base}/transcode-async`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-transcode-token': token,
            },
            body: JSON.stringify({ inputUrl, outputKey }),
            /** Registrar el job antes de que termine la función serverless (evita cancelación silenciosa). */
            signal: AbortSignal.timeout(8_000),
        });
        if (res.ok) {
            console.log(`[transcode] Job queued OK for key=${outputKey}`);
        } else {
            const t = await res.text();
            console.warn(`[transcode] Server returned ${res.status}:`, t);
        }
    } catch (err) {
        console.warn('[transcode] Could not queue job (non-fatal):', (err as Error).message);
    }
}

/**
 * Solicita al servidor Hetzner un frame JPEG del video para usar como OG image.
 * El servidor debe exponer: GET /thumbnail?url=<videoUrl>&token=<token>
 * Devuelve los bytes JPEG o null si falla (non-fatal).
 * Timeout corto (5s) para no bloquear scrapers OG.
 */
export async function fetchVideoThumbnailFromTranscoder(
    videoUrl: string,
): Promise<ArrayBuffer | null> {
    const base = (process.env.TRANSCODE_SERVER_URL || DEFAULT_TRANSCODE_URL).replace(/\/$/, '');
    const token = process.env.TRANSCODE_TOKEN || 'gp_transcode_2024_xK9mNpQr7vWz';
    try {
        const thumbUrl = `${base}/thumbnail?url=${encodeURIComponent(videoUrl)}&token=${encodeURIComponent(token)}`;
        const res = await fetch(thumbUrl, {
            signal: AbortSignal.timeout(5_000),
        });
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.startsWith('image/')) return null;
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 100) return null;
        return buf;
    } catch {
        return null;
    }
}
