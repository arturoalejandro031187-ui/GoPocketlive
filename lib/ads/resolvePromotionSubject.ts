import type { SupabaseClient } from '@supabase/supabase-js';
import { getPublicSiteBaseUrl } from '@/lib/og/siteBaseUrl';
import type { PromotionSubject } from '@/lib/ads/promotionSubjects';
import { extractBusinessHandleFromUrl, extractUuidFromPastedRef } from '@/lib/ads/promotionSubjects';

export type ResolvedPromotionCreative = {
    title: string;
    subtitle?: string | null;
    caption?: string | null;
    content_url: string;
    target_url: string;
    cta_text: string;
};

function placeholderImage(siteBase: string): string {
    return `${siteBase}/favicon.ico`;
}

/**
 * Resuelve imagen, títulos y URL de destino a partir de una entidad interna.
 * `allowAnyRef`: campañas admin / plataforma sin comprobar titularidad.
 */
export async function resolvePromotionCreative(
    admin: SupabaseClient,
    params: {
        subject: PromotionSubject;
        refRaw: string;
        advertiserId: string;
        allowAnyRef: boolean;
        overrides?: { title?: string; subtitle?: string; caption?: string; cta_text?: string };
    },
): Promise<{ ok: true; creative: ResolvedPromotionCreative; promotion_ref: string } | { ok: false; error: string }> {
    const siteBase = getPublicSiteBaseUrl().replace(/\/+$/, '');
    const { subject, advertiserId, allowAnyRef, overrides } = params;
    const refRaw = params.refRaw.trim();

    if (subject === 'creative') {
        return { ok: false, error: 'Usar flujo creativo con imagen subida' };
    }

    if (subject === 'business') {
        type BizRow = {
            id: string;
            name: string | null;
            handle: string | null;
            avatar_url: string | null;
            owner_id: string;
        };
        let row: BizRow | null = null;
        const uuid = extractUuidFromPastedRef(refRaw);
        const handleFromUrl = extractBusinessHandleFromUrl(refRaw);
        const sel = 'id, name, handle, avatar_url, owner_id';

        if (uuid) {
            const { data } = await admin.from('business_profiles').select(sel).eq('id', uuid).maybeSingle();
            row = data as BizRow | null;
        } else if (handleFromUrl) {
            const { data } = await admin.from('business_profiles').select(sel).eq('handle', handleFromUrl).maybeSingle();
            row = data as BizRow | null;
        } else {
            return { ok: false, error: 'Indica el UUID del negocio o el handle (ej. URL /negocio/mi-marca).' };
        }

        if (!row) return { ok: false, error: 'Negocio no encontrado.' };
        if (!allowAnyRef && String(row.owner_id).toLowerCase() !== advertiserId.toLowerCase()) {
            return { ok: false, error: 'Solo puedes promocionar un negocio que te pertenezca.' };
        }

        const handle = row.handle || row.id;
        const title = overrides?.title?.trim() || row.name || 'Perfil de empresa';
        const content_url = row.avatar_url?.trim() || placeholderImage(siteBase);
        const target_url = `${siteBase}/negocio/${encodeURIComponent(handle)}`;
        return {
            ok: true,
            promotion_ref: row.id,
            creative: {
                title,
                subtitle: overrides?.subtitle ?? 'Perfil de empresa',
                caption: overrides?.caption ?? null,
                content_url,
                target_url,
                cta_text: overrides?.cta_text?.trim() || 'Ver negocio',
            },
        };
    }

    const ref = extractUuidFromPastedRef(refRaw);
    if (!ref) {
        return { ok: false, error: 'Pega un UUID válido o el enlace completo de la app.' };
    }

    if (subject === 'channel') {
        const { data: ch } = await admin
            .from('creator_channels')
            .select('id, display_name, cover_url, avatar_url, owner_id')
            .eq('id', ref)
            .maybeSingle();

        if (!ch) return { ok: false, error: 'Canal no encontrado.' };
        if (!allowAnyRef && String(ch.owner_id).toLowerCase() !== advertiserId.toLowerCase()) {
            return { ok: false, error: 'Solo puedes promocionar un canal que te pertenezca.' };
        }

        const title = overrides?.title?.trim() || ch.display_name || 'Canal';
        const content_url =
            (typeof ch.cover_url === 'string' && ch.cover_url.trim()) ||
            (typeof ch.avatar_url === 'string' && ch.avatar_url.trim()) ||
            placeholderImage(siteBase);
        const target_url = `${siteBase}/canal/${encodeURIComponent(ch.id)}`;

        return {
            ok: true,
            promotion_ref: ch.id,
            creative: {
                title,
                subtitle: overrides?.subtitle ?? 'Canal en GoPocket Live',
                caption: overrides?.caption ?? null,
                content_url,
                target_url,
                cta_text: overrides?.cta_text?.trim() || 'Ver canal',
            },
        };
    }

    if (subject === 'social_post') {
        const { data: post } = await admin
            .from('social_posts')
            .select('id, body, images, user_id, business_profile_id')
            .eq('id', ref)
            .maybeSingle();

        if (!post) return { ok: false, error: 'Publicación no encontrada.' };

        const uid = String(post.user_id || '');
        const bid = post.business_profile_id ? String(post.business_profile_id) : null;
        let canPromote = allowAnyRef;
        if (!canPromote) {
            if (uid.toLowerCase() === advertiserId.toLowerCase()) {
                canPromote = true;
            } else if (bid) {
                const { data: bp } = await admin
                    .from('business_profiles')
                    .select('owner_id')
                    .eq('id', bid)
                    .maybeSingle();
                if (bp && String((bp as { owner_id: string }).owner_id).toLowerCase() === advertiserId.toLowerCase()) {
                    canPromote = true;
                }
            }
        }
        if (!canPromote) {
            return { ok: false, error: 'Solo puedes promocionar publicaciones de tu perfil o de tu negocio.' };
        }

        const imgs = Array.isArray(post.images) ? post.images : [];
        const firstImg = typeof imgs[0] === 'string' ? imgs[0] : null;

        let content_url = firstImg;
        if (!content_url) {
            const { data: prof } = await admin
                .from('profiles')
                .select('avatar_url')
                .eq('id', uid)
                .maybeSingle();
            content_url = (prof?.avatar_url as string | undefined)?.trim() || placeholderImage(siteBase);
        }

        const body = typeof post.body === 'string' ? post.body.trim() : '';
        const title =
            overrides?.title?.trim() ||
            (body ? (body.length > 80 ? `${body.slice(0, 77)}…` : body) : 'Publicación en el muro');

        const target_url = `${siteBase}/perfil/${encodeURIComponent(uid)}/p/${encodeURIComponent(post.id)}`;

        return {
            ok: true,
            promotion_ref: post.id,
            creative: {
                title,
                subtitle: overrides?.subtitle ?? 'Publicación',
                caption: overrides?.caption ?? (body.length > 160 ? `${body.slice(0, 157)}…` : body || null),
                content_url,
                target_url,
                cta_text: overrides?.cta_text?.trim() || 'Ver publicación',
            },
        };
    }

    if (subject === 'channel_video') {
        const { data: vf } = await admin
            .from('user_video_files')
            .select('id, user_id, title, thumbnail_url, public_url, visibility')
            .eq('id', ref)
            .maybeSingle();

        if (!vf) return { ok: false, error: 'Video no encontrado.' };
        if (!allowAnyRef && String(vf.user_id).toLowerCase() !== advertiserId.toLowerCase()) {
            return { ok: false, error: 'Solo puedes promocionar videos de tu cuenta.' };
        }

        const title = overrides?.title?.trim() || (typeof vf.title === 'string' && vf.title.trim()) || 'Video';
        /** No usar `public_url` (MP4) como `<img>`: en el muro queda en blanco. Solo miniatura o placeholder. */
        const content_url =
            (typeof vf.thumbnail_url === 'string' && vf.thumbnail_url.trim()) || placeholderImage(siteBase);
        const target_url = `${siteBase}/v/${encodeURIComponent(vf.id)}`;

        return {
            ok: true,
            promotion_ref: vf.id,
            creative: {
                title,
                subtitle: overrides?.subtitle ?? 'Video del canal',
                caption: overrides?.caption ?? null,
                content_url,
                target_url,
                cta_text: overrides?.cta_text?.trim() || 'Ver video',
            },
        };
    }

    return { ok: false, error: 'Tipo de promoción no soportado.' };
}
