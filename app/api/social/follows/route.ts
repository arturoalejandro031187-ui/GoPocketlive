import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { emitNotification } from '@/lib/notifications/emit';
import { buildFollowEmail } from '@/lib/notifications/templates/base';
import { ensureLiveProfileForStories } from '@/lib/profile/ensureUserProfiles';
import { fireAndForgetRewardsSync } from '@/lib/rewards/sync';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';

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

    const { target_id } = await req.json();
    if (!target_id) return NextResponse.json({ error: 'target_id required' }, { status: 400 });
    if (target_id === user.id) return NextResponse.json({ error: 'Cannot follow yourself' }, { status: 400 });

    const db = supabaseAdminLive();
    const { data: existing } = await db
        .from('social_follows')
        .select('follower_id')
        .eq('follower_id', user.id)
        .eq('following_id', target_id)
        .maybeSingle();

    if (existing) {
        await db.from('social_follows').delete()
            .eq('follower_id', user.id).eq('following_id', target_id);
        return NextResponse.json({ following: false });
    } else {
        await db.from('social_follows').insert({ follower_id: user.id, following_id: target_id });
        const { data: follower } = await db
            .from('profiles')
            .select('nickname, full_name, avatar_url')
            .eq('id', user.id)
            .maybeSingle();
        const name = follower?.full_name || follower?.nickname || 'Alguien';
        const actorAvatar = follower?.avatar_url ? notificationAvatarAbsoluteUrl(String(follower.avatar_url)) : undefined;
        await emitNotification({
            recipientId: target_id,
            kind: 'social_follow',
            title: `${name} comenzó a seguirte`,
            body: `Toca para ver su perfil`,
            linkTo: `/perfil/${user.id}`,
            data: {
                follower_id: user.id,
                actor_name: name,
                actor_avatar: actorAvatar,
            },
            emailHtml: buildFollowEmail({
                follower_name: name,
                follower_avatar: follower?.avatar_url || undefined,
                profile_url: `/perfil/${user.id}`,
            }),
        });
        fireAndForgetRewardsSync(target_id);
        return NextResponse.json({ following: true });
    }
}

function normUuidKey(s: string) {
    return String(s || '')
        .trim()
        .toLowerCase()
        .replace(/-/g, '');
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const target_id = searchParams.get('target_id')?.trim();
    const viewerParam = searchParams.get('viewer_id')?.trim() || null;
    if (!target_id) return NextResponse.json({ error: 'target_id required' }, { status: 400 });

    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace(/^Bearer\s+/i, '')?.trim();
    let authUserId: string | null = null;
    if (token) {
        const adminAuth = supabaseAdminAuth();
        const { data: authData, error: authErr } = await adminAuth.auth.getUser(token);
        if (!authErr && authData?.user?.id) authUserId = authData.user.id;
    }
    /** La sesión manda: evita race en cliente (primera petición sin viewer_id) y parámetros incoherentes. */
    let effectiveViewerId: string | null = authUserId || viewerParam;
    if (authUserId && viewerParam && normUuidKey(viewerParam) !== normUuidKey(authUserId)) {
        effectiveViewerId = authUserId;
    }

    const includePreview = searchParams.get('include_preview') === 'followers';
    const previewLimitRaw = parseInt(searchParams.get('preview_limit') || '12', 10);
    const previewLimit = Number.isFinite(previewLimitRaw) ? Math.min(24, Math.max(1, previewLimitRaw)) : 12;

    const db = supabaseAdminLive();
    const viewingOwnProfile = Boolean(
        effectiveViewerId && normUuidKey(effectiveViewerId) === normUuidKey(target_id)
    );
    const [followersRes, followingRes, amIFollowingRes, previewRowsRes] = await Promise.all([
        db.from('social_follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', target_id),
        db.from('social_follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', target_id),
        effectiveViewerId && !viewingOwnProfile
            ? db
                  .from('social_follows')
                  .select('follower_id')
                  .eq('follower_id', effectiveViewerId)
                  .eq('following_id', target_id)
                  .maybeSingle()
            : Promise.resolve({ data: null }),
        includePreview
            ? db
                  .from('social_follows')
                  .select('follower_id, created_at')
                  .eq('following_id', target_id)
                  .order('created_at', { ascending: false })
                  .limit(previewLimit)
            : Promise.resolve({ data: null as any }),
    ]);

    let followers_preview: Array<{ id: string; full_name: string | null; nickname: string | null; avatar_url: string | null }> | undefined;
    if (includePreview) {
        const rows = (previewRowsRes as { data: { follower_id: string }[] | null }).data || [];
        const ids = rows.map((r) => r.follower_id).filter(Boolean);
        if (ids.length === 0) {
            followers_preview = [];
        } else {
            const adminAuth = supabaseAdminAuth();
            const { data: profsAuth } = await adminAuth
                .from('profiles')
                .select('id, full_name, nickname, avatar_url')
                .in('id', ids);
            const map: Record<string, { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null }> =
                Object.fromEntries((profsAuth || []).map((p: any) => [p.id, p]));
            const missing = ids.filter((id) => !map[id]);
            if (missing.length) {
                const { data: profsLive } = await db
                    .from('profiles')
                    .select('id, full_name, nickname, avatar_url')
                    .in('id', missing);
                for (const p of profsLive || []) {
                    map[(p as any).id] = p as any;
                }
            }
            followers_preview = ids.map((id) => map[id]).filter(Boolean) as typeof followers_preview;
        }
    }

    return NextResponse.json(
        {
            followers: followersRes.count ?? 0,
            following: followingRes.count ?? 0,
            am_i_following: !!(amIFollowingRes as any).data,
            ...(includePreview ? { followers_preview: followers_preview ?? [] } : {}),
        },
        { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
}
