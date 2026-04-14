import type { SupabaseClient } from '@supabase/supabase-js';

export type LiveMonetizationSettings = {
  feeBps: number;
  treasuryUserId: string | null;
};

/** `platform_fee_bps` + `treasury_user_id` en Live DB (misma fila que usa Admin → Monetización). */
export async function loadLiveMonetizationSettings(admin: SupabaseClient): Promise<LiveMonetizationSettings> {
  const { data: rows } = await admin
    .from('platform_settings')
    .select('key, value')
    .in('key', ['platform_fee_bps', 'treasury_user_id']);

  const map = new Map<string, unknown>();
  for (const r of rows || []) {
    map.set(String((r as { key: string }).key), (r as { value: unknown }).value);
  }

  const feeBps = Math.min(5000, Math.max(0, Number((map.get('platform_fee_bps') as { bps?: number })?.bps ?? 0)));
  const rawTreasury = (map.get('treasury_user_id') as { user_id?: string | null })?.user_id;
  const treasuryUserId =
    typeof rawTreasury === 'string' && /^[0-9a-f-]{36}$/i.test(rawTreasury) ? rawTreasury.toLowerCase() : null;

  return { feeBps, treasuryUserId };
}

/** Comisión sobre bruto (bps), resto neto para el receptor. Centavos para evitar redondeos raros. */
export function splitGrossByFeeBps(gross: number, feeBps: number): { net: number; platformFee: number } {
  if (!Number.isFinite(gross) || gross <= 0) {
    return { net: 0, platformFee: 0 };
  }
  const bps = Math.min(5000, Math.max(0, feeBps));
  const grossCents = Math.round(Number(gross.toFixed(2)) * 100);
  if (grossCents <= 0) return { net: 0, platformFee: 0 };
  const feeCents = Math.floor((grossCents * bps) / 10000);
  const netCents = grossCents - feeCents;
  return { net: netCents / 100, platformFee: feeCents / 100 };
}
