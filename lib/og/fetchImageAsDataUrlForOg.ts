const MAX_BYTES = 1_400_000;

/** Base64 sin `Buffer` (compatible Edge). */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunk = 4096;
    for (let i = 0; i < bytes.length; i += chunk) {
        const end = Math.min(i + chunk, bytes.length);
        for (let j = i; j < end; j++) {
            binary += String.fromCharCode(bytes[j]!);
        }
    }
    return btoa(binary);
}

/** R2 y CDNs suelen servir `application/octet-stream` sin extensión en la URL. */
export function sniffImageMime(buf: ArrayBuffer): string | null {
    const u = new Uint8Array(buf.byteLength >= 16 ? buf.slice(0, 16) : buf);
    if (u.length < 3) return null;
    if (u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff) return 'image/jpeg';
    if (u.length >= 8 && u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47) return 'image/png';
    if (u.length >= 6 && u[0] === 0x47 && u[1] === 0x49 && u[2] === 0x46) return 'image/gif';
    if (u.length >= 12 && u[0] === 0x52 && u[1] === 0x49 && u[2] === 0x46 && u[8] === 0x57 && u[9] === 0x45 && u[10] === 0x42 && u[11] === 0x50) {
        return 'image/webp';
    }
    return null;
}

function wsrvJpegUrl(originalHttpsUrl: string): string {
    // Agressively scale down (w=400) and compress (q=30) to prevent Node.js WASM memory crash
    // with huge Base64 strings, and keep final Satori PNG output <300KB for WhatsApp.
    return `https://wsrv.nl/?url=${encodeURIComponent(originalHttpsUrl)}&w=400&output=jpg&q=30`;
}

/**
 * Descarga una imagen pública y la devuelve en data URL para Satori / `next/og`.
 * Las URLs remotas (p. ej. R2 firmadas o sin extensión) suelen fallar en `<img src>` sin inlining.
 */
export async function fetchImageAsDataUrlForOg(url: string, depth = 0): Promise<string | null> {
    const u = String(url || '').trim();
    if (!u.startsWith('http://') && !u.startsWith('https://')) return null;
    if (depth > 3) return null;

    const lower = u.toLowerCase();
    let fetchUrl = u;
    if (lower.includes('.webp') || lower.includes('.avif')) {
        fetchUrl = wsrvJpegUrl(u);
    }

    try {
        const res = await fetch(fetchUrl, {
            headers: {
                Accept: 'image/avif,image/webp,image/apng,image/jpeg,image/png,image/*;q=0.8,*/*;q=0.5',
                'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            redirect: 'follow',
            signal: AbortSignal.timeout(22_000),
        });
        if (!res.ok) {
            if (depth === 0 && fetchUrl === u && !u.includes('wsrv.nl')) {
                return fetchImageAsDataUrlForOg(wsrvJpegUrl(u), depth + 1);
            }
            return null;
        }
        const rawCt = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const buf = await res.arrayBuffer();
        if (buf.byteLength === 0 || buf.byteLength > MAX_BYTES) return null;

        let ct = rawCt;
        const sniffed = sniffImageMime(buf);

        if (!ct.startsWith('image/')) {
            if (sniffed) ct = sniffed;
            else if (fetchUrl.includes('output=jpg') || fetchUrl.includes('wsrv.nl')) ct = 'image/jpeg';
            else if (lower.split('?')[0].endsWith('.png')) ct = 'image/png';
            else if (lower.split('?')[0].match(/\.(jpe?g)(\?|$)/i)) ct = 'image/jpeg';
            else if (lower.split('?')[0].endsWith('.gif')) ct = 'image/gif';
            else return null;
        }

        if (ct === 'image/webp' || ct === 'image/avif') {
            return fetchImageAsDataUrlForOg(wsrvJpegUrl(u), depth + 1);
        }

        const b64 = arrayBufferToBase64(buf);
        return `data:${ct};base64,${b64}`;
    } catch {
        if (depth === 0 && fetchUrl === u && !u.includes('wsrv.nl')) {
            return fetchImageAsDataUrlForOg(wsrvJpegUrl(u), depth + 1);
        }
        return null;
    }
}
