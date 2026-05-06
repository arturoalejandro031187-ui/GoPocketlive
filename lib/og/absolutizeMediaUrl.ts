/** Convierte URL de adjunto a absoluta (Facebook/WhatsApp suelen exigir https explícito en OG). */
export function absolutizeMediaUrl(siteBase: string, raw: string | null | undefined): string {
    const base = String(siteBase || '').replace(/\/+$/, '');
    const t = String(raw || '').trim();
    if (!t) return `${base}/icon.svg`;
    if (t.startsWith('https://') || t.startsWith('http://')) return t;
    if (t.startsWith('//')) return `https:${t}`;
    if (t.startsWith('/')) return `${base}${t}`;
    return t;
}
