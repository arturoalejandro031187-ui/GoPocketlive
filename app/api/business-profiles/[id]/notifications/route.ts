import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

function asObj(v: unknown): Record<string, unknown> {
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
    if (typeof v === 'string' && v.trim()) {
        try {
            const p = JSON.parse(v) as unknown;
            if (p && typeof p === 'object' && !Array.isArray(p)) return p as Record<string, unknown>;
        } catch {
            /* noop */
        }
    }
    return {};
}

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: businessId } = await params;
    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get('limit') || '30');

    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();

    // Verify ownership
    const { data: business, error: bizErr } = await db
        .from('business_profiles')
        .select('owner_id, handle')
        .eq('id', businessId)
        .single();

    if (bizErr || !business) return NextResponse.json({ error: 'Perfil de negocio no encontrado' }, { status: 404 });
    if (business.owner_id !== user.id) return NextResponse.json({ error: 'No autorizado para ver estas notificaciones' }, { status: 403 });

    const { data: rows, error: notifErr } = await db
        .from('business_notifications')
        .select('*', { count: 'exact' })
        .eq('business_profile_id', businessId)
        .order('created_at', { ascending: false })
        .limit(limit);

    if (notifErr) return NextResponse.json({ error: notifErr.message }, { status: 500 });

    const unreadCountRes = await db
        .from('business_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('business_profile_id', businessId)
        .eq('is_read', false);

    const list = (rows || []) as Record<string, unknown>[];
    const profileIds = new Set<string>();
    const businessActorIds = new Set<string>();
    for (const r of list) {
        const merged = { ...asObj(r.payload), ...asObj(r.data) };
        const uid = String(merged.user_id || '').trim();
        const followerOnly = String(merged.follower_id || '').trim();
        const bid = String(merged.business_profile_id || '').trim();
        if (uid) profileIds.add(uid);
        if (followerOnly) profileIds.add(followerOnly);
        if (bid) businessActorIds.add(bid);
    }

    const profileBy: Record<string, { name: string; avatar: string }> = {};
    const businessBy: Record<string, { name: string; avatar: string }> = {};
    if (profileIds.size > 0) {
        const { data: profs } = await db
            .from('profiles')
            .select('id, full_name, nickname, avatar_url')
            .in('id', [...profileIds]);
        for (const p of profs || []) {
            const id = String((p as { id: string }).id);
            profileBy[id] = {
                name: String((p as { full_name?: string; nickname?: string }).full_name || (p as { nickname?: string }).nickname || '').trim(),
                avatar: String((p as { avatar_url?: string }).avatar_url || '').trim(),
            };
        }
    }
    if (businessActorIds.size > 0) {
        const { data: bp } = await db
            .from('business_profiles')
            .select('id, name, avatar_url')
            .in('id', [...businessActorIds]);
        for (const b of bp || []) {
            const id = String((b as { id: string }).id);
            businessBy[id] = {
                name: String((b as { name?: string }).name || '').trim(),
                avatar: String((b as { avatar_url?: string }).avatar_url || '').trim(),
            };
        }
    }

    const businessHandle = String((business as { handle?: string }).handle || '').replace(/^@+/, '').trim();
    const normalized = list.map((r) => {
        const merged = { ...asObj(r.payload), ...asObj(r.data) };
        const actorBusinessId = String(merged.business_profile_id || '').trim();
        const actorUserId = String(merged.user_id || merged.follower_id || '').trim();
        const fallbackActor = actorBusinessId ? businessBy[actorBusinessId] : profileBy[actorUserId];

        const actorName =
            String(merged.actor_name || merged.user_name || fallbackActor?.name || '').trim() || 'Alguien';
        const actorAvatar =
            String(merged.actor_avatar || merged.user_avatar || fallbackActor?.avatar || '').trim() || null;
        const message =
            String(merged.message || merged.comment_snippet || merged.post_snippet || 'interactuó con tu negocio').trim();
        const postId = String(merged.post_id || '').trim();
        const dataLink = String(merged.link_to || '').trim();
        const followerId = String(merged.follower_id || '').trim();
        const rowType = String(r.type || '').trim();
        let linkTo = '';
        if (businessHandle && postId) {
            linkTo = `/negocio/${encodeURIComponent(businessHandle)}?post=${encodeURIComponent(postId)}`;
        } else if (dataLink) {
            linkTo = dataLink;
        } else if (
            followerId &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(followerId) &&
            (rowType === 'social_follow' || String(merged.kind || '').trim() === 'social_follow')
        ) {
            linkTo = `/perfil/${encodeURIComponent(followerId)}`;
        }

        const title = String(merged.title || `${actorName} ${message}`).trim();

        return {
            id: String(r.id),
            type: String(r.type || 'notification'),
            title,
            body:
                String(merged.body || merged.comment_snippet || merged.post_snippet || '').trim() || null,
            data: {
                ...merged,
                actor_name: actorName,
                actor_avatar: actorAvatar,
            },
            link_to: linkTo || null,
            is_read: r.is_read === true,
            created_at: String(r.created_at || ''),
        };
    });

    return NextResponse.json({ 
        rows: normalized, 
        unread_count: unreadCountRes.count || 0 
    });
}
