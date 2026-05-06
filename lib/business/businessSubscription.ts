import type { SupabaseClient } from '@supabase/supabase-js';

export type BusinessPostAudience = 'public' | 'followers' | 'subscribers';
export type SubscriptionPlanInterval = 'daily' | 'weekly' | 'monthly' | 'six_months';

export function addIntervalToEnd(start: Date, interval: SubscriptionPlanInterval): Date {
    const d = new Date(start.getTime());
    switch (interval) {
        case 'daily':
            d.setUTCDate(d.getUTCDate() + 1);
            return d;
        case 'weekly':
            d.setUTCDate(d.getUTCDate() + 7);
            return d;
        case 'monthly':
            d.setUTCMonth(d.getUTCMonth() + 1);
            return d;
        case 'six_months':
            d.setUTCMonth(d.getUTCMonth() + 6);
            return d;
        default:
            d.setUTCMonth(d.getUTCMonth() + 1);
            return d;
    }
}

export async function userFollowsUserId(
    db: SupabaseClient,
    followerId: string,
    followingId: string
): Promise<boolean> {
    const { data } = await db
        .from('social_follows')
        .select('follower_id')
        .eq('follower_id', followerId)
        .eq('following_id', followingId)
        .maybeSingle();
    return Boolean(data);
}

/** Seguidor del muro de un negocio concreto (`business_profile_follows`). */
export async function userFollowsBusinessProfile(
    db: SupabaseClient,
    followerId: string,
    businessProfileId: string
): Promise<boolean> {
    try {
        const { data } = await db
            .from('business_profile_follows')
            .select('follower_id')
            .eq('follower_id', followerId)
            .eq('business_profile_id', businessProfileId)
            .maybeSingle();
        return Boolean(data);
    } catch {
        return false;
    }
}

export async function getActiveUserProfileSubscription(
    db: SupabaseClient,
    profileUserId: string,
    subscriberUserId: string
): Promise<{ ends_at: string } | null> {
    const nowIso = new Date().toISOString();
    const { data } = await db
        .from('user_profile_subscriptions')
        .select('ends_at')
        .eq('profile_user_id', profileUserId)
        .eq('subscriber_user_id', subscriberUserId)
        .eq('status', 'active')
        .gt('ends_at', nowIso)
        .maybeSingle();
    return data?.ends_at ? { ends_at: String(data.ends_at) } : null;
}

export async function getActiveBusinessSubscription(
    db: SupabaseClient,
    businessProfileId: string,
    subscriberUserId: string
): Promise<{ ends_at: string } | null> {
    const nowIso = new Date().toISOString();
    const { data } = await db
        .from('business_profile_subscriptions')
        .select('ends_at')
        .eq('business_profile_id', businessProfileId)
        .eq('subscriber_user_id', subscriberUserId)
        .eq('status', 'active')
        .gt('ends_at', nowIso)
        .maybeSingle();
    return data?.ends_at ? { ends_at: String(data.ends_at) } : null;
}

/** Fila de post con campos mínimos para filtrar por audiencia. */
export type PostAudienceRow = {
    business_profile_id?: string | null;
    post_audience?: string | null;
    user_id?: string | null;
};

/**
 * ¿Puede el visitante ver este post de negocio?
 * @param businessOwnerId owner_id del negocio (dueño del muro)
 */
export function canViewerSeeBusinessPost(
    row: PostAudienceRow,
    opts: {
        viewerUserId: string | null;
        businessOwnerId: string;
        isFollower: boolean;
        isSubscriber: boolean;
        isBusinessOwner: boolean;
    }
): boolean {
    const bp = row.business_profile_id;
    if (!bp) return true;
    const aud = (row.post_audience || 'public') as BusinessPostAudience;
    if (opts.isBusinessOwner) return true;
    if (aud === 'public' || !aud) return true;
    if (aud === 'followers') {
        return Boolean(opts.viewerUserId && opts.isFollower);
    }
    if (aud === 'subscribers') {
        return Boolean(opts.viewerUserId && opts.isSubscriber);
    }
    return true;
}

/** Muro de un negocio: filtra por seguidor / suscriptor / dueño. */
export async function filterBusinessWallPostsForViewer<T extends PostAudienceRow>(
    db: SupabaseClient,
    rows: T[],
    viewerUserId: string | null,
    businessProfileId: string,
    ownerId: string
): Promise<T[]> {
    const isOwner = Boolean(viewerUserId && ownerId && viewerUserId === ownerId);
    let isFollower = false;
    let isSubscriber = false;
    if (viewerUserId && !isOwner) {
        isFollower = await userFollowsBusinessProfile(db, viewerUserId, businessProfileId);
        isSubscriber = Boolean(await getActiveBusinessSubscription(db, businessProfileId, viewerUserId));
    }
    return rows.filter((r) =>
        canViewerSeeBusinessPost(r, {
            viewerUserId,
            businessOwnerId: ownerId,
            isFollower,
            isSubscriber,
            isBusinessOwner: isOwner,
        })
    );
}

