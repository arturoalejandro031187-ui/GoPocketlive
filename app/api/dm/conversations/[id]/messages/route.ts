import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { sendNotificationEmail } from '@/lib/notifications/channels/email';
import { dmGetUser } from '../../../_auth';
import { emitNotification } from '@/lib/notifications/emit';
import { buildDMEmail } from '@/lib/notifications/templates/base';
import { extractFirstUnfurlUrl } from '@/lib/link-preview/extractFirstUnfurlUrl';
import { fetchLinkPreviewForUrl } from '@/lib/link-preview/fetchLinkPreview';

export const dynamic = 'force-dynamic';

// ─── Expo Push Notifications ─────────────────────────────────────────────────
async function sendExpoPush({
    recipientId,
    title,
    body,
    conversationId,
}: {
    recipientId: string;
    title: string;
    body: string;
    conversationId: string;
}) {
    try {
        // ── Search tokens in BOTH databases (Live AND Main) ───────────────────
        // The token could be in either DB depending on which version the user installed.
        const liveDb = supabaseAdminLive();
        const mainDb = supabaseAdminAuth();

        const [liveResult, mainResult] = await Promise.all([
            liveDb.from('push_tokens').select('token').eq('user_id', recipientId),
            (async () => {
                try {
                    return await mainDb.from('push_tokens').select('token').eq('user_id', recipientId);
                } catch {
                    return { data: [] as { token: string }[] };
                }
            })(),
        ]);

        const allTokens = [
            ...(liveResult.data || []),
            ...(mainResult.data || []),
        ];

        // Deduplicate tokens
        const seen = new Set<string>();
        const uniqueTokens = allTokens.filter((t: { token: string }) => {
            if (!t.token || seen.has(t.token)) return false;
            seen.add(t.token);
            return true;
        });

        if (uniqueTokens.length === 0) {
            console.warn(`[push] No tokens found for user ${recipientId}`);
            return;
        }

        const messages = uniqueTokens
            .filter((t: { token: string }) => t.token?.startsWith('ExponentPushToken'))
            .map((t: { token: string }) => ({
                to: t.token,
                title,
                body: body.slice(0, 150),
                data: { conversationId },
                sound: 'default',
                badge: 1,
                priority: 'high',
                channelId: 'messages',
            }));

        if (messages.length === 0) {
            console.warn(`[push] Tokens found but none are valid ExponentPushTokens for ${recipientId}`);
            return;
        }

        const response = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
                'Accept': 'application/json',
                'Accept-Encoding': 'gzip, deflate',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(messages),
        });

        const result = await response.json().catch(() => ({}));
        console.log(`[push] Sent to ${messages.length} device(s) for ${recipientId}:`, JSON.stringify(result).slice(0, 200));
    } catch (e) {
        // Fire-and-forget: never break the main flow
        console.warn('[dm POST] expo push error:', e);
    }
}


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
    acting_as?: 'business' | 'channel';
    acting_id?: string;
    acting_handle?: string | null;
};

async function senderProfileMap(
    db: ReturnType<typeof supabaseAdminLive>,
    senderIds: string[],
): Promise<Map<string, SenderPublic>> {
    const ids = [...new Set(senderIds.filter(Boolean))];
    if (ids.length === 0) return new Map();
    const { data } = await db.from('profiles').select('id, full_name, nickname, avatar_url').in('id', ids);
    return new Map((data || []).map((p: SenderPublic) => [p.id, p]));
}

