const DEFAULT_PUBLIC_SITE = 'https://live.gopocket.com.mx';

function normalizePublicSiteBase(raw: string): string {
    const t = raw.trim();
    if (!t) return DEFAULT_PUBLIC_SITE;
    if (t.startsWith('http://') || t.startsWith('https://')) return t.replace(/\/+$/, '');
    return `https://${t.replace(/\/+$/, '')}`;
}

/** Base pública (misma lógica que `lib/og/siteBaseUrl` pero sin `next/headers` — seguro en Client Components). */
function getPublicSiteBaseForShare(): string {
    const fromEnv = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
    if (fromEnv) return normalizePublicSiteBase(fromEnv);
    return DEFAULT_PUBLIC_SITE;
}

/**
 * Permalink absoluto de un post en el sitio público (p. ej. `https://live.gopocket.com.mx/perfil/…/p/…`).
 * Debe coincidir con la misma lógica de segmento que `PostCard` (`profilePathId`).
 */
export function buildPublicPostShareUrl(profilePathSegment: string, postId: string, imageIndex?: number): string {
    const base = getPublicSiteBaseForShare().replace(/\/+$/, '');
    const seg = String(profilePathSegment || '').trim();
    let url = `${base}/perfil/${encodeURIComponent(seg)}/p/${encodeURIComponent(postId)}`;
    if (imageIndex !== undefined && imageIndex >= 0) {
        url += `?imgIdx=${imageIndex}`;
    }
    return url;
}

/** Segmento de ruta `/perfil/:segment` para compartir, alineado con `PostCard` (negocio = nickname en `/perfil/…`). */
export function profilePathSegmentForSharePost(post: {
    user_id: string;
    business_profile_id?: string | null;
    profiles?: { nickname?: string | null; is_business?: boolean | null } | null;
}): string {
    const rawNickname = post.profiles?.nickname?.replace(/^@+/, '')?.trim() || '';
    const isBizAuthor = Boolean(post.profiles?.is_business && post.business_profile_id);
    if (isBizAuthor) return rawNickname || '';
    return post.user_id || rawNickname || '';
}

export function buildPublicChannelVideoShareUrl(fileId: string): string {
    const base = getPublicSiteBaseForShare().replace(/\/+$/, '');
    return `${base}/v/${encodeURIComponent(fileId)}`;
}
