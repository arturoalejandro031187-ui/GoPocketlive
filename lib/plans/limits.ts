import { supabaseAdmin } from '@/lib/supabase/admin';

export type PlanType = 'free' | 'basic' | 'premium' | 'platinum';

export const PLAN_LIMITS: Record<string, {
    live_free_mins_daily: number;
    max_listings: number;
    max_images: number;
    commission_rate: number;
}> = {
    free: { live_free_mins_daily: 0, max_listings: 5, max_images: 5, commission_rate: 0.10 },
    basic: { live_free_mins_daily: 0, max_listings: 20, max_images: 10, commission_rate: 0.08 },
    premium: { live_free_mins_daily: 30, max_listings: 100, max_images: 15, commission_rate: 0.06 },
    platinum: { live_free_mins_daily: 120, max_listings: 999, max_images: 20, commission_rate: 0.04 },
};

export async function getPlan(userId: string): Promise<PlanType> {
    try {
        const admin = supabaseAdmin();
        const { data } = await admin
            .from('profiles')
            .select('plan_type')
            .eq('id', userId)
            .maybeSingle();
        return (data?.plan_type as PlanType) || 'free';
    } catch {
        return 'free';
    }
}

export function checkLimit(plan: string, field: string): number {
    return (PLAN_LIMITS as any)[plan]?.[field] ?? 0;
}

export function getCommissions(plan: string) {
    const limits = (PLAN_LIMITS as any)[plan] || PLAN_LIMITS.free;
    return { rate: limits.commission_rate };
}
