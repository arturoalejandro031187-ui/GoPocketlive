import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client'; // Nueva arquitectura
import { MirrorBridge } from '@/lib/bridge/mirror';              // Nueva arquitectura
import { getPlan, PLAN_LIMITS } from '@/lib/plans/limits';
import { getLiveHoursStatus } from '@/lib/live/hours';
import { endLiveSessionServer } from '@/lib/live/end-session-server';
import { deleteR2Folder, isR2Configured } from '@/lib/r2.service';
import { ensureLiveFeedPostForSession } from '@/lib/social/ensureLiveFeedPost';
import { accessFieldsForSession } from '@/lib/live/session-access';
import { notifyFollowersOnLiveStart } from '@/lib/live/notifyFollowersOnLiveStart';

// GET: List all live sessions with pagination (from STANDALONE DB)
export async function GET(req: NextRequest) {
    try {
        const adminLive = supabaseAdminLive();
        const url = new URL(req.url);
        const id = url.searchParams.get('id');
        const status = url.searchParams.get('status') || 'live';
        const hostId = url.searchParams.get('host_id');
        const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
        const perPage = Math.min(50, parseInt(url.searchParams.get('per_page') || '10', 10));
        const from = (page - 1) * perPage;

        let query = adminLive
            .from('live_sessions')
            .select('*', { count: 'exact' })
            .order('reaction_score', { ascending: false, nullsFirst: false })
            .order('created_at', { ascending: false })
            .range(from, from + perPage - 1);

        if (status !== 'all') {
            query = query.eq('status', status);
            if (status === 'live') {
                const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
                query = query.gte('started_at', twentyFourHoursAgo);
            }
        }
        if (id) {
            query = query.eq('id', id);
        }
        if (hostId) {
            query = query.eq('host_id', hostId);
        }

        const isPlatform = url.searchParams.get('is_platform');
        if (!id) {
            if (isPlatform === 'true') {
                query = query.eq('is_platform', true);
            } else {
                query = query.or('is_platform.is.null,is_platform.eq.false');
            }
        }

        const { data, error, count } = await query;
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        const sessions = data || [];

        // Fetch profiles and business profiles
        if (sessions.length > 0) {
            const hostIds = [...new Set(sessions.map((s: any) => s.host_id))];
            const businessProfileIds = [...new Set(sessions.map((s: any) => s.business_profile_id).filter(Boolean))];

            // 1. Fetch regular profiles
            const { data: profiles } = await adminLive
                .from('profiles')
                .select('id, full_name, nickname, avatar_url, store_name')
                .in('id', hostIds);

            // 2. Fetch business profiles if any
            let businessProfiles: any[] = [];
            if (businessProfileIds.length > 0) {
                const { data: bProfiles } = await adminLive
                    .from('business_profiles')
                    .select('id, name, avatar_url, handle')
                    .in('id', businessProfileIds);
                businessProfiles = bProfiles || [];
            }

            const profileMap: Record<string, any> = {};
            (profiles || []).forEach((p: any) => { profileMap[p.id] = p; });

            const bProfileMap: Record<string, any> = {};
            businessProfiles.forEach((bp: any) => { bProfileMap[bp.id] = bp; });

            sessions.forEach((s: any) => {
                const businessId = s.business_profile_id;
                if (businessId && bProfileMap[businessId]) {
                    const bp = bProfileMap[businessId];
                    // Atribuir identidad de negocio al objeto 'profiles' para que la UI lo use directamente
                    s.profiles = {
                        id: s.host_id,
                        full_name: bp.name,
                        nickname: bp.handle,
                        avatar_url: bp.avatar_url,
                        store_name: bp.name,
                        is_business: true,
                        business_profile_id: bp.id
                    };
                } else {
                    s.profiles = profileMap[s.host_id] || null;
                }
            });
        }

        // Resolve live thumbnails
        await Promise.all(sessions.map(async (s: any) => {
            if (s.status !== 'live' || s.thumbnail_url) return;
            try {
                const thumbUrl = `https://livekit.gopocket.com.mx/thumbs/${s.id}.jpg`;
                const r = await fetch(thumbUrl, { method: 'HEAD', signal: AbortSignal.timeout(2000) });
                if (r.ok) s.thumbnail_url = thumbUrl;
            } catch { }
        }));

        const res = NextResponse.json({
            sessions,
            total: count ?? 0,
            page,
            per_page: perPage,
            total_pages: Math.ceil((count ?? 0) / perPage),
        });
        res.headers.set('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=30');
        return res;
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// POST: Create a new live session (STANDALONE DB) + Mirroring
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const adminLive = supabaseAdminLive();

        const plan = await getPlan(auth.effectiveUserId);
        if (plan === 'basic') {
            return NextResponse.json(
                { error: 'GoPocket Live requiere Plan Pro o Platinum.' },
                { status: 403 }
            );
        }

        const hoursStatus = await getLiveHoursStatus(auth.effectiveUserId, plan);
        if (!hoursStatus.can_go_live) {
            return NextResponse.json(
                { error: 'No tienes horas de live disponibles.', hours_status: hoursStatus },
                { status: 403 }
            );
        }

        const body = await req.json();
        const { title, description, product_ids, business_profile_id } = body;

        if (!title || title.trim().length < 3) {
            return NextResponse.json({ error: 'El título es muy corto' }, { status: 400 });
        }

        const { access_type, access_code } = accessFieldsForSession(body.access_type);

        const { data: session, error } = await adminLive
            .from('live_sessions')
            .insert({
                host_id: auth.effectiveUserId,
                business_profile_id: business_profile_id || null, // Guardar identidad de negocio
                title: title.trim(),
                description: description || null,
                product_ids: product_ids || [],
                event_type: body.event_type || 'venta_live',
                access_type,
                access_code,
                status: 'live',
                started_at: new Date().toISOString(),
                broadcast_mode: body.broadcast_mode || 'browser'
            })
            .select()
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        // 🌉 MIRRORING: Notificar a GoPocket principal
        await MirrorBridge.publishSession({
            id: session.id,
            host_id: session.host_id,
            business_profile_id: session.business_profile_id, // Incluir en mirroring
            title: session.title,
            status: session.status,
            event_type: session.event_type
        });

        return NextResponse.json({ ok: true, session });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// PATCH: Update session (end it) + Mirroring
export async function PATCH(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const adminLive = supabaseAdminLive();
        const body = await req.json();
        const { session_id, action, broadcast_secs } = body;

        const { data: session } = await adminLive
            .from('live_sessions')
            .select('*')
            .eq('id', session_id)
            .single();

        if (!session) return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });

        const isHost = session.host_id === auth.effectiveUserId;
        let isAdmin = false;
        if (!isHost) {
            const adminCentral = supabaseAdminAuth();
            const { data: adminRow } = await adminCentral
                .from('admin_users')
                .select('user_id')
                .eq('user_id', auth.userId)
                .maybeSingle();
            isAdmin = !!adminRow;
        }

        if (!isHost && !isAdmin) {
            return NextResponse.json({ error: 'No autorizado para modificar esta sesión' }, { status: 403 });
        }

        if (action === 'start') {
            await adminLive.from('live_sessions').update({
                status: 'live',
                started_at: new Date().toISOString()
            }).eq('id', session_id);

            // 🌉 MIRRORING: Start
            await MirrorBridge.publishSession({
                id: session.id,
                host_id: session.host_id,
                title: session.title,
                status: 'live',
                event_type: session.event_type
            });

            const { data: fresh } = await adminLive.from('live_sessions').select('*').eq('id', session_id).single();
            if (fresh) {
                const row = fresh as Record<string, unknown>;
                void ensureLiveFeedPostForSession({
                    id: String(row.id),
                    host_id: String(row.host_id),
                    title: typeof row.title === 'string' ? row.title : null,
                    description: typeof row.description === 'string' ? row.description : null,
                    access_type: typeof row.access_type === 'string' ? row.access_type : null,
                    business_profile_id:
                        typeof row.business_profile_id === 'string' ? row.business_profile_id : null,
                }).catch((e) => console.warn('[PATCH start] ensureLiveFeedPostForSession:', e));
            }

            try {
                await notifyFollowersOnLiveStart({
                    sessionId: session_id,
                    hostId: session.host_id,
                    title: session.title,
                });
            } catch (e) {
                console.warn('[PATCH start] notifyFollowersOnLiveStart:', e);
            }

            return NextResponse.json({ ok: true, status: 'live' });
        }

        if (action === 'end') {
            const result = await endLiveSessionServer(session_id, broadcast_secs);
            return NextResponse.json(result);
        }

        return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
