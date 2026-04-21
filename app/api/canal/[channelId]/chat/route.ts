import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, tryRequireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { mergeLiveAuthProfilesPreferNewest } from '@/lib/creator/mergeProfileRows';
import { resolvePublicChannel } from '@/lib/creatorChannels/resolvePublicChannel';

export const dynamic = 'force-dynamic';

const PROFILE_FIELDS = 'id, full_name, nickname, avatar_url, canal_name, canal_avatar_url' as const;

/**
 * GET — Obtener mensajes del chat del canal (últimos 100)
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ channelId: string }> }) {
    try {
        const { channelId } = await ctx.params;
        const id = String(channelId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta channelId' }, { status: 400 });

        const authOpt = await tryRequireAuth(req);
        const viewerId = authOpt?.effectiveUserId ?? null;

        const admin = supabaseAdminLive();
        const resolved = await resolvePublicChannel(admin, id, { viewerUserId: viewerId });
        if ('error' in resolved) {
            return NextResponse.json({ error: resolved.error }, { status: resolved.status });
        }
        const { channel } = resolved;
        const isLegacy = channel.id === channel.owner_id;

        let messages: unknown[] | null = null;
        let error: { message?: string; code?: string } | null = null;

        if (!isLegacy) {
            const r = await admin
                .from('canal_chat_messages')
                .select('*')
                .eq('channel_id', channel.id)
                .order('created_at', { ascending: true })
                .limit(100);
            messages = r.data;
            error = r.error;
        }
        if (error?.message?.includes('column') || error?.message?.includes('channel_id') || !messages) {
            const r2 = await admin
                .from('canal_chat_messages')
                .select('*')
                .eq('channel_owner_id', channel.owner_id)
                .order('created_at', { ascending: true })
                .limit(100);
            messages = r2.data;
            error = r2.error;
        }

        if (error) {
            if (error.code === '42P01') return NextResponse.json({ messages: [] });
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        if (!messages || messages.length === 0) {
            return NextResponse.json({ messages: [] });
        }

        const userIds = [...new Set(messages.map((m: any) => m.user_id))];
        const authAdmin = supabaseAdminAuth();

        const [{ data: authRows }, { data: liveRows }] = await Promise.all([
            authAdmin.from('profiles').select(PROFILE_FIELDS).in('id', userIds),
            admin.from('profiles').select(PROFILE_FIELDS).in('id', userIds),
        ]);

        const authBy = Object.fromEntries((authRows || []).map((p: any) => [p.id, p]));
        const liveBy = Object.fromEntries((liveRows || []).map((p: any) => [p.id, p]));

        const enriched = messages.map((m: any) => {
            const profile = mergeLiveAuthProfilesPreferNewest(liveBy[m.user_id], authBy[m.user_id]);
            return { ...m, profiles: profile };
        });

        return NextResponse.json({ messages: enriched });
    } catch (e) {
        console.error('[canal/chat GET]', e);
        return NextResponse.json({ error: 'Internal Error' }, { status: 500 });
    }
}

/**
 * POST — Enviar un mensaje al chat del canal
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ channelId: string }> }) {
    try {
        const { channelId } = await ctx.params;
        const id = String(channelId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta channelId' }, { status: 400 });

        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;

        const body = await req.json();
        const text = String(body?.text || '').trim();
        if (!text) return NextResponse.json({ error: 'Texto requerido' }, { status: 400 });
        if (text.length > 500) return NextResponse.json({ error: 'Mensaje muy largo' }, { status: 400 });

        const admin = supabaseAdminLive();
        const resolved = await resolvePublicChannel(admin, id, { viewerUserId: userId });
        if ('error' in resolved) {
            return NextResponse.json({ error: resolved.error }, { status: resolved.status });
        }
        const { channel } = resolved;

        const insertPayload: Record<string, unknown> = {
            channel_owner_id: channel.owner_id,
            user_id: userId,
            body: text,
        };
        if (channel.id !== channel.owner_id) {
            insertPayload.channel_id = channel.id;
        }

        const { data: newMessage, error: insErr } = await admin
            .from('canal_chat_messages')
            .insert(insertPayload as any)
            .select('*')
            .single();

        if (insErr) {
            if (insErr.message?.includes('channel_id')) {
                const { data: retry, error: e2 } = await admin
                    .from('canal_chat_messages')
                    .insert({
                        channel_owner_id: channel.owner_id,
                        user_id: userId,
                        body: text,
                    } as any)
                    .select('*')
                    .single();
                if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });
                const authAdmin = supabaseAdminAuth();
                const [{ data: authP }, { data: liveP }] = await Promise.all([
                    authAdmin.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle(),
                    admin.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle(),
                ]);
                const profile = mergeLiveAuthProfilesPreferNewest(liveP, authP);
                return NextResponse.json({ message: { ...retry, profiles: profile } });
            }
            return NextResponse.json({ error: insErr.message }, { status: 500 });
        }

        const authAdmin = supabaseAdminAuth();
        const [{ data: authP }, { data: liveP }] = await Promise.all([
            authAdmin.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle(),
            admin.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle(),
        ]);
        const profile = mergeLiveAuthProfilesPreferNewest(liveP, authP);

        return NextResponse.json({ message: { ...newMessage, profiles: profile } });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
        }
        console.error('[canal/chat POST]', e);
        return NextResponse.json({ error: 'Internal Error' }, { status: 500 });
    }
}
