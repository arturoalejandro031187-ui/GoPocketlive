import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { emitBusinessProfileNotification } from '@/lib/notifications/emit';
import { buildFollowEmail } from '@/lib/notifications/templates/base';
import { ensureLiveProfileForStories } from '@/lib/profile/ensureUserProfiles';
import { fireAndForgetRewardsSync } from '@/lib/rewards/sync';
import { notificationAvatarAbsoluteUrl } from '@/lib/notifications/notificationAvatarUrl';

export const dynamic = 'force-dynamic';

/**
 * Seguidores del muro de empresa: tabla `business_profile_follows` (no mezcla con `social_follows` del dueño).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    try {
        const { id: businessId } = await ctx.params;
        const bid = String(businessId || '').trim();
        if (!bid) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

        const db = supabaseAdminLive();
        const { count, error: cErr } = await db
            .from('business_profile_follows')
            .select('follower_id', { count: 'exact', head: true })
            .eq('business_profile_id', bid);

        if (cErr && /relation|does not exist/i.test(cErr.message)) {
            return NextResponse.json({ follower_count: 0, following: false, unavailable: true });
        }
        if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });

        let following = false;
        const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
        if (token) {
            const adminAuth = supabaseAdminAuth();
            const { data: { user } } = await adminAuth.auth.getUser(token);
            if (user) {
                const { data: row } = await db
                    .from('business_profile_follows')
                    .select('follower_id')
                    .eq('business_profile_id', bid)
                    .eq('follower_id', user.id)
                    .maybeSingle();
                following = Boolean(row);
            }
        }

        return NextResponse.json(
            { follower_count: typeof count === 'number' ? count : 0, following },
            { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
        );
    } catch (e) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
    try {
        const { id: businessId } = await ctx.params;
        const bid = String(businessId || '').trim();
        if (!bid) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

        const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
        if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const adminAuth = supabaseAdminAuth();
        const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
        if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const ensured = await ensureLiveProfileForStories(user);
        if (!ensured.ok) {
            return NextResponse.json({ error: ensured.error }, { status: 503 });
        }

        const db = supabaseAdminLive();
        const { data: bp, error: bpErr } = await db
            .from('business_profiles')
            .select('id, owner_id')
            .eq('id', bid)
            .maybeSingle();

        if (bpErr || !bp?.owner_id) {
            return NextResponse.json({ error: 'Perfil de negocio no encontrado' }, { status: 404 });
        }

        const ownerId = String(bp.owner_id);
        if (user.id === ownerId) {
            return NextResponse.json({ error: 'No puedes seguir tu propio negocio' }, { status: 400 });
        }

        const { data: existing } = await db
            .from('business_profile_follows')
            .select('follower_id')
            .eq('business_profile_id', bid)
            .eq('follower_id', user.id)
            .maybeSingle();

        if (existing) {
            const { error: delErr } = await db
                .from('business_profile_follows')
                .delete()
                .eq('business_profile_id', bid)
                .eq('follower_id', user.id);
            if (delErr && !/relation|does not exist/i.test(delErr.message)) {
                return NextResponse.json({ error: delErr.message }, { status: 500 });
            }
            return NextResponse.json({ following: false });
        }

        const { error: insErr } = await db.from('business_profile_follows').insert({
            business_profile_id: bid,
            follower_id: user.id,
        });

        if (insErr) {
            if (/relation|does not exist/i.test(insErr.message)) {
                return NextResponse.json({ error: 'Seguidores por negocio no disponibles aún' }, { status: 503 });
            }
            if (insErr.code === '23505' || /duplicate|unique/i.test(insErr.message || '')) {
                return NextResponse.json({ following: true, already: true });
            }
            return NextResponse.json({ error: insErr.message }, { status: 500 });
        }

        const { data: follower } = await db
            .from('profiles')
            .select('nickname, full_name, avatar_url')
            .eq('id', user.id)
            .maybeSingle();
        const name = String(follower?.full_name || follower?.nickname || '').trim() || 'Alguien';
        const profileUrl = `/perfil/${user.id}`;
        const actorAvatar = follower?.avatar_url
            ? notificationAvatarAbsoluteUrl(String(follower.avatar_url))
            : undefined;

        await emitBusinessProfileNotification({
            businessProfileId: bid,
            ownerUserId: ownerId,
            kind: 'social_follow',
            title: `${name} comenzó a seguir tu negocio`,
            body: 'Toca para ver su perfil',
            linkTo: profileUrl,
            data: {
                follower_id: user.id,
                actor_name: name,
                actor_avatar: actorAvatar,
                follower_name: name,
                message: 'comenzó a seguir tu negocio',
            },
            emailHtml: buildFollowEmail({
                follower_name: name,
                follower_avatar: follower?.avatar_url || undefined,
                profile_url: profileUrl,
            }),
        });

        fireAndForgetRewardsSync(ownerId);

        return NextResponse.json({ following: true });
    } catch (e) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
