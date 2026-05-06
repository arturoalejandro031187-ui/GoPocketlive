import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { mergeLiveAuthProfilesPreferNewest } from '@/lib/creator/mergeProfileRows';
import { isProfileUuid, resolveProfileUserIdFromSlug } from '@/lib/social/resolveProfileSlug';
import { fetchPublicCommunityIds, applyPostCommunityVisibilityFilter } from '@/lib/communities/publicIds';
import {
    getCommunityMembership,
    canPostOrCommentInCommunity,
    canViewCommunityWall,
} from '@/lib/communities/membership';
import { enrichPostsWithLiveSessionReplay } from '@/lib/social/enrichPostsWithLiveSessionReplay';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import {
    parseActingBusinessProfileIdFromSearchParams,
    socialReactionMatchesViewer,
} from '@/lib/social/socialReactionViewer';
import {
    filterGlobalBusinessPostsForViewer,
    getActiveBusinessSubscription,
    userFollowsUserId,
    userFollowsBusinessProfile,
} from '@/lib/business/businessSubscription';
import { persistSocialPostLinkPreview } from '@/lib/link-preview/persistSocialPostLinkPreview';
import { attachUserVideoStatsToPosts } from '@/lib/social/userVideoStatsForPosts';
import { fireAndForgetRewardsSync } from '@/lib/rewards/sync';

export const dynamic = 'force-dynamic';

function businessPostAvatarRingKey(bp: { avatar_ring_color?: string | null } | null | undefined) {
    return normalizeAvatarRingColor(bp?.avatar_ring_color ?? 'pink');
}

const PROFILE_FIELDS_FOR_POSTS = 'id, full_name, nickname, avatar_url, avatar_ring_color, updated_at';

/** Mismo live_session_id no debe repetirse en el muro (varias filas por bug de ensure). */
function dedupeSocialPostsByLiveSessionId<T extends { live_session_id?: string | null }>(rows: T[]): T[] {
    const seenLive = new Set<string>();
    const out: T[] = [];
    for (const row of rows) {
        const lid = row.live_session_id != null && String(row.live_session_id).trim() !== ''
            ? String(row.live_session_id)
            : '';
        if (!lid) {
            out.push(row);
            continue;
        }
        if (seenLive.has(lid)) continue;
        seenLive.add(lid);
        out.push(row);
    }
    return out;
}

/**
 * Los posts viven en Live pero los datos de perfil pueden estar incompletos en Auth o en Live;
 * fusionamos como en GET /api/profile para que avatar_ring_color y avatar_url sean por usuario reales.
 */
async function profileMapMergedForUserIds(userIds: string[]): Promise<Record<string, Record<string, unknown>>> {
    const ids = [...new Set(userIds.map((id) => String(id).trim()).filter(Boolean))];
    if (ids.length === 0) return {};
    const authAdmin = supabaseAdminAuth();
    const liveAdmin = supabaseAdminLive();
    const [{ data: authRows }, { data: liveRows }] = await Promise.all([
        authAdmin.from('profiles').select(PROFILE_FIELDS_FOR_POSTS).in('id', ids),
        liveAdmin.from('profiles').select(PROFILE_FIELDS_FOR_POSTS).in('id', ids),
    ]);
    const authByLower = Object.fromEntries((authRows || []).map((p: { id: string }) => [String(p.id).toLowerCase(), p]));
    const liveByLower = Object.fromEntries((liveRows || []).map((p: { id: string }) => [String(p.id).toLowerCase(), p]));
    const out: Record<string, Record<string, unknown>> = {};
    for (const rawId of ids) {
        const k = String(rawId).toLowerCase();
        const merged = mergeLiveAuthProfilesPreferNewest(liveByLower[k], authByLower[k]);
        if (merged && Object.keys(merged).length > 0) {
            out[k] = merged as Record<string, unknown>;
        }
    }
    return out;
}

function selectPostFields(
    includeWallColumn: boolean,
    includeCommunityJoin: boolean,
    includeLiveSession: boolean,
    includePostAudience = true,
    includeLinkPreview = true,
    includeProfilePinColumns = true
) {
    const wall = includeWallColumn ? ', profile_wall_only' : '';
    const comm = includeCommunityJoin ? ', community_id, communities ( id, name, privacy )' : ', community_id';
    const live = includeLiveSession ? ', live_session_id' : '';
    const aud = includePostAudience ? ', post_audience' : '';
    const lp = includeLinkPreview ? ', link_preview' : '';
    const lpNested = includeLinkPreview ? ', link_preview' : '';
    const pin = includeProfilePinColumns ? ', is_pinned_to_profile, pinned_to_profile_at' : '';
    return `
            id, body, images, created_at, updated_at, user_id, is_share, shared_post_id, share_count, business_profile_id, fake_reactions${lp}${aud}${wall}${comm}${live}${pin},
            social_reactions ( id, emoji, user_id, business_profile_id ),
            social_comments ( id, business_profile_id ),
            shared_post:shared_post_id ( id, body, images, created_at, user_id, business_profile_id, fake_reactions${lpNested}, profiles(nickname, full_name, avatar_url, avatar_ring_color) )
        `;
}

function isWallColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('profile_wall_only') || (m.includes('column') && m.includes('does not exist'));
}

function isCommunityJoinError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('community_id') || m.includes('communities') || m.includes('relation') || m.includes('does not exist');
}

/** Filtro .is('community_id', null) en perfiles cuando la columna aún no existe en BD antigua */
function isCommunityIdFilterError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('community_id') && (m.includes('does not exist') || m.includes('column'));
}

function isStatusColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('status') || (m.includes('column') && m.includes('does not exist'));
}

function isLiveSessionColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('live_session_id') || (m.includes('column') && m.includes('does not exist'));
}

function isPostAudienceColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('post_audience');
}

function isLinkPreviewColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return m.includes('link_preview');
}

function isPinnedProfileColumnError(err: { message?: string } | null) {
    const m = (err?.message || '').toLowerCase();
    return (
        m.includes('is_pinned_to_profile') ||
        m.includes('pinned_to_profile_at') ||
        (m.includes('column') && m.includes('does not exist') && m.includes('pin'))
    );
}

/** Comentarios en posts de live: el máximo entre filas en social_comments y mensajes en el chat de la sala */
async function mergeLiveChatCountsForPosts(
    db: ReturnType<typeof supabaseAdminLive>,
    posts: Array<{ live_session_id?: string | null; comment_count?: number }>
) {
    const liveIds = [...new Set(posts.map((p) => p.live_session_id).filter(Boolean) as string[])];
    if (liveIds.length === 0) return posts;
    const pairs = await Promise.all(
        liveIds.map(async (sid) => {
            const { count } = await db
                .from('live_chat_messages')
                .select('*', { count: 'exact', head: true })
                .eq('session_id', sid);
            return [sid, count ?? 0] as const;
        })
    );
    const map = Object.fromEntries(pairs) as Record<string, number>;
    return posts.map((p) => {
        const sid = p.live_session_id;
        if (!sid) return p;
        return {
            ...p,
            comment_count: Math.max(p.comment_count ?? 0, map[sid] ?? 0),
        };
    });
}

/** Transforma filas de `social_posts` al formato del cliente (reacciones, perfiles, negocios). */
async function enrichSocialPostRowsFromQuery(
    db: ReturnType<typeof supabaseAdminLive>,
    rows: any[],
    currentUserId: string | null,
    pageLimit: number,
    actingBusinessProfileId: string | null = null,
    hasMoreOverride: boolean | null = null
): Promise<{ posts: any[]; hasMore: boolean }> {
    if (!rows?.length) return { posts: [], hasMore: false };

    const userIds = new Set<string>();
    const businessIds = new Set<string>();
    rows.forEach((p: any) => {
        if (p.user_id) userIds.add(p.user_id);
        if (p.business_profile_id) businessIds.add(p.business_profile_id);
        const sp = p.shared_post;
        if (sp?.user_id) userIds.add(sp.user_id);
        if (sp?.business_profile_id) businessIds.add(sp.business_profile_id);
    });
    const profileMap = await profileMapMergedForUserIds(Array.from(userIds));

    const { data: bRows } = await db
        .from('business_profiles')
        .select('id, name, handle, avatar_url, avatar_ring_color')
        .in('id', Array.from(businessIds));
    const businessMap = Object.fromEntries((bRows || []).map((b) => [b.id, b]));

    const postsRaw = rows.map((p: any) => {
        const comm = p.communities;
        const communitySnippet =
            comm && typeof comm === 'object' && !Array.isArray(comm)
                ? { id: comm.id, name: comm.name, privacy: comm.privacy }
                : Array.isArray(comm) && comm[0]
                  ? { id: comm[0].id, name: comm[0].name, privacy: comm[0].privacy }
                  : null;

        const bp = p.business_profile_id ? businessMap[p.business_profile_id] : null;
        const sharedBp = (p.shared_post?.business_profile_id && businessMap[p.shared_post.business_profile_id]) || null;

        const getProfile = (userId: string | null, businessProfile: any | null) => {
            if (businessProfile) {
                return {
                    full_name: businessProfile.name,
                    nickname: businessProfile.handle,
                    avatar_url: businessProfile.avatar_url,
                    avatar_ring_color: businessPostAvatarRingKey(businessProfile),
                    is_business: true,
                };
            }
            return (
                (userId && profileMap[String(userId).toLowerCase()]) || {
                    full_name: 'Desconocido',
                    nickname: 'user',
                    avatar_url: null,
                    avatar_ring_color: null,
                }
            );
        };

        return {
            ...p,
            communities: communitySnippet,
            profiles: getProfile(p.user_id, bp),
            reaction_count: (p.social_reactions?.length ?? 0) + (p.fake_reactions || 0),
            comment_count: p.social_comments?.length ?? 0,
            liked_by_me: currentUserId
                ? (p.social_reactions || []).some((r: any) =>
                      socialReactionMatchesViewer(r, currentUserId, actingBusinessProfileId)
                  )
                : false,
            social_reactions: undefined,
            social_comments: undefined,
            shared_post: p.shared_post
                ? {
                      ...p.shared_post,
                      profiles: getProfile(p.shared_post.user_id, sharedBp),
                  }
                : null,
        };
    });

    const mergedCounts = await mergeLiveChatCountsForPosts(db, postsRaw);
    const postsReplay = await enrichPostsWithLiveSessionReplay(db, mergedCounts);
    let posts = postsReplay;
    try {
        posts = await attachUserVideoStatsToPosts(db, postsReplay);
    } catch (e) {
        console.warn('[enrichSocialPostRowsFromQuery] attachUserVideoStatsToPosts', e);
    }
    const hasMore = hasMoreOverride != null ? hasMoreOverride : posts.length === pageLimit;
    return { posts, hasMore };
}

