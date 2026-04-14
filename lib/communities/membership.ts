import type { SupabaseClient } from '@supabase/supabase-js';

export type CommunityMemberRole = 'admin' | 'moderator' | 'member';
export type CommunityMemberStatus = 'pending' | 'approved' | 'muted' | 'banned';

export type CommunityMembershipRow = {
    role: CommunityMemberRole;
    status: CommunityMemberStatus;
};

/**
 * Membresía en comunidad (tabla community_members).
 */
export async function getCommunityMembership(
    db: SupabaseClient,
    communityId: string,
    userId: string
): Promise<CommunityMembershipRow | null> {
    const { data, error } = await db
        .from('community_members')
        .select('role, status')
        .eq('community_id', communityId)
        .eq('user_id', userId)
        .maybeSingle();
    if (error || !data) return null;
    return data as CommunityMembershipRow;
}

/** Aprobado (admin / mod / member) y no muted ni banned */
export function canPostOrCommentInCommunity(m: CommunityMembershipRow | null): boolean {
    if (!m) return false;
    if (m.status === 'banned' || m.status === 'pending') return false;
    if (m.status === 'muted') return false;
    return m.status === 'approved';
}

/** Lectura del muro del grupo: aprobado (muted puede leer) */
export function canViewCommunityWall(m: CommunityMembershipRow | null, privacy: 'public' | 'private'): boolean {
    if (privacy === 'public') {
        if (!m) return true;
        return m.status !== 'banned';
    }
    if (!m) return false;
    return m.status === 'approved' || m.status === 'muted';
}
