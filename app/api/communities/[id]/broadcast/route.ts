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

/** Enviar un mensaje de difusión (notificación) a todos los miembros de la comunidad */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    if (!communityId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const user = await getUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { title, message } = body;
    if (!title || !message) {
        return NextResponse.json({ error: 'Título y mensaje requeridos' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const staff = await getCommunityStaff(db as any, communityId, user.id);
    // Solo el administrador principal o co-admins pueden hacer broadcast
    if (!staff) {
        return NextResponse.json({ error: 'No tienes permisos para realizar difusiones' }, { status: 403 });
    }

    const { data: community } = await db.from('communities').select('name').eq('id', communityId).single();
    const commName = community?.name || 'Comunidad';

    // Obtener todos los miembros aprobados
    const { data: members, error: mErr } = await db
        .from('community_members')
        .select('user_id')
        .eq('community_id', communityId)
        .eq('status', 'approved');

    if (mErr) return NextResponse.json({ error: mErr.message }, { status: 500 });
    if (!members || members.length === 0) {
        return NextResponse.json({ ok: true, notified: 0 });
    }

    const notifications = members.map((m) => ({
        user_id: m.user_id,
        type: 'community_broadcast',
        title: `📢 ${commName}: ${title}`,
        message: message,
        link: `/comunidad/${communityId}`,
        is_read: false,
        created_at: new Date().toISOString(),
    }));

    // Insertar en lotes de 100 para evitar límites de Supabase
    const batchSize = 100;
    let notifiedCount = 0;
    for (let i = 0; i < notifications.length; i += batchSize) {
        const batch = notifications.slice(i, i + batchSize);
        const { error: insErr } = await db.from('notifications').insert(batch);
        if (!insErr) notifiedCount += batch.length;
    }

    return NextResponse.json({ ok: true, notified: notifiedCount, total_members: members.length });
}
