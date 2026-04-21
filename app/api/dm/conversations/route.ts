import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { dmGetUser } from '../_auth';

export const dynamic = 'force-dynamic';

function orderedPeers(a: string, b: string): [string, string] {
    return a < b ? [a, b] : [b, a];
}

type ConvRow = {
    id: string;
    kind: string;
    inbox_kind?: string;
    business_profile_id?: string | null;
    channel_id?: string | null;
    last_message_at?: string | null;
    last_message_preview?: string | null;
    updated_at?: string | null;
};

function matchesInboxScope(
    uid: string,
    conv: ConvRow,
    scope: string,
    scopeBusinessId: string | null,
    scopeChannelId: string | null,
    ownedBiz: Set<string>,
    ownedCh: Set<string>,
): boolean {
    const ik = conv.inbox_kind || 'personal';
    if (scope === 'business' && scopeBusinessId) {
        return ik === 'business' && conv.business_profile_id === scopeBusinessId && ownedBiz.has(scopeBusinessId);
    }
    if (scope === 'channel' && scopeChannelId) {
        return ik === 'channel' && conv.channel_id === scopeChannelId && ownedCh.has(scopeChannelId);
    }
    // personal (default): hilo personal del usuario, o como cliente en hilos empresa/canal
    if (ik === 'personal') return true;
    if (ik === 'business' && conv.business_profile_id) {
        return !ownedBiz.has(conv.business_profile_id);
    }
    if (ik === 'channel' && conv.channel_id) {
        return !ownedCh.has(conv.channel_id);
    }
    return false;
}

