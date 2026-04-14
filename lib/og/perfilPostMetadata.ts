import type { Metadata } from 'next';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { resolvePublicProfileBySlug } from '@/lib/social/resolveProfileSlug';
import { getPublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';

const POST_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function snippet(s: string | null | undefined, n: number) {
    if (!s) return '';
    const t = String(s).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
}

export async function buildPerfilOpenGraphMetadata(opts: {
    profileSlug: string;
    postId: string | null;
}): Promise<Metadata> {
    const base = getPublicSiteBaseUrl();
    const rawSlug = decodeURIComponent(opts.profileSlug || '').trim();
    const row = await resolvePublicProfileBySlug(rawSlug);
    const name =
        (row?.full_name && String(row.full_name).trim()) ||
        (row?.nickname && String(row.nickname).trim()) ||
        'Perfil';
    const pathProfile = row?.id
        ? `/perfil/${encodeURIComponent(row.id)}`
        : `/perfil/${encodeURIComponent(rawSlug)}`;
    const canon = `${base}${pathProfile}${opts.postId ? `?post=${encodeURIComponent(opts.postId)}` : ''}`;

    let title = `${name} | GoPocket Live`;
    let description =
        (row?.bio && String(row.bio).trim()) || `Perfil de ${name} en GoPocket Live.`;
    let images: { url: string }[] = [];
    if (row?.avatar_url && String(row.avatar_url).trim()) {
        images = [{ url: String(row.avatar_url).trim() }];
    }

    if (opts.postId && POST_UUID_RE.test(opts.postId)) {
        try {
            const db = supabaseAdminLive();
            let post: Record<string, unknown> | null = null;
            const wide = await db
                .from('social_posts')
                .select('id, body, images, link_preview, profile_wall_only, community_id, post_audience')
                .eq('id', opts.postId)
                .maybeSingle();
            if (!wide.error) post = wide.data as Record<string, unknown> | null;
            if (wide.error) {
                const narrow = await db
                    .from('social_posts')
                    .select('id, body, images, link_preview')
                    .eq('id', opts.postId)
                    .maybeSingle();
                if (!narrow.error) post = narrow.data as Record<string, unknown> | null;
            }

            if (post) {
                const comm = post.community_id;
                const wallOnly = post.profile_wall_only;
                const aud = (post.post_audience as string | null | undefined) ?? 'public';
                const hasPrivacyCols =
                    Object.prototype.hasOwnProperty.call(post, 'community_id') ||
                    Object.prototype.hasOwnProperty.call(post, 'profile_wall_only') ||
                    Object.prototype.hasOwnProperty.call(post, 'post_audience');
                const pub =
                    !hasPrivacyCols ||
                    (!comm &&
                        !wallOnly &&
                        (aud === 'public' || aud === null || aud === undefined));

                const lp = post.link_preview as LinkPreviewRecord | null;
                const imgs = Array.isArray(post.images) ? post.images : [];
                const firstImg = typeof imgs[0] === 'string' ? imgs[0].trim() : '';
                const body = typeof post.body === 'string' ? post.body : '';

                if (pub) {
                    const extTitle = lp?.title?.trim();
                    const extDesc = lp?.description?.trim();
                    const extImg = lp?.image?.trim();
                    if (extTitle) title = `${extTitle} | GoPocket Live`;
                    else if (body) title = `${snippet(body, 52)} | GoPocket Live`;
                    if (extDesc) description = extDesc;
                    else if (body) description = snippet(body, 180);
                    if (extImg) images = [{ url: extImg }];
                    else if (firstImg) images = [{ url: firstImg }];
                } else {
                    title = `${name} — publicación | GoPocket Live`;
                    description = 'Abre GoPocket Live para ver esta publicación.';
                }
            }
        } catch {
            /* sin columnas o sin service role */
        }
    }

    const ogImages = images.length > 0 ? images : [{ url: `${base}/icon.svg` }];

    return {
        metadataBase: new URL(`${base}/`),
        title,
        description,
        openGraph: {
            type: 'website',
            url: canon,
            siteName: 'GoPocket Live',
            title,
            description,
            images: ogImages,
        },
        twitter: {
            card: images.length ? 'summary_large_image' : 'summary',
            title,
            description,
        },
    };
}
