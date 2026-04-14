import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { dmGetUser } from '../_auth';

export const dynamic = 'force-dynamic';

function orderedPeers(a: string, b: string): [string, string] {
    return a < b ? [a, b] : [b, a];
}

/** GET — bandeja. POST — abrir o crear DM con { peerId }. */
export async function GET(req: NextRequest) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();

    const { data: rows, error } = await db
        .from('dm_conversation_members')
        .select('conversation_id, last_read_at, dm_conversations ( id, kind, last_message_at, last_message_preview, updated_at )')
        .eq('user_id', user.id);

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
            const peerId = peerByConv.get(conv.id);
            const peer = peerId ? profMap.get(peerId) : null;
            return {
                id: conv.id,
                kind: conv.kind,
                last_message_at: conv.last_message_at,
                last_message_preview: conv.last_message_preview,
                updated_at: conv.updated_at,
                peer: peer
                    ? {
                          id: peer.id,
                          full_name: peer.full_name,
                          nickname: peer.nickname,
                          avatar_url: peer.avatar_url,
                      }
                    : peerId
                      ? { id: peerId, full_name: null, nickname: null, avatar_url: null }
                      : null,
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

export async function POST(req: NextRequest) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let body: { peerId?: string };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const peerId = (body.peerId || '').trim();
    if (!peerId || peerId === user.id) {
        return NextResponse.json({ error: 'peerId inválido' }, { status: 400 });
    }

    const db = supabaseAdminLive();

    const { data: peerProf, error: pErr } = await db.from('profiles').select('id').eq('id', peerId).maybeSingle();
    if (pErr || !peerProf) {
        return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
    }

    const [userA, userB] = orderedPeers(user.id, peerId);

    const { data: existing } = await db
        .from('dm_direct_peers')
        .select('conversation_id')
        .eq('user_a', userA)
        .eq('user_b', userB)
        .maybeSingle();

    if (existing?.conversation_id) {
        return NextResponse.json({ conversationId: existing.conversation_id, created: false });
    }

    const { data: conv, error: cErr } = await db
        .from('dm_conversations')
        .insert({
            kind: 'direct',
            created_by: user.id,
        })
        .select('id')
        .single();

    if (cErr || !conv) {
        return NextResponse.json({ error: cErr?.message || 'No se pudo crear conversación' }, { status: 500 });
    }

    const convId = conv.id;

    const { error: dpErr } = await db.from('dm_direct_peers').insert({
        user_a: userA,
        user_b: userB,
        conversation_id: convId,
    });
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
