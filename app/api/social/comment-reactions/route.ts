import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { emitNotification } from '@/lib/notifications/emit';
import { buildPostNotificationDeepLink } from '@/lib/notifications/postDeepLinkServer';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';
import { ensureLiveProfileForStories } from '@/lib/profile/ensureUserProfiles';

export async function POST(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authErr,
    } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const ensured = await ensureLiveProfileForStories(user);
    if (!ensured.ok) {
        return NextResponse.json({ error: ensured.error }, { status: 503 });
    }

    const { comment_id, emoji = '❤️', business_profile_id } = await req.json();
    if (!comment_id || typeof comment_id !== 'string') {
        return NextResponse.json({ error: 'comment_id required' }, { status: 400 });
    }
    if (comment_id.startsWith('lc-')) {
        return NextResponse.json({ error: 'Este comentario no admite reacciones' }, { status: 400 });
    }

    const db = supabaseAdminLive();

    if (business_profile_id) {
        const { data: bp } = await db.from('business_profiles').select('owner_id').eq('id', business_profile_id).single();
        if (!bp || bp.owner_id !== user.id) {
            return NextResponse.json({ error: 'Unauthorized business profile' }, { status: 403 });
        }
    }

    const { data: commentRow, error: cErr } = await db
        .from('social_comments')
        .select('id, user_id, post_id')
        .eq('id', comment_id)
        .maybeSingle();
    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });
    if (!commentRow) return NextResponse.json({ error: 'Comentario no encontrado' }, { status: 404 });

    let existQ = db
        .from('social_comment_reactions')
        .select('id')
        .eq('comment_id', comment_id)
        .eq('user_id', user.id);
    existQ = business_profile_id
        ? existQ.eq('business_profile_id', business_profile_id)
        : existQ.is('business_profile_id', null);
    const { data: existing } = await existQ.maybeSingle();

    if (existing) {
        const { error: delErr } = await db.from('social_comment_reactions').delete().eq('id', existing.id);
        if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });
        return NextResponse.json({ liked: false });
    }

    const insertPayload = {
        comment_id,
        user_id: user.id,
        business_profile_id: business_profile_id || null,
        emoji,
    };

    let insErr = (await db.from('social_comment_reactions').insert(insertPayload)).error;

    const code = (insErr as { code?: string } | null)?.code;
    const msg = insErr?.message || '';
    if (insErr && (code === '23503' || /foreign key|violates foreign key/i.test(msg))) {
        const again = await ensureLiveProfileForStories(user);
        if (again.ok) {
            insErr = (await db.from('social_comment_reactions').insert(insertPayload)).error;
        }
    }

    if (insErr) {
        const msg2 = insErr.message || '';
        const code2 = (insErr as { code?: string }).code;
        if (code2 === '23505' || /duplicate|unique/i.test(msg2)) {
            return NextResponse.json({ liked: true, already_liked: true });
        }
        if (code2 === '23503' || /foreign key/i.test(msg2)) {
            return NextResponse.json(
                {
                    error:
                        'No se pudo guardar el corazón: tu perfil no está enlazado en el servidor Live. Cierra sesión y entra de nuevo; si sigue igual, en Supabase ejecuta la migración 20260430160000 (quitar FK de user_id en social_comment_reactions).',
                },
                { status: 409 }
            );
        }
        return NextResponse.json({ error: msg2 }, { status: 500 });
    }

    const authorId = (commentRow as { user_id?: string }).user_id;
    const postId = (commentRow as { post_id?: string }).post_id;
    if (authorId && authorId !== user.id) {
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
        const postLink =
            postId && /^[0-9a-f-]{36}$/i.test(postId)
                ? await buildPostNotificationDeepLink(db, postId, { commentId: comment_id })
                : '/';
        await emitNotification({
            recipientId: authorId,
            kind: 'social_comment_like',
            title: `${name} reaccionó a tu comentario`,
            body: `Toca para ver la publicación`,
            linkTo: postLink,
            data: {
                comment_id,
                post_id: postId,
                from_user_id: user.id,
                emoji,
                business_profile_id: business_profile_id || null,
                actor_name: name,
                actor_avatar: actorAvatar || undefined,
            },
        });
    }

    return NextResponse.json({ liked: true, already_liked: false });
}
