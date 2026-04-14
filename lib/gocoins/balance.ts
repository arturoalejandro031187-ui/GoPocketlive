import type { SupabaseClient } from '@supabase/supabase-js';

export async function fetchGocoinBalance(admin: SupabaseClient, userId: string): Promise<number> {
    const { data, error } = await admin.from('gocoin_wallets').select('balance').eq('user_id', userId).maybeSingle();
    if (error) {
        console.error('[gocoins] fetchGocoinBalance', error.message);
        return 0;
    }
    const n = Number((data as { balance?: unknown } | null)?.balance ?? 0);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.floor(n);
}
