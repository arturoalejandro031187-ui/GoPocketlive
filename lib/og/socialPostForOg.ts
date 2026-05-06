import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getPublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';
import { isPostVideoPosterUrl, isPostVideoUrl } from '@/lib/social/postAttachmentMedia';
import { normalizePublicVideoUrl } from '@/lib/storage/normalizeVideoPublicUrl';

const POST_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const IMAGE_RE = /\.(jpg|jpeg|png|gif|webp|avif)(\?|#|$)/i;

function imageByUrlHint(url: string): boolean {
    const t = url.trim();
    if (!t) return false;
    if (IMAGE_RE.test(t)) return true;
    try {
        const u = new URL(t);
        const ct = (u.searchParams.get('content-type') || u.searchParams.get('contentType') || '').toLowerCase();
        return ct.startsWith('image/');
    } catch {
        return false;
    }
}

export type PublicPostOgModel = {
    authorName: string;
    authorAvatarUrl: string | null;
    bodyText: string;
    linkTitle: string | null;
    linkDescription: string | null;
    /** Enlace compartido (solo host para chip) */
    linkHost: string | null;
    media: 'none' | 'photo' | 'video' | 'link';
    /** Foto, miniatura de enlace, o miniatura explícita para video */
    mediaUrl: string | null;
    /** URL del archivo de video cuando media === 'video' */
    videoUrl: string | null;
    /** Host del sitio (marca en la tarjeta OG). */
    siteHostname: string;
};

function snippet(s: string | null | undefined, n: number) {
    if (!s) return '';
    const t = String(s).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
}

function hostFromUrl(raw: string | null | undefined): string | null {
    if (!raw || typeof raw !== 'string') return null;
    const t = raw.trim();
    if (!t) return null;
    try {
        return new URL(t).hostname.replace(/^www\./, '');
    } catch {
        return null;
    }
}

/**
 * ¿Puede generarse vista previa / OG para este post?
 * `profile_wall_only` solo oculta del feed global; en el muro público sigue siendo compartible.
 * No enlazamos contenido de comunidad ni audiencias restringidas (followers, subscribers, etc.).
 */
/** Miniatura del archivo en almacén cuando el muro solo guarda la URL del MP4. */
async function thumbnailUrlForStorageVideo(
    db: ReturnType<typeof supabaseAdminLive>,
    ownerUserId: string,
    videoUrl: string,
): Promise<string | null> {
    const uid = ownerUserId.trim();
    if (!uid || !videoUrl.startsWith('https://')) return null;
    const variants = Array.from(new Set([videoUrl.trim(), normalizePublicVideoUrl(videoUrl)].filter(Boolean)));
    for (const u of variants) {
        const { data, error } = await db
            .from('user_video_files')
            .select('thumbnail_url')
            .eq('user_id', uid)
            .eq('public_url', u)
            .maybeSingle();
        if (error) continue;
        const raw = data && typeof (data as { thumbnail_url?: string }).thumbnail_url === 'string'
            ? (data as { thumbnail_url: string }).thumbnail_url.trim()
            : '';
        if (!raw) continue;
        if (raw.startsWith('https://') || raw.startsWith('http://')) return raw;
        if (raw.startsWith('//')) return `https:${raw}`;
    }
    return null;
}

async function storageVideoMetaForUrl(
    db: ReturnType<typeof supabaseAdminLive>,
    ownerUserId: string,
    maybeVideoUrl: string
): Promise<{ isVideo: boolean; thumbnailUrl: string | null }> {
    const uid = ownerUserId.trim();
    const raw = maybeVideoUrl.trim();
    if (!uid || !raw || !/^https?:\/\//i.test(raw)) return { isVideo: false, thumbnailUrl: null };
    const variants = Array.from(new Set([raw, normalizePublicVideoUrl(raw)].filter(Boolean)));
    for (const u of variants) {
        const { data, error } = await db
            .from('user_video_files')
            .select('content_type, thumbnail_url')
            .eq('user_id', uid)
            .eq('public_url', u)
            .maybeSingle();
        if (error || !data) continue;
        const ct = String((data as { content_type?: string }).content_type || '').toLowerCase();
        const thumbRaw = String((data as { thumbnail_url?: string }).thumbnail_url || '').trim();
        const thumb = thumbRaw
            ? thumbRaw.startsWith('//')
                ? `https:${thumbRaw}`
                : thumbRaw
            : null;
        return { isVideo: ct.startsWith('video/'), thumbnailUrl: thumb };
    }
    return { isVideo: false, thumbnailUrl: null };
}

function isShareableOpenGraphPost(post: Record<string, unknown>): boolean {
    const comm = post.community_id;
    const aud = (post.post_audience as string | null | undefined) ?? 'public';
    const hasComm = Object.prototype.hasOwnProperty.call(post, 'community_id');
    if (hasComm && comm) return false;
    const hasAud = Object.prototype.hasOwnProperty.call(post, 'post_audience');
    if (!hasAud) return true;
    return aud === 'public' || aud === null || aud === undefined;
}

/**
 * Carga un post público para generar OG (metadata o /api/og/perfil-post).
 * Devuelve null si el id no es válido, no existe o no es público.
 */
export async function loadPublicPostForOg(postId: string, imageIndex?: number): Promise<PublicPostOgModel | null> {
    const id = (postId || '').trim().toLowerCase();
    if (!POST_UUID_RE.test(id)) return null;

    const db = supabaseAdminLive();
    let post: Record<string, unknown> | null = null;
    const wide = await db
        .from('social_posts')
        .select('id, user_id, body, images, profile_wall_only, community_id, post_audience')
        .eq('id', id)
        .maybeSingle();
    if (!wide.error) post = wide.data as Record<string, unknown> | null;
    if (wide.error) {
        const narrow = await db
            .from('social_posts')
            .select('id, user_id, body, images, community_id, post_audience')
            .eq('id', id)
            .maybeSingle();
        if (!narrow.error) post = narrow.data as Record<string, unknown> | null;
    }
    if (!post) return null;
    if (!isShareableOpenGraphPost(post)) return null;

    const userId = typeof post.user_id === 'string' ? post.user_id : '';
    let authorName = 'Creador';
    let authorAvatarUrl: string | null = null;
    if (userId) {
        const { data: prof } = await db
            .from('profiles')
            .select('full_name, nickname, avatar_url')
            .eq('id', userId)
            .maybeSingle();
        if (prof) {
            const fn = (prof.full_name && String(prof.full_name).trim()) || '';
            const nn = (prof.nickname && String(prof.nickname).trim()) || '';
            authorName = fn || nn || authorName;
            const av = prof.avatar_url && String(prof.avatar_url).trim();
            authorAvatarUrl = av || null;
        }
    }

    const lp = post.link_preview as LinkPreviewRecord | null;
    const imgs = Array.isArray(post.images) ? post.images : [];
    let validImgIdx = 0;
    if (imageIndex !== undefined && !isNaN(imageIndex) && imageIndex >= 0 && imageIndex < imgs.length) {
        validImgIdx = imageIndex;
    }
    const first = typeof imgs[validImgIdx] === 'string' ? imgs[validImgIdx].trim() : '';
    const body = typeof post.body === 'string' ? post.body : '';

    const extImg = lp?.image?.trim() || '';
    const extTitle = lp?.title?.trim() || null;
    const extDesc = lp?.description?.trim() || null;
    const linkUrl = lp?.url?.trim() || '';
    const linkHost = hostFromUrl(linkUrl);

    let media: PublicPostOgModel['media'] = 'none';
    let mediaUrl: string | null = null;
    let videoUrl: string | null = null;

    const storageMeta = first && userId ? await storageVideoMetaForUrl(db, userId, first) : null;
    const second = typeof imgs[1] === 'string' ? imgs[1].trim() : '';
    const shouldTreatFirstAsVideo = Boolean(
        first && (isPostVideoUrl(first) || storageMeta?.isVideo || (second && isPostVideoPosterUrl(second)))
    );

    if (first && shouldTreatFirstAsVideo) {
        media = 'video';
        videoUrl = first;
        // No usar `link_preview.image` como póster del vídeo: suele ser la miniatura
        // de un enlace en el texto (YouTube, noticia, etc.), no del MP4 del muro.
        // Acepta pósters sin extensión cuando vienen con `content-type=image/*`.
        if (second && (imageByUrlHint(second) || isPostVideoPosterUrl(second)) && !isPostVideoUrl(second)) {
            mediaUrl = second;
        }
        if (!mediaUrl && storageMeta?.thumbnailUrl) {
            mediaUrl = storageMeta.thumbnailUrl;
        }
        if (!mediaUrl && userId) {
            const fromStorage = await thumbnailUrlForStorageVideo(db, userId, first);
            if (fromStorage) mediaUrl = fromStorage;
        }
        // Sin poster disponible (ej. vídeos subidos desde móvil sin thumbnail en BD):
        // mediaUrl queda null → el API route renderizará tarjeta de marca con botón de Play.
        // wsrv.nl NO soporta extracción de frames de vídeo, NO usar aquí.
    } else if (first && imageByUrlHint(first)) {
        media = 'photo';
        mediaUrl = first;
    } else if (extImg && !isPostVideoUrl(extImg)) {
        media = 'link';
        mediaUrl = extImg;
    } else if (extTitle || linkHost) {
        media = 'link';
        mediaUrl = extImg && !isPostVideoUrl(extImg) ? extImg : null;
    }

    const bodyText = snippet(
        extDesc ||
            extTitle ||
            body ||
            (media === 'video' ? 'Video en GoPocket Live' : media === 'photo' ? 'Foto en GoPocket Live' : 'Publicación en GoPocket Live'),
        220
    );

    let siteHostname = 'live.gopocket.com.mx';
    try {
        siteHostname = new URL(getPublicSiteBaseUrl()).hostname.replace(/^www\./, '');
    } catch {
        /* default */
    }

    return {
        authorName,
        authorAvatarUrl,
        bodyText,
        linkTitle: extTitle,
        linkDescription: extDesc,
        linkHost,
        media,
        mediaUrl,
        videoUrl,
        siteHostname,
    };
}

/** MIME aproximado para metadatos og:video (Facebook / scrapers). */
export function ogVideoMimeFromUrl(url: string): string {
    const path = url.split('?')[0].toLowerCase();
    if (path.endsWith('.webm')) return 'video/webm';
    if (path.endsWith('.mov')) return 'video/quicktime';
    if (path.endsWith('.m4v')) return 'video/x-m4v';
    return 'video/mp4';
}
