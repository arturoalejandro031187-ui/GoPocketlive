import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { enrichCampaignRowsWithEngagement } from '@/lib/ads/enrichCampaignEngagement';

// ─── GET: obtener anuncios activos para un live ──────────────────────────────
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const sessionId = searchParams.get('session_id');
        const type = searchParams.get('type'); // overlay | video | product_spotlight

        const admin = supabaseAdminLive();

        // Verificar si la sesión es gratuita o pagada
        // Si no hay session_id (ej. GoPocket TV en modo YouTube), se asume sesión con ads
        if (sessionId) {
            const { data: session } = await admin
                .from('live_sessions')
                .select('is_free_session')
                .eq('id', sessionId)
                .single();

            // Si es sesión pagada (horas extra), no mostrar anuncios
            if (session && session.is_free_session === false) {
                return NextResponse.json({ ads: [], ad_free: true });
            }
        }

        const context = searchParams.get('context') ?? 'live'; // 'feed' | 'sidebar' | 'live' | 'shell'

        // Obtener anuncios activos y aprobados con presupuesto restante
        let query = admin
            .from('live_ad_campaigns')
            .select('id, type, title, subtitle, caption, content_url, target_url, cta_text, duration_secs, frequency_mins, advertiser_name, advertiser_id, priority, objective, budget_mxn, budget_spent, billing_model, cost_per_impression, show_in_feed, show_in_live_sidebar, promotion_subject, promotion_ref')
            .eq('is_active', true)
            .eq('approval_status', 'approved');

        // Filtrar por contexto
        if (context === 'feed') {
            query = query.eq('show_in_feed', true);
        } else if (context === 'sidebar') {
            query = query.eq('show_in_live_sidebar', true);
        } else if (context === 'shell') {
            // Menú global / franja principal: cualquier campaña visible en muro o panel live
            query = query.or('show_in_feed.eq.true,show_in_live_sidebar.eq.true');
        }

        // Filtrar por tipo si se especifica
        if (type) {
            query = query.eq('type', type);
        }

        // Filtrar por fecha (solo campañas vigentes)
        const now = new Date().toISOString();
        query = query.or(`start_date.is.null,start_date.lte.${now}`);
        query = query.or(`end_date.is.null,end_date.gte.${now}`);

        const { data: rawAds, error } = await query;

        // Algoritmo de scoring: mayor presupuesto restante → mayor prioridad
        const ads = (rawAds ?? [])
            .filter(ad => {
                // Filtrar campañas sin presupuesto restante (billing fixed o per_impression)
                if ((ad.budget_mxn ?? 0) > 0 && (ad.budget_spent ?? 0) >= (ad.budget_mxn ?? 0)) return false;
                return true;
            })
            .map(ad => {
                const budgetRatio = (ad.budget_mxn ?? 0) > 0
                    ? Math.max(0, ((ad.budget_mxn - (ad.budget_spent ?? 0)) / ad.budget_mxn))
                    : 0.5; // Sin presupuesto asignado → score medio
                const score = (ad.priority ?? 1) * (1 + budgetRatio * 0.5) + Math.random() * 0.1;
                return { ...ad, _score: score };
            })
            .sort((a, b) => b._score - a._score)
            .map(({ _score, ...ad }) => ad);

        if (error) throw error;

        const list = ads || [];
        const withCounts = await enrichCampaignRowsWithEngagement(admin, list);

        const likedSet = new Set<string>();
        const ids = withCounts.map((a) => a.id).filter(Boolean);
        if (ids.length > 0) {
            try {
                const authHeader = req.headers.get('authorization');
                const bearer = authHeader?.replace('Bearer ', '');
                if (bearer) {
                    const { data: { user } } = await supabaseAdminAuth().auth.getUser(bearer);
                    if (user?.id) {
                        const { data: mine, error: mineErr } = await admin
                            .from('live_ad_reactions')
                            .select('campaign_id')
                            .eq('user_id', user.id)
                            .in('campaign_id', ids);
                        if (!mineErr) {
                            for (const r of mine || []) {
                                likedSet.add(String((r as { campaign_id: string }).campaign_id));
                            }
                        }
                    }
                }
            } catch (engErr) {
                console.warn('[Live Ads] liked_by_me enrich skipped:', engErr);
            }
        }

        const enriched = withCounts.map((a) => ({
            ...a,
            liked_by_me: likedSet.has(a.id),
        }));

        return NextResponse.json({ ads: enriched, ad_free: false });
    } catch (e: any) {
        console.error('[Live Ads] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// ─── POST: registrar impresión ───────────────────────────────────────────────
export async function POST(req: NextRequest) {
    try {
        const { campaign_id, session_id, viewer_id, type } = await req.json();

        if (!campaign_id || !type) {
            return NextResponse.json({ error: 'campaign_id y type requeridos' }, { status: 400 });
        }

        const admin = supabaseAdminLive();

        // Registrar impresión/click
        await admin.from('live_ad_impressions').insert({
            campaign_id,
            session_id: session_id || null,
            viewer_id: viewer_id || null,
            type,
        });

        // Incrementar contador en la campaña (select + increment)
        const { data: campaign } = await admin
            .from('live_ad_campaigns')
            .select('impressions, clicks')
            .eq('id', campaign_id)
            .single();

        if (campaign) {
            const updates: Record<string, number> = {};
            if (type === 'impression') updates.impressions = (campaign.impressions || 0) + 1;
            if (type === 'click') updates.clicks = (campaign.clicks || 0) + 1;

            if (Object.keys(updates).length > 0) {
                await admin.from('live_ad_campaigns').update(updates).eq('id', campaign_id);
            }
        }

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        console.error('[Live Ads] Track error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