function attachSenders<T extends { sender_id: string }>(
    list: T[],
    map: Map<string, SenderPublic>,
    bizMap: Map<string, { name: string; avatar_url: string | null; handle: string | null }>,
    chMap: Map<string, { display_name: string | null; avatar_url: string | null }>,
    rawRows: { sender_business_profile_id?: string | null; sender_channel_id?: string | null }[],
) {
    return list.map((row, i) => {
        const s = map.get(row.sender_id);
        const base: SenderPublic = s
            ? { id: s.id, full_name: s.full_name, nickname: s.nickname, avatar_url: s.avatar_url }
            : { id: row.sender_id, full_name: null, nickname: null, avatar_url: null };
        const sb = rawRows[i]?.sender_business_profile_id;
        const sc = rawRows[i]?.sender_channel_id;
        if (sb && bizMap.has(sb)) {
            const b = bizMap.get(sb)!;
            return {
                ...row,
                sender: {
                    id: row.sender_id,
                    full_name: b.name,
                    nickname: null,
                    avatar_url: b.avatar_url || base.avatar_url,
                    acting_as: 'business' as const,
                    acting_id: sb,
                    acting_handle: b.handle ?? null,
                },
            };
        }
        if (sc && chMap.has(sc)) {
            const c = chMap.get(sc)!;
            const title = c.display_name?.trim() || 'Canal';
            return {
                ...row,
                sender: {
                    id: row.sender_id,
                    full_name: title,
                    nickname: null,
                    avatar_url: c.avatar_url || base.avatar_url,
                    acting_as: 'channel' as const,
                    acting_id: sc,
                },
            };
        }
        return {
            ...row,
            sender: { ...base },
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

    const sel =
        'id, conversation_id, sender_id, sender_business_profile_id, sender_channel_id, body, created_at, link_preview, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )';

    let q = db.from('dm_messages').select(sel).eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(limit);

    if (cursor) {
        q = q.lt('created_at', cursor);
    }

    let { data: messages, error } = await q;
    if (error && /sender_business_profile_id|sender_channel_id|column|schema cache/i.test(error.message || '')) {
        q = db
            .from('dm_messages')
            .select(
                'id, conversation_id, sender_id, body, created_at, link_preview, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )',
            )
            .eq('conversation_id', conversationId)
            .order('created_at', { ascending: false })
            .limit(limit);
        if (cursor) q = q.lt('created_at', cursor);
        ({ data: messages, error } = await q);
    }
    if (error) {
        const m = (error.message || '').toLowerCase();
        if (m.includes('link_preview')) {
            q = db
                .from('dm_messages')
                .select(
                    'id, conversation_id, sender_id, body, created_at, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )',
                )
                .eq('conversation_id', conversationId)
                .order('created_at', { ascending: false })
                .limit(limit);
            if (cursor) q = q.lt('created_at', cursor);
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

    const rawMeta: { sender_business_profile_id?: string | null; sender_channel_id?: string | null }[] = [];

    const rawList = (messages || []).map((row: any) => {
        const atts = row.dm_message_attachments;
        const attachments = Array.isArray(atts) ? atts : atts ? [atts] : [];
        rawMeta.push({
            sender_business_profile_id: row.sender_business_profile_id ?? null,
            sender_channel_id: row.sender_channel_id ?? null,
        });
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
        rawList.map((r) => r.sender_id),
    );

    const bizIds = [...new Set(rawMeta.map((m) => m.sender_business_profile_id).filter(Boolean))] as string[];
    const chIds = [...new Set(rawMeta.map((m) => m.sender_channel_id).filter(Boolean))] as string[];
    const bizMap = new Map<string, { name: string; avatar_url: string | null; handle: string | null }>();
    const chMap = new Map<string, { display_name: string | null; avatar_url: string | null }>();
    if (bizIds.length > 0) {
        const { data: bz } = await db.from('business_profiles').select('id, name, avatar_url, handle').in('id', bizIds);
        for (const b of bz || [])
            bizMap.set((b as any).id, {
                name: (b as any).name,
                avatar_url: (b as any).avatar_url,
                handle: (b as any).handle ?? null,
            });
    }
    if (chIds.length > 0) {
        const { data: ch } = await db.from('creator_channels').select('id, display_name, avatar_url').in('id', chIds);
        for (const c of ch || [])
            chMap.set((c as any).id, { display_name: (c as any).display_name, avatar_url: (c as any).avatar_url });
    }

    const list = attachSenders(rawList, profMap, bizMap, chMap, rawMeta);

    const oldest = list[list.length - 1];
    const nextCursor = list.length === limit && oldest ? oldest.created_at : null;

    return NextResponse.json({ messages: list.reverse(), nextCursor });
}

/** POST { body?, attachments?, actingBusinessProfileId?, actingChannelId? } */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id: conversationId } = await ctx.params;
    if (!conversationId) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

    let body: {
        body?: string;
        attachments?: Att[];
        actingBusinessProfileId?: string;
        actingChannelId?: string;
    };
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

    let actingBiz = (body.actingBusinessProfileId || '').trim() || null;
    let actingCh = (body.actingChannelId || '').trim() || null;
    if (actingBiz && actingCh) {
        return NextResponse.json({ error: 'No combines actuar como empresa y como canal' }, { status: 400 });
    }

    // El cliente puede enviar el id de empresa/canal solo porque la URL lleva scope; eso no significa que el usuario sea el dueño.
    // Si no es dueño, ignoramos esos ids (si no, devolvíamos 403 y el mensaje nunca se enviaba).
    if (actingBiz) {
        const { data: ownB } = await db
            .from('business_profiles')
            .select('id')
            .eq('id', actingBiz)
            .eq('owner_id', user.id)
            .maybeSingle();
        if (!ownB) actingBiz = null;
    }
    if (actingCh) {
        const { data: ownC } = await db
            .from('creator_channels')
            .select('id')
            .eq('id', actingCh)
            .eq('owner_id', user.id)
            .maybeSingle();
        if (!ownC) actingCh = null;
    }

    const { data: conv } = await db
        .from('dm_conversations')
        .select('inbox_kind, business_profile_id, channel_id')
        .eq('id', conversationId)
        .maybeSingle();

    const convRow = conv as { inbox_kind?: string; business_profile_id?: string | null; channel_id?: string | null } | null;

    if (convRow?.inbox_kind === 'business' && convRow.business_profile_id) {
        const { data: bp } = await db
            .from('business_profiles')
            .select('owner_id')
            .eq('id', convRow.business_profile_id)
            .maybeSingle();
        if (bp && String((bp as any).owner_id).toLowerCase() === user.id.toLowerCase()) {
            actingBiz = actingBiz || convRow.business_profile_id;
        }
    }
    if (convRow?.inbox_kind === 'channel' && convRow.channel_id) {
        const { data: ch } = await db.from('creator_channels').select('owner_id').eq('id', convRow.channel_id).maybeSingle();
        if (ch && String((ch as any).owner_id).toLowerCase() === user.id.toLowerCase()) {
            actingCh = actingCh || convRow.channel_id;
        }
    }

    if (actingBiz) {
        const { data: own } = await db
            .from('business_profiles')
            .select('id')
            .eq('id', actingBiz)
            .eq('owner_id', user.id)
            .maybeSingle();
        if (!own) return NextResponse.json({ error: 'No puedes enviar como esa empresa' }, { status: 403 });
        if (convRow?.inbox_kind === 'business' && convRow.business_profile_id && convRow.business_profile_id !== actingBiz) {
            return NextResponse.json({ error: 'Contexto de empresa no coincide con el chat' }, { status: 400 });
        }
    }
    if (actingCh) {
        const { data: own } = await db
            .from('creator_channels')
            .select('id')
            .eq('id', actingCh)
            .eq('owner_id', user.id)
            .maybeSingle();
        if (!own) return NextResponse.json({ error: 'No puedes enviar como ese canal' }, { status: 403 });
        if (convRow?.inbox_kind === 'channel' && convRow.channel_id && convRow.channel_id !== actingCh) {
            return NextResponse.json({ error: 'Contexto de canal no coincide con el chat' }, { status: 400 });
        }
    }

    const unfurl = extractFirstUnfurlUrl(text);
    const linkPreview = unfurl ? await fetchLinkPreviewForUrl(unfurl).catch(() => null) : null;

    const insertRow: Record<string, unknown> = {
        conversation_id: conversationId,
        sender_id: user.id,
        body: text,
        link_preview: linkPreview,
        sender_business_profile_id: actingBiz,
        sender_channel_id: actingCh,
    };

    let { data: msg, error: mErr } = await db
        .from('dm_messages')
        .insert(insertRow as any)
        .select('id, conversation_id, sender_id, body, created_at, link_preview, sender_business_profile_id, sender_channel_id')
        .single();

    if (mErr && /sender_business_profile_id|sender_channel_id|column|schema cache/i.test(mErr.message || '')) {
        delete insertRow.sender_business_profile_id;
        delete insertRow.sender_channel_id;
        ({ data: msg, error: mErr } = await db
            .from('dm_messages')
            .insert(insertRow as any)
            .select('id, conversation_id, sender_id, body, created_at, link_preview')
            .single());
    }

    if (mErr && (mErr.message || '').toLowerCase().includes('link_preview')) {
        const ir = { ...insertRow };
        delete (ir as any).link_preview;
        ({ data: msg, error: mErr } = await db
            .from('dm_messages')
            .insert(ir as any)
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
            'id, conversation_id, sender_id, sender_business_profile_id, sender_channel_id, body, created_at, link_preview, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )',
        )
        .eq('id', msg.id)
        .single();
    if (fullErr && /sender_business_profile_id|sender_channel_id|column|schema cache/i.test(fullErr.message || '')) {
        ({ data: full, error: fullErr } = await db
            .from('dm_messages')
            .select(
                'id, conversation_id, sender_id, body, created_at, link_preview, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )',
            )
            .eq('id', msg.id)
            .single());
    }
    if (fullErr && (fullErr.message || '').toLowerCase().includes('link_preview')) {
        ({ data: full, error: fullErr } = await db
            .from('dm_messages')
            .select(
                'id, conversation_id, sender_id, body, created_at, dm_message_attachments ( id, kind, url, mime, file_name, size_bytes, meta )',
            )
            .eq('id', msg.id)
            .single());
    }

    const row: any = full || msg;
    const atts = row.dm_message_attachments;
    const attList = Array.isArray(atts) ? atts : atts ? [atts] : [];

    const profMap = await senderProfileMap(db, [row.sender_id]);
    const bizMap = new Map<string, { name: string; avatar_url: string | null; handle: string | null }>();
    const chMap = new Map<string, { display_name: string | null; avatar_url: string | null }>();
    if (row.sender_business_profile_id) {
        const { data: b } = await db
            .from('business_profiles')
            .select('id, name, avatar_url, handle')
            .eq('id', row.sender_business_profile_id)
            .maybeSingle();
        if (b)
            bizMap.set((b as any).id, {
                name: (b as any).name,
                avatar_url: (b as any).avatar_url,
                handle: (b as any).handle ?? null,
            });
    }
    if (row.sender_channel_id) {
        const { data: c } = await db
            .from('creator_channels')
            .select('id, display_name, avatar_url')
            .eq('id', row.sender_channel_id)
            .maybeSingle();
        if (c) chMap.set((c as any).id, { display_name: (c as any).display_name, avatar_url: (c as any).avatar_url });
    }

    const rawMeta = [
        {
            sender_business_profile_id: row.sender_business_profile_id ?? null,
            sender_channel_id: row.sender_channel_id ?? null,
        },
    ];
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
        profMap,
        bizMap,
        chMap,
        rawMeta,
    );

    const { data: members } = await db
        .from('dm_conversation_members')
        .select('user_id')
        .eq('conversation_id', conversationId);
    const preview =
        text.slice(0, 100) || (attachments.length > 0 ? 'Archivo adjunto' : 'Mensaje');

    let senderName =
        (profMap.get(user.id)?.full_name || profMap.get(user.id)?.nickname || 'Alguien') as string;
    let senderAvatar = profMap.get(user.id)?.avatar_url || '';
    if (actingBiz && bizMap.has(actingBiz)) {
        const b = bizMap.get(actingBiz)!;
        senderName = b.name;
        senderAvatar = b.avatar_url || senderAvatar;
    } else if (actingCh && chMap.has(actingCh)) {
        const c = chMap.get(actingCh)!;
        senderName = c.display_name?.trim() || 'Canal';
        senderAvatar = c.avatar_url || senderAvatar;
    }

    let businessInboxOwnerId: string | null = null;
    if (convRow?.inbox_kind === 'business' && convRow.business_profile_id) {
        const { data: bpOwn } = await db
            .from('business_profiles')
            .select('owner_id')
            .eq('id', convRow.business_profile_id)
            .maybeSingle();
        businessInboxOwnerId = bpOwn ? String((bpOwn as { owner_id: string }).owner_id) : null;
    }

    const pipelineEmail = process.env.NOTIFICATIONS_PIPELINE_ENABLED !== 'false';

    for (const m of members || []) {
        const uid = (m as { user_id: string }).user_id;
        if (!uid || uid === user.id) continue;
        const emailHtml = buildDMEmail({
            sender_name: senderName,
            sender_avatar: senderAvatar || undefined,
            message_preview: preview,
            conversation_url: `/mensajes/${conversationId}`,
        });

        const routeToBusinessBell =
            convRow?.inbox_kind === 'business' &&
            convRow.business_profile_id &&
            businessInboxOwnerId &&
            uid === businessInboxOwnerId;

        if (routeToBusinessBell) {
            const { error: bnErr } = await db.from('business_notifications').insert({
                business_profile_id: convRow.business_profile_id,
                type: 'dm_message',
                data: {
                    conversation_id: conversationId,
                    message_id: row.id,
                    sender_name: senderName,
                    actor_name: senderName,
                    actor_avatar: senderAvatar || '',
                },
                is_read: false,
            });
            if (bnErr) {
                console.warn('[dm POST] business_notifications:', bnErr.message);
            }
            if (pipelineEmail) {
                const { data: authU } = await supabaseAdminAuth().auth.admin.getUserById(uid);
                const em = authU?.user?.email;
                if (em) {
                    await sendNotificationEmail({
                        to: em,
                        kind: 'dm_new_message',
                        html: emailHtml,
                        data: { sender_name: senderName },
                        subject: `${senderName} te envió un mensaje`,
                    });
                }
            }
            continue;
        }

        const dmData: Record<string, unknown> = {
            conversation_id: conversationId,
            message_id: row.id,
            sender_name: senderName,
            actor_name: senderName,
            actor_avatar: senderAvatar || '',
        };
        if (convRow?.inbox_kind === 'channel' && convRow.channel_id) {
            dmData.dm_inbox_kind = 'channel';
            dmData.channel_id = convRow.channel_id;
        }

        void sendExpoPush({
            recipientId: uid,
            title: `💬 ${senderName}`,
            body: preview,
            conversationId,
        });

        await emitNotification({
            recipientId: uid,
            kind: 'dm_new_message',
            title: `${senderName} te envió un mensaje`,
            body: preview,
            linkTo: `/mensajes/${conversationId}`,
            data: dmData,
            emailHtml,
            emailSubject: `${senderName} te envió un mensaje`,
        });
    }

    return NextResponse.json({ message: withSender });
}
