import type { SupabaseClient } from '@supabase/supabase-js';

/** IDs de comunidades con privacy = public (para mezclar posts en muro global / explore). */
export async function fetchPublicCommunityIds(db: SupabaseClient): Promise<string[]> {
    const { data, error } = await db.from('communities').select('id').eq('privacy', 'public');
    if (error) {
        const m = (error.message || '').toLowerCase();
        if (m.includes('relation') && m.includes('does not exist')) return [];
        if (m.includes('does not exist')) return [];
        throw error;
    }
    return (data || []).map((r: { id: string }) => r.id).filter(Boolean);
}

/**
 * Posts visibles en feed “público”: sin comunidad o comunidad pública.
 * Si no hay comunidades públicas, solo posts sin community_id.
 */
export function applyPostCommunityVisibilityFilter(query: any, publicCommunityIds: string[]) {
    if (!publicCommunityIds.length) {
        return query.is('community_id', null);
    }
    return query.or(`community_id.is.null,community_id.in.(${publicCommunityIds.join(',')})`);
}
