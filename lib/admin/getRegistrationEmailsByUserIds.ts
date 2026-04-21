import { supabaseAdminAuth } from '@/lib/supabase/multi-client';

/**
 * Emails de registro en auth.users (mismo id que profiles).
 * Usa el proyecto Auth central (JWT); requiere service role.
 */
export async function getRegistrationEmailsByUserIds(ids: string[]): Promise<Record<string, string | null>> {
    if (ids.length === 0) return {};
    const admin = supabaseAdminAuth();
    const pairs = await Promise.all(
        ids.map(async (id) => {
            const { data, error } = await admin.auth.admin.getUserById(id);
            if (error || !data?.user) return [id, null] as const;
            return [id, data.user.email ?? null] as const;
        }),
    );
    return Object.fromEntries(pairs);
}
