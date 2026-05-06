import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { deleteR2Keys } from '@/lib/r2.service';
import { getCommunityMembership, canPostOrCommentInCommunity } from '@/lib/communities/membership';
import { mergeLiveAuthProfilesPreferNewest } from '@/lib/creator/mergeProfileRows';
import { insertLiveChatMessage } from '@/lib/live/chat-messages-insert';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { emitNotification } from '@/lib/notifications/emit';
import { buildPostNotificationDeepLink } from '@/lib/notifications/postDeepLinkServer';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';
import { buildCommentEmail, buildCommentReplyEmail } from '@/lib/notifications/templates/base';
import { ensureLiveProfileForStories } from '@/lib/profile/ensureUserProfiles';
import { fireAndForgetRewardsSync } from '@/lib/rewards/sync';
import {
    parseActingBusinessProfileIdFromSearchParams,
    socialReactionMatchesViewer,
} from '@/lib/social/socialReactionViewer';

function businessCommentRingKey(bp: { avatar_ring_color?: string | null } | null | undefined) {
    return normalizeAvatarRingColor(bp?.avatar_ring_color ?? 'pink');
}

const COMMENT_PROFILE_FIELDS =
    'id, full_name, nickname, avatar_url, first_name, last_name, avatar_ring_color, updated_at' as const;

async function profileMergedForUserId(userId: string) {
    const authAdmin = supabaseAdminAuth();
    const liveAdmin = supabaseAdminLive();
    const [{ data: authP }, { data: liveP }] = await Promise.all([
        authAdmin.from('profiles').select(COMMENT_PROFILE_FIELDS).eq('id', userId).maybeSingle(),
        liveAdmin.from('profiles').select(COMMENT_PROFILE_FIELDS).eq('id', userId).maybeSingle(),
    ]);
    const merged = mergeLiveAuthProfilesPreferNewest(
        liveP as Record<string, unknown> | null,
        authP as Record<string, unknown> | null
    );
    return merged && Object.keys(merged).length > 0 ? merged : null;
}

