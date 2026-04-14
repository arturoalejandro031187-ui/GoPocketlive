import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Nombre comercial único entre negocios (comparación exacta tras trim).
 */
export async function assertBusinessNameAvailable(
    db: SupabaseClient,
    name: string,
    excludeBusinessProfileId: string | null
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
    const n = String(name || '').trim();
    if (n.length < 2 || n.length > 80) {
        return { ok: false, error: 'El nombre debe tener entre 2 y 80 caracteres', status: 400 };
    }

    let q = db.from('business_profiles').select('id').eq('name', n);
    if (excludeBusinessProfileId) {
        q = q.neq('id', excludeBusinessProfileId);
    }
    const { data: row } = await q.maybeSingle();
    if (row) {
        return { ok: false, error: 'Ya existe otro negocio con ese nombre exacto', status: 409 };
    }
    return { ok: true };
}