/** GET — bandeja filtrada por ?scope=personal|business|channel&businessProfileId=&channelId= */
export async function GET(req: NextRequest) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const scope = (searchParams.get('scope') || 'personal').toLowerCase();
    const scopeBusinessId = (searchParams.get('businessProfileId') || '').trim() || null;
    const scopeChannelId = (searchParams.get('channelId') || '').trim() || null;

    if (scope === 'business' && !scopeBusinessId) {
        return NextResponse.json({ error: 'businessProfileId requerido' }, { status: 400 });
    }
    if (scope === 'channel' && !scopeChannelId) {
        return NextResponse.json({ error: 'channelId requerido' }, { status: 400 });
    }

    const db = supabaseAdminLive();

    const { data: ownedBizRows } = await db.from('business_profiles').select('id').eq('owner_id', user.id);
    const ownedBiz = new Set((ownedBizRows || []).map((r: { id: string }) => r.id));

    const { data: ownedChRows } = await db.from('creator_channels').select('id').eq('owner_id', user.id);
    const ownedCh = new Set((ownedChRows || []).map((r: { id: string }) => r.id));

    let selectDm =
        'conversation_id, last_read_at, dm_conversations ( id, kind, inbox_kind, business_profile_id, channel_id, last_message_at, last_message_preview, updated_at )';

    let rows: any[] | null;
    let error: any;
    ({ data: rows, error } = await db
        .from('dm_conversation_members')
        .select(selectDm)
        .eq('user_id', user.id));

    if (error && /inbox_kind|business_profile_id|channel_id|schema cache/i.test(error.message || '')) {
        selectDm =
            'conversation_id, last_read_at, dm_conversations ( id, kind, last_message_at, last_message_preview, updated_at )';
        ({ data: rows, error } = await db
            .from('dm_conversation_members')
            .select(selectDm)
            .eq('user_id', user.id));
    }

    if (error) {
        const m = (error.message || '').toLowerCase();
        if (m.includes('does not exist') || m.includes('relation')) {
            return NextResponse.json({ conversations: [] });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const convIds = [...new Set((rows || []).map((r: any) => r.conversation_id).filter(Boolean))];
    if (convIds.length === 0) return NextResponse.json({ conversations: [] });

    const { data: members } = await db
        .from('dm_conversation_members')
        .select('conversation_id, user_id')
        .in('conversation_id', convIds);

    const byConv = new Map<string, string[]>();
    for (const m of members || []) {
        const arr = byConv.get(m.conversation_id) || [];
        arr.push(m.user_id);
        byConv.set(m.conversation_id, arr);
    }

    const peerByConv = new Map<string, string>();
    for (const [cid, uids] of byConv) {
        const other = uids.find((id) => id !== user.id);
        if (other) peerByConv.set(cid, other);
    }

    const peerIds = [...new Set([...peerByConv.values()])];
    let profMap = new Map<string, any>();
    if (peerIds.length > 0) {
        const { data: profiles } = await db
            .from('profiles')
            .select('id, full_name, nickname, avatar_url')
            .in('id', peerIds);
        profMap = new Map((profiles || []).map((p: any) => [p.id, p]));
    }

    const bizIdsForLabels = new Set<string>();
    const chIdsForLabels = new Set<string>();
    for (const r of rows || []) {
        const c = r.dm_conversations;
        const conv = Array.isArray(c) ? c[0] : c;
        if (!conv?.id) continue;
        const row = conv as ConvRow;
        if (row.inbox_kind === 'business' && row.business_profile_id) bizIdsForLabels.add(row.business_profile_id);
        if (row.inbox_kind === 'channel' && row.channel_id) chIdsForLabels.add(row.channel_id);
    }

    const bizNameMap = new Map<string, { name: string; avatar_url: string | null }>();
    if (bizIdsForLabels.size > 0) {
        const { data: bzs } = await db
            .from('business_profiles')
            .select('id, name, avatar_url')
            .in('id', [...bizIdsForLabels]);
        for (const b of bzs || []) {
            bizNameMap.set((b as any).id, { name: (b as any).name, avatar_url: (b as any).avatar_url });
        }
    }
    const chNameMap = new Map<string, { display_name: string | null; avatar_url: string | null }>();
    if (chIdsForLabels.size > 0) {
        const { data: chs } = await db
            .from('creator_channels')
            .select('id, display_name, avatar_url')
            .in('id', [...chIdsForLabels]);
        for (const ch of chs || []) {
            chNameMap.set((ch as any).id, {
                display_name: (ch as any).display_name,
                avatar_url: (ch as any).avatar_url,
            });
        }
    }

    const unreadCounts: Record<string, number> = {};
    for (const cid of convIds) {
        const row = (rows || []).find((r: any) => r.conversation_id === cid);
        let q = db
            .from('dm_messages')
            .select('id', { count: 'exact', head: true })
            .eq('conversation_id', cid)
            .neq('sender_id', user.id);
        if (row?.last_read_at) {
            q = q.gt('created_at', row.last_read_at);
        }
        const { count, error: cErr } = await q;
        if (!cErr && typeof count === 'number') unreadCounts[cid] = count;
        else unreadCounts[cid] = 0;
    }

    const list = (rows || [])
        .map((r: any) => {
            const c = r.dm_conversations;
            const conv = Array.isArray(c) ? c[0] : c;
            if (!conv?.id) return null;
            const cr = conv as ConvRow;
            if (!matchesInboxScope(user.id, cr, scope, scopeBusinessId, scopeChannelId, ownedBiz, ownedCh)) {
                return null;
            }
            const peerId = peerByConv.get(conv.id);
            const peer = peerId ? profMap.get(peerId) : null;

            let listPeer = peer
                ? {
                      id: peer.id,
                      full_name: peer.full_name,
                      nickname: peer.nickname,
                      avatar_url: peer.avatar_url,
                  }
                : peerId
                  ? { id: peerId, full_name: null, nickname: null, avatar_url: null }
                  : null;

            let threadTitle: string | null = null;
            let threadAvatar: string | null = null;
            if (cr.inbox_kind === 'business' && cr.business_profile_id) {
                const bn = bizNameMap.get(cr.business_profile_id);
                if (bn) {
                    threadTitle = bn.name;
                    threadAvatar = bn.avatar_url;
                    const iAmOwner = ownedBiz.has(cr.business_profile_id);
                    if (!iAmOwner && listPeer) {
                        listPeer = {
                            ...listPeer,
                            full_name: bn.name,
                            nickname: null,
                            avatar_url: bn.avatar_url || listPeer.avatar_url,
                        };
                    }
                }
            } else if (cr.inbox_kind === 'channel' && cr.channel_id) {
                const cn = chNameMap.get(cr.channel_id);
                if (cn) {
                    threadTitle = cn.display_name?.trim() || 'Canal';
                    threadAvatar = cn.avatar_url;
                    const iAmOwner = ownedCh.has(cr.channel_id);
                    if (!iAmOwner && listPeer) {
                        listPeer = {
                            ...listPeer,
                            full_name: threadTitle,
                            nickname: null,
                            avatar_url: cn.avatar_url || listPeer.avatar_url,
                        };
                    }
                }
            }

            return {
                id: conv.id,
                kind: conv.kind,
                inbox_kind: cr.inbox_kind || 'personal',
                business_profile_id: cr.business_profile_id ?? null,
                channel_id: cr.channel_id ?? null,
                thread_title: threadTitle,
                thread_avatar_url: threadAvatar,
                last_message_at: conv.last_message_at,
                last_message_preview: conv.last_message_preview,
                updated_at: conv.updated_at,
                peer: listPeer,
                unread_count: unreadCounts[conv.id] ?? 0,
            };
        })
        .filter(Boolean)
        .sort((a: any, b: any) => {
            const ta = new Date(a.last_message_at || a.updated_at || 0).getTime();
            const tb = new Date(b.last_message_at || b.updated_at || 0).getTime();
            return tb - ta;
        });

    return NextResponse.json({ conversations: list });
}

/** POST — { peerId, businessProfileId?, channelId? } */
export async function POST(req: NextRequest) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let body: { peerId?: string; businessProfileId?: string; channelId?: string };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const peerId = (body.peerId || '').trim();
    const businessProfileId = (body.businessProfileId || '').trim() || null;
    const channelId = (body.channelId || '').trim() || null;

    if (!peerId || peerId === user.id) {
        return NextResponse.json({ error: 'peerId inválido' }, { status: 400 });
    }
    if (businessProfileId && channelId) {
        return NextResponse.json({ error: 'No combines businessProfileId y channelId' }, { status: 400 });
    }

    const db = supabaseAdminLive();

    const { data: peerProf, error: pErr } = await db.from('profiles').select('id').eq('id', peerId).maybeSingle();
    if (pErr || !peerProf) {
        return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
    }

    let inboxKind: 'personal' | 'business' | 'channel' = 'personal';
    let convBusinessId: string | null = null;
    let convChannelId: string | null = null;

    if (businessProfileId) {
        const { data: bp, error: bErr } = await db
            .from('business_profiles')
            .select('id, owner_id')
            .eq('id', businessProfileId)
            .maybeSingle();
        if (bErr || !bp || String((bp as any).owner_id).toLowerCase() !== peerId.toLowerCase()) {
            return NextResponse.json({ error: 'Negocio no válido para este usuario' }, { status: 400 });
        }
        inboxKind = 'business';
        convBusinessId = businessProfileId;
    } else if (channelId) {
        const { data: ch, error: chErr } = await db
            .from('creator_channels')
            .select('id, owner_id')
            .eq('id', channelId)
            .maybeSingle();
        if (chErr || !ch || String((ch as any).owner_id).toLowerCase() !== peerId.toLowerCase()) {
            return NextResponse.json({ error: 'Canal no válido para este usuario' }, { status: 400 });
        }
        inboxKind = 'channel';
        convChannelId = channelId;
    }

    const [userA, userB] = orderedPeers(user.id, peerId);

    let peerQuery = db
        .from('dm_direct_peers')
        .select('conversation_id')
        .eq('user_a', userA)
        .eq('user_b', userB);

    if (inboxKind === 'business' && convBusinessId) {
        peerQuery = peerQuery.eq('context_kind', 'business').eq('business_profile_id', convBusinessId);
    } else if (inboxKind === 'channel' && convChannelId) {
        peerQuery = peerQuery.eq('context_kind', 'channel').eq('channel_id', convChannelId);
    } else {
        peerQuery = peerQuery.eq('context_kind', 'personal');
    }

    const { data: existing, error: exErr } = await peerQuery.maybeSingle();

    if (exErr && !/does not exist|column|schema cache/i.test(exErr.message || '')) {
        return NextResponse.json({ error: exErr.message }, { status: 500 });
    }

    if (existing?.conversation_id) {
        return NextResponse.json({ conversationId: existing.conversation_id, created: false });
    }

    const insertConv: Record<string, unknown> = {
        kind: 'direct',
        created_by: user.id,
        inbox_kind: inboxKind,
        business_profile_id: convBusinessId,
        channel_id: convChannelId,
    };

    let conv: { id: string } | null = null;
    let cErr: any = null;
    let useLegacyConv = false;
    ({ data: conv, error: cErr } = await db.from('dm_conversations').insert(insertConv as any).select('id').single());

    if (cErr && /inbox_kind|business_profile_id|channel_id|column|schema cache/i.test(cErr.message || '')) {
        useLegacyConv = true;
        ({ data: conv, error: cErr } = await db
            .from('dm_conversations')
            .insert({
                kind: 'direct',
                created_by: user.id,
            })
            .select('id')
            .single());
    }

    if (cErr || !conv) {
        return NextResponse.json({ error: cErr?.message || 'No se pudo crear conversación' }, { status: 500 });
    }

    if (useLegacyConv && inboxKind !== 'personal') {
        await db.from('dm_conversations').delete().eq('id', conv.id);
        return NextResponse.json(
            {
                error:
                    'La base de datos aún no tiene bandejas por empresa/canal. Aplica la migración dm_inbox_business_channel en Supabase.',
            },
            { status: 503 },
        );
    }

    const convId = conv.id;

    const peerInsert: Record<string, unknown> = {
        user_a: userA,
        user_b: userB,
        conversation_id: convId,
        context_kind: inboxKind,
        business_profile_id: convBusinessId,
        channel_id: convChannelId,
    };

    let dpErr: any = null;
    if (useLegacyConv) {
        ({ error: dpErr } = await db.from('dm_direct_peers').insert({
            user_a: userA,
            user_b: userB,
            conversation_id: convId,
        }));
    } else {
        ({ error: dpErr } = await db.from('dm_direct_peers').insert(peerInsert as any));
    }

    if (dpErr && !useLegacyConv && /context_kind|peer_row_id|column|schema cache/i.test(dpErr.message || '')) {
        ({ error: dpErr } = await db.from('dm_direct_peers').insert({
            user_a: userA,
            user_b: userB,
            conversation_id: convId,
        }));
        if (!dpErr) {
            await db.from('dm_conversations').delete().eq('id', convId);
            return NextResponse.json(
                {
                    error:
                        'Migración de DM incompleta (dm_direct_peers). Aplica supabase/migrations/20260522120000_dm_inbox_business_channel.sql',
                },
                { status: 503 },
            );
        }
    }

    if (dpErr) {
        await db.from('dm_conversations').delete().eq('id', convId);
        return NextResponse.json({ error: dpErr.message }, { status: 500 });
    }

    const { error: mErr } = await db.from('dm_conversation_members').insert([
        { conversation_id: convId, user_id: user.id },
        { conversation_id: convId, user_id: peerId },
    ]);
    if (mErr) {
        await db.from('dm_conversations').delete().eq('id', convId);
        return NextResponse.json({ error: mErr.message }, { status: 500 });
    }

    return NextResponse.json({ conversationId: convId, created: true });
}
