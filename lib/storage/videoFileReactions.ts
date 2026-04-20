import type { SupabaseClient } from '@supabase/supabase-js';

export type VideoFileReactionType = 'smile' | 'dislike' | 'heart';

export function buildVideoFileReactionCounts(rows: Array<{ reaction: string }>) {
    let smile_count = 0;
    let dislike_count = 0;
    let heart_count = 0;
    for (const r of rows) {
        if (r.reaction === 'smile') smile_count += 1;
        else if (r.reaction === 'dislike') dislike_count += 1;
        else if (r.reaction === 'heart') heart_count += 1;
    }
    return { smile_count, dislike_count, heart_count };
}

export async function syncUserVideoLikeCount(admin: SupabaseClient, fileId: string) {
    const { data: rows, error } = await admin
        .from('user_video_file_reactions')
        .select('reaction')
        .eq('file_id', fileId);
    if (error) throw error;
    const { smile_count } = buildVideoFileReactionCounts(rows || []);
    const { error: upErr } = await admin
        .from('user_video_files')
        .update({ like_count: smile_count })
        .eq('id', fileId);
    if (upErr) throw upErr;
}

export async function applyVideoFileReaction(
    admin: SupabaseClient,
    fileId: string,
    userId: string,
    normalized: VideoFileReactionType,
) {
    const { data: existing } = await admin
        .from('user_video_file_reactions')
        .select('id, reaction')
        .eq('file_id', fileId)
        .eq('user_id', userId)
        .maybeSingle();

    let myReaction: VideoFileReactionType | null = normalized;

    if (!existing) {
        const { error: insErr } = await admin.from('user_video_file_reactions').insert({
            file_id: fileId,
            user_id: userId,
            reaction: normalized,
        });
        if (insErr) throw insErr;
    } else if (existing.reaction === normalized) {
        const { error: delErr } = await admin
            .from('user_video_file_reactions')
            .delete()
            .eq('id', existing.id);
        if (delErr) throw delErr;
        myReaction = null;
    } else {
        const { error: updErr } = await admin
            .from('user_video_file_reactions')
            .update({ reaction: normalized })
            .eq('id', existing.id);
        if (updErr) throw updErr;
    }

    await syncUserVideoLikeCount(admin, fileId);

    const { data: allRows, error: countErr } = await admin
        .from('user_video_file_reactions')
        .select('reaction')
        .eq('file_id', fileId);
    if (countErr) throw countErr;

    return {
        my_reaction: myReaction,
        ...buildVideoFileReactionCounts(allRows || []),
    };
}
