import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { ensureLiveProfileForStories } from '@/lib/profile/ensureUserProfiles';
import { emitNotification } from '@/lib/notifications/emit';
import { buildFollowEmail } from '@/lib/notifications/templates/base';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';

export const dynamic = 'force-dynamic';

/**
 * GET: estado de seguimiento + conteo (misma fuente que /perfil: social_follows).
 * POST: alternar seguir / dejar de seguir al host del live (following_id = host_id).
 */
export async function GET(req: NextRequest) {
    const sessionId = req.nextUrl.searchParams.get('session_id');
    if (!sessionId) return NextResponse.json({ ok: false });

    const authAdmin = supabaseAuthAdmin();
    const admin = supabaseLiveDataAdmin();

    const { data: session } = await admin
        .from('live_sessions')
        .select('host_id')
        .eq('id', sessionId)
        .single();

    if (!session?.host_id) return NextResponse.json({ ok: true, following: false, follower_count: 0 });

    const hostId = session.host_id;

    const { count } = await admin
        .from('social_follows')
        .select('follower_id', { count: 'exact', head: true })
        .eq('following_id', hostId);

    let following = false;
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (token) {
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (user) {
            const { data: existing } = await admin
                .from('social_follows')
                .select('follower_id')
                .eq('follower_id', user.id)
                .eq('following_id', hostId)
                .maybeSingle();
            following = !!existing;
        }
    }

    return NextResponse.json({ ok: true, following, follower_count: count || 0, host_id: hostId });
}

export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

        const ensured = await ensureLiveProfileForStories(user);
        if (!ensured.ok) {
            return NextResponse.json({ error: ensured.error }, { status: 503 });
        }

        const { session_id } = await req.json();
        if (!session_id) return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });

        const { data: session } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', session_id)
            .single();

        if (!session?.host_id) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });

        const hostId = session.host_id;

        if (user.id === hostId) {
            return NextResponse.json({ error: 'No puedes seguirte a ti mismo' }, { status: 400 });
        }

        const { data: existing } = await admin
            .from('social_follows')
            .select('follower_id')
            .eq('follower_id', user.id)
            .eq('following_id', hostId)
            .maybeSingle();

        let following: boolean;

        if (existing) {
            await admin.from('social_follows').delete().eq('follower_id', user.id).eq('following_id', hostId);
            following = false;
        } else {
            await admin.from('social_follows').insert({ follower_id: user.id, following_id: hostId });
            following = true;

            const { data: follower } = await admin
                .from('profiles')
                .select('nickname, full_name, avatar_url')
                .eq('id', user.id)
                .maybeSingle();
            const name = follower?.full_name || follower?.nickname || 'Alguien';
            await emitNotification({
                recipientId: hostId,
                kind: 'social_follow',
                title: `${name} comenzó a seguirte`,
                body: 'Toca para ver su perfil',
                linkTo: `/perfil/${user.id}`,
                data: {
                    follower_id: user.id,
                    actor_name: name,
                    actor_avatar: follower?.avatar_url ? notificationAvatarAbsoluteUrl(String(follower.avatar_url)) : undefined,
                },
                emailHtml: buildFollowEmail({
                    follower_name: name,
                    follower_avatar: follower?.avatar_url || undefined,
                    profile_url: `/perfil/${user.id}`,
                }),
            });
        }

        const { count } = await admin
            .from('social_follows')
            .select('follower_id', { count: 'exact', head: true })
            .eq('following_id', hostId);

        return NextResponse.json({ ok: true, following, follower_count: count || 0, host_id: hostId });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        console.error('[Follow] Error:', e);
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}

