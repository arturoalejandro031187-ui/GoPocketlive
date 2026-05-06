import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getPublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';

const POST_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function snippet(s: string | null | undefined, n: number): string | null {
    if (!s) return null;
    const t = String(s).replace(/\s+/g, ' ').trim();
    if (!t) return null;
    return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
}

function hostnameAllowedForInternalPreview(host: string): boolean {
    const h = host.toLowerCase();
    if (h === 'live.gopocket.com.mx' || h === 'www.live.gopocket.com.mx') return true;
    if (h === 'localhost' || h === '127.0.0.1') return true;
    if (h.endsWith('.vercel.app')) return true;
    try {
        const site = new URL(getPublicSiteBaseUrl());
        if (h === site.hostname.toLowerCase()) return true;
    } catch {
        /* ignore */
    }
    return false;
}

/** Rutas donde `?post=` o `/perfil/.../p/{id}` enlazan a una publicación. */
function pathAllowsPostDeepLink(pathname: string): boolean {
    const p = (pathname || '/').replace(/\/+$/, '') || '/';
    if (p === '/') return true;
    if (/^\/perfil\/[^/]+/i.test(p)) return true;
    if (/^\/comunidad\/[^/]+/i.test(p)) return true;
    if (/^\/negocio\/[^/]+/i.test(p)) return true;
    return false;
}

function extractPostIdFromGopocketUrl(u: URL): { type: 'post' | 'video'; id: string } | null {
    const fromQuery = u.searchParams.get('post')?.trim() || '';
    if (fromQuery && POST_UUID_RE.test(fromQuery)) return { type: 'post', id: fromQuery };
    
    const mPost = u.pathname.match(/^\/perfil\/[^/]+\/p\/([^/]+)\/?$/i);
    if (mPost) {
        const pid = decodeURIComponent(mPost[1]).trim();
        if (POST_UUID_RE.test(pid)) return { type: 'post', id: pid };
    }

    const mVideo = u.pathname.match(/^\/v\/([^/]+)\/?$/i);
    if (mVideo) {
        const vid = decodeURIComponent(mVideo[1]).trim();
        if (POST_UUID_RE.test(vid)) return { type: 'video', id: vid };
    }
    
    return null;
}

type StoredLp = { title?: string | null; description?: string | null; image?: string | null };

/**
 * Vista previa para enlaces propios (p. ej. /perfil/nick?post=uuid o /perfil/nick/p/uuid) sin fetchear HTML:
 * el sitio suele devolver shell/login a bots y no hay OG fiable.
 */
export async function tryBuildGopocketInternalPostLinkPreview(rawUrl: string): Promise<LinkPreviewRecord | null> {
    const first = (rawUrl || '').trim();
    if (!first) return null;

    let u: URL;
    try {
        u = new URL(first);
    } catch {
        return null;
    }

    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!hostnameAllowedForInternalPreview(u.hostname)) return null;

    const extracted = extractPostIdFromGopocketUrl(u);
    if (!extracted) return null;
    if (extracted.type === 'post' && !pathAllowsPostDeepLink(u.pathname)) return null;

    const db = supabaseAdminLive();
    
    if (extracted.type === 'video') {
        const { data: video, error } = await db
            .from('user_media_files')
            .select('id, title, description, thumbnail_url, is_video, user_id, profiles!user_id(full_name, nickname)')
            .eq('id', extracted.id)
            .maybeSingle();

        if (error || !video) return null;

        const prof = video.profiles as any;
        const authorLabel = prof?.full_name || (prof?.nickname ? `@${prof.nickname.replace(/^@+/, '')}` : 'GoPocket Live');
        
        const titleBase = video.title?.trim() || (video.is_video ? `Vídeo de ${authorLabel}` : `Audio de ${authorLabel}`);
        const title = `GoPocket Live · ${snippet(titleBase, 56)}`;
        
        const descCore = video.description?.trim() || (video.is_video ? 'Vídeo en GoPocket Live.' : 'Audio en GoPocket Live.');
        const description = snippet(`${descCore} Canal de ${authorLabel}.`, 160);
        
        return {
            url: first,
            canonical_url: u.href,
            title,
            description,
            image: video.thumbnail_url || null,
            site_name: 'GoPocket Live',
            fetched_at: new Date().toISOString(),
        };
    }

    const { data: post, error } = await db
        .from('social_posts')
        .select('id, body, images, link_preview, user_id, business_profile_id')
        .eq('id', extracted.id)
        .maybeSingle();

    if (error || !post) return null;

    const lp = (post.link_preview as StoredLp | null) || null;
    const imgs = Array.isArray(post.images) ? post.images : [];
    const firstImg = typeof imgs[0] === 'string' ? imgs[0].trim() : '';
    const body = typeof post.body === 'string' ? post.body : '';
    const bodySnip = snippet(body, 140);

    let authorLabel = 'GoPocket Live';
    const bpId = post.business_profile_id as string | null | undefined;
    const uid = post.user_id as string | null | undefined;
    if (bpId) {
        const { data: bp } = await db.from('business_profiles').select('name').eq('id', bpId).maybeSingle();
        if (bp?.name && String(bp.name).trim()) authorLabel = String(bp.name).trim();
    } else if (uid) {
        const { data: prof } = await db.from('profiles').select('full_name, nickname').eq('id', uid).maybeSingle();
        if (prof) {
            const fn = prof.full_name && String(prof.full_name).trim();
            const nk = prof.nickname && String(prof.nickname).trim();
            authorLabel = fn || (nk ? `@${nk.replace(/^@+/, '')}` : authorLabel);
        }
    }

    const title =
        (lp?.title && String(lp.title).trim()) ||
        (bodySnip ? `${authorLabel} — ${snippet(body, 72)}` : `${authorLabel} — publicación`);
    const description =
        (lp?.description && String(lp.description).trim()) || bodySnip || 'Abre el enlace para ver la publicación.';
    const image = (lp?.image && String(lp.image).trim()) || firstImg || null;

    const rec: LinkPreviewRecord = {
        url: first,
        canonical_url: u.href,
        title,
        description,
        image,
        site_name: 'GoPocket Live',
        fetched_at: new Date().toISOString(),
    };
    return rec;
}
