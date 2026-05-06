import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { isProfileMissingRequiredData } from '@/lib/auth/requiredProfile';
import { mergeLiveAuthProfiles } from '@/lib/creator/mergeProfileRows';
import { isPostVideoUrl } from '@/lib/social/postAttachmentMedia';
import { REFERRAL_TIERS, REWARD_CHALLENGES, challengeDef } from './challenges';
import { ensureRewardsEnrollmentRow, normalizeReferralCodeInput, type RewardsEnrollmentRow } from './enrollment';

function rewardsTableMissing(err: { message?: string } | null | undefined) {
    const m = (err?.message || '').toLowerCase();
    return /user_rewards_|does not exist|relation|42P01/.test(m);
}

type WallPost = {
    id: string;
    created_at: string;
    images: unknown;
    is_share?: boolean | null;
    community_id?: string | null;
    business_profile_id?: string | null;
    post_audience?: string | null;
    user_id?: string;
    status?: string | null;
};

function wallEligible(p: WallPost, sinceMs: number): boolean {
    const t = new Date(p.created_at).getTime();
    if (!Number.isFinite(t) || t < sinceMs) return false;
    if (p.community_id) return false;
    if (p.business_profile_id) return false;
    if (p.is_share === true) return false;
    const aud = String(p.post_audience ?? 'public').toLowerCase();
    if (aud !== 'public') return false;
    const st = p.status;
    if (st && st !== 'approved') return false;
    return true;
}

function dayKeyUtc(iso: string): string {
    const d = new Date(iso);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function hasVideo(p: WallPost): boolean {
    if (!Array.isArray(p.images)) return false;
    return p.images.some((u) => typeof u === 'string' && isPostVideoUrl(u));
}

/** Primer post de cada día (UTC), en orden cronológico de días, máximo 30 — no cuentan para el reto 50 posts. */
function reto2AnchorPostIds(eligible: WallPost[]): Set<string> {
    const byDay = new Map<string, WallPost[]>();
    for (const p of eligible) {
        const k = dayKeyUtc(p.created_at);
        if (!byDay.has(k)) byDay.set(k, []);
        byDay.get(k)!.push(p);
    }
    const days = [...byDay.keys()].sort();
    const anchors = new Set<string>();
    for (let i = 0; i < Math.min(30, days.length); i++) {
        const arr = byDay.get(days[i]!)!;
        arr.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        anchors.add(arr[0]!.id);
    }
    return anchors;
}

async function fetchWallPostsSince(db: SupabaseClient, userId: string, sinceIso: string): Promise<WallPost[]> {
    let res = await db
        .from('social_posts')
        .select('id, created_at, images, is_share, community_id, business_profile_id, post_audience, user_id, status')
        .eq('user_id', userId)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: true });
    if (res.error && /status|column|does not exist/i.test(res.error.message || '')) {
        res = await db
            .from('social_posts')
            .select('id, created_at, images, is_share, community_id, business_profile_id, post_audience, user_id')
            .eq('user_id', userId)
            .gte('created_at', sinceIso)
            .order('created_at', { ascending: true });
    }
    if (res.error) {
        if (!rewardsTableMissing(res.error)) console.warn('[rewards] fetchWallPosts:', res.error.message);
        return [];
    }
    return (res.data || []) as WallPost[];
}

async function countCommentsOnOthersSince(db: SupabaseClient, userId: string, sinceIso: string): Promise<number> {
    const { data: coms, error } = await db
        .from('social_comments')
        .select('id, post_id')
        .eq('user_id', userId)
        .gte('created_at', sinceIso)
        .limit(3000);
    if (error) {
        if (!rewardsTableMissing(error)) console.warn('[rewards] comments:', error.message);
        return 0;
    }
    const rows = coms || [];
    if (rows.length === 0) return 0;
    const postIds = [...new Set(rows.map((r: { post_id: string }) => r.post_id).filter(Boolean))];
    let ok = 0;
    const chunk = 80;
    for (let i = 0; i < postIds.length; i += chunk) {
        const slice = postIds.slice(i, i + chunk);
        const { data: posts } = await db
            .from('social_posts')
            .select('id, user_id, community_id, business_profile_id')
            .in('id', slice);
        const pmap = Object.fromEntries((posts || []).map((p: { id: string }) => [p.id, p]));
        for (const r of rows) {
            const p = pmap[r.post_id];
            if (!p) continue;
            if (String(p.user_id) === userId) continue;
            if (p.community_id) continue;
            if (p.business_profile_id) continue;
            ok++;
        }
    }
    return ok;
}

