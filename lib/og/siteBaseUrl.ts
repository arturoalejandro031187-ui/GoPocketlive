import { headers } from 'next/headers';

const DEFAULT_SITE = 'https://live.gopocket.com.mx';

function normalizeConfiguredBase(raw: string): string {
    const t = raw.trim();
    if (!t) return DEFAULT_SITE;
    if (t.startsWith('http://') || t.startsWith('https://')) return t.replace(/\/+$/, '');
    return `https://${t.replace(/\/+$/, '')}`;
}

/**
 * URL pública desde env (`NEXT_PUBLIC_SITE_URL`) o dominio por defecto.
 *
 * **No** usar `VERCEL_URL` aquí: en cada despliegue apunta a `*.vercel.app` y las
 * metas OG (`og:image`, `og:url`, `canonical`) quedan en otro host que el enlace
 * compartido (`live.gopocket.com.mx`). Facebook/WhatsApp suelen fallar la miniatura.
 */
export function getPublicSiteBaseUrl(): string {
    const fromEnv = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
    if (fromEnv) return normalizeConfiguredBase(fromEnv);
    return DEFAULT_SITE;
}

const HOST_HEADER_SAFE = /^[a-z0-9][a-z0-9.:-]*$/i;

/**
 * Base URL igual al host que ve el crawler (Header `Host` / `x-forwarded-host`).
 * Usar en `generateMetadata` para canonical y `og:image` absolutos.
 */
export async function resolvePublicSiteBaseUrl(): Promise<string> {
    try {
        const h = await headers();
        const hostPort = (h.get('x-forwarded-host') || h.get('host') || '').split(',')[0]?.trim();
        if (!hostPort || hostPort.length > 253 || !HOST_HEADER_SAFE.test(hostPort)) {
            return getPublicSiteBaseUrl();
        }
        const protoRaw = (h.get('x-forwarded-proto') || 'https').split(',')[0]?.trim().toLowerCase();
        const proto = protoRaw === 'http' ? 'http' : 'https';
        return `${proto}://${hostPort}`.replace(/\/+$/, '');
    } catch {
        return getPublicSiteBaseUrl();
    }
}
