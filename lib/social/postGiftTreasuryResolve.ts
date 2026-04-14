import type { PostGiftFeeSettings } from '@/lib/social/postGiftFees';
import { resolvePlatformTreasuryUserIdAsync } from '@/lib/platform/treasuryResolve';

/**
 * Resolución async de tesorería para regalos en post (email Auth + env).
 * Misma cuenta que regalos en vivo y venta de horas Live.
 */
export async function resolvePostGiftTreasuryUserIdAsync(
  settings: PostGiftFeeSettings
): Promise<string | null> {
  return resolvePlatformTreasuryUserIdAsync({ treasuryUserId: settings.treasuryUserId });
}