async function isChallengeCompleted(db: SupabaseClient, userId: string, challengeId: number): Promise<boolean> {
    const { data } = await db
        .from('user_rewards_challenges')
        .select('completed_at')
        .eq('user_id', userId)
        .eq('challenge_id', challengeId)
        .maybeSingle();
    return Boolean(data && (data as { completed_at?: string | null }).completed_at);
}

async function awardChallenge(
    db: SupabaseClient,
    userId: string,
    challengeId: number,
    progress: number,
    goal: number,
    points: number
): Promise<void> {
    const done = await isChallengeCompleted(db, userId, challengeId);
    if (done) return;
    if (progress < goal) {
        await db.from('user_rewards_challenges').upsert(
            {
                user_id: userId,
                challenge_id: challengeId,
                progress: Math.min(progress, goal),
                goal,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,challenge_id' }
        );
        return;
    }

    const now = new Date().toISOString();
    await db.from('user_rewards_challenges').upsert(
        {
            user_id: userId,
            challenge_id: challengeId,
            progress: goal,
            goal,
            completed_at: now,
            points_awarded: points,
            updated_at: now,
        },
        { onConflict: 'user_id,challenge_id' }
    );

    await db.from('user_rewards_ledger').insert({
        user_id: userId,
        delta: points,
        reason: `reto_${challengeId}_completado`,
        challenge_id: challengeId,
    });

    const { data: en } = await db.from('user_rewards_enrollment').select('total_points').eq('user_id', userId).maybeSingle();
    const cur = (en as { total_points?: number } | null)?.total_points ?? 0;
    await db
        .from('user_rewards_enrollment')
        .update({ total_points: cur + points, updated_at: now })
        .eq('user_id', userId);
}

async function upsertChallengeProgressOnly(
    db: SupabaseClient,
    userId: string,
    challengeId: number,
    progress: number,
    goal: number
): Promise<void> {
    const done = await isChallengeCompleted(db, userId, challengeId);
    if (done) return;
    await db.from('user_rewards_challenges').upsert(
        {
            user_id: userId,
            challenge_id: challengeId,
            progress: Math.min(progress, goal),
            goal,
            updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,challenge_id' }
    );
}

async function flushReferralSegment(db: SupabaseClient, userId: string, row: RewardsEnrollmentRow): Promise<RewardsEnrollmentRow> {
    let count = row.referral_segment_count;
    let idx = row.referral_milestone_index;
    let changed = false;
    while (idx < REFERRAL_TIERS.length) {
        const tier = REFERRAL_TIERS[idx]!;
        const def = challengeDef(tier.challengeId);
        if (!def) break;
        if (count < tier.goal) break;
        await awardChallenge(db, userId, tier.challengeId, tier.goal, tier.goal, def.points);
        count -= tier.goal;
        idx++;
        changed = true;
    }
    if (idx >= REFERRAL_TIERS.length && count > 0) {
        count = 0;
        changed = true;
    }
    if (!changed) return row;
    const now = new Date().toISOString();
    await db
        .from('user_rewards_enrollment')
        .update({
            referral_segment_count: count,
            referral_milestone_index: idx,
            updated_at: now,
        })
        .eq('user_id', userId);
    return { ...row, referral_segment_count: count, referral_milestone_index: idx };
}

async function mirrorReferralChallenges(db: SupabaseClient, userId: string, row: RewardsEnrollmentRow) {
    const idx = row.referral_milestone_index;
    for (let i = 0; i < REFERRAL_TIERS.length; i++) {
        const tier = REFERRAL_TIERS[i]!;
        const def = challengeDef(tier.challengeId)!;
        if (i < idx) {
            await awardChallenge(db, userId, tier.challengeId, tier.goal, tier.goal, def.points);
        } else if (i === idx) {
            await upsertChallengeProgressOnly(db, userId, tier.challengeId, row.referral_segment_count, tier.goal);
        } else {
            await upsertChallengeProgressOnly(db, userId, tier.challengeId, 0, tier.goal);
        }
    }
}

/**
 * Intenta vincular `user_metadata.referral_code` con un referidor participante (una sola vez).
 */
export async function rewardsTryBindReferralFromAuth(userId: string): Promise<void> {
    const db = supabaseAdminLive();
    const auth = supabaseAdminAuth();
    const uid = String(userId || '').trim().toLowerCase();
    if (!uid) return;

    const { data: authUser, error: guErr } = await auth.auth.admin.getUserById(uid);
    if (guErr || !authUser?.user) return;

    const meta = (authUser.user.user_metadata || {}) as Record<string, unknown>;
    const code = normalizeReferralCodeInput(meta.referral_code ?? meta.pending_referral_code);
    if (!code || code.length < 4) return;

    const { data: refEn } = await db
        .from('user_rewards_enrollment')
        .select('user_id, participating')
        .ilike('referral_code', code)
        .maybeSingle();

    if (!refEn) return;
    const referrerId = String((refEn as { user_id: string }).user_id).toLowerCase();
    if (referrerId === uid) return;
    if (!(refEn as { participating?: boolean }).participating) return;

    const { error: insErr } = await db.from('user_rewards_referrals').insert({
        referred_user_id: uid,
        referrer_user_id: referrerId,
        qualified_at: null,
    });
    if (insErr && !/duplicate|unique/i.test(insErr.message || '')) {
        console.warn('[rewards] referral insert:', insErr.message);
        return;
    }

    await db
        .from('user_rewards_enrollment')
        .update({ referred_by_user_id: referrerId, updated_at: new Date().toISOString() })
        .eq('user_id', uid);
}

/**
 * Cuando el perfil pasa a completo: califica referido y actualiza retos del referidor y del usuario.
 */
export async function rewardsOnProfileComplete(userId: string): Promise<void> {
    const db = supabaseAdminLive();
    const auth = supabaseAdminAuth();
    const uid = String(userId || '').trim().toLowerCase();
    if (!uid) return;

    await rewardsTryBindReferralFromAuth(uid);
    await ensureRewardsEnrollmentRow(db, uid);

    const { data: authUser } = await auth.auth.admin.getUserById(uid);
    const email = authUser?.user?.email ?? null;
    const [{ data: authP }, { data: liveP }] = await Promise.all([
        auth.from('profiles').select('first_name, last_name, nickname, phone').eq('id', uid).maybeSingle(),
        db.from('profiles').select('first_name, last_name, nickname, phone').eq('id', uid).maybeSingle(),
    ]);
    const merged = mergeLiveAuthProfiles(liveP as Record<string, unknown>, authP as Record<string, unknown>);
    if (isProfileMissingRequiredData(merged as Parameters<typeof isProfileMissingRequiredData>[0], email)) {
        return;
    }

    const { data: refRow } = await db
        .from('user_rewards_referrals')
        .select('referrer_user_id, qualified_at')
        .eq('referred_user_id', uid)
        .maybeSingle();

    if (refRow && !(refRow as { qualified_at?: string | null }).qualified_at) {
        const referrerId = String((refRow as { referrer_user_id: string }).referrer_user_id).toLowerCase();
        const now = new Date().toISOString();
        await db.from('user_rewards_referrals').update({ qualified_at: now }).eq('referred_user_id', uid);

        const { data: enr } = await db.from('user_rewards_enrollment').select('*').eq('user_id', referrerId).maybeSingle();
        if (enr && (enr as RewardsEnrollmentRow).participating) {
            let row = enr as RewardsEnrollmentRow;
            const nextCount = row.referral_segment_count + 1;
            await db
                .from('user_rewards_enrollment')
                .update({
                    referral_segment_count: nextCount,
                    updated_at: now,
                })
                .eq('user_id', referrerId);
            row = { ...row, referral_segment_count: nextCount };
            row = await flushReferralSegment(db, referrerId, row);
            await mirrorReferralChallenges(db, referrerId, row);
            await syncRewardsForUser(referrerId);
        }
    }

    await syncRewardsForUser(uid);
}

export async function syncRewardsForUser(userId: string): Promise<void> {
    const db = supabaseAdminLive();
    const uid = String(userId || '').trim().toLowerCase();
    if (!uid) return;

    const en = await ensureRewardsEnrollmentRow(db, uid);
    if (!en) return;

    if (!en.participating || !en.participating_at) {
        return;
    }

    const sinceMs = new Date(en.participating_at).getTime();
    const sinceIso = en.participating_at;
    const wall = await fetchWallPostsSince(db, uid, sinceIso);
    const eligible = wall.filter((p) => wallEligible(p, sinceMs));

    const distinctDays = new Set(eligible.map((p) => dayKeyUtc(p.created_at)));
    const reto2Progress = Math.min(30, distinctDays.size);

    const anchors = reto2AnchorPostIds(eligible);
    const postsFor50 = eligible.filter((p) => !anchors.has(p.id));
    const reto6Progress = Math.min(50, postsFor50.length);

    const videoPosts = eligible.filter((p) => hasVideo(p));
    const reto3Progress = Math.min(10, new Set(videoPosts.map((p) => p.id)).size);

    const commentsN = await countCommentsOnOthersSince(db, uid, sinceIso);
    const reto5Progress = Math.min(25, commentsN);

    const { count: fol50 } = await db
        .from('social_follows')
        .select('follower_id', { count: 'exact', head: true })
        .eq('following_id', uid);
    const fc = fol50 ?? 0;
    const reto8Progress = Math.min(50, fc);
    const reto9Progress = Math.min(100, fc);

    let row = en;
    row = await flushReferralSegment(db, uid, row);
    await mirrorReferralChallenges(db, uid, row);

    await awardChallenge(db, uid, 2, reto2Progress, 30, challengeDef(2)!.points);
    await awardChallenge(db, uid, 3, reto3Progress, 10, challengeDef(3)!.points);
    await awardChallenge(db, uid, 5, reto5Progress, 25, challengeDef(5)!.points);
    await awardChallenge(db, uid, 6, reto6Progress, 50, challengeDef(6)!.points);
    await awardChallenge(db, uid, 8, reto8Progress, 50, challengeDef(8)!.points);
    await awardChallenge(db, uid, 9, reto9Progress, 100, challengeDef(9)!.points);
}

export function fireAndForgetRewardsSync(userId: string) {
    void syncRewardsForUser(userId).catch((e) => console.warn('[rewards] sync:', e));
}

export function fireAndForgetRewardsProfileComplete(userId: string) {
    void rewardsOnProfileComplete(userId).catch((e) => console.warn('[rewards] profile complete:', e));
}

const CHALLENGE_GOALS: Record<number, number> = {
    1: 25,
    2: 30,
    3: 10,
    4: 50,
    5: 25,
    6: 50,
    7: 100,
    8: 50,
    9: 100,
    10: 250,
};

export async function buildRewardsMePayload(userId: string) {
    const db = supabaseAdminLive();
    const uid = String(userId || '').trim().toLowerCase();
    const en = await ensureRewardsEnrollmentRow(db, uid);
    if (!en) {
        return { ok: false as const, error: 'rewards_unavailable' };
    }

    const { data: chRows } = await db.from('user_rewards_challenges').select('*').eq('user_id', uid);
    const byId = Object.fromEntries((chRows || []).map((r: { challenge_id: number }) => [r.challenge_id, r]));

    const challenges = REWARD_CHALLENGES.map((c) => {
        const r = byId[c.id] as
            | { progress?: number; goal?: number; completed_at?: string | null; points_awarded?: number }
            | undefined;
        const goal = r?.goal ?? CHALLENGE_GOALS[c.id] ?? 1;
        return {
            ...c,
            progress: r?.progress ?? 0,
            goal,
            completed: Boolean(r?.completed_at),
            points_awarded: r?.points_awarded ?? 0,
        };
    });

    return {
        ok: true as const,
        enrollment: {
            participating: en.participating,
            participating_at: en.participating_at,
            referral_code: en.referral_code,
            referred_by_user_id: en.referred_by_user_id,
            total_points: en.total_points,
        },
        challenges,
    };
}
