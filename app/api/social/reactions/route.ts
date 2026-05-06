import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { emitNotification } from '@/lib/notifications/emit';
import { buildPostNotificationDeepLink } from '@/lib/notifications/postDeepLinkServer';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';
import { ensureLiveProfileForStories } from '@/lib/profile/ensureUserProfiles';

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

    const { post_id, emoji = '❤️', business_profile_id } = await req.json();
    if (!post_id) return NextResponse.json({ error: 'post_id required' }, { status: 400 });

    const db = supabaseAdminLive();
    
    // Validate business profile ownership if provided
    if (business_profile_id) {
        const { data: bp } = await db.from('business_profiles').select('owner_id').eq('id', business_profile_id).single();
        if (!bp || bp.owner_id !== user.id) {
            return NextResponse.json({ error: 'Unauthorized business profile' }, { status: 403 });
        }
    }

    let existQ = db.from('social_reactions').select('id').eq('post_id', post_id).eq('user_id', user.id);
    existQ = business_profile_id
        ? existQ.eq('business_profile_id', business_profile_id)
        : existQ.is('business_profile_id', null);
    const { data: existing } = await existQ.maybeSingle();

    if (existing) {
        const { error: delErr } = await db.from('social_reactions').delete().eq('id', existing.id);
        if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });
        return NextResponse.json({ liked: false });
    }

    const { error: insErr } = await db.from('social_reactions').insert({
        post_id,
        user_id: user.id,
        business_profile_id: business_profile_id || null,
        emoji,
    });

    if (insErr) {
        const msg = insErr.message || '';
        const code = (insErr as { code?: string }).code;
        if (code === '23505' || /duplicate|unique/i.test(msg)) {
            return NextResponse.json({ liked: true, already_liked: true });
        }
        return NextResponse.json({ error: msg }, { status: 500 });
    }

    // NOTIFICATION LOGIC
    const { data: post } = await db.from('social_posts').select('user_id, business_profile_id, body').eq('id', post_id).single();

    if (post && post.business_profile_id) {
        let actorName = 'Alguien';
        let actorAvatar: string | null = null;
        if (business_profile_id) {
            const { data: bpActor } = await db
                .from('business_profiles')
                .select('name, avatar_url')
                .eq('id', business_profile_id)
                .maybeSingle();
            actorName = String(bpActor?.name || '').trim() || actorName;
            actorAvatar = bpActor?.avatar_url ? notificationAvatarAbsoluteUrl(String(bpActor.avatar_url)) : null;
        } else {
            const { data: actor } = await db
                .from('profiles')
                .select('nickname, full_name, avatar_url')
                .eq('id', user.id)
                .maybeSingle();
            actorName = String(actor?.full_name || actor?.nickname || '').trim() || actorName;
            actorAvatar = actor?.avatar_url ? notificationAvatarAbsoluteUrl(String(actor.avatar_url)) : null;
        }
        await db.from('business_notifications').insert({
            business_profile_id: post.business_profile_id,
            type: 'reaction',
            data: {
                user_id: user.id,
                business_profile_id: business_profile_id || null,
                reaction_type: emoji,
                post_id: post_id,
                post_snippet: post.body?.substring(0, 50),
                message: 'reaccionó a tu publicación',
                actor_name: actorName,
                user_name: actorName,
                actor_avatar: actorAvatar || undefined,
                user_avatar: actorAvatar || undefined,
            },
        });
    }

    if (post && !post.business_profile_id && post.user_id && post.user_id !== user.id) {
        let name = 'Alguien';
        let actorAvatar: string | null = null;
        if (business_profile_id) {
            const { data: bp } = await db
                .from('business_profiles')
                .select('name, avatar_url')
                .eq('id', business_profile_id)
                .maybeSingle();
            name = String(bp?.name || '').trim() || name;
            actorAvatar = bp?.avatar_url ? notificationAvatarAbsoluteUrl(String(bp.avatar_url)) : null;
        } else {
            const { data: actor } = await db
                .from('profiles')
                .select('nickname, full_name, avatar_url')
                .eq('id', user.id)
                .maybeSingle();
            name = String(actor?.full_name || actor?.nickname || '').trim() || name;
            actorAvatar = actor?.avatar_url ? notificationAvatarAbsoluteUrl(String(actor.avatar_url)) : null;
        }
        const postLink = await buildPostNotificationDeepLink(db, post_id);
        await emitNotification({
            recipientId: post.user_id,
            kind: 'social_post_like',
            title: `${name} reaccionó a tu publicación`,
            body: `Toca para ver la publicación`,
            linkTo: postLink,
            data: {
                post_id,
                from_user_id: user.id,
                reaction: emoji,
                actor_name: name,
                actor_avatar: actorAvatar || undefined,
                business_profile_id: business_profile_id || null,
            },
        });
    }

    return NextResponse.json({ liked: true, already_liked: false });
}
