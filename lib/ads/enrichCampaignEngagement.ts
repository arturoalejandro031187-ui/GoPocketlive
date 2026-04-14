import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Agrega reaction_count y comment_count por campaña desde live_ad_* (engagement del feed).
 * Si las tablas no existen aún, devuelve ceros sin lanzar.
 */
export async function enrichCampaignRowsWithEngagement<T extends { id: string }>(
    adminLive: SupabaseClient,
    campaigns: T[]
): Promise<Array<T & { reaction_count: number; comment_count: number }>> {
    const list = campaigns ?? [];
    if (list.length === 0) return [];

    const ids = list.map((c) => c.id).filter(Boolean);
    if (ids.length === 0) {
        return list.map((c) => ({ ...c, reaction_count: 0, comment_count: 0 }));
    }

    const reactionCountBy: Record<string, number> = {};
    const commentCountBy: Record<string, number> = {};

    try {
        const [{ data: reactRows, error: e1 }, { data: commentRows, error: e2 }] = await Promise.all([
            adminLive.from('live_ad_reactions').select('campaign_id').in('campaign_id', ids),
            adminLive.from('live_ad_campaign_comments').select('campaign_id').in('campaign_id', ids),
        ]);

        if (!e1) {
            for (const r of reactRows || []) {
                const cid = String((r as { campaign_id: string }).campaign_id);
                reactionCountBy[cid] = (reactionCountBy[cid] || 0) + 1;
            }
        }
        if (!e2) {
            for (const r of commentRows || []) {
                const cid = String((r as { campaign_id: string }).campaign_id);
                commentCountBy[cid] = (commentCountBy[cid] || 0) + 1;
            }
        }
    } catch {
        /* tablas nuevas no migradas u otro error */
    }

    return list.map((c) => ({
        ...c,
        reaction_count: reactionCountBy[c.id] ?? 0,
        comment_count: commentCountBy[c.id] ?? 0,
    }));
}
