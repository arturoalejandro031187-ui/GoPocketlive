import { supabaseAdminLive } from '@/lib/supabase/multi-client';

type Db = ReturnType<typeof supabaseAdminLive>;

/**
 * Enriquece posts con `live_session_id` usando `live_sessions` (service role):
 * estado en vivo, miniatura, contador (home / RLS sin depender del cliente).
 */
export async function enrichPostsWithLiveSessionReplay(
    db: Db,
    posts: Array<Record<string, unknown> & { live_session_id?: string | null }>
): Promise<Array<Record<string, unknown> & { live_session_id?: string | null }>> {
    const ids = [...new Set(posts.map((p) => p.live_session_id).filter(Boolean) as string[])];
    if (ids.length === 0) return posts;

    const { data: rows, error } = await db
        .from('live_sessions')
        .select('id, status, viewer_count, thumbnail_url')
        .in('id', ids);

    if (error || !rows?.length) return posts;

    const byId = Object.fromEntries((rows as { id: string }[]).map((r) => [r.id, r]));

    return posts.map((p) => {
        const sid = p.live_session_id;
        if (!sid || typeof sid !== 'string') return p;
        const s = byId[sid] as
            | {
                  status?: string | null;
                  viewer_count?: number | null;
                  thumbnail_url?: string | null;
              }
            | undefined;
        if (!s) return p;

        const st = String(s.status || '').toLowerCase();
        const liveSessionIsLive = st === 'live' || st === 'active';
        const thumb = typeof s.thumbnail_url === 'string' ? s.thumbnail_url.trim() : '';
        const vc = typeof s.viewer_count === 'number' ? s.viewer_count : null;

        return {
            ...p,
            live_session_status: s.status ?? null,
            live_session_is_live: liveSessionIsLive,
            live_session_thumbnail_url: thumb.length > 0 ? thumb : null,
            live_session_viewer_count: vc,
        };
    });
}