function parseR2KeyFromUrl(url: string): string | null {
    try {
        const u = new URL(url);
        const p = u.pathname.replace(/^\/+/, '');
        return p || null;
    } catch {
        return null;
    }
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const post_id = searchParams.get('post_id');
    if (!post_id) return NextResponse.json({ error: 'post_id required' }, { status: 400 });

    const actingBusinessProfileId = parseActingBusinessProfileIdFromSearchParams(searchParams);
    let currentUserId: string | null = null;
    const authHeader = req.headers.get('authorization');
    const bearer = authHeader?.replace(/^Bearer\s+/i, '')?.trim();
    if (bearer) {
        try {
            const adminAuth = supabaseAdminAuth();
            const {
                data: { user },
            } = await adminAuth.auth.getUser(bearer);
            if (user) currentUserId = user.id;
        } catch {
            /* sin sesión: solo conteos públicos */
        }
    }

    const db = supabaseAdminLive();

    let liveSessionId: string | null = null;
    const pr = await db.from('social_posts').select('live_session_id').eq('id', post_id).maybeSingle();
    if (!pr.error && pr.data && (pr.data as { live_session_id?: string | null }).live_session_id) {
        liveSessionId = String((pr.data as { live_session_id: string }).live_session_id);
    } else if (pr.error && !/live_session_id|does not exist/i.test(pr.error.message || '')) {
        return NextResponse.json({ error: pr.error.message }, { status: 500 });
    }

    const commentSelectFull =
        'id, body, created_at, user_id, image_url, business_profile_id, parent_comment_id, channel_id' as const;
    const commentSelectMid =
        'id, body, created_at, user_id, image_url, business_profile_id, parent_comment_id' as const;
    const commentSelectBase = 'id, body, created_at, user_id, image_url, business_profile_id' as const;

    let fromSocialQuery = await db
        .from('social_comments')
        .select(commentSelectFull)
        .eq('post_id', post_id)
        .order('created_at', { ascending: true })
        .limit(120);

    if (
        fromSocialQuery.error &&
        /parent_comment_id|channel_id|column|does not exist/i.test(fromSocialQuery.error.message || '')
    ) {
        fromSocialQuery = await db
            .from('social_comments')
            .select(commentSelectMid)
            .eq('post_id', post_id)
            .order('created_at', { ascending: true })
            .limit(120);
    }

    if (
        fromSocialQuery.error &&
        /parent_comment_id|column|does not exist/i.test(fromSocialQuery.error.message || '')
    ) {
        fromSocialQuery = await db
            .from('social_comments')
            .select(commentSelectBase)
            .eq('post_id', post_id)
            .order('created_at', { ascending: true })
            .limit(120);
    }

    const { data: comments, error } = fromSocialQuery;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    type Row = {
        id: string;
        body: string | null;
        created_at: string;
        user_id: string;
        image_url: string | null;
        business_profile_id?: string | null;
        parent_comment_id?: string | null;
        channel_id?: string | null;
    };

    const fromSocial: Row[] = (comments || []).map((r: Row) => ({
        ...r,
        parent_comment_id: r.parent_comment_id ?? null,
        channel_id: r.channel_id ?? null,
    }));

    let fromChat: Row[] = [];
    if (liveSessionId) {
        const cr = await db
            .from('live_chat_messages')
            .select('id, message, content, created_at, user_id')
            .eq('session_id', liveSessionId)
            .order('created_at', { ascending: true })
            .limit(200);
        if (!cr.error && cr.data) {
            fromChat = cr.data.map((m: Record<string, unknown>) => {
                const msg = (m.message ?? m.content ?? '') as string;
                return {
                    id: `lc-${String(m.id)}`,
                    body: typeof msg === 'string' && msg.trim() ? msg : null,
                    created_at: String(m.created_at),
                    user_id: String(m.user_id),
                    image_url: null,
                    parent_comment_id: null as string | null,
                    channel_id: null as string | null,
                };
            });
        }
    }

    const merged = [...fromSocial, ...fromChat].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

    const deduped: Row[] = [];
    const seen = new Set<string>();
    for (const row of merged) {
        const t = new Date(row.created_at).getTime();
        const fp = `${row.user_id}|${String(row.body || '').trim()}|${Math.floor(t / 5000)}`;
        if (seen.has(fp)) continue;
        seen.add(fp);
        deduped.push(row);
    }

    if (deduped.length === 0) {
        return NextResponse.json({ comments: [] });
    }

    try {
        const userIds = [...new Set(deduped.map((c) => c.user_id))];
        const businessIds = [...new Set(deduped.map((c: any) => c.business_profile_id).filter(Boolean))];
        const channelIds = [...new Set(deduped.map((c: any) => c.channel_id).filter(Boolean))];
        const authAdmin = supabaseAdminAuth();
        const liveAdmin = supabaseAdminLive();
        const [{ data: authRows }, { data: liveRows }, { data: bpRows }, { data: chRows }] = await Promise.all([
            authAdmin.from('profiles').select(COMMENT_PROFILE_FIELDS).in('id', userIds),
            liveAdmin.from('profiles').select(COMMENT_PROFILE_FIELDS).in('id', userIds),
            businessIds.length
                ? liveAdmin.from('business_profiles').select('id, name, handle, avatar_url, avatar_ring_color').in('id', businessIds)
                : Promise.resolve({ data: [] as any[] }),
            channelIds.length
                ? liveAdmin
                      .from('creator_channels')
                      .select('id, slug, display_name, avatar_url')
                      .in('id', channelIds)
                : Promise.resolve({ data: [] as any[] }),
        ]);
        const authBy = Object.fromEntries((authRows || []).map((p: { id: string }) => [String(p.id).toLowerCase(), p]));
        const liveBy = Object.fromEntries((liveRows || []).map((p: { id: string }) => [String(p.id).toLowerCase(), p]));
        const businessBy = Object.fromEntries((bpRows || []).map(b => [b.id, b]));
        const channelBy = Object.fromEntries((chRows || []).map((ch: { id: string }) => [ch.id, ch]));

        const enrichedComments = deduped.map((c: any) => {
            const chMeta = c.channel_id ? channelBy[c.channel_id] : null;
            if (chMeta) {
                const nick = String(chMeta.slug || '').trim();
                return {
                    ...c,
                    profiles: {
                        full_name: String(chMeta.display_name || nick || 'Canal').trim() || 'Canal',
                        nickname: nick ? `@${nick.replace(/^@+/, '')}` : nick,
                        avatar_url: chMeta.avatar_url,
                        is_business: false,
                        is_channel: true,
                        avatar_ring_color: 'pink',
                    },
                };
            }
            const bp = c.business_profile_id ? businessBy[c.business_profile_id] : null;
            if (bp) {
                return {
                    ...c,
                    profiles: {
                        full_name: bp.name,
                        nickname: bp.handle,
                        avatar_url: bp.avatar_url,
                        is_business: true,
                        avatar_ring_color: businessCommentRingKey(bp),
                    }
                };
            }
            const k = String(c.user_id).toLowerCase();
            const mergedProf = mergeLiveAuthProfilesPreferNewest(liveBy[k], authBy[k]);
            return {
                ...c,
                profiles: mergedProf && Object.keys(mergedProf).length > 0 ? mergedProf : null,
            };
        });

        const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        const realCommentIds = enrichedComments
            .map((c: { id: string }) => String(c.id))
            .filter((id) => uuidLike.test(id));

        type ReactRow = { comment_id: string; user_id: string; business_profile_id?: string | null };
        const reactRows: ReactRow[] = [];
        if (realCommentIds.length > 0) {
            const { data: rr, error: rErr } = await db
                .from('social_comment_reactions')
                .select('comment_id, user_id, business_profile_id')
                .in('comment_id', realCommentIds);
            if (!rErr && rr) reactRows.push(...(rr as ReactRow[]));
        }
        const byComment = new Map<string, ReactRow[]>();
        for (const r of reactRows) {
            const list = byComment.get(r.comment_id) || [];
            list.push(r);
            byComment.set(r.comment_id, list);
        }

        const withReactions = enrichedComments.map((c: { id: string }) => {
            const id = String(c.id);
            if (!uuidLike.test(id)) {
                return { ...c, reaction_count: 0, liked_by_me: false };
            }
            const rows = byComment.get(id) || [];
            return {
                ...c,
                reaction_count: rows.length,
                liked_by_me: currentUserId
                    ? rows.some((r) => socialReactionMatchesViewer(r, currentUserId, actingBusinessProfileId))
                    : false,
            };
        });

        return NextResponse.json({ comments: withReactions });
    } catch {
        return NextResponse.json({
            comments: deduped.map((c) => ({ ...c, reaction_count: 0, liked_by_me: false })),
        });
    }
}

