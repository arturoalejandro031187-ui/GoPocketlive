import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { hasStaffMenuKey, resolvePlatformAdminAccess } from '@/lib/admin/resolveAdminAccess';

export function isMissingIsBotColumnError(err: { message?: string } | null): boolean {
    const m = (err?.message || '').toLowerCase();
    if (!m.includes('is_bot')) return false;
    return (
        m.includes('column') ||
        m.includes('schema') ||
        m.includes('does not exist') ||
        m.includes('could not find') ||
        m.includes('unknown field') ||
        m.includes('no existe') ||
        m.includes('undefined column')
    );
}

export async function fetchProfileIsBot(
    db: SupabaseClient,
    userId: string
): Promise<{ ok: true; is_bot: boolean } | { ok: false; error: 'missing_column' | 'db' }> {
    const { data, error } = await db.from('profiles').select('is_bot').eq('id', userId).maybeSingle();
    if (error) {
        if (isMissingIsBotColumnError(error)) return { ok: false, error: 'missing_column' };
        return { ok: false, error: 'db' };
    }
    return { ok: true, is_bot: Boolean((data as { is_bot?: boolean } | null)?.is_bot) };
}

/** Admin global, staff con menú `admin_publicar_bots` o flag legacy `is_admin`. */
export async function canAdminOverrideBotUpload(db: SupabaseClient, staffUserId: string): Promise<boolean> {
    const access = await resolvePlatformAdminAccess(staffUserId, db);
    if (access.isGlobalAdmin) return true;
    if (hasStaffMenuKey(access, 'admin_publicar_bots')) return true;
    const { data: prof } = await db.from('profiles').select('is_admin').eq('id', staffUserId).maybeSingle();
    return Boolean(prof?.is_admin);
}

export async function assertUserIsPlatformBot(db: SupabaseClient, userId: string): Promise<NextResponse | null> {
    const r = await fetchProfileIsBot(db, userId);
    if (!r.ok) {
        if (r.error === 'missing_column') {
            return NextResponse.json(
                {
                    error:
                        'Falta la columna profiles.is_bot en la base de datos. Ejecuta la migración SQL y marca las cuentas bot con is_bot = true.',
                },
                { status: 503 }
            );
        }
        return NextResponse.json({ error: 'No se pudo validar el perfil' }, { status: 500 });
    }
    if (!r.is_bot) {
        return NextResponse.json(
            { error: 'Solo se permiten cuentas marcadas como bot (profiles.is_bot = true).' },
            { status: 400 }
        );
    }
    return null;
}
