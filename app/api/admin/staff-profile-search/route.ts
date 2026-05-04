import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { canManageStaffPermissions } from '@/lib/admin/canManageStaffPermissions';

export const dynamic = 'force-dynamic';

/**
 * GET ?q= — búsqueda corta de perfiles para asignar permisos (solo quien puede gestionar equipo).
 */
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

        const q = (req.nextUrl.searchParams.get('q') || '').trim();
        if (q.length < 2) {
            return NextResponse.json({ users: [] });
        }

        const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        let query = db.from('profiles').select('id, nickname, full_name, avatar_url').limit(20);
        if (uuidRe.test(q)) {
            query = query.eq('id', q.toLowerCase());
        } else {
            const esc = q.replace(/%/g, '\\%').replace(/_/g, '\\_');
            query = query.or(`nickname.ilike.%${esc}%,full_name.ilike.%${esc}%`);
        }

        const { data: rows, error } = await query;
        if (error) throw error;

        return NextResponse.json({ users: rows || [] });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
