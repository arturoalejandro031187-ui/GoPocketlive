import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateReferralCode(): string {
    const bytes = crypto.randomBytes(12);
    let out = '';
    for (let i = 0; i < 8; i++) {
        out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
    }
    return out;
}

export function normalizeReferralCodeInput(raw: unknown): string {
    return String(raw ?? '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
}

export type RewardsEnrollmentRow = {
    user_id: string;
    participating: boolean;
    participating_at: string | null;
    referral_code: string;
    referred_by_user_id: string | null;
    referral_milestone_index: number;
    referral_segment_count: number;
    total_points: number;
    created_at: string;
    updated_at: string;
};

/**
 * Garantiza fila de enrollment con código único (idempotente).
 */
export async function ensureRewardsEnrollmentRow(
    db: SupabaseClient,
    userId: string
): Promise<RewardsEnrollmentRow | null> {
    const uid = String(userId || '').trim().toLowerCase();
    if (!uid) return null;

    const { data: existing, error: selErr } = await db
        .from('user_rewards_enrollment')
        .select('*')
        .eq('user_id', uid)
        .maybeSingle();

    if (selErr && !/does not exist|relation|42P01/i.test(selErr.message || '')) {
        console.warn('[rewards] ensure enrollment select:', selErr.message);
        return null;
    }
    if (existing) return existing as RewardsEnrollmentRow;

    for (let attempt = 0; attempt < 16; attempt++) {
        const code = generateReferralCode();
        const { data: ins, error: insErr } = await db
            .from('user_rewards_enrollment')
            .insert({
                user_id: uid,
                referral_code: code,
                participating: false,
                referral_milestone_index: 0,
                referral_segment_count: 0,
                total_points: 0,
            })
            .select('*')
            .single();

        if (!insErr && ins) return ins as RewardsEnrollmentRow;
        const msg = insErr?.message || '';
        if (/duplicate|unique|violates/i.test(msg)) continue;
        if (/does not exist|relation|42P01/i.test(msg)) return null;
        console.warn('[rewards] ensure enrollment insert:', msg);
        return null;
    }
    return null;
}
