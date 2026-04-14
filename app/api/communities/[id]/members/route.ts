import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getCommunityStaff } from '@/lib/communities/staff';

export const dynamic = 'force-dynamic';

async function getUser(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return null;
    const admin = supabaseAdminAuth();
    const {
        data: { user },
        error,
    } = await admin.auth.getUser(token);
    if (error || !user) return null;
    return user;
}

/** Lista miembros o solicitudes pendientes — solo admin/moderador aprobados */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    if (!communityId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();
    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!staff) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });

    const { searchParams } = new URL(req.url);
    const pendingOnly = searchParams.get('pending') === '1';

    let q = db
        .from('community_members')
        .select('user_id, role, status, joined_at')
        .eq('community_id', communityId)
        .order('joined_at', { ascending: false });
    if (pendingOnly) q = q.eq('status', 'pending');

    const { data: rows, error } = await q;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const ids = [...new Set((rows || []).map((r: any) => r.user_id).filter(Boolean))];
    let pmap: Record<string, any> = {};
    if (ids.length) {
        const { data: profs } = await supabaseAdminAuth()
            .from('profiles')
            .select('id, full_name, nickname, avatar_url')
            .in('id', ids);
        pmap = Object.fromEntries((profs || []).map((p: any) => [p.id, p]));
    }

    const members = (rows || []).map((r: any) => ({
        user_id: r.user_id,
        role: r.role,
        status: r.status,
        joined_at: r.joined_at,
        profiles: pmap[r.user_id] || null,
    }));

    return NextResponse.json({ members });
}
