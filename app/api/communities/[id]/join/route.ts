import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { emitNotification } from '@/lib/notifications/emit';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const { id: communityId } = await ctx.params;
    if (!communityId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authErr,
    } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();
    const { data: comm, error: cErr } = await db
        .from('communities')
        .select('id, privacy, name, creator_id')
        .eq('id', communityId)
        .maybeSingle();
    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });
    if (!comm) return NextResponse.json({ error: 'Comunidad no encontrada' }, { status: 404 });

    const { data: existing } = await db
        .from('community_members')
        .select('status')
        .eq('community_id', communityId)
        .eq('user_id', user.id)
        .maybeSingle();

    if (existing) {
        if ((existing as { status: string }).status === 'banned') {
            return NextResponse.json({ error: 'No puedes unirte a esta comunidad.' }, { status: 403 });
        }
        return NextResponse.json({ ok: true, status: (existing as { status: string }).status, already: true });
    }

    const status = comm.privacy === 'public' ? 'approved' : 'pending';
    const { error: insErr } = await db.from('community_members').insert({
        community_id: communityId,
        user_id: user.id,
        role: 'member',
        status,
    });

    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });

    if (status === 'pending') {
        const communityName = String((comm as { name?: string | null }).name || 'Comunidad').trim() || 'Comunidad';
        const creatorId = (comm as { creator_id?: string | null }).creator_id;
        const { data: mods } = await db
            .from('community_members')
            .select('user_id')
            .eq('community_id', communityId)
            .eq('status', 'approved')
            .in('role', ['admin', 'moderator']);

        const { data: reqProf } = await db
            .from('profiles')
            .select('full_name, nickname')
            .eq('id', user.id)
            .maybeSingle();
        const requesterName =
            String(reqProf?.full_name || reqProf?.nickname || '')
                .trim()
                .replace(/^@+/, '') || 'Alguien';

        const recipients = new Set<string>();
        if (creatorId && String(creatorId) !== String(user.id)) recipients.add(String(creatorId));
        for (const row of mods || []) {
            const uid = (row as { user_id: string }).user_id;
            if (uid && String(uid) !== String(user.id)) recipients.add(String(uid));
        }

        const linkTo = `/comunidad/${encodeURIComponent(communityId)}/admin`;
        for (const rid of recipients) {
            await emitNotification({
                recipientId: rid,
                kind: 'community_join_request',
                title: 'Nueva solicitud de ingreso',
                body: `${requesterName} quiere unirse a «${communityName}»`,
                linkTo,
                data: {
                    community_id: communityId,
                    community_name: communityName,
                    requester_id: user.id,
                    requester_name: requesterName,
                },
            });
        }
    }

    return NextResponse.json({ ok: true, status });
}
