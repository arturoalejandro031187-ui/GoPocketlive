import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getCommunityMembership, canViewCommunityWall } from '@/lib/communities/membership';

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

/** Obtener historial de chat de la comunidad */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    if (!communityId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const user = await getUser(req);
    const db = supabaseAdminLive();

    const { data: comm } = await db.from('communities').select('id, privacy, group_chat_enabled').eq('id', communityId).maybeSingle();
    if (!comm) return NextResponse.json({ error: 'Comunidad no encontrada' }, { status: 404 });
    if (!comm.group_chat_enabled) return NextResponse.json({ error: 'El chat está desactivado' }, { status: 403 });

    const m = user ? await getCommunityMembership(db as any, communityId, user.id) : null;
    if (!canViewCommunityWall(m, comm.privacy as any)) {
        return NextResponse.json({ error: 'No tienes acceso a este chat' }, { status: 403 });
    }

    const { data: messages, error } = await db
        .from('community_chat_messages')
        .select(`
            id, body, images, created_at, user_id,
            profiles:user_id ( nickname, full_name, avatar_url )
        `)
        .eq('community_id', communityId)
        .order('created_at', { ascending: false })
        .limit(50);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ messages: (messages || []).reverse() });
}

/** Enviar mensaje al chat */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    if (!communityId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const text = (body.body || '').trim();
    const images = Array.isArray(body.images) ? body.images : [];

    if (!text && images.length === 0) {
        return NextResponse.json({ error: 'El mensaje no puede estar vacío' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const { data: comm } = await db.from('communities').select('id, group_chat_enabled').eq('id', communityId).maybeSingle();
    if (!comm || !comm.group_chat_enabled) {
        return NextResponse.json({ error: 'El chat no está disponible' }, { status: 403 });
    }

    const m = await getCommunityMembership(db as any, communityId, user.id);
    if (!m || m.status !== 'approved') {
        return NextResponse.json({ error: 'Solo los miembros aprobados pueden chatear' }, { status: 403 });
    }

    const { data, error } = await db
        .from('community_chat_messages')
        .insert({
            community_id: communityId,
            user_id: user.id,
            body: text || null,
            images,
        })
        .select(`
            id, body, images, created_at, user_id,
            profiles:user_id ( nickname, full_name, avatar_url )
        `)
        .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ message: data }, { status: 201 });
}