export type FilterGlobalBusinessPostsOptions = {
    /**
     * Superficie tipo «Explorar» (feed social / discover): las publicaciones de empresa con audiencia pública
     * no se mezclan con todo el mundo; solo quien sigue el negocio, está suscrito o es el dueño las ve.
     * El muro público (`mode=global`) no activa esta regla.
     */
    requireFollowOrSubscriptionForPublicBusiness?: boolean;
};

/** Feed global / explore: excluye posts de negocio no visibles para el visitante. */
export async function filterGlobalBusinessPostsForViewer<T extends PostAudienceRow>(
    db: SupabaseClient,
    rows: T[],
    viewerUserId: string | null,
    opts?: FilterGlobalBusinessPostsOptions
): Promise<T[]> {
    const bizIds = [
        ...new Set(rows.map((r) => r.business_profile_id).filter((id): id is string => Boolean(id))),
    ];

    // ── Filtro 1: posts de empresa ────────────────────────────────────────────
    let afterBizFilter: T[] = rows;
    if (bizIds.length > 0) {
        const { data: bps } = await db.from('business_profiles').select('id, owner_id').in('id', bizIds);
        const ownerByBiz: Record<string, string> = {};
        for (const b of bps || []) {
            ownerByBiz[String((b as { id: string }).id)] = String((b as { owner_id: string }).owner_id);
        }

        const nowIso = new Date().toISOString();
        let subBiz = new Set<string>();
        const followsBusinessProfiles = new Set<string>();
        if (viewerUserId) {
            const { data: subs } = await db
                .from('business_profile_subscriptions')
                .select('business_profile_id')
                .eq('subscriber_user_id', viewerUserId)
                .eq('status', 'active')
                .gt('ends_at', nowIso)
                .in('business_profile_id', bizIds);
            subBiz = new Set((subs || []).map((s: { business_profile_id: string }) => s.business_profile_id));

            if (bizIds.length > 0) {
                try {
                    const { data: bizFols } = await db
                        .from('business_profile_follows')
                        .select('business_profile_id')
                        .eq('follower_id', viewerUserId)
                        .in('business_profile_id', bizIds);
                    for (const f of bizFols || []) {
                        followsBusinessProfiles.add(String((f as { business_profile_id: string }).business_profile_id));
                    }
                } catch {
                    /* tabla puede no existir en entornos antiguos */
                }
            }
        }

        const strictPublicBiz = Boolean(opts?.requireFollowOrSubscriptionForPublicBusiness);

        afterBizFilter = rows.filter((r) => {
            const bp = r.business_profile_id;
            if (!bp) return true;
            const owner = ownerByBiz[bp];
            if (!owner) return true;
            const aud = (r.post_audience || 'public') as BusinessPostAudience;
            if (aud === 'public' || !aud) {
                if (!strictPublicBiz) return true;
                if (!viewerUserId) return false;
                if (viewerUserId === owner) return true;
                return followsBusinessProfiles.has(bp) || subBiz.has(bp);
            }
            if (!viewerUserId) return false;
            if (viewerUserId === owner) return true;
            if (aud === 'followers') return followsBusinessProfiles.has(bp);
            if (aud === 'subscribers') return subBiz.has(bp);
            return true;
        });
    }

    // ── Filtro 2: posts personales con audiencia restringida ──────────────────
    // Posts personales (sin business_profile_id) con post_audience != 'public'
    // que se colaron al feed global deben filtrarse por seguidor/suscriptor.
    const restrictedPersonal = afterBizFilter.filter(
        (r) => !r.business_profile_id && r.post_audience && r.post_audience !== 'public'
    );
    if (restrictedPersonal.length === 0) return afterBizFilter;

    const personalAuthorIds = [...new Set(
        restrictedPersonal.map((r) => r.user_id).filter((id): id is string => Boolean(id))
    )];

    const nowIso2 = new Date().toISOString();
    const followsPersonal = new Set<string>();
    const subsPersonal = new Set<string>();

    if (viewerUserId && personalAuthorIds.length > 0) {
        const [{ data: fols }, { data: subs }] = await Promise.all([
            db.from('social_follows')
                .select('following_id')
                .eq('follower_id', viewerUserId)
                .in('following_id', personalAuthorIds),
            db.from('user_profile_subscriptions')
                .select('profile_user_id')
                .eq('subscriber_user_id', viewerUserId)
                .eq('status', 'active')
                .gt('ends_at', nowIso2)
                .in('profile_user_id', personalAuthorIds),
        ]);
        for (const f of fols || []) followsPersonal.add(String((f as any).following_id));
        for (const s of subs || []) subsPersonal.add(String((s as any).profile_user_id));
    }

    return afterBizFilter.filter((r) => {
        if (r.business_profile_id) return true; // ya filtrado arriba
        const aud = r.post_audience;
        if (!aud || aud === 'public') return true;
        const author = r.user_id;
        if (!author) return true;
        if (viewerUserId === author) return true; // el propio autor
        if (!viewerUserId) return false;
        if (aud === 'followers') return followsPersonal.has(author);
        if (aud === 'subscribers') return subsPersonal.has(author);
        return true;
    });
}
