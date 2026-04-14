import type { SupabaseClient } from '@supabase/supabase-js';
import { resolvePlatformTreasuryUserIdSync } from '@/lib/platform/treasuryResolve';

export type PostGiftFeeSettings = {
  feeBps: number;
  ivaOnFeeBps: number;
  treasuryUserId: string | null;
};

export async function loadPostGiftFeeSettings(admin: SupabaseClient): Promise<PostGiftFeeSettings> {
  const { data: rows } = await admin
    .from('platform_settings')
    .select('key, value')
    .in('key', ['post_gift_fee_bps', 'post_gift_iva_on_fee_bps', 'treasury_user_id']);

  const map = new Map<string, unknown>();
  for (const r of rows || []) {
    map.set(String((r as { key: string }).key), (r as { value: unknown }).value);
  }

  const feeBps = Math.min(5000, Math.max(0, Number((map.get('post_gift_fee_bps') as { bps?: number })?.bps ?? 1300)));
  const ivaOnFeeBps = Math.min(5000, Math.max(0, Number((map.get('post_gift_iva_on_fee_bps') as { bps?: number })?.bps ?? 1600)));
  const rawTreasury = (map.get('treasury_user_id') as { user_id?: string | null })?.user_id;
  const treasuryUserId =
    typeof rawTreasury === 'string' && /^[0-9a-f-]{36}$/i.test(rawTreasury) ? rawTreasury.toLowerCase() : null;

  return { feeBps, ivaOnFeeBps, treasuryUserId };
}

/**
 * UUID de tesorería (misma cuenta que Live: ver `resolvePlatformTreasuryUserIdAsync`).
 */
export function resolvePostGiftTreasuryUserId(settings: PostGiftFeeSettings): string | null {
  return resolvePlatformTreasuryUserIdSync({ treasuryUserId: settings.treasuryUserId });
}

/**
 * Comisión sobre el monto bruto (bps) + IVA sobre la comisión (bps).
 * Cálculo en centavos para que p. ej. 13% de $5 no sea 0.
 * Devuelve pesos MXN con hasta 2 decimales (coherente con ledger `numeric`).
 */
export function splitPostGiftCoins(
  gross: number,
  feeBps: number,
  ivaOnFeeBps: number
): { platformFeeCoins: number; feeIvaCoins: number; recipientNetCoins: number; treasuryTotalCoins: number } {
  if (!Number.isFinite(gross) || gross <= 0) {
    return { platformFeeCoins: 0, feeIvaCoins: 0, recipientNetCoins: 0, treasuryTotalCoins: 0 };
  }
  const grossCents = Math.round(Number(gross.toFixed(2)) * 100);
  if (grossCents <= 0) {
    return { platformFeeCoins: 0, feeIvaCoins: 0, recipientNetCoins: 0, treasuryTotalCoins: 0 };
  }
  const platformFeeCents = Math.floor((grossCents * feeBps) / 10000);
  const feeIvaCents = Math.floor((platformFeeCents * ivaOnFeeBps) / 10000);
  const treasuryTotalCents = platformFeeCents + feeIvaCents;
  const recipientNetCents = grossCents - treasuryTotalCents;
  if (recipientNetCents < 0) {
    return { platformFeeCoins: 0, feeIvaCoins: 0, recipientNetCoins: gross, treasuryTotalCoins: 0 };
  }
  const toPesos = (cents: number) => Math.round(cents) / 100;
  return {
    platformFeeCoins: toPesos(platformFeeCents),
    feeIvaCoins: toPesos(feeIvaCents),
    recipientNetCoins: toPesos(recipientNetCents),
    treasuryTotalCoins: toPesos(treasuryTotalCents),
  };
}
