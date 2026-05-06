import { absolutizeMediaUrl } from '@/lib/og/absolutizeMediaUrl';

/** Misma lógica que `getPublicSiteBaseUrl` pero sin `next/headers` (seguro en cliente y API). */
const DEFAULT_SITE = 'https://live.gopocket.com.mx';

function publicSiteBaseNoHeaders(): string {
    const fromEnv = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
    if (!fromEnv) return DEFAULT_SITE;
    const t = fromEnv.replace(/\/+$/, '');
    if (t.startsWith('http://') || t.startsWith('https://')) return t;
    return `https://${t.replace(/^\/+/, '')}`;
}

/** Avatar en payloads de notificación: a veces viene relativo; `<img>` necesita URL absoluta. */
export function notificationAvatarAbsoluteUrl(raw: string | null | undefined): string {
    const s = String(raw ?? '').trim();
    if (!s) return '';
    const base = publicSiteBaseNoHeaders().replace(/\/+$/, '');
    return absolutizeMediaUrl(base, s).trim();
}
