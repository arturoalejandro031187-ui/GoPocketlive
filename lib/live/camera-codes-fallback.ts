import type { SupabaseClient } from '@supabase/supabase-js';

export type CameraCodePayload = {
    token: string;
    livekit_url: string;
    identity: string;
    expires_at: string;
    session_id: string;
};

export function isUniqueViolation(err: unknown): boolean {
    return (err as { code?: string })?.code === '23505';
}

/** Guarda código en live_sessions.camera_short_codes (respaldo si no existe la tabla dedicada). */
export async function saveCameraCodeToSessionJsonb(
    admin: SupabaseClient,
    sessionId: string,
    code: string,
    payload: CameraCodePayload,
): Promise<{ ok: true } | { error: string }> {
    const { data: row, error: selErr } = await admin
        .from('live_sessions')
        .select('camera_short_codes')
        .eq('id', sessionId)
        .maybeSingle();

    if (selErr) return { error: selErr.message };

    const current = (row?.camera_short_codes as Record<string, CameraCodePayload> | null) || {};
    const next = { ...current, [code]: payload };

    const { error: upErr } = await admin.from('live_sessions').update({ camera_short_codes: next }).eq('id', sessionId);

    if (upErr) {
        const msg = upErr.message || '';
        if (msg.includes('camera_short_codes') && (msg.includes('column') || msg.includes('does not exist'))) {
            return {
                error:
                    'Falta la columna camera_short_codes. En Supabase Live → SQL: ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS camera_short_codes jsonb DEFAULT \'{}\'::jsonb;',
            };
        }
        return { error: upErr.message };
    }
    return { ok: true };
}

/** Canjea código guardado en JSONB (escaneo reciente de sesiones). */
export async function redeemCameraCodeFromSessionJsonb(
    admin: SupabaseClient,
    code: string,
): Promise<{
    token: string;
    url: string;
    session_id: string;
    identity: string;
} | null> {
    const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const { data: sessions, error } = await admin
        .from('live_sessions')
        .select('id, camera_short_codes')
        .gte('updated_at', since)
        .limit(800);

    if (error || !sessions?.length) return null;

    const now = Date.now();
    for (const s of sessions) {
        const map = s.camera_short_codes as Record<string, CameraCodePayload> | null;
        if (!map || typeof map !== 'object') continue;
        const entry = map[code];
        if (!entry?.token || !entry.livekit_url) continue;
        if (new Date(entry.expires_at).getTime() < now) continue;
        return {
            token: entry.token,
            url: entry.livekit_url,
            session_id: entry.session_id || s.id,
            identity: entry.identity,
        };
    }
    return null;
}
