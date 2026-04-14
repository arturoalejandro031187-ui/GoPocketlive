import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getCommunityStaff, isCommunityAdmin } from '@/lib/communities/staff';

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

export async function PATCH(
    req: NextRequest,
    ctx: { params: Promise<{ id: string; ruleId: string }> }
) {
    const { id: communityId, ruleId } = await ctx.params;
    if (!communityId || !ruleId) return NextResponse.json({ error: 'Parámetros inválidos' }, { status: 400 });

    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let body: Record<string, unknown>;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!isCommunityAdmin(staff)) {
        return NextResponse.json({ error: 'Solo el administrador puede editar reglas' }, { status: 403 });
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.title === 'string' && body.title.trim()) updates.title = body.title.trim();
    if (body.description !== undefined) updates.description = String(body.description || '').trim() || null;
    if (body.sort_order !== undefined) {
        const n = Number(body.sort_order);
        if (Number.isFinite(n)) updates.sort_order = n;
    }

    if (Object.keys(updates).length === 0) {
        return NextResponse.json({ error: 'Nada que actualizar' }, { status: 400 });
    }

    const { data, error } = await db
        .from('community_rules')
        .update(updates)
        .eq('id', ruleId)
        .eq('community_id', communityId)
        .select('id, title, description, sort_order, created_at')
        .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ rule: data });
}

export async function DELETE(
    req: NextRequest,
    ctx: { params: Promise<{ id: string; ruleId: string }> }
) {
    const { id: communityId, ruleId } = await ctx.params;
    if (!communityId || !ruleId) return NextResponse.json({ error: 'Parámetros inválidos' }, { status: 400 });

    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();
    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!isCommunityAdmin(staff)) {
        return NextResponse.json({ error: 'Solo el administrador puede eliminar reglas' }, { status: 403 });
    }

    const { error } = await db
        .from('community_rules')
        .delete()
        .eq('id', ruleId)
        .eq('community_id', communityId);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
}
