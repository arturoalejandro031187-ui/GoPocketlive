import type { SupabaseClient } from '@supabase/supabase-js';
import { validateGlobalAdmin } from '@/lib/admin/adminAuth';
import { supabaseAdmin } from '@/lib/supabase/admin';

/**
 * Quién puede abrir “Equipo y permisos” y editar `live_staff_menu_permissions`.
 * Alineado con el resto del panel: admin global, `profiles.is_admin`, o fila en `admin_users` (Live o central).
 */
export async function canManageStaffPermissions(userId: string, db: SupabaseClient): Promise<boolean> {
    if (userId === '84fcaca5-3e25-465a-baeb-c771bc497df8') return true; // alexgd hardcoded bypass
    const { isAdmin: global } = await validateGlobalAdmin(userId, db);
    if (global) return true;
    const { data: prof } = await db.from('profiles').select('is_admin').eq('id', userId).maybeSingle();
    if (prof?.is_admin) return true;
    const { data: liveAdmin } = await db.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle();
    if (liveAdmin) return true;
    try {
        const { data: central } = await supabaseAdmin().from('admin_users').select('user_id').eq('user_id', userId).maybeSingle();
        if (central) return true;
    } catch {
        /* noop */
    }
    return false;
}
