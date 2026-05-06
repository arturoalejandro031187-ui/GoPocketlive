import type { SupabaseClient } from '@supabase/supabase-js';

type PostModerationRow = {
    user_id: string;
    business_profile_id?: string | null;
};

/**
 * Puede borrar/editar el post quien lo escribió (`user_id`) o el dueño del negocio asociado.
 */
export async function userCanModerateSocialPost(
    db: SupabaseClient,
    userId: string,
    post: PostModerationRow
): Promise<boolean> {
    if (!userId || !post?.user_id) return false;
    if (String(post.user_id).toLowerCase() === String(userId).toLowerCase()) return true;
    const bid = post.business_profile_id;
    if (bid == null || String(bid).trim() === '') return false;
    const id = String(bid).trim().toLowerCase();
    const { data: bp, error } = await db.from('business_profiles').select('owner_id').eq('id', id).maybeSingle();
    if (error || !bp?.owner_id) return false;
    return String(bp.owner_id).toLowerCase() === String(userId).toLowerCase();
}

/**
 * Permite borrar un post si es autor/dueño del negocio (igual que moderate) O si es un administrador
 * o moderador de la comunidad en la que fue publicado el post.
 */
export async function userCanDeleteSocialPost(
    db: SupabaseClient,
    userId: string,
    post: PostModerationRow & { community_id?: string | null }
): Promise<boolean> {
    const canModerate = await userCanModerateSocialPost(db, userId, post);
    if (canModerate) return true;
    
    if (post.community_id) {
        const { data: member } = await db
            .from('community_members')
            .select('role')
            .eq('community_id', post.community_id)
            .eq('user_id', userId)
            .in('status', ['approved'])
            .maybeSingle();
            
        if (member && (member.role === 'admin' || member.role === 'moderator')) {
            return true;
        }
    }
    return false;
}

/**
 * Permite borrar un comentario si es autor/dueño del negocio del comentario, si es el autor del post original,
 * o si es administrador/moderador de la comunidad en la que fue publicado el post.
 */
export async function userCanDeleteSocialComment(
    db: SupabaseClient,
    userId: string,
    comment: { user_id: string; business_profile_id?: string | null; channel_id?: string | null },
    post: PostModerationRow & { community_id?: string | null }
): Promise<boolean> {
    // Si puedo borrar el comentario por ser mio
    const canModerateComment = await userCanModerateSocialPost(db, userId, comment as PostModerationRow);
    if (canModerateComment) return true;

    const cid = comment.channel_id;
    if (cid && String(cid).trim()) {
        const { data: ch } = await db
            .from('creator_channels')
            .select('owner_id')
            .eq('id', String(cid).trim())
            .maybeSingle();
        if (ch?.owner_id && String(ch.owner_id).toLowerCase() === String(userId).toLowerCase()) return true;
    }

    // Si puedo borrar el post completo (autor original, negocio autor, o admin comunidad), puedo borrar cualquier comentario dentro
    return await userCanDeleteSocialPost(db, userId, post);
}
