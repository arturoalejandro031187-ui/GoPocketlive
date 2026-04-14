import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';

/** Cuenta PocketCash donde se concentran comisiones e ingresos de plataforma (mismo criterio en Live). */
export const DEFAULT_PLATFORM_TREASURY_EMAIL = 'arturoalejandro031187@gmail.com';

export type PlatformTreasurySource = {
  treasuryUserId: string | null;
};

const emailToUserIdCache = new Map<string, string>();

/**
 * UUID tesorería: `platform_settings.treasury_user_id`, `POST_GIFT_TREASURY_USER_ID` o `PLATFORM_TREASURY_USER_ID`.
 */
export function resolvePlatformTreasuryUserIdSync(settings: PlatformTreasurySource): string | null {
  if (settings.treasuryUserId) return settings.treasuryUserId;
  const env = (
    process.env.POST_GIFT_TREASURY_USER_ID ||
    process.env.PLATFORM_TREASURY_USER_ID ||
    ''
  ).trim();
  if (env && /^[0-9a-f-]{36}$/i.test(env)) return env.toLowerCase();
  return null;
}

/**
 * Igual que sync, más resolución por email en Auth: `POST_GIFT_TREASURY_USER_EMAIL`,
 * `PLATFORM_TREASURY_USER_EMAIL`, o {@link DEFAULT_PLATFORM_TREASURY_EMAIL}.
 */
export async function resolvePlatformTreasuryUserIdAsync(
  settings: PlatformTreasurySource
): Promise<string | null> {
  const direct = resolvePlatformTreasuryUserIdSync(settings);
  if (direct) return direct;

  const fromEnv = (
    process.env.POST_GIFT_TREASURY_USER_EMAIL ||
    process.env.PLATFORM_TREASURY_USER_EMAIL ||
    ''
  ).trim();
  const email = (fromEnv || DEFAULT_PLATFORM_TREASURY_EMAIL).toLowerCase();
  if (!email.includes('@')) return null;

  const cached = emailToUserIdCache.get(email);
  if (cached) return cached;

  const admin = supabaseAuthAdmin();
  let page = 1;
  const perPage = 1000;

  for (let i = 0; i < 100; i++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) {
      console.error('[platform-treasury] listUsers', error.message);
      return null;
    }
    const users = data.users ?? [];
    const found = users.find((u) => (u.email || '').toLowerCase() === email);
    if (found?.id) {
      const id = String(found.id).toLowerCase();
      emailToUserIdCache.set(email, id);
      return id;
    }
    if (users.length < perPage) break;
    page += 1;
  }

  console.error('[platform-treasury] No hay usuario en Auth con email', email);
  return null;
}
