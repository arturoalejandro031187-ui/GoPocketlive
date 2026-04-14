import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { dmGetUser } from '../../../_auth';
import { emitNotification } from '@/lib/notifications/emit';
import { buildDMEmail } from '@/lib/notifications/templates/base';
import { extractFirstUnfurlUrl } from '@/lib/link-preview/extractFirstUnfurlUrl';
import { fetchLinkPreviewForUrl } from '@/lib/link-preview/fetchLinkPreview';

export const dynamic = 'force-dynamic';

type Att = {
    kind: 'image' | 'video' | 'file' | 'link';
    url: string;
    mime?: string | null;
    file_name?: string | null;
    size_bytes?: number | null;
    meta?: Record<string, unknown>;
};

type SenderPublic = {
    id: string;
    full_name: string | null;
    nickname: string | null;
    avatar_url: string | null;
};

async function senderProfileMap(
    db: ReturnType<typeof supabaseAdminLive>,
    senderIds: string[]
): Promise<Map<string, SenderPublic>> {
    const ids = [...new Set(senderIds.filter(Boolean))];
    if (ids.length === 0) return new Map();
    const { data } = await db.from('profiles').select('id, full_name, nickname, avatar_url').in('id', ids);
    return new Map((data || []).map((p: SenderPublic) => [p.id, p]));
}

function attachSenders<T extends { sender_id: string }>(list: T[], map: Map<string, SenderPublic>) {
    return list.map((row) => {
        const s = map.get(row.sender_id);
        return {
            ...row,
            sender: s
                ? { id: s.id, full_name: s.full_name, nickname: s.nickname, avatar_url: s.avatar_url }
                : {
                      id: row.sender_id,
                      full_name: null,
                      nickname: null,
                      avatar_url: null,
                  },
        };
    });
}

async function assertMember(db: ReturnType<typeof supabaseAdminLive>, conversationId: string, userId: string) {
    const { data, error } = await db
        .from('dm_conversation_members')
        .select('user_id')
        .eq('conversation_id', conversationId)
        .eq('user_id', userId)
        .maybeSingle();
    return !error && !!data;
}

