import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getCommunityMembership, canViewCommunityWall } from '@/lib/communities/membership';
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

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    if (!communityId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const db = supabaseAdminLive();
    const { data: c, error: cErr } = await db
        .from('communities')
        .select('id, privacy')
        .eq('id', communityId)
        .maybeSingle();
    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });
    if (!c) return NextResponse.json({ error: 'Comunidad no encontrada' }, { status: 404 });

    const privacy = c.privacy === 'private' ? 'private' : 'public';
    const user = await getUser(req);
    const m = user ? await getCommunityMembership(db as any, communityId, user.id) : null;
    if (!canViewCommunityWall(m, privacy)) {
        return NextResponse.json({ error: 'Sin acceso' }, { status: 403 });
    }

    const { data: rules, error } = await db
        .from('community_rules')
        .select('id, title, description, sort_order, created_at')
        .eq('community_id', communityId)
        .order('sort_order', { ascending: true });

    if (error) {
        const msg = (error.message || '').toLowerCase();
        if (msg.includes('does not exist') || msg.includes('relation')) {
            return NextResponse.json({ rules: [] });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ rules: rules || [] });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    if (!communityId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();
    const staff = await getCommunityStaff(db as any, communityId, user.id);
    if (!isCommunityAdmin(staff)) {
        return NextResponse.json({ error: 'Solo el administrador puede crear reglas' }, { status: 403 });
    }

    let body: Record<string, unknown>;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const title = String(body.title || '').trim();
    if (title.length < 1) return NextResponse.json({ error: 'Título requerido' }, { status: 400 });
    const description = body.description != null ? String(body.description).trim() || null : null;
    const sort_order = Number(body.sort_order);
    const ord = Number.isFinite(sort_order) ? sort_order : 0;

    const { data, error } = await db
        .from('community_rules')
        .insert({
            community_id: communityId,
            title,
            description,
            sort_order: ord,
        })
        .select('id, title, description, sort_order, created_at')
        .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ rule: data }, { status: 201 });
}
