import type { SupabaseClient } from '@supabase/supabase-js';

export function normalizeBusinessHandle(h: string) {
    return String(h || '')
        .replace(/^@+/, '')
        .trim()
        .toLowerCase();
}

export function isValidBusinessHandle(h: string) {
    return /^[a-z0-9_\-]{2,40}$/.test(h);
}

/**
 * Handle único entre negocios y no colisiona con nickname de persona (Auth + Live).
 */
export async function assertBusinessHandleAvailable(
    db: SupabaseClient,
    adminAuth: SupabaseClient,
    handle: string,
    excludeBusinessProfileId: string | null
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
    const h = normalizeBusinessHandle(handle);
    if (!h || !isValidBusinessHandle(h)) {
        return {
            ok: false,
            error: 'El handle solo puede tener letras minúsculas, números, - y _ (2-40 caracteres)',
            status: 400,
        };
    }

    let q = db.from('business_profiles').select('id').eq('handle', h);
    if (excludeBusinessProfileId) {
        q = q.neq('id', excludeBusinessProfileId);
    }
    const { data: existsBp } = await q.maybeSingle();
    if (existsBp) {
        return { ok: false, error: `El handle @${h} ya está en uso por otro negocio`, status: 409 };
    }

    const { data: existsPersonAuth } = await adminAuth.from('profiles').select('id').eq('nickname', h).maybeSingle();

    const { data: existsPersonLive } = await db.from('profiles').select('id').eq('nickname', h).maybeSingle();

    if (existsPersonAuth || existsPersonLive) {
        return { ok: false, error: `El handle @${h} ya lo usa un perfil de persona`, status: 409 };
    }

    return { ok: true };
}
