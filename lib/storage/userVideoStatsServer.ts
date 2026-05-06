import type { SupabaseClient } from '@supabase/supabase-js';
import { normalizePublicVideoUrl } from '@/lib/storage/normalizeVideoPublicUrl';

export async function resolveUserVideoFileIdByPublicUrl(
    admin: SupabaseClient,
    rawUrl: string,
): Promise<{ id: string; view_count: number; play_count: number } | null> {
    const cleaned = normalizePublicVideoUrl(rawUrl);
    if (!cleaned) return null;

    const variants = [cleaned, rawUrl.trim()].filter((v, i, a) => v && a.indexOf(v) === i);

    for (const u of variants) {
        const { data, error } = await admin
            .from('user_video_files')
            .select('id, view_count, play_count')
            .eq('public_url', u)
            .maybeSingle();
        if (!error && data?.id) {
            return {
                id: data.id,
                view_count: Number(data.view_count) || 0,
                play_count: Number(data.play_count) || 0,
            };
        }
    }

    return null;
}

export async function incrementUserVideoStats(
    admin: SupabaseClient,
    fileId: string,
    event: 'view' | 'play',
): Promise<{ ok: true; view_count: number; play_count: number } | { ok: false; error: string }> {
    const { data, error } = await admin.rpc('user_video_increment_stats', {
        p_file_id: fileId,
        p_event: event,
    });

    if (error) {
        console.error('[user_video_increment_stats]', error);
        return { ok: false, error: error.message || 'rpc_error' };
    }

    let raw: unknown = data;
    if (typeof raw === 'string') {
        try {
            raw = JSON.parse(raw) as unknown;
        } catch {
            return { ok: false, error: 'rpc_payload_parse_error' };
        }
    }

    const row = raw as { ok?: boolean; error?: string; view_count?: unknown; play_count?: unknown } | null;
    if (!row || row.ok === false) {
        return { ok: false, error: typeof row?.error === 'string' ? row.error : 'not_found' };
    }

    return {
        ok: true,
        view_count: Number(row.view_count) || 0,
        play_count: Number(row.play_count) || 0,
    };
}