// GET /api/social/posts — Feed paginado
export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const actingBusinessProfileId = parseActingBusinessProfileIdFromSearchParams(searchParams);
    const page = parseInt(searchParams.get('page') || '0');
    const mode = searchParams.get('mode') || 'explore';
    const profileUserId = searchParams.get('userId');
    const limit = 12;
    const from = page * limit;

    const globalHomeFeed = mode === 'global' || mode === 'home';
    /** Explore / feed social (no muro global): negocios «públicos» solo si el visitante sigue o está suscrito. */
    const exploreDiscoverSurface = !globalHomeFeed && !profileUserId && mode !== 'feed';
    const excludeProfileWallOnly = !profileUserId && !globalHomeFeed;
    /** Mezclar posts de comunidades públicas en muro global y en explore/feed */
    const mixPublicCommunityPosts = !profileUserId;
    /** Solo publicaciones con al menos una imagen/archivo en `images` (galería / pestaña Fotos). */
    const hasImagesOnly =
        searchParams.get('has_images') === '1' || searchParams.get('has_images') === 'true';

    const db = supabaseAdminLive();

    /** Muro del grupo (tipo Facebook): solo posts de esa comunidad; no mezclar con perfiles */
    const communityFeedRaw =
        searchParams.get('community_id')?.trim() || searchParams.get('communityId')?.trim() || '';
    if (communityFeedRaw) {
        if (profileUserId) {
            return NextResponse.json({ error: 'No uses userId y community_id en la misma petición' }, { status: 400 });
        }
        const communityFeedId = /^[0-9a-f-]{36}$/i.test(communityFeedRaw)
            ? communityFeedRaw.toLowerCase()
            : null;
        if (!communityFeedId) {
            return NextResponse.json({ error: 'community_id inválido' }, { status: 400 });
        }

        let currentUserId: string | null = null;
        const authHeader = req.headers.get('authorization');
        const token = authHeader?.replace('Bearer ', '');
        if (token) {
            try {
                const adminAuth = supabaseAdminAuth();
                const {
                    data: { user },
                } = await adminAuth.auth.getUser(token);
                if (user) currentUserId = user.id;
            } catch {
                /* ignore */
            }
        }

        const { data: comm, error: commErr } = await db
            .from('communities')
            .select('id, privacy, name')
            .eq('id', communityFeedId)
            .maybeSingle();
        if (commErr) return NextResponse.json({ error: commErr.message }, { status: 500 });
        if (!comm) return NextResponse.json({ error: 'Comunidad no encontrada' }, { status: 404 });

        const privacy = comm.privacy === 'private' ? 'private' : 'public';
        const m = currentUserId ? await getCommunityMembership(db as any, communityFeedId, currentUserId) : null;
        if (!canViewCommunityWall(m, privacy)) {
            return NextResponse.json(
                { error: 'No tienes acceso a las publicaciones de esta comunidad.' },
                { status: 403 }
            );
        }

        const runCommunityQuery = async (
            includeWallColumn: boolean,
            tryCommunityJoin: boolean,
            tryLiveSession: boolean,
            includePostAudience: boolean,
            includeLinkPreview: boolean
        ) => {
            let q = db
                .from('social_posts')
                .select(
                    selectPostFields(
                        includeWallColumn,
                        tryCommunityJoin,
                        tryLiveSession,
                        includePostAudience,
                        includeLinkPreview,
                        false
                    )
                )
                .eq('community_id', communityFeedId)
                .or('status.eq.approved,status.is.null');
            if (hasImagesOnly) q = q.not('images', 'eq', '{}');
            return await q.order('created_at', { ascending: false }).range(from, from + limit - 1);
        };

        let cw = true;
        let cj = true;
        let cl = true;
        let cpa = true;
        let clp = true;
        let { data: cData, error: cError } = await runCommunityQuery(cw, cj, cl, cpa, clp);
        if (cError && isLinkPreviewColumnError(cError)) {
            clp = false;
            ({ data: cData, error: cError } = await runCommunityQuery(cw, cj, cl, cpa, clp));
        }
        if (cError && isPostAudienceColumnError(cError)) {
            cpa = false;
            ({ data: cData, error: cError } = await runCommunityQuery(cw, cj, cl, cpa, clp));
        }
        if (cError && isCommunityJoinError(cError)) {
            cj = false;
            ({ data: cData, error: cError } = await runCommunityQuery(cw, cj, cl, cpa, clp));
        }
        if (cError && isWallColumnError(cError)) {
            cw = false;
            ({ data: cData, error: cError } = await runCommunityQuery(cw, cj, cl, cpa, clp));
        }
        if (cError && isCommunityJoinError(cError)) {
            cj = false;
            ({ data: cData, error: cError } = await runCommunityQuery(cw, cj, cl, cpa, clp));
        }
        if (cError && isLiveSessionColumnError(cError)) {
            cl = false;
            ({ data: cData, error: cError } = await runCommunityQuery(cw, cj, cl, cpa, clp));
        }
        if (cError) return NextResponse.json({ error: cError.message }, { status: 500 });
        if (!cData?.length) {
            return NextResponse.json({ posts: [], hasMore: false });
        }

        const userIds = new Set<string>();
        const businessIds = new Set<string>();
        (cData || []).forEach((p: any) => {
            if (p.user_id) userIds.add(p.user_id);
            if (p.business_profile_id) businessIds.add(p.business_profile_id);
            if (p.shared_post?.user_id) userIds.add(p.shared_post.user_id);
            if (p.shared_post?.business_profile_id) businessIds.add(p.shared_post.business_profile_id);
        });
        const profileMap = await profileMapMergedForUserIds(Array.from(userIds));
        
        // Fetch business profiles info
        const { data: businessMapRows } = await db
            .from('business_profiles')
            .select('id, name, handle, avatar_url, avatar_ring_color')
            .in('id', Array.from(businessIds));
        const businessMap = Object.fromEntries((businessMapRows || []).map(b => [b.id, b]));

        const postsRaw = (cData || []).map((p: any) => {
            const comm = p.communities;
            const communitySnippet =
                comm && typeof comm === 'object' && !Array.isArray(comm)
                    ? { id: comm.id, name: comm.name, privacy: comm.privacy }
                    : Array.isArray(comm) && comm[0]
                      ? { id: comm[0].id, name: comm[0].name, privacy: comm[0].privacy }
                      : { id: communityFeedId, name: (comm as { name?: string }).name || 'Comunidad', privacy };

            const bp = p.business_profile_id ? businessMap[p.business_profile_id] : null;
            const sharedBp = (p.shared_post?.business_profile_id && businessMap[p.shared_post.business_profile_id]) || null;

            return {
                ...p,
                communities: communitySnippet,
                profiles: bp ? {
                    full_name: bp.name,
                    nickname: bp.handle,
                    avatar_url: bp.avatar_url,
                    avatar_ring_color: businessPostAvatarRingKey(bp),
                    is_business: true
                } : (profileMap[String(p.user_id).toLowerCase()] || {
                    full_name: 'Desconocido',
                    nickname: 'user',
                    avatar_url: null,
                    avatar_ring_color: null,
                }),
                reaction_count: (p.social_reactions?.length ?? 0) + (p.fake_reactions || 0),
                comment_count: p.social_comments?.length ?? 0,
                liked_by_me: currentUserId
                    ? (p.social_reactions || []).some((r: any) =>
                          socialReactionMatchesViewer(r, currentUserId, actingBusinessProfileId)
                      )
                    : false,
                social_reactions: undefined,
                social_comments: undefined,
                shared_post: p.shared_post ? {
                    ...p.shared_post,
                    profiles: sharedBp ? {
                        full_name: sharedBp.name,
                        nickname: sharedBp.handle,
                        avatar_url: sharedBp.avatar_url,
                        avatar_ring_color: businessPostAvatarRingKey(sharedBp),
                        is_business: true
                    } : (profileMap[String(p.shared_post.user_id).toLowerCase()] || {
                        full_name: 'Desconocido',
                        nickname: 'user',
                        avatar_url: null,
                        avatar_ring_color: null,
                    })
                } : null,
            };
        });

        const mergedCounts = await mergeLiveChatCountsForPosts(db, postsRaw);
        const posts = await enrichPostsWithLiveSessionReplay(db, mergedCounts);

        return NextResponse.json({ posts, hasMore: posts.length === limit });
    }

    let currentUserId: string | null = null;
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (token) {
        try {
            const adminAuth = supabaseAdminAuth();
            const {
                data: { user },
            } = await adminAuth.auth.getUser(token);
            if (user) currentUserId = user.id;
        } catch {
            /* ignore */
        }
    }

    const businessWallRaw =
        searchParams.get('businessProfileId')?.trim() ||
        searchParams.get('business_profile_id')?.trim() ||
        '';
    if (businessWallRaw) {
        if (profileUserId || communityFeedRaw) {
            return NextResponse.json(
                { error: 'No combines businessProfileId con userId ni community_id' },
                { status: 400 }
            );
        }
        const bid = /^[0-9a-f-]{36}$/i.test(businessWallRaw) ? businessWallRaw.toLowerCase() : null;
        if (!bid) return NextResponse.json({ error: 'businessProfileId inválido' }, { status: 400 });

        const { data: bpWall } = await db.from('business_profiles').select('owner_id').eq('id', bid).maybeSingle();
        const wallOwnerId = bpWall?.owner_id ? String((bpWall as { owner_id: string }).owner_id) : '';

        let wallAudienceAllowed: string[] | null = null;
        if (wallOwnerId && currentUserId && currentUserId === wallOwnerId) {
            wallAudienceAllowed = null;
        } else if (wallOwnerId) {
            if (!currentUserId) {
                wallAudienceAllowed = ['public'];
            } else {
                const [isFollower, subRow] = await Promise.all([
                    userFollowsBusinessProfile(db, currentUserId, bid),
                    getActiveBusinessSubscription(db, bid, currentUserId),
                ]);
                if (subRow) wallAudienceAllowed = ['public', 'followers', 'subscribers'];
                else if (isFollower) wallAudienceAllowed = ['public', 'followers'];
                else wallAudienceAllowed = ['public'];
            }
        }

        const runBusinessWallQuery = async (
            includeWallColumn: boolean,
            tryCommunityJoin: boolean,
            tryLiveSession: boolean,
            onlyNonCommunity: boolean,
            includePostAudience: boolean,
            includeLinkPreview: boolean,
            includeProfilePinColumns: boolean
        ) => {
            let q = db
                .from('social_posts')
                .select(
                    selectPostFields(
                        includeWallColumn,
                        tryCommunityJoin,
                        tryLiveSession,
                        includePostAudience,
                        includeLinkPreview,
                        includeProfilePinColumns
                    )
                )
                .eq('business_profile_id', bid)
                .or('status.eq.approved,status.is.null');
            if (includeProfilePinColumns) {
                q = q
                    .order('is_pinned_to_profile', { ascending: false })
                    .order('pinned_to_profile_at', { ascending: false, nullsFirst: false });
            }
            q = q.order('created_at', { ascending: false }).range(from, from + limit - 1);
            if (onlyNonCommunity) q = q.is('community_id', null);
            if (includePostAudience && wallAudienceAllowed && wallAudienceAllowed.length > 0) {
                q = q.in('post_audience', wallAudienceAllowed);
            }
            if (hasImagesOnly) q = q.not('images', 'eq', '{}');
            return await q;
        };

        let bw = true,
            bj = true,
            bl = true,
            bnc = true,
            bpa = true,
            blp = true,
            bpin = true;
        let { data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin);
        if (bWallErr && isLinkPreviewColumnError(bWallErr)) {
            blp = false;
            ({ data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin));
        }
        if (bWallErr && isPostAudienceColumnError(bWallErr)) {
            bpa = false;
            ({ data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin));
        }
        if (bWallErr && isCommunityIdFilterError(bWallErr)) {
            bnc = false;
            ({ data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin));
        }
        if (bWallErr && isCommunityJoinError(bWallErr)) {
            bj = false;
            ({ data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin));
        }
        if (bWallErr && isWallColumnError(bWallErr)) {
            bw = false;
            ({ data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin));
        }
        if (bWallErr && isCommunityJoinError(bWallErr)) {
            bj = false;
            ({ data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin));
        }
        if (bWallErr && isCommunityIdFilterError(bWallErr)) {
            bnc = false;
            ({ data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin));
        }
        if (bWallErr && isLiveSessionColumnError(bWallErr)) {
            bl = false;
            ({ data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin));
        }
        if (bWallErr && isPinnedProfileColumnError(bWallErr)) {
            bpin = false;
            ({ data: bWallData, error: bWallErr } = await runBusinessWallQuery(bw, bj, bl, bnc, bpa, blp, bpin));
        }
        if (bWallErr) return NextResponse.json({ error: bWallErr.message }, { status: 500 });
        const deduped = dedupeSocialPostsByLiveSessionId(bWallData || []);
        const wallOut = await enrichSocialPostRowsFromQuery(
            db,
            deduped,
            currentUserId,
            limit,
            actingBusinessProfileId,
            (bWallData || []).length === limit
        );
        return NextResponse.json(wallOut);
    }

    let publicCommunityIds: string[] = [];
    if (mixPublicCommunityPosts) {
        try {
            publicCommunityIds = await fetchPublicCommunityIds(db as any);
        } catch {
            publicCommunityIds = [];
        }
    }

    /** En /perfil solo entradas del muro personal: nunca publicaciones de grupos (evita mezclar contextos). */
    let useProfileExcludeCommunityPosts = !!profileUserId;

    const runQuery = async (
        includeWallColumn: boolean,
        applyWallFilter: boolean,
        tryCommunityJoin: boolean,
        tryLiveSession: boolean,
        includePostAudience: boolean,
        includeLinkPreview: boolean,
        includeProfilePinColumns: boolean
    ) => {
        let query = db
            .from('social_posts')
            .select(
                selectPostFields(
                    includeWallColumn,
                    tryCommunityJoin,
                    tryLiveSession,
                    includePostAudience,
                    includeLinkPreview,
                    includeProfilePinColumns
                )
            );
        if (profileUserId && includeProfilePinColumns) {
            query = query
                .order('is_pinned_to_profile', { ascending: false })
                .order('pinned_to_profile_at', { ascending: false, nullsFirst: false });
        }
        query = query
            .order('created_at', { ascending: false })
            .or('status.eq.approved,status.is.null')
            .range(from, from + limit - 1);

        if (profileUserId) {
            let wallUserId = profileUserId.trim();
            if (!isProfileUuid(wallUserId)) {
                const resolved = await resolveProfileUserIdFromSlug(wallUserId);
                if (!resolved) {
                    return { data: [] as any[], error: null };
                }
                wallUserId = resolved;
            }
            query = query.eq('user_id', wallUserId);
            /** Posts de empresa NUNCA aparecen en el muro personal del dueño.
             *  Su distribución es exclusivamente: muro de empresa + explore global. */
            query = query.is('business_profile_id', null);
            if (useProfileExcludeCommunityPosts) {
                query = query.is('community_id', null);
            }
            // Filter by audience for personal profile wall (same logic as business wall)
            if (includePostAudience) {
                const isOwner = currentUserId === wallUserId;
                if (!isOwner) {
                    let profileWallAudienceAllowed: string[] = ['public'];
                    if (currentUserId && wallUserId) {
                        const { data: followRow } = await db
                            .from('social_follows')
                            .select('follower_id')
                            .eq('follower_id', currentUserId)
                            .eq('following_id', wallUserId)
                            .maybeSingle();
                        if (followRow) profileWallAudienceAllowed = ['public', 'followers'];
                        // Check user profile subscriptions if table exists
                        try {
                            const nowIso = new Date().toISOString();
                            const { data: subRow } = await db
                                .from('user_profile_subscriptions')
                                .select('id')
                                .eq('profile_user_id', wallUserId)
                                .eq('subscriber_user_id', currentUserId)
                                .eq('status', 'active')
                                .gt('ends_at', nowIso)
                                .maybeSingle();
                            if (subRow) profileWallAudienceAllowed = ['public', 'followers', 'subscribers'];
                        } catch { /* table may not exist yet, ignore */ }
                    }
                    query = query.in('post_audience', profileWallAudienceAllowed);
                }
            }
        } else {
            if (applyWallFilter) {
                /** Muro personal (solo perfil): excluido del explore/feed. Las de empresa entran a la query y luego: muro global para todos; explore solo si siguen al negocio (filtro posterior). */
                query = query.or(
                    'profile_wall_only.eq.false,profile_wall_only.is.null,business_profile_id.not.is.null'
                );
            }
            if (mixPublicCommunityPosts) {
                query = applyPostCommunityVisibilityFilter(query, publicCommunityIds);
            }
            if (mode === 'feed' && currentUserId) {
                const { data: follows } = await db
                    .from('social_follows')
                    .select('following_id')
                    .eq('follower_id', currentUserId);
                const followingIds = [
                    ...new Set((follows || []).map((f: any) => String(f.following_id)).filter(Boolean)),
                ];
                if (!followingIds.includes(currentUserId)) followingIds.push(currentUserId);

                let followedBizIds: string[] = [];
                try {
                    const { data: bizFollows } = await db
                        .from('business_profile_follows')
                        .select('business_profile_id')
                        .eq('follower_id', currentUserId);
                    followedBizIds = [
                        ...new Set(
                            (bizFollows || []).map((r: { business_profile_id: string }) =>
                                String(r.business_profile_id).toLowerCase()
                            )
                        ),
                    ].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
                } catch {
                    followedBizIds = [];
                }

                /**
                 * Feed «solo seguidos»: muros personales de quienes sigues + muros de negocios que sigues + todo lo tuyo.
                 * Sin publicaciones de comunidades (los grupos no son «persona/empresa seguida» en este listado).
                 */
                query = query.is('community_id', null);
                const orParts: string[] = [];
                const personalIn = followingIds.join(',');
                if (personalIn) {
                    orParts.push(`and(user_id.in.(${personalIn}),business_profile_id.is.null)`);
                }
                if (followedBizIds.length > 0) {
                    orParts.push(`business_profile_id.in.(${followedBizIds.join(',')})`);
                }
                orParts.push(`user_id.eq.${currentUserId}`);
                query = query.or(orParts.join(','));
            }
            /**
             * Muro global (mode=global|home): «Privado» en producto = post_audience `followers`.
             * No debe aparecer en el muro global aunque el visitante sea seguidor; sí en perfil y en feed social (explore/feed).
             * Posts de comunidad: no aplicamos este recorte (la visibilidad la gobierna la membresía del grupo).
             */
            if (globalHomeFeed && includePostAudience) {
                query = query.or(
                    'community_id.not.is.null,post_audience.is.null,post_audience.eq.public,post_audience.eq.subscribers'
                );
            }
        }

        if (hasImagesOnly) {
            query = query.not('images', 'eq', '{}');
        }

        return await query;
    };

    let useWallCol = true;
    let useCommJoin = true;
    let useLiveSess = true;
    let usePostAud = true;
    let useLinkPrev = true;
    let useProfPinCols = true;
    let { data, error } = await runQuery(
        useWallCol,
        excludeProfileWallOnly,
        useCommJoin,
        useLiveSess,
        usePostAud,
        useLinkPrev,
        useProfPinCols
    );

    if (error && isLinkPreviewColumnError(error)) {
        useLinkPrev = false;
        ({ data, error } = await runQuery(
            useWallCol,
            excludeProfileWallOnly,
            useCommJoin,
            useLiveSess,
            usePostAud,
            useLinkPrev,
            useProfPinCols
        ));
    }
    if (error && isPostAudienceColumnError(error)) {
        usePostAud = false;
        ({ data, error } = await runQuery(
            useWallCol,
            excludeProfileWallOnly,
            useCommJoin,
            useLiveSess,
            usePostAud,
            useLinkPrev,
            useProfPinCols
        ));
    }
    if (error && isCommunityJoinError(error)) {
        useCommJoin = false;
        ({ data, error } = await runQuery(
            useWallCol,
            excludeProfileWallOnly,
            useCommJoin,
            useLiveSess,
            usePostAud,
            useLinkPrev,
            useProfPinCols
        ));
    }
    if (error && isWallColumnError(error)) {
        useWallCol = false;
        ({ data, error } = await runQuery(
            useWallCol,
            excludeProfileWallOnly,
            useCommJoin,
            useLiveSess,
            usePostAud,
            useLinkPrev,
            useProfPinCols
        ));
    }
    if (error && isCommunityJoinError(error)) {
        useCommJoin = false;
        ({ data, error } = await runQuery(
            useWallCol,
            excludeProfileWallOnly,
            useCommJoin,
            useLiveSess,
            usePostAud,
            useLinkPrev,
            useProfPinCols
        ));
    }
    if (error && profileUserId && useProfileExcludeCommunityPosts && isCommunityIdFilterError(error)) {
        useProfileExcludeCommunityPosts = false;
        ({ data, error } = await runQuery(
            useWallCol,
            excludeProfileWallOnly,
            useCommJoin,
            useLiveSess,
            usePostAud,
            useLinkPrev,
            useProfPinCols
        ));
    }
    if (error && isCommunityJoinError(error)) {
        useCommJoin = false;
        ({ data, error } = await runQuery(
            useWallCol,
            excludeProfileWallOnly,
            useCommJoin,
            useLiveSess,
            usePostAud,
            useLinkPrev,
            useProfPinCols
        ));
    }
    if (error && isLiveSessionColumnError(error)) {
        useLiveSess = false;
        ({ data, error } = await runQuery(
            useWallCol,
            excludeProfileWallOnly,
            useCommJoin,
            useLiveSess,
            usePostAud,
            useLinkPrev,
            useProfPinCols
        ));
    }
    if (error && isPinnedProfileColumnError(error)) {
        useProfPinCols = false;
        ({ data, error } = await runQuery(
            useWallCol,
            excludeProfileWallOnly,
            useCommJoin,
            useLiveSess,
            usePostAud,
            useLinkPrev,
            useProfPinCols
        ));
    }

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    let rowsForFeed = data || [];
    if (usePostAud) {
        rowsForFeed = await filterGlobalBusinessPostsForViewer(db, rowsForFeed, currentUserId, {
            requireFollowOrSubscriptionForPublicBusiness: exploreDiscoverSurface,
        });
    }
    if (globalHomeFeed && !profileUserId) {
        rowsForFeed = rowsForFeed.filter((r: { community_id?: string | null; post_audience?: string | null }) => {
            if (r.community_id) return true;
            const aud = r.post_audience ?? 'public';
            return aud !== 'followers';
        });
    }

    if (!rowsForFeed.length) {
        return NextResponse.json({ posts: [], hasMore: false });
    }

    const out = await enrichSocialPostRowsFromQuery(
        db,
        rowsForFeed,
        currentUserId,
        limit,
        actingBusinessProfileId,
        (data || []).length === limit
    );
    return NextResponse.json(out);
}

