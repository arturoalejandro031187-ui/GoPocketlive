/** URL absoluta del sitio (OG, metadata). */
export function getPublicSiteBaseUrl(): string {
    const raw =
        (process.env.NEXT_PUBLIC_SITE_URL || process.env.VERCEL_URL || 'https://live.gopocket.com.mx').trim();
    if (!raw) return 'https://live.gopocket.com.mx';
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw.replace(/\/+$/, '');
    return `https://${raw.replace(/\/+$/, '')}`;
}
