import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { createClient } from '@supabase/supabase-js';

export type AdminSessionsOverviewPayload = {
    stats: {
        live_now: number;
        scheduled: number;
        ended: number;
        mins_today: number;
        mins_month: number;
        avg_ended_mins: number;
        lives_today: number;
    };
    capacity: {
        server: string;
        safe_simultaneous: number;
        safe_lives_per_day: number;
        viewers_per_live: string;
    };
    sessions: Array<{
        id: string;
        host_id: string | null;
        title: string | null;
        status: string | null;
        event_type: string | null;
        viewer_count: number | null;
        started_at: string | null;
        ended_at: string | null;
        created_at: string;
        host_name: string;
        duration_mins: number;
    }>;
};

type LiveRow = {
    id: string;
    host_id: string | null;
    title: string | null;
    status: string | null;
    event_type: string | null;
    viewer_count: number | null;
    started_at: string | null;
    ended_at: string | null;
    created_at: string;
};

function minutesBetween(startIso?: string | null, endIso?: string | null): number {
    if (!startIso || !endIso) return 0;
    const start = new Date(startIso).getTime();
    const end = new Date(endIso).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
    return Math.max(0, Math.round((end - start) / 60000));
}

/**
 * Lee live_sessions (service role Live) y enriquece con nombres desde Supabase principal.
 */
export async function buildAdminSessionsOverview(limit = 300): Promise<AdminSessionsOverviewPayload> {
    const cap = Math.min(500, Math.max(1, Math.floor(limit)));
    const admin = supabaseAdminLive();

    const { data: sessionsData, error } = await admin
        .from('live_sessions')
        .select('id, host_id, title, status, event_type, viewer_count, started_at, ended_at, created_at')
        .order('created_at', { ascending: false })
        .limit(cap);

    if (error) {
        const hint =
            /jwt|api key|invalid/i.test(error.message || '')
                ? ' Revisa en Vercel que SUPABASE_URL_LIVE y SUPABASE_SERVICE_ROLE_KEY_LIVE sean del mismo proyecto (GoPocket-Live-Standalone).'
                : '';
        throw new Error(`${error.message}${hint}`);
    }

    const sessions = (sessionsData || []) as LiveRow[];
    const hostIds = Array.from(new Set(sessions.map((s) => s.host_id).filter(Boolean))) as string[];

    const profileMap: Record<string, string> = {};
    if (hostIds.length > 0) {
        const authUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
        const authServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
        if (authUrl && authServiceKey) {
            const supabaseAdminPrimary = createClient(authUrl, authServiceKey, {
                auth: { persistSession: false, autoRefreshToken: false },
            });
            const { data: profiles } = await supabaseAdminPrimary
                .from('profiles')
                .select('id, full_name, nickname')
                .in('id', hostIds);
            (profiles || []).forEach((p: any) => {
                profileMap[p.id] = p.full_name || p.nickname || 'Usuario';
            });
        }
    }

    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const liveNow = sessions.filter((s) => s.status === 'live').length;
    const scheduled = sessions.filter((s) => s.status === 'scheduled').length;
    const ended = sessions.filter((s) => s.status === 'ended').length;
    const liveToday = sessions.filter((s) => {
        const t = new Date(s.created_at).getTime();
        return Number.isFinite(t) && t >= dayStart;
    }).length;

    let minsToday = 0;
    let minsMonth = 0;
    let endedMinsTotal = 0;
    let endedCount = 0;
    for (const s of sessions) {
        const mins = minutesBetween(s.started_at, s.ended_at);
        if (mins <= 0) continue;
        const endedAtMs = s.ended_at ? new Date(s.ended_at).getTime() : 0;
        if (endedAtMs >= dayStart) minsToday += mins;
        if (endedAtMs >= monthStart) minsMonth += mins;
        if (s.status === 'ended') {
            endedMinsTotal += mins;
            endedCount += 1;
        }
    }

    const avgEndedMins = endedCount > 0 ? Math.round(endedMinsTotal / endedCount) : 0;
    const list = sessions.slice(0, 100).map((s) => ({
        ...s,
        host_name: s.host_id ? profileMap[s.host_id] || 'Usuario' : 'Sistema',
        duration_mins: minutesBetween(s.started_at, s.ended_at),
    }));

    return {
        stats: {
            live_now: liveNow,
            scheduled,
            ended,
            mins_today: minsToday,
            mins_month: minsMonth,
            avg_ended_mins: avgEndedMins,
            lives_today: liveToday,
        },
        capacity: {
            server: 'Hetzner CPX41',
            safe_simultaneous: 50,
            safe_lives_per_day: 500,
            viewers_per_live: 'infinite',
        },
        sessions: list,
    };
}
