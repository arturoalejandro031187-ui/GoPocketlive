import { NextRequest, NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { validateGlobalAdmin } from '@/lib/admin/adminAuth';
import { hasStaffMenuKey, resolvePlatformAdminAccess } from '@/lib/admin/resolveAdminAccess';

export type GlobalAdminContext = {
    user: User;
    db: SupabaseClient;
};

/**
 * Valida JWT y `live_administrators` / PLATFORM_OWNER_USER_IDS.
 * Uso en rutas `/api/admin/*` (excepto las que aún usan `admin_users` legacy).
 */
export async function requireGlobalAdminApi(req: NextRequest): Promise<GlobalAdminContext | NextResponse> {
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
    const { isAdmin, error: admErr } = await validateGlobalAdmin(user.id, db);
    if (!isAdmin) {
        return NextResponse.json({ error: admErr || 'Permisos insuficientes' }, { status: 403 });
    }

    return { user, db };
}

/**
 * Administrador global **o** empleado con permiso `menuKey` en `live_staff_menu_permissions`.
 */
export async function requireGlobalOrStaffMenuApi(
    req: NextRequest,
    menuKey: string,
): Promise<GlobalAdminContext | NextResponse> {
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
        return NextResponse.json({ error: `Sesión inválida: ${authErr?.message || 'No user found'}` }, { status: 401 });
    }

    const db = supabaseAdminLive();
    const access = await resolvePlatformAdminAccess(user.id, db);
    if (access.isGlobalAdmin) {
        return { user, db };
    }
    if (hasStaffMenuKey(access, menuKey)) {
        return { user, db };
    }

    const { data: prof } = await db.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
    if (prof?.is_admin) {
        return { user, db };
    }

    return NextResponse.json({ error: 'Permisos insuficientes' }, { status: 403 });
}
