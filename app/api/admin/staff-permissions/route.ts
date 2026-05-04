import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { canManageStaffPermissions } from '@/lib/admin/canManageStaffPermissions';
import { ADMIN_PLATFORM_NAV } from '@/components/admin/adminNavConfig';

const ALLOWED_KEYS = new Set(
    ADMIN_PLATFORM_NAV.filter((e) => !e.requiresStaffManager).map((e) => e.menuKey),
);

export const dynamic = 'force-dynamic';

type GrantRow = { user_id: string; menu_key: string };

/** GET — listado de empleados con permisos (solo gestores). */
export async function GET(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        const auth = supabaseAdminAuth();
        const {
            data: { user },
            error: authErr,
        } = await auth.auth.getUser(token);
        if (authErr || !user) return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });

        const db = supabaseAdminLive();
        if (!(await canManageStaffPermissions(user.id, db))) {
            return NextResponse.json({ error: 'Permisos insuficientes' }, { status: 403 });
        }

        const { data: rows, error } = await db.from('live_staff_menu_permissions').select('user_id, menu_key');
        if (error) throw error;

        const byUser = new Map<string, string[]>();
        for (const r of (rows || []) as GrantRow[]) {
            const uid = String(r.user_id);
            const k = String(r.menu_key);
            if (!byUser.has(uid)) byUser.set(uid, []);
            byUser.get(uid)!.push(k);
        }

        const userIds = [...byUser.keys()];
        if (userIds.length === 0) {
            return NextResponse.json({ grants: [], allowedMenuKeys: [...ALLOWED_KEYS] });
        }

        const { data: profiles } = await db
            .from('profiles')
            .select('id, nickname, full_name, email')
            .in('id', userIds);

        const profById = new Map((profiles || []).map((p: { id: string }) => [p.id, p]));

        const grants = userIds.map((id) => {
            const p = profById.get(id) as { nickname?: string; full_name?: string; email?: string } | undefined;
            return {
                user_id: id,
                nickname: p?.nickname ?? null,
                full_name: p?.full_name ?? null,
                email: p?.email ?? null,
                menu_keys: [...new Set(byUser.get(id) || [])].sort(),
            };
        });

        return NextResponse.json({ grants, allowedMenuKeys: [...ALLOWED_KEYS].sort() });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}

/** POST — reemplazar permisos de un usuario (solo gestores). Body: { user_id, menu_keys: string[] } */
export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        const auth = supabaseAdminAuth();
        const {
            data: { user },
            error: authErr,
        } = await auth.auth.getUser(token);
        if (authErr || !user) return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });

        const db = supabaseAdminLive();
        if (!(await canManageStaffPermissions(user.id, db))) {
            return NextResponse.json({ error: 'Permisos insuficientes' }, { status: 403 });
        }

        const body = (await req.json()) as { user_id?: string; menu_keys?: string[] };
        const targetId = String(body.user_id || '').trim();
        const keys = Array.isArray(body.menu_keys) ? body.menu_keys : [];
        if (!targetId) return NextResponse.json({ error: 'Falta user_id' }, { status: 400 });

        const { data: targetProf } = await db.from('profiles').select('id').eq('id', targetId).maybeSingle();
        if (!targetProf) return NextResponse.json({ error: 'Usuario sin perfil en Live' }, { status: 404 });

        const cleaned = [...new Set(keys.map((k) => String(k).trim()).filter((k) => ALLOWED_KEYS.has(k)))];

        const { error: delErr } = await db.from('live_staff_menu_permissions').delete().eq('user_id', targetId);
        if (delErr) throw delErr;

        if (cleaned.length > 0) {
            const insertRows = cleaned.map((menu_key) => ({ user_id: targetId, menu_key }));
            const { error: insErr } = await db.from('live_staff_menu_permissions').insert(insertRows);
            if (insErr) throw insErr;
        }

        return NextResponse.json({ ok: true, user_id: targetId, menu_keys: cleaned });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
