import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { resolvePlatformAdminAccess } from '@/lib/admin/resolveAdminAccess';
import { canManageStaffPermissions } from '@/lib/admin/canManageStaffPermissions';

export const dynamic = 'force-dynamic';

/**
 * GET — claves de menú permitidas para el usuario autenticado (empleados) y flags de rol.
 */
export async function GET(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }
        const auth = supabaseAdminAuth();
        const {
            data: { user },
            error: authErr,
        } = await auth.auth.getUser(token);
        if (authErr || !user) {
            return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });
        }

        const db = supabaseAdminLive();
        const access = await resolvePlatformAdminAccess(user.id, db);
        const { data: prof } = await db.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
        const legacyProfileAdmin = Boolean(prof?.is_admin);
        const canManageStaff = await canManageStaffPermissions(user.id, db);

        return NextResponse.json({
            isGlobalAdmin: access.isGlobalAdmin,
            isLegacyProfileAdmin: legacyProfileAdmin,
            staffMenuKeys: access.staffMenuKeys,
            canManageStaff,
        });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
