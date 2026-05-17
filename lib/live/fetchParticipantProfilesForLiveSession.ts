import { supabaseAuth } from '@/lib/supabase/multi-client';

export type LiveParticipantProfileRow = {
    id: string;
    full_name?: string | null;
    nickname?: string | null;
    /** Nombre público del canal de video (mismo criterio que chat del live). */
    canal_name?: string | null;
    avatar_url?: string | null;
    canal_avatar_url?: string | null;
    store_logo_url?: string | null;
    is_business?: boolean | null;
};

/**
 * Resuelve nombres y avatares de participantes en un live usando la API servidor
 * (evita RLS del cliente que solo deja leer el propio perfil).
 */
export async function fetchParticipantProfilesForLiveSession(
    sessionId: string,
    userIds: string[],
): Promise<LiveParticipantProfileRow[]> {
    const unique = [...new Set(userIds.filter(Boolean))];
    if (unique.length === 0) return [];

    const { data: { session } } = await supabaseAuth.auth.getSession();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
    }

    const res = await fetch('/api/live/participant-profiles', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({ session_id: sessionId, user_ids: unique }),
    });

    if (!res.ok) return [];

    const json = (await res.json().catch(() => null)) as { profiles?: LiveParticipantProfileRow[] } | null;
    return Array.isArray(json?.profiles) ? json!.profiles! : [];
}
