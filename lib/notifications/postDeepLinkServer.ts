import type { SupabaseClient } from '@supabase/supabase-js';

const POST_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Añade o fusiona `?post=` / `&post=` en una ruta interna. */
export function withPostQuery(path: string, postId: string): string {
    if (!path || !POST_UUID_RE.test(postId)) return path;
    if (/[?&]post=/.test(path)) return path;
    const sep = path.includes('?') ? '&' : '?';
    return `${path}${sep}post=${encodeURIComponent(postId)}`;
}

/** Añade `&comment=` cuando la URL ya incluye `post=`. */
export function withCommentQuery(path: string, commentId: string | null | undefined): string {
    if (!path || !commentId || !POST_UUID_RE.test(commentId)) return path;
    if (/[?&]comment=/.test(path)) return path;
    if (!/[?&]post=/.test(path)) return path;
    const sep = path.includes('?') ? '&' : '?';
    return `${path}${sep}comment=${encodeURIComponent(commentId)}`;
}

/**
 * URL para abrir la publicación concreta (muro global, perfil, comunidad o negocio).
 * Usar en rutas API al emitir notificaciones.
 */
export async function buildPostNotificationDeepLink(
    db: SupabaseClient,
    postId: string,
    options?: { commentId?: string | null }
): Promise<string> {
    if (!POST_UUID_RE.test(postId)) {
        return withCommentQuery(`/?post=${encodeURIComponent(postId)}`, options?.commentId);
    }

    const { data: postMeta } = await db
        .from('social_posts')
        .select('user_id, community_id, business_profile_id')
        .eq('id', postId)
        .maybeSingle();

    if (!postMeta) {
        return withCommentQuery(`/?post=${encodeURIComponent(postId)}`, options?.commentId);
    }

    if (postMeta.community_id) {
        return withCommentQuery(withPostQuery(`/comunidad/${postMeta.community_id}`, postId), options?.commentId);
    }

    if (postMeta.business_profile_id) {
        const { data: bp } = await db
            .from('business_profiles')
            .select('handle')
            .eq('id', postMeta.business_profile_id)
            .maybeSingle();
        const h = String(bp?.handle || '')
            .replace(/^@+/, '')
            .trim();
        if (h) {
            return withCommentQuery(
                withPostQuery(`/negocio/${encodeURIComponent(h)}`, postId),
                options?.commentId
            );
        }
    }

    if (postMeta.user_id) {
        const { data: prof } = await db
            .from('profiles')
            .select('nickname')
            .eq('id', postMeta.user_id)
            .maybeSingle();
        const nick = String(prof?.nickname || '')
            .replace(/^@+/, '')
            .trim();
        const seg = nick || String(postMeta.user_id);
        return withCommentQuery(withPostQuery(`/perfil/${encodeURIComponent(seg)}`, postId), options?.commentId);
    }

    return withCommentQuery(`/?post=${encodeURIComponent(postId)}`, options?.commentId);
}
