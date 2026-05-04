import type { SupabaseClient } from '@supabase/supabase-js';
import { validateGlobalAdmin } from '@/lib/admin/adminAuth';

export type ResolvedPlatformAdminAccess = {
    /** live_administrators o PLATFORM_OWNER_USER_IDS */
    isGlobalAdmin: boolean;
    /** Permisos granulares (empleados) */
    staffMenuKeys: string[];
};

export async function fetchStaffMenuKeysForUser(db: SupabaseClient, userId: string): Promise<string[]> {
    const { data, error } = await db.from('live_staff_menu_permissions').select('menu_key').eq('user_id', userId);
    if (error || !data?.length) return [];
    return [...new Set(data.map((r: { menu_key: string }) => String(r.menu_key || '').trim()).filter(Boolean))];
}

export async function resolvePlatformAdminAccess(
    userId: string,
    db: SupabaseClient,
): Promise<ResolvedPlatformAdminAccess> {
    const { isAdmin: isGlobalAdmin } = await validateGlobalAdmin(userId, db);
    if (isGlobalAdmin) {
        return { isGlobalAdmin: true, staffMenuKeys: [] };
    }
    const staffMenuKeys = await fetchStaffMenuKeysForUser(db, userId);
    return { isGlobalAdmin: false, staffMenuKeys };
}

export function hasStaffMenuKey(access: ResolvedPlatformAdminAccess, menuKey: string): boolean {
    if (access.isGlobalAdmin) return true;
    return access.staffMenuKeys.includes(menuKey);
}
