'use server';

import { createServerClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { buildAdminSessionsOverview } from '@/lib/live/build-admin-sessions-overview';
import type { AdminSessionsOverviewPayload } from '@/lib/live/build-admin-sessions-overview';

/**
 * Carga el overview de lives en el servidor usando la sesión en cookies (Supabase SSR).
 * No envía JWT en fetch desde el cliente a /api/admin/lives/overview.
 */
export async function loadAdminLivesOverviewAction():
    | { ok: true; data: AdminSessionsOverviewPayload }
    | { error: 'no_session' | 'not_admin' | 'load_failed'; message?: string } {
    try {
        const supabase = await createServerClient();
        const {
            data: { user },
            error: userErr,
        } = await supabase.auth.getUser();

        if (userErr || !user) {
            return { error: 'no_session' };
        }

        const admin = supabaseAdmin();
        const { data: row, error: adminErr } = await admin
            .from('admin_users')
            .select('user_id')
            .eq('user_id', user.id)
            .maybeSingle();

        if (adminErr) {
            return { error: 'load_failed', message: adminErr.message };
        }
        if (!row) {
            return { error: 'not_admin' };
        }

        const data = await buildAdminSessionsOverview();
        return { ok: true, data };
    } catch (e: any) {
        return { error: 'load_failed', message: e?.message || 'Error' };
    }
}
