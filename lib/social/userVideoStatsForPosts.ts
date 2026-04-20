import type { SupabaseClient } from '@supabase/supabase-js';
import { isPostVideoUrl } from '@/lib/social/postAttachmentMedia';
import { normalizePublicVideoUrl } from '@/lib/storage/normalizeVideoPublicUrl';

export type VideoStorageMetric = {
    url: string;
    view_count: number;
    play_count: number;
};

/**
 * Añade métricas de almacén para URLs de vídeo que correspondan a `user_video_files`.
 */
export async function attachUserVideoStatsToPosts(
    db: SupabaseClient,
    posts: any[],
): Promise<any[]> {
    if (!posts?.length) return posts;

    try {
    const normalized = new Set<string>();
    for (const p of posts) {
        const imgs = Array.isArray(p.images) ? p.images : [];
        for (const img of imgs) {
            if (typeof img === 'string' && isPostVideoUrl(img)) {
                const n = normalizePublicVideoUrl(img);
                if (n) normalized.add(n);
            }
        }
        const shared = p.shared_post;
        const simgs = shared && Array.isArray(shared.images) ? shared.images : [];
        for (const img of simgs) {
            if (typeof img === 'string' && isPostVideoUrl(img)) {
                const n = normalizePublicVideoUrl(img);
                if (n) normalized.add(n);
            }
        }
    }

    if (normalized.size === 0) return posts;

    const list = [...normalized];
    const { data: rows, error } = await db
        .from('user_video_files')
        .select('public_url, view_count, play_count')
        .in('public_url', list);

    if (error || !rows?.length) {
        return posts;
    }

    const byUrl = new Map<string, { view_count: number; play_count: number }>();
    for (const r of rows as Array<{ public_url: string; view_count: number | null; play_count: number | null }>) {
        byUrl.set(normalizePublicVideoUrl(r.public_url), {
            view_count: Number(r.view_count) || 0,
            play_count: Number(r.play_count) || 0,
        });
    }

    return posts.map((p) => {
        const metrics: VideoStorageMetric[] = [];
        const pushFor = (img: string) => {
            if (!isPostVideoUrl(img)) return;
            const n = normalizePublicVideoUrl(img);
            const stats = byUrl.get(n);
            if (stats) metrics.push({ url: img, view_count: stats.view_count, play_count: stats.play_count });
        };
        for (const img of Array.isArray(p.images) ? p.images : []) {
            if (typeof img === 'string') pushFor(img);
        }
        const sp = p.shared_post;
        for (const img of sp && Array.isArray(sp.images) ? sp.images : []) {
            if (typeof img === 'string') pushFor(img);
        }
        if (metrics.length === 0) return p;
        return { ...p, video_storage_metrics: metrics };
    });
    } catch (e) {
        console.warn('[attachUserVideoStatsToPosts]', e);
        return posts;
    }
}