export async function POST(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const ensured = await ensureLiveProfileForStories(user);
    if (!ensured.ok) {
        return NextResponse.json({ error: ensured.error }, { status: 503 });
    }

    let payload;
    try {
        payload = await req.json();
    } catch(e) {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    
    const {
        post_id,
        body,
        image_url,
        business_profile_id,
        channel_id: channelIdRaw,
        parent_comment_id: parentCommentRaw,
    } = payload;
    
    // Allow empty body if there is an image_url
    if (!post_id || (!body?.trim() && !image_url)) {
        return NextResponse.json({ error: 'post_id and (body or image) required' }, { status: 400 });
    }
    if ((body?.length || 0) > 500) {
        return NextResponse.json({ error: 'Comment too long (max 500)' }, { status: 400 });
    }

    const db = supabaseAdminLive();

    let postRow: { id: string; community_id?: string | null; live_session_id?: string | null } | null = null;
    let postErr: { message?: string } | null = null;
    const pr1 = await db.from('social_posts').select('id, community_id, live_session_id').eq('id', post_id).maybeSingle();
    postRow = pr1.data as any;
    postErr = pr1.error;
    if (postErr && (postErr.message || '').toLowerCase().includes('community_id')) {
        const pr2 = await db.from('social_posts').select('id, live_session_id').eq('id', post_id).maybeSingle();
        postRow = pr2.data as any;
        postErr = pr2.error;
    }
    if (postErr && /live_session_id|does not exist/i.test(postErr.message || '')) {
        const pr3 = await db.from('social_posts').select('id, community_id').eq('id', post_id).maybeSingle();
        postRow = pr3.data as any;
        postErr = pr3.error;
        if (postErr && (postErr.message || '').toLowerCase().includes('community_id')) {
            const pr4 = await db.from('social_posts').select('id').eq('id', post_id).maybeSingle();
            postRow = pr4.data as any;
            postErr = pr4.error;
        }
    }
    if (postErr) return NextResponse.json({ error: postErr.message }, { status: 500 });
    if (!postRow) return NextResponse.json({ error: 'Post no encontrado' }, { status: 404 });

    const cid = postRow.community_id;
    if (cid) {
        const m = await getCommunityMembership(db as any, cid, user.id);
        if (!canPostOrCommentInCommunity(m)) {
            return NextResponse.json(
                { error: 'No puedes comentar en esta comunidad (pendiente, silenciado o expulsado).' },
                { status: 403 }
            );
        }
    }

    const bizIdRaw = typeof business_profile_id === 'string' ? business_profile_id.trim() : '';
    const bizId = /^[0-9a-f-]{36}$/i.test(bizIdRaw) ? bizIdRaw.toLowerCase() : null;
    const chIdRaw = typeof channelIdRaw === 'string' ? channelIdRaw.trim() : '';
    const channelId = /^[0-9a-f-]{36}$/i.test(chIdRaw) ? chIdRaw.toLowerCase() : null;

    if (bizId && channelId) {
        return NextResponse.json(
            { error: 'No puedes comentar como empresa y como canal a la vez' },
            { status: 400 },
        );
    }

    if (bizId) {
        const { data: bpOwn, error: bpErr } = await db
            .from('business_profiles')
            .select('id, owner_id')
            .eq('id', bizId)
            .eq('is_active', true)
            .maybeSingle();
        if (bpErr) return NextResponse.json({ error: bpErr.message }, { status: 500 });
        if (!bpOwn || String(bpOwn.owner_id) !== user.id) {
            return NextResponse.json({ error: 'No puedes comentar como este negocio' }, { status: 403 });
        }
    }

    let verifiedChannel: { slug: string; display_name: string | null; avatar_url: string | null } | null = null;
    if (channelId) {
        const { data: chOwn, error: chErr } = await db
            .from('creator_channels')
            .select('id, owner_id, slug, display_name, avatar_url')
            .eq('id', channelId)
            .maybeSingle();
        if (chErr) return NextResponse.json({ error: chErr.message }, { status: 500 });
        if (!chOwn || String(chOwn.owner_id) !== user.id) {
            return NextResponse.json({ error: 'No puedes comentar como este canal' }, { status: 403 });
        }
        verifiedChannel = {
            slug: String(chOwn.slug || ''),
            display_name: chOwn.display_name ?? null,
            avatar_url: chOwn.avatar_url ?? null,
        };
    }

    const parentStr =
        typeof parentCommentRaw === 'string' && /^[0-9a-f-]{36}$/i.test(parentCommentRaw.trim())
            ? parentCommentRaw.trim().toLowerCase()
            : null;
    if (parentStr) {
        const { data: parentRow, error: pErr } = await db
            .from('social_comments')
            .select('id, post_id')
            .eq('id', parentStr)
            .maybeSingle();
        if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
        if (!parentRow || String((parentRow as { post_id: string }).post_id) !== String(post_id)) {
            return NextResponse.json({ error: 'Comentario al que respondes no es de esta publicación.' }, { status: 400 });
        }
    }

    const insertRow: Record<string, unknown> = {
        post_id,
        user_id: user.id,
        body: body?.trim() || null,
        image_url: typeof image_url === 'string' && image_url.trim() ? image_url.trim() : null,
    };
    if (bizId) insertRow.business_profile_id = bizId;
    if (channelId) insertRow.channel_id = channelId;
    if (parentStr) insertRow.parent_comment_id = parentStr;

    const selectNew =
        'id, body, created_at, user_id, image_url, business_profile_id, parent_comment_id, channel_id' as const;
    const selectMid = 'id, body, created_at, user_id, image_url, business_profile_id, parent_comment_id' as const;
    const selectLegacy = 'id, body, created_at, user_id, image_url, business_profile_id' as const;

    let ins = await db.from('social_comments').insert(insertRow as any).select(selectNew).single();

    if (ins.error && /channel_id|column|does not exist/i.test(ins.error.message || '')) {
        delete insertRow.channel_id;
        ins = await db.from('social_comments').insert(insertRow as any).select(selectMid).single();
    }

    if (ins.error && /parent_comment_id|column|does not exist/i.test(ins.error.message || '')) {
        delete insertRow.parent_comment_id;
        ins = await db.from('social_comments').insert(insertRow as any).select(selectMid).single();
    }

    if (ins.error && /parent_comment_id|column|does not exist/i.test(ins.error.message || '')) {
        delete insertRow.parent_comment_id;
        ins = await db.from('social_comments').insert(insertRow as any).select(selectLegacy).single();
    }

    if (ins.error && /business_profile_id|column/i.test(ins.error.message || '')) {
        delete insertRow.business_profile_id;
        ins = await db.from('social_comments').insert(insertRow as any).select(selectLegacy).single();
    }

    if (ins.error) return NextResponse.json({ error: ins.error.message }, { status: 500 });
    const commentRaw = ins.data as Record<string, unknown>;

    const { data: postForNotif } = await db
        .from('social_posts')
        .select('user_id, business_profile_id, body')
        .eq('id', post_id)
        .maybeSingle();
    if (postForNotif && (postForNotif as { business_profile_id?: string | null }).business_profile_id) {
        try {
            let actorName = 'Alguien';
            let actorAvatar: string | null = null;
            if (bizId) {
                const { data: bpActor } = await db
                    .from('business_profiles')
                    .select('name, avatar_url')
                    .eq('id', bizId)
                    .maybeSingle();
                actorName = String(bpActor?.name || '').trim() || actorName;
                actorAvatar = bpActor?.avatar_url ? notificationAvatarAbsoluteUrl(String(bpActor.avatar_url)) : null;
            } else if (verifiedChannel) {
                const nick = verifiedChannel.slug.replace(/^@+/, '').trim();
                actorName =
                    String(verifiedChannel.display_name || nick || 'Canal').trim() || actorName;
                const av = String(verifiedChannel.avatar_url || '').trim();
                actorAvatar = av ? notificationAvatarAbsoluteUrl(av) : null;
            } else {
                const actorProfile = await profileMergedForUserId(user.id);
                actorName =
                    String(actorProfile?.full_name || actorProfile?.nickname || '').trim() || actorName;
                const av = String(actorProfile?.avatar_url || '').trim();
                actorAvatar = av ? notificationAvatarAbsoluteUrl(av) : null;
            }
            await db.from('business_notifications').insert({
                business_profile_id: (postForNotif as { business_profile_id: string }).business_profile_id,
                type: 'comment',
                data: {
                    user_id: user.id,
                    business_profile_id: bizId,
                    channel_id: channelId,
                    comment_id: commentRaw.id,
                    comment_snippet: (body as string)?.substring(0, 50),
                    post_id,
                    post_snippet: String((postForNotif as { body?: string | null }).body || '').substring(0, 50),
                    message: 'comentó tu publicación',
                    actor_name: actorName,
                    user_name: actorName,
                    actor_avatar: actorAvatar || undefined,
                    user_avatar: actorAvatar || undefined,
                },
            });
        } catch {
            /* noop */
        }
    }

    const liveSid = typeof postRow.live_session_id === 'string' ? postRow.live_session_id.trim() : '';
    if (liveSid && body?.trim() && !image_url && !parentStr) {
        const insChat = await insertLiveChatMessage(db, {
            session_id: liveSid,
            user_id: user.id,
            message: body.trim(),
        });
        if (insChat.error) {
            console.warn('[comments POST] live_chat mirror:', insChat.error.message);
        }
    }

    let profilesOut: Record<string, unknown> | null = null;
    if (bizId) {
        const { data: bpRow } = await db
            .from('business_profiles')
            .select('id, name, handle, avatar_url, avatar_ring_color')
            .eq('id', bizId)
            .maybeSingle();
        if (bpRow) {
            profilesOut = {
                full_name: bpRow.name,
                nickname: bpRow.handle,
                avatar_url: bpRow.avatar_url,
                is_business: true,
                avatar_ring_color: businessCommentRingKey(bpRow),
            };
        }
    } else if (verifiedChannel) {
        const nick = verifiedChannel.slug.replace(/^@+/, '').trim();
        profilesOut = {
            full_name: String(verifiedChannel.display_name || nick || 'Canal').trim() || 'Canal',
            nickname: nick ? `@${nick}` : '',
            avatar_url: verifiedChannel.avatar_url,
            is_business: false,
            is_channel: true,
            avatar_ring_color: 'pink',
        };
    }
    if (!profilesOut) {
        profilesOut = (await profileMergedForUserId(user.id)) as Record<string, unknown> | null;
    }

    const snippet =
        (typeof body === 'string' && body.trim()
            ? body.trim()
            : typeof image_url === 'string' && image_url.trim()
              ? '📷 Imagen'
              : '…'
        ).slice(0, 80);
    const displayName =
        (profilesOut &&
            (String((profilesOut as { full_name?: string }).full_name || '').trim() ||
                String((profilesOut as { nickname?: string }).nickname || '').trim())) ||
        'Alguien';
    const actorAvatarRaw = profilesOut
        ? String((profilesOut as { avatar_url?: string }).avatar_url || '').trim()
        : '';
    const actorAvatar = actorAvatarRaw ? notificationAvatarAbsoluteUrl(actorAvatarRaw) : '';
    const actorNickname = profilesOut
        ? String((profilesOut as { nickname?: string }).nickname || '').replace(/^@+/, '').trim()
        : '';

    const postPermalink = await buildPostNotificationDeepLink(db, post_id, {
        commentId: commentRaw.id,
    });

    const richData = {
        post_id,
        comment_id: commentRaw.id,
        from_user_id: user.id,
        business_profile_id: bizId,
        channel_id: channelId,
        actor_name: displayName,
        actor_avatar: actorAvatar,
        actor_nickname: actorNickname,
    };

    // Build email HTML for comment notifications
    const commentEmailHtml = buildCommentEmail({
        actor_name: displayName,
        actor_avatar: actorAvatar || undefined,
        comment_snippet: snippet,
        post_url: postPermalink,
    });
    const replyEmailHtml = buildCommentReplyEmail({
        actor_name: displayName,
        actor_avatar: actorAvatar || undefined,
        comment_snippet: snippet,
        post_url: postPermalink,
    });

    const pf = postForNotif as
        | { user_id?: string | null; business_profile_id?: string | null }
        | null
        | undefined;
    if (pf && !pf.business_profile_id && pf.user_id && pf.user_id !== user.id) {
        await emitNotification({
            recipientId: pf.user_id,
            kind: 'social_post_comment',
            title: `${displayName} comentó tu publicación`,
            body: snippet,
            linkTo: postPermalink,
            data: richData,
            emailHtml: commentEmailHtml,
        });
    }

    // Publicaciones de empresa: la alerta va solo a `business_notifications` (arriba), no duplicar en `notifications` del dueño.

    if (parentStr) {
        const { data: parentAuthorRow } = await db
            .from('social_comments')
            .select('user_id')
            .eq('id', parentStr)
            .maybeSingle();
        const parentUid = parentAuthorRow?.user_id as string | undefined;
        const postOwnerId = pf?.user_id ?? null;
        if (parentUid && parentUid !== user.id && parentUid !== postOwnerId) {
            await emitNotification({
                recipientId: parentUid,
                kind: 'social_thread_activity',
                title: `${displayName} respondió a tu comentario`,
                body: snippet,
                linkTo: postPermalink,
                data: { ...richData, parent_comment_id: parentStr },
                emailHtml: replyEmailHtml,
            });
        }
    }

    fireAndForgetRewardsSync(user.id);

    return NextResponse.json(
        {
            comment: {
                ...commentRaw,
                profiles: profilesOut,
                reaction_count: 0,
                liked_by_me: false,
            },
        },
        { status: 201 }
    );
}

export async function PATCH(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let payload: { id?: string; body?: string };
    try {
        payload = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const id = typeof payload.id === 'string' ? payload.id.trim() : '';
    if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const bodyRaw = typeof payload.body === 'string' ? payload.body : '';
    if (bodyRaw.length > 500) {
        return NextResponse.json({ error: 'Comentario demasiado largo (máx. 500)' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const { data: row, error: fetchErr } = await db
        .from('social_comments')
        .select('id, user_id, image_url')
        .eq('id', id)
        .maybeSingle();

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    if (!row) return NextResponse.json({ error: 'Comentario no encontrado' }, { status: 404 });
    if (row.user_id !== user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const trimmed = bodyRaw.trim();
    const nextBody = trimmed.length > 0 ? trimmed : null;
    if (!nextBody && !row.image_url) {
        return NextResponse.json(
            { error: 'El comentario debe tener texto o una imagen' },
            { status: 400 }
        );
    }

    let up = await db
        .from('social_comments')
        .update({ body: nextBody })
        .eq('id', id)
        .select('id, body, created_at, user_id, image_url, parent_comment_id')
        .single();

    if (up.error && /parent_comment_id|column|does not exist/i.test(up.error.message || '')) {
        up = await db
            .from('social_comments')
            .update({ body: nextBody })
            .eq('id', id)
            .select('id, body, created_at, user_id, image_url')
            .single();
    }

    const { data: updated, error: upErr } = up;
    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

    try {
        const prof = await profileMergedForUserId(user.id);
        return NextResponse.json({ comment: { ...updated, profiles: prof } });
    } catch {
        return NextResponse.json({ comment: updated });
    }
}

import { userCanDeleteSocialComment } from '@/lib/social/postModeration';

export async function DELETE(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const commentId = searchParams.get('id');
    if (!commentId) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

    const db = supabaseAdminLive();
    
    let comment: any = null;
    let fallbackErr: any = null;
    for (const cols of [
        'id, user_id, image_url, post_id, business_profile_id, channel_id',
        'id, user_id, image_url, post_id, business_profile_id',
        'id, user_id, image_url, post_id'
    ]) {
        const { data, error } = await db.from('social_comments').select(cols).eq('id', commentId).maybeSingle();
        if (data) {
            comment = data;
            break;
        }
        if (error) fallbackErr = error;
    }

    if (!comment) return NextResponse.json({ error: fallbackErr ? fallbackErr.message : 'Not found' }, { status: 404 });

    let post: any = null;
    if (comment.post_id) {
        for (const cols of [
            'id, user_id, business_profile_id, community_id',
            'id, user_id, community_id',
            'id, user_id'
        ]) {
            const { data } = await db.from('social_posts').select(cols).eq('id', comment.post_id).maybeSingle();
            if (data) {
                post = data;
                break;
            }
        }
    }

    const allowed = await userCanDeleteSocialComment(db, user.id, comment, post || { user_id: '' });
    if (!allowed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const key = parseR2KeyFromUrl(comment.image_url || '');
    if (key) {
        try {
            await deleteR2Keys([key]);
        } catch (e: any) {
            return NextResponse.json({ error: 'No se pudo borrar la imagen en R2' }, { status: 500 });
        }
    }

    const { error: delErr } = await db
        .from('social_comments')
        .delete()
        .eq('id', commentId);
    if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });

    return NextResponse.json({ ok: true });
}