/** GET ?cursor= ISO date — mensajes más recientes primero (paginación hacia atrás). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: conversationId } = await ctx.params;
    if (!conversationId) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

    const db = supabaseAdminLive();
    const ok = await assertMember(db, conversationId, user.id);
    if (!ok) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });

    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get('cursor');
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '40', 10) || 40));

    let q = db
        .from('dm_messages')
        .select(
            'id, conversation_id, sender_id, body, created_at, link_preview, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )'
        )
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(limit);

    if (cursor) {
        q = q.lt('created_at', cursor);
    }

    let { data: messages, error } = await q;
    if (error) {
        const m = (error.message || '').toLowerCase();
        if (m.includes('link_preview')) {
            q = db
                .from('dm_messages')
                .select(
                    'id, conversation_id, sender_id, body, created_at, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )'
                )
                .eq('conversation_id', conversationId)
                .order('created_at', { ascending: false })
                .limit(limit);
            if (cursor) {
                q = q.lt('created_at', cursor);
            }
            ({ data: messages, error } = await q);
        }
    }
    if (error) {
        const m = (error.message || '').toLowerCase();
        if (m.includes('does not exist') || m.includes('relation')) {
            return NextResponse.json({ messages: [], nextCursor: null });
        }
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rawList = (messages || []).map((row: any) => {
        const atts = row.dm_message_attachments;
        const attachments = Array.isArray(atts) ? atts : atts ? [atts] : [];
        return {
            id: row.id,
            conversation_id: row.conversation_id,
            sender_id: row.sender_id,
            body: row.body,
            created_at: row.created_at,
            link_preview: row.link_preview ?? null,
            attachments,
        };
    });

    const profMap = await senderProfileMap(
        db,
        rawList.map((r) => r.sender_id)
    );
    const list = attachSenders(rawList, profMap);

    const oldest = list[list.length - 1];
    const nextCursor = list.length === limit && oldest ? oldest.created_at : null;

    return NextResponse.json({ messages: list.reverse(), nextCursor });
}

/** POST { body?: string, attachments?: Att[] } */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: conversationId } = await ctx.params;
    if (!conversationId) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

    let body: { body?: string; attachments?: Att[] };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const text = typeof body.body === 'string' ? body.body.trim() : '';
    const attachments = Array.isArray(body.attachments) ? body.attachments : [];

    if (!text && attachments.length === 0) {
        return NextResponse.json({ error: 'Mensaje vacío' }, { status: 400 });
    }

    for (const a of attachments) {
        if (!a?.kind || !a?.url) {
            return NextResponse.json({ error: 'Adjunto inválido' }, { status: 400 });
        }
        if (!['image', 'video', 'file', 'link'].includes(a.kind)) {
            return NextResponse.json({ error: 'Tipo de adjunto inválido' }, { status: 400 });
        }
    }

    const db = supabaseAdminLive();
    const ok = await assertMember(db, conversationId, user.id);
    if (!ok) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });

    const unfurl = extractFirstUnfurlUrl(text);
    const linkPreview = unfurl ? await fetchLinkPreviewForUrl(unfurl).catch(() => null) : null;

    let { data: msg, error: mErr } = await db
        .from('dm_messages')
        .insert({
            conversation_id: conversationId,
            sender_id: user.id,
            body: text,
            link_preview: linkPreview,
        })
        .select('id, conversation_id, sender_id, body, created_at, link_preview')
        .single();

    if (mErr && (mErr.message || '').toLowerCase().includes('link_preview')) {
        ({ data: msg, error: mErr } = await db
            .from('dm_messages')
            .insert({
                conversation_id: conversationId,
                sender_id: user.id,
                body: text,
            })
            .select('id, conversation_id, sender_id, body, created_at')
            .single());
    }

    if (mErr || !msg) {
        return NextResponse.json({ error: mErr?.message || 'No se pudo enviar' }, { status: 500 });
    }

    if (attachments.length > 0) {
        const rows = attachments.map((a) => ({
            message_id: msg.id,
            kind: a.kind,
            url: a.url,
            mime: a.mime ?? null,
            file_name: a.file_name ?? null,
            size_bytes: a.size_bytes ?? null,
            meta: a.meta ?? {},
        }));
        const { error: aErr } = await db.from('dm_message_attachments').insert(rows);
        if (aErr) {
            await db.from('dm_messages').delete().eq('id', msg.id);
            return NextResponse.json({ error: aErr.message }, { status: 500 });
        }
    }

    let { data: full, error: fullErr } = await db
        .from('dm_messages')
        .select(
            'id, conversation_id, sender_id, body, created_at, link_preview, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )'
        )
        .eq('id', msg.id)
        .single();
    if (fullErr && (fullErr.message || '').toLowerCase().includes('link_preview')) {
        ({ data: full, error: fullErr } = await db
            .from('dm_messages')
            .select(
                'id, conversation_id, sender_id, body, created_at, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )'
            )
            .eq('id', msg.id)
            .single());
    }

    const row: any = full || msg;
    const atts = row.dm_message_attachments;
    const attList = Array.isArray(atts) ? atts : atts ? [atts] : [];

    const profMap = await senderProfileMap(db, [row.sender_id]);
    const [withSender] = attachSenders(
        [
            {
                id: row.id,
                conversation_id: row.conversation_id,
                sender_id: row.sender_id,
                body: row.body,
                created_at: row.created_at,
                link_preview: row.link_preview ?? (msg as { link_preview?: unknown }).link_preview ?? null,
                attachments: attList,
            },
        ],
        profMap
    );

    const { data: members } = await db
        .from('dm_conversation_members')
        .select('user_id')
        .eq('conversation_id', conversationId);
    const preview =
        text.slice(0, 100) || (attachments.length > 0 ? 'Archivo adjunto' : 'Mensaje');
    const senderName =
        (profMap.get(user.id)?.full_name || profMap.get(user.id)?.nickname || 'Alguien') as string;
    for (const m of members || []) {
        const uid = (m as { user_id: string }).user_id;
        if (!uid || uid === user.id) continue;
        const senderProf = profMap.get(user.id);
        const emailHtml = buildDMEmail({
            sender_name: senderName,
            sender_avatar: senderProf?.avatar_url || undefined,
            message_preview: preview,
            conversation_url: `/mensajes/${conversationId}`,
        });
        await emitNotification({
            recipientId: uid,
            kind: 'dm_new_message',
            title: `${senderName} te envió un mensaje`,
            body: preview,
            linkTo: `/mensajes/${conversationId}`,
            data: {
                conversation_id: conversationId,
                message_id: row.id,
                sender_name: senderName,
                actor_name: senderName,
                actor_avatar: senderProf?.avatar_url || '',
            },
            emailHtml,
            emailSubject: `${senderName} te envió un mensaje`,
        });
    }

    return NextResponse.json({ message: withSender });
}
