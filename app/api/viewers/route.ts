import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import {
    getLiveHlsAutoEgressMinViewers,
    isLiveHlsAutoEgressFromViewersEnabled,
} from '@/lib/live/autoEgressThreshold';

export const dynamic = 'force-dynamic';

const LIVE_MIN_MS_BEFORE_AUTO_EGRESS = 30_000;

/**
 * Viewer tracking with unique tab IDs to prevent refresh-inflated counts.
 *
 * The client generates a random `viewer_id` (UUID) stored in sessionStorage.
 * - join:  UPSERT into live_viewers(session_id, viewer_id, last_seen). 
 *          viewer_count = count of rows with last_seen > now - 90s
 * - leave: DELETE the row.
 * - heartbeat: UPDATE last_seen.
 *
 * Falls back gracefully if live_viewers table doesn't exist yet
 * (uses simple +/- on viewer_count column).
 *
 * Replay automático en muro: ver `lib/live/autoEgressThreshold.ts` (por defecto ON, min. espectadores 0).
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { session_id, action, viewer_id } = body; // action: 'join' | 'leave' | 'heartbeat'

        if (!session_id || !['join', 'leave', 'heartbeat', 'sync'].includes(action)) {
            return NextResponse.json({ error: 'session_id and action required' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();

        // ── Sync action: direct count update from Realtime Presence ──────────
        if (action === 'sync') {
            const count = Math.max(0, Number(body.viewer_count ?? 0));
            await admin.from('live_sessions')
                .update({ viewer_count: count })
                .eq('id', session_id);

            let egress_hls_url: string | null = null;
            const { data: sessQuick } = await admin
                .from('live_sessions')
                .select('egress_hls_url')
                .eq('id', session_id)
                .maybeSingle();
            egress_hls_url = sessQuick?.egress_hls_url || null;

            if (isLiveHlsAutoEgressFromViewersEnabled()) {
                const minViewers = getLiveHlsAutoEgressMinViewers();
                const countOk = minViewers === 0 || count >= minViewers;
                if (countOk) {
                    const { data: sess } = await admin.from('live_sessions')
                        .select('id, egress_id, egress_hls_url, started_at')
                        .eq('id', session_id)
                        .single();
                    egress_hls_url = sess?.egress_hls_url || null;
                    const startedAt = sess?.started_at ? new Date(sess.started_at).getTime() : 0;
                    const liveForMs = startedAt > 0 ? Date.now() - startedAt : 0;
                    if (!sess?.egress_id && sess?.id && liveForMs >= LIVE_MIN_MS_BEFORE_AUTO_EGRESS) {
                        try {
                            const origin = req.headers.get('origin') || req.headers.get('x-forwarded-proto') + '://' + req.headers.get('host') || '';
                            const egressRes = await fetch(`${origin}/api/egress/start`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ session_id, auto: true }),
                            });
                            const egressJson = await egressRes.json();
                            if (egressJson.ok && egressJson.hls_url) {
                                egress_hls_url = egressJson.hls_url;
                                console.log(`[Auto-Egress] Activated via sync for session ${sess.id}`);
                            }
                        } catch (err) {
                            console.warn('[Auto-Egress] Failed via sync (non-critical):', err);
                        }
                    }
                }
            }
            return NextResponse.json({ ok: true, viewer_count: count, egress_hls_url });
        }

        // Get current session
        const { data: session, error: fetchErr } = await admin
            .from('live_sessions')
            .select('id, viewer_count, status, egress_id, egress_hls_url, started_at')
            .eq('id', session_id)
            .maybeSingle();

        if (fetchErr || !session) {
            return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }

        const isTrackableLive = session.status === 'live' || session.status === 'active';
        if (!isTrackableLive) {
            return NextResponse.json({ ok: true, viewer_count: session.viewer_count || 0 });
        }

        // Try deduplicated viewer tracking via live_viewers table
        if (viewer_id) {
            try {
                if (action === 'join' || action === 'heartbeat') {
                    await admin.from('live_viewers').upsert(
                        { session_id, viewer_id, last_seen: new Date().toISOString() },
                        { onConflict: 'session_id,viewer_id' }
                    );
                } else if (action === 'leave') {
                    await admin.from('live_viewers')
                        .delete()
                        .eq('session_id', session_id)
                        .eq('viewer_id', viewer_id);
                }

                // Count active viewers (seen in last 90 seconds)
                const cutoff = new Date(Date.now() - 90_000).toISOString();
                const { count } = await admin.from('live_viewers')
                    .select('*', { count: 'exact', head: true })
                    .eq('session_id', session_id)
                    .gte('last_seen', cutoff);

                const realCount = count ?? 0;

                // Keep viewer_count column in sync
                await admin.from('live_sessions')
                    .update({ viewer_count: realCount })
                    .eq('id', session_id);

                let egress_hls_url = session.egress_hls_url || null;

                if (isLiveHlsAutoEgressFromViewersEnabled()) {
                    const minViewers = getLiveHlsAutoEgressMinViewers();
                    const now = Date.now();
                    const startedAt = session.started_at ? new Date(session.started_at).getTime() : now;
                    const liveForMs = now - startedAt;
                    const countOk = minViewers === 0 || realCount >= minViewers;

                    if (countOk && liveForMs >= LIVE_MIN_MS_BEFORE_AUTO_EGRESS && !session.egress_id && session.id) {
                        try {
                            const origin = req.headers.get('origin') || req.headers.get('x-forwarded-proto') + '://' + req.headers.get('host') || '';
                            const egressRes = await fetch(`${origin}/api/egress/start`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ session_id, auto: true }),
                            });
                            const egressJson = await egressRes.json();
                            if (egressJson.ok && egressJson.hls_url) {
                                egress_hls_url = egressJson.hls_url;
                                console.log(`[Auto-Egress] Activated for session ${session.id} at ${realCount} viewers`);
                            }
                        } catch (egressErr) {
                            console.warn('[Auto-Egress] Failed (non-critical):', egressErr);
                        }
                    }
                }

                return NextResponse.json({ ok: true, viewer_count: realCount, egress_hls_url });
            } catch {
                // live_viewers table doesn't exist yet — fall through to legacy mode
            }
        }

        // ── Legacy fallback (no deduplication) ────────────────────────────────
        const current = Number(session.viewer_count || 0);
        const newCount = action === 'join' ? current + 1 : Math.max(0, current - 1);
        await admin.from('live_sessions').update({ viewer_count: newCount }).eq('id', session_id);
        return NextResponse.json({ ok: true, viewer_count: newCount, egress_hls_url: session.egress_hls_url || null });

    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

/**
 * GET /api/viewers?session_id=XXX
 * Devuelve egress_hls_url y viewer_count para el componente FeedLiveHlsEmbed.
 * No requiere auth ni action.
 */
export async function GET(req: NextRequest) {
    try {
        const sessionId = req.nextUrl.searchParams.get('session_id') || '';
        if (!sessionId) {
            return NextResponse.json({ error: 'session_id required' }, { status: 400 });
        }
        const admin = supabaseLiveDataAdmin();
        const { data } = await admin
            .from('live_sessions')
            .select('viewer_count, egress_hls_url, status')
            .eq('id', sessionId)
            .maybeSingle();

        return NextResponse.json({
            ok: true,
            viewer_count: data?.viewer_count ?? 0,
            egress_hls_url: data?.egress_hls_url ?? null,
            status: data?.status ?? null,
        });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
