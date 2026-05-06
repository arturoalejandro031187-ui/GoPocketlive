import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { readRifaConfigFromR2 } from '@/lib/live/rifaConfigRead';

export async function getMergedRifaConfig(sessionId: string): Promise<Record<string, unknown>> {
    const admin = supabaseLiveDataAdmin();
    const [r2, { data: sess }] = await Promise.all([
        readRifaConfigFromR2(sessionId),
        admin.from('live_sessions').select('event_config').eq('id', sessionId).maybeSingle(),
    ]);
    const ec =
        sess?.event_config && typeof sess.event_config === 'object' ? (sess.event_config as Record<string, unknown>) : {};
    return { ...ec, ...r2 };
}

export function mergedTotalTickets(merged: Record<string, unknown>): number {
    const n = Number(merged.total_tickets);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 100;
}
