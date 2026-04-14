import type { SupabaseClient } from '@supabase/supabase-js';

export type StaffRow = { role: 'admin' | 'moderator' | 'member'; status: string };

/** Staff = miembro aprobado con rol admin o moderador */
export async function getCommunityStaff(
    db: SupabaseClient,
    communityId: string,
    userId: string
): Promise<StaffRow | null> {
    const { data, error } = await db
        .from('community_members')
        .select('role, status')
        .eq('community_id', communityId)
        .eq('user_id', userId)
        .maybeSingle();
    if (error || !data) return null;
    const row = data as StaffRow;
    if (row.status !== 'approved') return null;
    if (row.role !== 'admin' && row.role !== 'moderator') return null;
    return row;
}

export function isCommunityAdmin(staff: StaffRow | null): boolean {
    return staff?.role === 'admin';
}

export function canApprovePending(staff: StaffRow | null): boolean {
    return !!staff;
}

/**
 * Silenciar / expulsar / revertir: el creador del grupo no se toca.
 * Admin: mods y miembros. Moderador: solo miembros.
 */
export function canModerateTarget(
    staff: StaffRow | null,
    targetRole: string,
    targetUserId: string,
    creatorId: string,
    actorUserId: string
): boolean {
    if (!staff) return false;
    if (targetUserId === creatorId) return false;
    if (targetUserId === actorUserId) return false;
    if (staff.role === 'admin') {
        if (targetRole === 'admin') return false;
        return true;
    }
    if (staff.role === 'moderator') {
        return targetRole === 'member';
    }
    return false;
}

/** Cambiar rol (promover mod / degradar): solo admin; no tocar creador */
export function canChangeMemberRole(
    staff: StaffRow | null,
    targetUserId: string,
    creatorId: string
): boolean {
    if (!staff || staff.role !== 'admin') return false;
    if (targetUserId === creatorId) return false;
    return true;
}
