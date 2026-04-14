import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { emitNotification } from '@/lib/notifications/emit';
import { buildPostNotificationDeepLink } from '@/lib/notifications/postDeepLinkServer';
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
        await db.from('business_notifications').insert({
            business_profile_id: post.business_profile_id,
            type: 'reaction',
            data: {
                user_id: user.id,
                business_profile_id: business_profile_id || null,
                reaction_type: emoji,
                post_id: post_id,
                post_snippet: post.body?.substring(0, 50),
            },
        });
    }

    if (post && !post.business_profile_id && post.user_id && post.user_id !== user.id) {
        const { data: actor } = await db
            .from('profiles')
            .select('nickname, full_name')
            .eq('id', user.id)
            .maybeSingle();
        const name = actor?.full_name || actor?.nickname || 'Alguien';
        const postLink = await buildPostNotificationDeepLink(db, post_id);
        await emitNotification({
            recipientId: post.user_id,
            kind: 'social_post_like',
            title: 'Nuevo me gusta',
            body: `${name} reaccionó a tu publicación`,
            linkTo: postLink,
            data: { post_id, from_user_id: user.id, reaction: emoji },
        });
    }

    return NextResponse.json({ liked: true, already_liked: false });
}
