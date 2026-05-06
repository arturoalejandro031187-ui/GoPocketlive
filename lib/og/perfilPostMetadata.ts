import type { Metadata } from 'next';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { resolvePublicProfileBySlug } from '@/lib/social/resolveProfileSlug';
import { resolvePublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';
import { loadPublicPostForOg } from '@/lib/og/socialPostForOg';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';
import { absolutizeMediaUrl } from '@/lib/og/absolutizeMediaUrl';

const POST_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function snippet(s: string | null | undefined, n: number) {
    if (!s) return '';
    const t = String(s).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
}

/** Título con marca al inicio (mejor para vistas previas en Facebook / WhatsApp). */
function brandTitle(rest: string, maxRest = 56) {
    const part = snippet(rest, maxRest);
    return part ? `GoPocket Live · ${part}` : 'GoPocket Live';
}

function defaultOgImageUrl(base: string): string {
    const fromEnv = (process.env.NEXT_PUBLIC_OG_DEFAULT_IMAGE || '').trim();
    if (fromEnv.startsWith('http://') || fromEnv.startsWith('https://')) return fromEnv;
    if (fromEnv.startsWith('/')) return `${base}${fromEnv}`;
    return `${base}/icon.svg`;
}

function looksSafeOgImageUrl(url: string): boolean {
    const t = String(url || '').trim().toLowerCase();
    if (!t) return false;
    if (/\.(jpg|jpeg|png|gif|webp|avif)(\?|#|$)/i.test(t)) return true;
    try {
        const u = new URL(t);
        const ct = (u.searchParams.get('content-type') || u.searchParams.get('contentType') || '').toLowerCase();
        return ct.startsWith('image/');
    } catch {
        return false;
    }
}

export async function buildPerfilOpenGraphMetadata(opts: {
    profileSlug: string;
    postId: string | null;
    imageIndex?: number;
}): Promise<Metadata> {
    const base = await resolvePublicSiteBaseUrl();
    const rawSlug = decodeURIComponent(opts.profileSlug || '').trim();
    const row = await resolvePublicProfileBySlug(rawSlug);
    const name =
        (row?.full_name && String(row.full_name).trim()) ||
        (row?.nickname && String(row.nickname).trim()) ||
        'Perfil';
    const pathProfile = row?.id
        ? `/perfil/${encodeURIComponent(row.id)}`
        : `/perfil/${encodeURIComponent(rawSlug)}`;
    /** Ruta `/p/{postId}`: los crawlers suelen manejarla mejor que `?post=` para og:image. */
    let canon = opts.postId
        ? `${base}${pathProfile}/p/${encodeURIComponent(opts.postId)}`
        : `${base}${pathProfile}`;
        
    if (opts.postId && opts.imageIndex !== undefined && !isNaN(opts.imageIndex) && opts.imageIndex >= 0) {
        canon += `?imgIdx=${opts.imageIndex}`;
    }
    const hostLabel = (() => {
        try {
            return new URL(base).hostname.replace(/^www\./, '');
        } catch {
            return 'live.gopocket.com.mx';
        }
    })();

    let title = brandTitle(name);
    let description =
        (row?.bio && String(row.bio).trim()) ||
        `Perfil de ${name} en GoPocket Live (${hostLabel}). Abre el enlace para ver publicaciones y lives.`;
    let images: { url: string }[] = [];
    let videoForOg: string | null = null;
    if (row?.avatar_url && String(row.avatar_url).trim()) {
        images = [{ url: absolutizeMediaUrl(base, String(row.avatar_url).trim()) }];
    }

    if (opts.postId && POST_UUID_RE.test(opts.postId)) {
        try {
            const db = supabaseAdminLive();
            let post: Record<string, unknown> | null = null;
            const wide = await db
                .from('social_posts')
                .select('id, user_id, body, images, profile_wall_only, community_id, post_audience')
                .eq('id', opts.postId)
                .maybeSingle();
            if (!wide.error) post = wide.data as Record<string, unknown> | null;
            else {
                const narrow = await db
                    .from('social_posts')
                    .select('id, user_id, body, images, community_id, post_audience')
                    .eq('id', opts.postId)
                    .maybeSingle();
                if (!narrow.error) post = narrow.data as Record<string, unknown> | null;
            }

            if (post) {
                const ownerUid =
                    typeof post.user_id === 'string' ? post.user_id.trim() : '';
                if (ownerUid) {
                    canon = `${base}/perfil/${encodeURIComponent(ownerUid)}/p/${encodeURIComponent(opts.postId!)}`;
                    if (
                        opts.imageIndex !== undefined &&
                        !isNaN(opts.imageIndex) &&
                        opts.imageIndex >= 0
                    ) {
                        canon += `?imgIdx=${opts.imageIndex}`;
                    }
                }
                const comm = post.community_id;
                const aud = (post.post_audience as string | null | undefined) ?? 'public';
                const hasComm = Object.prototype.hasOwnProperty.call(post, 'community_id');
                const hasAud = Object.prototype.hasOwnProperty.call(post, 'post_audience');
                const inCommunity = hasComm && Boolean(comm);
                const audienceOk =
                    !hasAud || aud === 'public' || aud === null || aud === undefined;
                const pub = !inCommunity && audienceOk;

                const lp = post.link_preview as LinkPreviewRecord | null;
                const body = typeof post.body === 'string' ? post.body : '';

                if (pub) {
                    const extTitle = lp?.title?.trim();
                    const extDesc = lp?.description?.trim();
                    if (extTitle) title = brandTitle(extTitle, 52);
                    else if (body) title = brandTitle(body, 52);
                    if (extDesc) {
                        description = `Publicación en GoPocket Live. ${extDesc}`;
                    } else if (body) {
                        description = `Publicación en GoPocket Live. ${snippet(body, 160)}`;
                    } else {
                        description = `Publicación en GoPocket Live — ${hostLabel}`;
                    }
                    const ogPost = await loadPublicPostForOg(opts.postId!, opts.imageIndex);

                    let ogUrl = `${base}/api/og/perfil-post?post=${encodeURIComponent(opts.postId!)}`;
                    if (opts.imageIndex !== undefined && !isNaN(opts.imageIndex) && opts.imageIndex >= 0) {
                        ogUrl += `&imgIdx=${opts.imageIndex}`;
                    }
                    
                    let ogImgType = 'image/png';
                    if (ogPost?.media === 'photo' && ogPost.mediaUrl && looksSafeOgImageUrl(ogPost.mediaUrl)) {
                        ogUrl = ogPost.mediaUrl.trim();
                        if (ogUrl.toLowerCase().includes('.webp')) {
                            ogImgType = 'image/webp';
                        } else if (ogUrl.toLowerCase().includes('.png')) {
                            ogImgType = 'image/png';
                        } else if (ogUrl.toLowerCase().includes('.gif')) {
                            ogImgType = 'image/gif';
                        } else {
                            ogImgType = 'image/jpeg';
                        }
                    }

                    images = [
                        {
                            url: ogUrl,
                            type: ogImgType,
                        },
                    ];

                    if (ogPost?.media === 'video') {
                        // Para vídeos: el og:image apunta al API que devuelve el póster real (bytes directos).
                        // Si no hay póster, el API genera una tarjeta de marca con botón de Play.
                        // NO usamos og:video porque muchas plataformas (WhatsApp, Threads) ignoran
                        // el og:image y usan la foto de perfil cuando el embed falla.
                        images = [
                            {
                                url: ogUrl,
                                type: 'image/jpeg',
                            },
                        ];

                        // Sin og:video: la vista previa será la imagen estática del poster.
                        // videoForOg queda null → og:type será 'website', no 'video.other'.
                        const hasText = Boolean(body?.trim() || extTitle || extDesc);
                        if (!hasText) {
                            title = brandTitle(`Vídeo de ${ogPost.authorName}`, 52);
                        }
                        if (extDesc) {
                            description = `Vídeo en GoPocket Live (${hostLabel}). ${snippet(extDesc, 155)}`;
                        } else if (body?.trim()) {
                            description = `Vídeo en GoPocket Live (${hostLabel}). ${snippet(body, 155)}`;
                        } else {
                            description = `Vídeo en GoPocket Live — míralo en ${hostLabel}. Perfil de ${ogPost.authorName}. Red social de creadores y lives.`;
                        }
                    }
                } else {
                    title = brandTitle(`${name} — publicación`, 48);
                    description = `Contenido en GoPocket Live. Abre la app o ${hostLabel} para ver esta publicación.`;
                }
            }
        } catch {
            /* sin columnas o sin service role */
        }
    }

    const fallbackOg = absolutizeMediaUrl(base, defaultOgImageUrl(base));
    const ogImages =
        images.length > 0
            ? images.map((img) => ({
                  url: absolutizeMediaUrl(base, img.url),
                  width: 1200,
                  height: 630,
                  alt: 'GoPocket Live',
                  type: (img as any).type,
              }))
            : [{ url: fallbackOg, width: 1200, height: 630, alt: 'GoPocket Live', type: 'image/svg+xml' }];

    /**
     * Threads / WhatsApp / muchas apps de Meta tratan mal `twitter:card=player` si `twitter:player`
     * no es una página mínima de embed (aquí apuntaba al shell completo de Next). Eso deja la
     * miniatura rota aunque `og:image` sea válido. Para enlaces compartibles usamos siempre
     * `summary_large_image` + `og:image` (PNG dinámico o foto directa).
     *
     * `og:video` + `video.other` siguen ayudando en Facebook web cuando aplica; no inyectamos
     * metas `twitter:player:*` que confunden a Threads.
     */
    const openGraph: NonNullable<Metadata['openGraph']> = {
        type: videoForOg ? 'video.other' : 'website',
        url: canon,
        siteName: 'GoPocket Live',
        locale: 'es_MX',
        title,
        description,
        images: ogImages.map((img) => ({
            ...img,
            secureUrl: img.url.startsWith('https://') ? img.url : undefined,
            type: img.type || (img.url.toLowerCase().includes('.webp') ? 'image/webp' : 'image/jpeg'),
        })),
        videos: videoForOg
            ? [
                  {
                      url: videoForOg,
                      secureUrl: videoForOg.startsWith('https://') ? videoForOg : undefined,
                      type: 'video/mp4',
                      width: 1200,
                      height: 630,
                  },
              ]
            : undefined,
    };

    return {
        metadataBase: new URL(`${base}/`),
        title,
        description,
        alternates: { canonical: canon },
        openGraph,
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: ogImages.map((i) => absolutizeMediaUrl(base, i.url)),
        },
    };
}
