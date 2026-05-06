import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, tryRequireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { resolvePublicChannel } from '@/lib/creatorChannels/resolvePublicChannel';
import { emitNotification } from '@/lib/notifications/emit';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';

export const dynamic = 'force-dynamic';

/**
 * GET — ¿Sigue el viewer este canal? + recuento de seguidores.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ channelId: string }> }) {
    try {
        const { channelId } = await ctx.params;
        const id = String(channelId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta channelId' }, { status: 400 });

        const auth = await tryRequireAuth(req);
        const viewerId = auth?.effectiveUserId ?? null;

        const admin = supabaseAdminLive();
        const resolved = await resolvePublicChannel(admin, id, { viewerUserId: viewerId });
        if ('error' in resolved) {
            return NextResponse.json({ error: resolved.error }, { status: resolved.status });
        }
        const { channel } = resolved;
        if (channel.id === channel.owner_id) {
            return NextResponse.json({ following: false, follower_count: 0 });
        }

        let following = false;
        if (viewerId) {
            const { data: f } = await admin
                .from('channel_follows')
                .select('channel_id')
                .eq('channel_id', channel.id)
                .eq('follower_id', viewerId)
                .maybeSingle();
            following = Boolean(f);
        }

        const { count } = await admin
            .from('channel_follows')
            .select('channel_id', { count: 'exact', head: true })
            .eq('channel_id', channel.id);

        return NextResponse.json({
            following,
            follower_count: typeof count === 'number' ? count : 0,
        });
    } catch (e) {
        console.error('[canal/follow GET]', e);
        return NextResponse.json({ following: false, follower_count: 0 });
    }
}

/**
 * POST — Seguir canal.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ channelId: string }> }) {
    try {
        const auth = await requireAuth(req);
        const viewerId = auth.effectiveUserId;
        const { channelId } = await ctx.params;
        const id = String(channelId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta channelId' }, { status: 400 });

        const admin = supabaseAdminLive();
        const resolved = await resolvePublicChannel(admin, id, { viewerUserId: viewerId });
        if ('error' in resolved) {
            return NextResponse.json({ error: resolved.error }, { status: resolved.status });
        }
        const { channel } = resolved;
        if (channel.id === channel.owner_id) {
            return NextResponse.json({ error: 'Migración pendiente' }, { status: 503 });
        }
        if (viewerId === channel.owner_id) {
            return NextResponse.json({ error: 'No puedes seguirte a ti mismo' }, { status: 400 });
        }

        const { error } = await admin.from('channel_follows').insert({
            follower_id: viewerId,
            channel_id: channel.id,
        });

        if (error) {
            if (error.code === '23505') {
                return NextResponse.json({ ok: true, already: true });
            }
            if (/relation|does not exist/i.test(error.message)) {
                return NextResponse.json({ error: 'Seguidores por canal no disponible aún' }, { status: 503 });
            }
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        if (viewerId !== channel.owner_id) {
            const { data: follower } = await admin
                .from('profiles')
                .select('nickname, full_name, avatar_url')
                .eq('id', viewerId)
                .maybeSingle();
            const actorName = String(follower?.full_name || follower?.nickname || '').trim() || 'Alguien';
            await emitNotification({
                recipientId: channel.owner_id,
                kind: 'social_follow',
                title: `${actorName} siguió tu canal`,
                body: 'Toca para ver tu canal',
                linkTo: `/canal/${encodeURIComponent(channel.id)}`,
                data: {
                    follower_id: viewerId,
                    channel_id: channel.id,
                    actor_name: actorName,
                    actor_avatar: follower?.avatar_url
                        ? notificationAvatarAbsoluteUrl(String(follower.avatar_url))
                        : undefined,
                },
            });
        }

        return NextResponse.json({ ok: true });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }
        console.error('[canal/follow POST]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}

/**
 * DELETE — Dejar de seguir.
 */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ channelId: string }> }) {
    try {
        const auth = await requireAuth(req);
        const viewerId = auth.effectiveUserId;
        const { channelId } = await ctx.params;
        const id = String(channelId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta channelId' }, { status: 400 });

        const admin = supabaseAdminLive();
        const resolved = await resolvePublicChannel(admin, id, { viewerUserId: viewerId });
        if ('error' in resolved) {
            return NextResponse.json({ error: resolved.error }, { status: resolved.status });
        }
        const { channel } = resolved;
        if (channel.id === channel.owner_id) {
            return NextResponse.json({ ok: true });
        }

        await admin.from('channel_follows').delete().eq('follower_id', viewerId).eq('channel_id', channel.id);

        return NextResponse.json({ ok: true });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }
        console.error('[canal/follow DELETE]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
