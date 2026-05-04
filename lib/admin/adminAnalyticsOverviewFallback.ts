import type { SupabaseClient } from '@supabase/supabase-js';

const MAX_PAGE_ROWS = 50_000;
const MAX_POST_ROWS = 50_000;
const BATCH = 1000;

function pathKey(page_path: string | null | undefined): string {
    const t = String(page_path ?? '').trim();
    return t ? t : '(sin-path)';
}

function srcKey(source: string | null | undefined): string {
    const t = String(source ?? '').trim();
    return t ? t : 'direct';
}

function visKey(visitor_hash: string | null | undefined, session_id: string | null | undefined): string | null {
    const v = String(visitor_hash ?? '').trim();
    const s = String(session_id ?? '').trim();
    return v || s || null;
}

function pidKey(post_id: string | null | undefined): string | null {
    const t = String(post_id ?? '').trim();
    return t || null;
}

export type AnalyticsAggJson = Record<string, unknown>;

/**
 * Si la RPC `admin_web_analytics_overview` no existe en producción, agrega en Node
 * leyendo eventos por lotes (misma lógica que la migración SQL).
 * Totales de filas usan count exacto; métricas DISTINCT pueden truncarse si hay > límites.
 */
export async function buildAdminAnalyticsOverviewFallback(
    db: SupabaseClient,
    sinceIso: string
): Promise<{ agg: AnalyticsAggJson; truncated: boolean; warning: string | null }> {
    const [{ count: pageTotal }, { count: postTotal }, { count: guestPageTotal }] = await Promise.all([
        db.from('web_page_events').select('*', { count: 'exact', head: true }).gte('created_at', sinceIso),
        db.from('web_post_views').select('*', { count: 'exact', head: true }).gte('created_at', sinceIso),
        db.from('web_page_events').select('*', { count: 'exact', head: true }).eq('is_guest', true).gte('created_at', sinceIso),
    ]);

    const page_views = typeof pageTotal === 'number' ? pageTotal : 0;
    const post_views = typeof postTotal === 'number' ? postTotal : 0;
    const guest_page_views_exact = typeof guestPageTotal === 'number' ? guestPageTotal : 0;

    let pageRowsFetched = 0;
    let truncated = false;

    const pageNorm: Array<{
        path_key: string;
        src_key: string;
        soc_key: string | null;
        is_guest: boolean;
        vis_key: string | null;
        sess_key: string | null;
    }> = [];

    for (let offset = 0; pageRowsFetched < MAX_PAGE_ROWS; offset += BATCH) {
        const { data, error } = await db
            .from('web_page_events')
            .select('page_path, source, social_network, is_guest, visitor_hash, session_id')
            .gte('created_at', sinceIso)
            .order('created_at', { ascending: false })
            .range(offset, offset + BATCH - 1);

        if (error) {
            console.error('[adminAnalyticsOverviewFallback] web_page_events', error);
            break;
        }
        const rows = data || [];
        if (rows.length === 0) break;

        for (const r of rows as any[]) {
            const path_key = pathKey(r.page_path);
            const src_key = srcKey(r.source);
            const socRaw = String(r.social_network ?? '').trim();
            const soc_key = socRaw || null;
            const is_guest = Boolean(r.is_guest);
            const vis_key = visKey(r.visitor_hash, r.session_id);
            const sessRaw = String(r.session_id ?? '').trim();
            const sess_key = sessRaw || null;
            pageNorm.push({ path_key, src_key, soc_key, is_guest, vis_key, sess_key });
        }
        pageRowsFetched += rows.length;
        if (rows.length < BATCH) break;
        if (pageRowsFetched >= MAX_PAGE_ROWS) {
            truncated = true;
            break;
        }
    }

    let postRowsFetched = 0;
    const postNorm: Array<{ pid: string | null; vis_key: string | null }> = [];

    for (let offset = 0; postRowsFetched < MAX_POST_ROWS; offset += BATCH) {
        const { data, error } = await db
            .from('web_post_views')
            .select('post_id, visitor_hash, session_id')
            .gte('created_at', sinceIso)
            .order('created_at', { ascending: false })
            .range(offset, offset + BATCH - 1);

        if (error) {
            console.error('[adminAnalyticsOverviewFallback] web_post_views', error);
            break;
        }
        const rows = data || [];
        if (rows.length === 0) break;

        for (const r of rows as any[]) {
            const pid = pidKey(r.post_id);
            const vis_key = visKey(r.visitor_hash, r.session_id);
            postNorm.push({ pid, vis_key });
        }
        postRowsFetched += rows.length;
        if (rows.length < BATCH) break;
        if (postRowsFetched >= MAX_POST_ROWS) {
            truncated = true;
            break;
        }
    }

    const visPage = new Set<string>();
    const visPageGuest = new Set<string>();
    const sess = new Set<string>();
    for (const p of pageNorm) {
        if (p.vis_key) {
            visPage.add(p.vis_key);
            if (p.is_guest) visPageGuest.add(p.vis_key);
        }
        if (p.sess_key) sess.add(p.sess_key);
    }

    const visPost = new Set<string>();
    for (const p of postNorm) {
        if (p.vis_key) visPost.add(p.vis_key);
    }

    function topMap(map: Map<string, number>, limit: number): { key: string; count: number }[] {
        return [...map.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, limit)
            .map(([key, count]) => ({ key, count }));
    }

    const byPath = new Map<string, number>();
    const byPathGuest = new Map<string, number>();
    const bySrc = new Map<string, number>();
    const bySoc = new Map<string, number>();
    for (const p of pageNorm) {
        byPath.set(p.path_key, (byPath.get(p.path_key) || 0) + 1);
        if (p.is_guest) byPathGuest.set(p.path_key, (byPathGuest.get(p.path_key) || 0) + 1);
        bySrc.set(p.src_key, (bySrc.get(p.src_key) || 0) + 1);
        if (p.soc_key) bySoc.set(p.soc_key, (bySoc.get(p.soc_key) || 0) + 1);
    }

    const byPost = new Map<string, number>();
    for (const p of postNorm) {
        if (p.pid) byPost.set(p.pid, (byPost.get(p.pid) || 0) + 1);
    }

    const warning = truncated
        ? 'Muestra analítica parcial: hay más eventos que el límite de lectura en fallback. Crea la función admin_web_analytics_overview en Supabase (migración 20260528140000) para agregación completa en BD.'
        : null;

    const agg: AnalyticsAggJson = {
        totals: {
            page_views,
            post_views,
            unique_visitors: visPage.size,
            unique_guest_visitors: visPageGuest.size,
            unique_sessions: sess.size,
            unique_post_visitors: visPost.size,
            guest_page_views: guest_page_views_exact,
        },
        top_pages: topMap(byPath, 20),
        top_guest_pages: topMap(byPathGuest, 20),
        top_posts: topMap(byPost, 20),
        traffic_sources: topMap(bySrc, 10),
        social_sources: topMap(bySoc, 10),
    };

    return { agg, truncated, warning };
}

export function isRpcMissingError(msg: string): boolean {
    const m = (msg || '').toLowerCase();
    return (
        m.includes('admin_web_analytics_overview') ||
        m.includes('could not find the function') ||
        m.includes('schema cache') ||
        (m.includes('function') && m.includes('does not exist')) ||
        m.includes('pgrst202')
    );
}