// POST /api/social/posts — Crear post
export async function POST(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authErr,
    } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const text = (body.body || '').trim();
    const rawImages = Array.isArray(body.images) ? body.images : [];
    const images = [...new Set(rawImages.filter((img: unknown): img is string => typeof img === 'string' && img.trim().length > 0))];
    const profileWallOnly = body.profile_wall_only === true;
    const communityIdRaw = body.community_id;
    const communityId =
        typeof communityIdRaw === 'string' && /^[0-9a-f-]{36}$/i.test(communityIdRaw.trim())
            ? communityIdRaw.trim().toLowerCase()
            : null;

    const businessProfileIdRaw = body.business_profile_id;
    const businessProfileId = 
        typeof businessProfileIdRaw === 'string' && /^[0-9a-f-]{36}$/i.test(businessProfileIdRaw.trim())
            ? businessProfileIdRaw.trim().toLowerCase()
            : null;

    const incomingShareIdForValidationRaw = body.shared_post_id;
    const hasIncomingShare =
        typeof incomingShareIdForValidationRaw === 'string' &&
        /^[0-9a-f-]{36}$/i.test(String(incomingShareIdForValidationRaw).trim());

    if (!text && images.length === 0 && !hasIncomingShare) {
        return NextResponse.json({ error: 'Post must have text or images' }, { status: 400 });
    }
    if (text.length > 2000) {
        return NextResponse.json({ error: 'Text too long (max 2000 chars)' }, { status: 400 });
    }

    const db = supabaseAdminLive();

    let subscriptionEnabledForBusiness = false;
    if (businessProfileId) {
        const { data: bpOwn, error: bpOwnErr } = await db
            .from('business_profiles')
            .select('id, owner_id, subscription_enabled')
            .eq('id', businessProfileId)
            .eq('is_active', true)
            .maybeSingle();
        if (bpOwnErr) return NextResponse.json({ error: bpOwnErr.message }, { status: 500 });
        if (!bpOwn || String(bpOwn.owner_id) !== user.id) {
            return NextResponse.json({ error: 'No puedes publicar como este negocio' }, { status: 403 });
        }
        subscriptionEnabledForBusiness = Boolean((bpOwn as { subscription_enabled?: boolean }).subscription_enabled);
    }

    const rawPostAudience = body.post_audience;
    const audienceAllowed = ['public', 'followers', 'subscribers'] as const;
    let postAudience: (typeof audienceAllowed)[number] = 'public';
    if (typeof rawPostAudience === 'string' && audienceAllowed.includes(rawPostAudience as (typeof audienceAllowed)[number])) {
        postAudience = rawPostAudience as (typeof audienceAllowed)[number];
    }
    // Para perfiles personales: 'subscribers' solo si existe la tabla de suscripciones activa (degradar a 'followers' si no)
    if (postAudience === 'subscribers' && businessProfileId) {
        if (!subscriptionEnabledForBusiness) postAudience = 'public';
    }

    let subscriptionEnabledForPersonal = false;
    if (!businessProfileId) {
        const { data: profSub } = await db
            .from('profiles')
            .select('subscription_enabled')
            .eq('id', user.id)
            .maybeSingle();
        subscriptionEnabledForPersonal = Boolean((profSub as { subscription_enabled?: boolean } | null)?.subscription_enabled);
    }
    if (postAudience === 'subscribers' && !businessProfileId) {
        if (!subscriptionEnabledForPersonal) postAudience = 'public';
    }

    let postStatus = 'approved';

    if (communityId) {
        const { data: comm, error: cErr } = await db.from('communities').select('id, privacy, post_approval_enabled').eq('id', communityId).maybeSingle();
        if (cErr || !comm) {
            return NextResponse.json({ error: 'Comunidad no encontrada' }, { status: 404 });
        }
        const m = await getCommunityMembership(db as any, communityId, user.id);
        if (!canPostOrCommentInCommunity(m)) {
            return NextResponse.json(
                { error: 'No puedes publicar en esta comunidad (pendiente, silenciado o expulsado).' },
                { status: 403 }
            );
        }
        // Si la comunidad tiene aprobación manual habilitada y el usuario NO es staff, el post entra como 'pending'
        const isStaff = m && (m.role === 'admin' || m.role === 'moderator');
        if ((comm as any).post_approval_enabled && !isStaff) {
            postStatus = 'pending';
        }
    }

    if (profileWallOnly && communityId) {
        return NextResponse.json({ error: 'Un post no puede ser solo-muro y de comunidad a la vez' }, { status: 400 });
    }

    const insertPayload: Record<string, unknown> = {
        user_id: user.id,
        body: text || null,
        images,
        profile_wall_only: profileWallOnly,
        business_profile_id: businessProfileId,
        post_audience: postAudience,
        status: postStatus,
    };
    
    // Si viene shared_post_id anidamos
    const incomingShareIdRaw = body.shared_post_id;
    const incomingShareId = typeof incomingShareIdRaw === 'string' && /^[0-9a-f-]{36}$/i.test(incomingShareIdRaw.trim()) ? incomingShareIdRaw.trim().toLowerCase() : null;
    
    if (incomingShareId) {
        insertPayload.shared_post_id = incomingShareId;
        insertPayload.is_share = true;
        insertPayload.images = []; // Un share nunca guarda imágenes propias duplicadas
    }

    if (communityId) insertPayload.community_id = communityId;

    let ins = await db
        .from('social_posts')
        .insert(insertPayload as any)
        .select(
            `id, body, images, created_at, user_id, profile_wall_only, community_id, is_share, shared_post_id, share_count, business_profile_id, post_audience, status`
        )
        .single();

    if (ins.error && ins.error.message.includes('status')) {
        // Fallback si la columna aún no está (aunque Phase 1 ya corrió)
        delete insertPayload.status;
        ins = await db
            .from('social_posts')
            .insert(insertPayload as any)
            .select(
                `id, body, images, created_at, user_id, profile_wall_only, community_id, is_share, shared_post_id, share_count, business_profile_id, post_audience`
            )
            .single();
    }

    if (ins.error && isPostAudienceColumnError(ins.error)) {
        delete insertPayload.post_audience;
        ins = await db
            .from('social_posts')
            .insert(insertPayload as any)
            .select(
                `id, body, images, created_at, user_id, profile_wall_only, community_id, is_share, shared_post_id, share_count, business_profile_id`
            )
            .single();
    }

    if (ins.error && isWallColumnError(ins.error)) {
        const fallback: Record<string, unknown> = {
            user_id: user.id,
            body: text || null,
            images: incomingShareId ? [] : images,
        };
        if (communityId) fallback.community_id = communityId;
        if (incomingShareId) {
            fallback.shared_post_id = incomingShareId;
            fallback.is_share = true;
        }
        ins = await db
            .from('social_posts')
            .insert(fallback as any)
            .select(`id, body, images, created_at, user_id, community_id, is_share, shared_post_id, share_count`)
            .single();
    }

    if (ins.error && isCommunityJoinError(ins.error)) {
        delete insertPayload.community_id;
        ins = await db
            .from('social_posts')
            .insert(insertPayload as any)
            .select(`id, body, images, created_at, user_id, profile_wall_only, is_share, shared_post_id, share_count, business_profile_id, post_audience`)
            .single();
    }

    if (ins.error && isPostAudienceColumnError(ins.error)) {
        delete insertPayload.post_audience;
        ins = await db
            .from('social_posts')
            .insert(insertPayload as any)
            .select(`id, body, images, created_at, user_id, profile_wall_only, is_share, shared_post_id, share_count, business_profile_id`)
            .single();
    }

    const { data, error } = ins;
    
    // Incrementar share_count en origen (Fire and Forget)
    if (!error && incomingShareId) {
       db.rpc('increment_post_share_count', { post_id_arg: incomingShareId }).then((res: any) => {
           if (res.error) console.error('Error incrementing share count:', res.error);
       });
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const row = data as Record<string, unknown>;
    const wallRewardsEligible =
        !row.community_id &&
        !row.business_profile_id &&
        row.is_share !== true &&
        String(row.post_audience ?? 'public').toLowerCase() === 'public' &&
        (!row.status || String(row.status) === 'approved');
    if (wallRewardsEligible) {
        fireAndForgetRewardsSync(user.id);
    }

    const savedLinkPreview = await persistSocialPostLinkPreview(db, String((data as { id: string }).id), text, {
        skipExternalPreview: Boolean(incomingShareId),
    });

    const liveAdmin = supabaseAdminLive();
    const [{ data: authProf }, { data: liveProf }] = await Promise.all([
        adminAuth.from('profiles').select(PROFILE_FIELDS_FOR_POSTS).eq('id', user.id).maybeSingle(),
        liveAdmin.from('profiles').select(PROFILE_FIELDS_FOR_POSTS).eq('id', user.id).maybeSingle(),
    ]);
    const prof = mergeLiveAuthProfilesPreferNewest(
        liveProf as Record<string, unknown> | null,
        authProf as Record<string, unknown> | null
    );

    let communities: { id: string; name: string; privacy?: string } | null = null;
    if (communityId) {
        const { data: c } = await db.from('communities').select('id, name, privacy').eq('id', communityId).maybeSingle();
        if (c) communities = c as any;
    }

    let profilesOut: Record<string, unknown> =
        prof && Object.keys(prof).length > 0
            ? (prof as Record<string, unknown>)
            : { full_name: 'Desconocido', nickname: 'user', avatar_url: null, avatar_ring_color: null };
    if (businessProfileId) {
        const { data: bpRow } = await db
            .from('business_profiles')
            .select('id, name, handle, avatar_url, avatar_ring_color')
            .eq('id', businessProfileId)
            .maybeSingle();
        if (bpRow) {
            profilesOut = {
                full_name: bpRow.name,
                nickname: bpRow.handle,
                avatar_url: bpRow.avatar_url,
                avatar_ring_color: businessPostAvatarRingKey(bpRow),
                is_business: true,
            };
        }
    }

    return NextResponse.json(
        {
            post: {
                ...data,
                link_preview: savedLinkPreview,
                communities,
                profiles: profilesOut,
                reaction_count: 0,
                comment_count: 0,
                liked_by_me: false,
            },
        },
        { status: 201 }
    );
}
