import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { isPostVideoUrl } from '@/lib/social/postAttachmentMedia';

function isPostAudienceColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('post_audience') && (m.includes('does not exist') || m.includes('column'));
}

function isWallColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('profile_wall_only') || (m.includes('column') && m.includes('does not exist'));
}

function isStatusColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('status') && (m.includes('does not exist') || m.includes('column'));
}

function isChannelIdColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('channel_id') && (m.includes('does not exist') || m.includes('column'));
}

/**
 * Inserta un post personal en el muro con un vídeo (URL pública, p. ej. R2).
 */
export async function insertPersonalWallPostWithVideo(params: {
    userId: string;
    body: string | null;
    videoUrl: string;
    /** Canal de publicación (tabla creator_channels) */
    channelId?: string | null;
}): Promise<{ ok: true; postId: string } | { ok: false; error: string }> {
    const url = params.videoUrl.trim();
    if (!isPostVideoUrl(url)) {
        return { ok: false, error: 'La URL no es un vídeo compatible (MP4, WEBM, MOV, M4V, OGG).' };
    }

    const db = supabaseAdminLive();
    const text = (params.body || '').trim();
    const insertPayload: Record<string, unknown> = {
        user_id: params.userId,
        body: text || null,
        images: [url],
        profile_wall_only: false,
        post_audience: 'public',
        status: 'approved',
    };
    const ch = typeof params.channelId === 'string' ? params.channelId.trim() : '';
    if (ch) insertPayload.channel_id = ch;

    let ins = await db.from('social_posts').insert(insertPayload as any).select('id').single();

    if (ins.error && isStatusColumnError(ins.error)) {
        delete insertPayload.status;
        ins = await db.from('social_posts').insert(insertPayload as any).select('id').single();
    }

    if (ins.error && isPostAudienceColumnError(ins.error)) {
        delete insertPayload.post_audience;
        ins = await db.from('social_posts').insert(insertPayload as any).select('id').single();
    }

    if (ins.error && isChannelIdColumnError(ins.error)) {
        delete insertPayload.channel_id;
        ins = await db.from('social_posts').insert(insertPayload as any).select('id').single();
    }

    if (ins.error && isWallColumnError(ins.error)) {
        const fallback: Record<string, unknown> = {
            user_id: params.userId,
            body: text || null,
            images: [url],
        };
        ins = await db.from('social_posts').insert(fallback as any).select('id').single();
    }

    if (ins.error) {
        return { ok: false, error: ins.error.message || 'No se pudo publicar' };
    }
    const id = (ins.data as { id?: string })?.id;
    if (!id) return { ok: false, error: 'Respuesta sin id' };
    return { ok: true, postId: id };
}
