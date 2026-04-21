import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { enrichCampaignRowsWithEngagement } from '@/lib/ads/enrichCampaignEngagement';
import { debitFromLedger } from '@/lib/ledger/direct';
import { ensureUserProfilesInAuthAndLive } from '@/lib/profile/ensureUserProfiles';

// ═══════════════════════════════════════════════════════════════════════════════
// Ad Campaign Management API v2
// Table: live_ad_campaigns
// Acciones: create | update | delete | toggle | approve | reject | needs_revision
//           deduct_budget | set_auto_approve | set_billing_model
// ═══════════════════════════════════════════════════════════════════════════════

async function getConfig(adminLive: ReturnType<typeof supabaseLiveDataAdmin>) {
    const { data } = await adminLive.from('live_ads_config').select('*').eq('id', 1).single();
    return data ?? { auto_approve: false, billing_model: 'fixed', cpi: 0.05 };
}

async function isAdmin(userId: string, admin: ReturnType<typeof supabaseAdmin>): Promise<boolean> {
    const { data } = await admin.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle();
    return !!data;
}

export async function POST(req: NextRequest) {
    try {
        const authHeader = req.headers.get('authorization');
        const token = authHeader?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const admin = supabaseAdmin();
        const adminLive = supabaseLiveDataAdmin();
        const { data: { user } } = await admin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

        const body = await req.json();
        const { action, ...data } = body;

        // ── CREATE ──────────────────────────────────────────────────────────────
        if (action === 'create') {
            const config = await getConfig(adminLive);
            const autoApprove = config.auto_approve === true;
            const billingModel = config.billing_model ?? 'fixed';
            const budget = parseFloat(data.budget_mxn) || 0;

            // 1) Perfil en Live primero (FK advertiser_id → public.profiles). Sin cobro aún.
            const ensured = await ensureUserProfilesInAuthAndLive(user);
            if (!ensured.ok) {
                return NextResponse.json({ error: ensured.error || 'No se pudo preparar tu perfil' }, { status: 500 });
            }
            if (!ensured.liveOk) {
                return NextResponse.json(
                    {
                        error:
                            'No se pudo sincronizar tu perfil en la base Live. Recarga la página o vuelve a iniciar sesión. Si persiste, contacta soporte.',
                    },
                    { status: 503 },
                );
            }

            // 2) Insertar campaña antes del débito: si falla el insert, no se cobra PocketCash.
            const { data: campaign, error } = await adminLive
                .from('live_ad_campaigns')
                .insert({
                    type: data.type || 'overlay',
                    title: data.title,
                    subtitle: data.subtitle || null,
                    caption: data.caption || null,
                    content_url: data.content_url,
                    target_url: data.target_url || null,
                    cta_text: data.cta_text || 'Ver más',
                    duration_secs: data.duration_secs || 10,
                    frequency_mins: data.frequency_mins || 5,
                    advertiser_name: data.advertiser_name || user.user_metadata?.full_name || 'Anunciante',
                    advertiser_id: user.id,
                    priority: data.priority || 1,
                    objective: data.objective || 'impressions',
                    budget_mxn: budget,
                    budget_spent: 0,
                    billing_model: billingModel,
                    cost_per_impression: config.cpi || 0.05,
                    show_in_feed: data.show_in_feed !== false,
                    show_in_live_sidebar: data.show_in_live_sidebar !== false,
                    is_active: autoApprove,
                    approval_status: autoApprove ? 'approved' : 'pending',
                    impressions: 0,
                    clicks: 0,
                    start_date: data.start_date || null,
                    end_date: data.end_date || null,
                })
                .select()
                .single();

            if (error) throw error;
            if (!campaign?.id) throw new Error('La campaña no se guardó (sin id)');

            // 3) Débito Ledger solo si la fila existe; idempotencia por id de campaña.
            if (billingModel === 'fixed' && budget > 0) {
                const debitResult = await debitFromLedger(
                    user.id,
                    budget,
                    `Presupuesto publicidad: ${data.title}`,
                    'ads',
                    `ads-budget-${campaign.id}`,
                );
                if (!debitResult.ok) {
                    await adminLive.from('live_ad_campaigns').delete().eq('id', campaign.id);
                    return NextResponse.json(
                        { error: debitResult.error || 'Saldo insuficiente o error al procesar el pago' },
                        { status: 402 },
                    );
                }
            }

            return NextResponse.json({ campaign, auto_approved: autoApprove });

        }

        // ── CREATE PLATFORM PROMO (admin only, $0, sin débito — mismo esquema que create) ──
        if (action === 'create_platform_promo') {
            if (!(await isAdmin(user.id, admin))) {
                return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
            }

            const ensured = await ensureUserProfilesInAuthAndLive(user);
            if (!ensured.ok) {
                return NextResponse.json({ error: ensured.error || 'No se pudo preparar el perfil' }, { status: 500 });
            }
            if (!ensured.liveOk) {
                return NextResponse.json(
                    {
                        error:
                            'No se pudo sincronizar el perfil en la base Live. Recarga o vuelve a iniciar sesión.',
                    },
                    { status: 503 },
                );
            }

            const billingModel = 'fixed';

            const { data: campaign, error } = await adminLive
                .from('live_ad_campaigns')
                .insert({
                    type: data.type || 'overlay',
                    title: data.title,
                    subtitle: data.subtitle || null,
                    caption: data.caption || null,
                    content_url: data.content_url,
                    target_url: data.target_url || null,
                    cta_text: data.cta_text || 'Ver más',
                    duration_secs: data.duration_secs || 10,
                    frequency_mins: data.frequency_mins || 5,
                    advertiser_name: data.advertiser_name || 'GoPocket',
                    advertiser_id: user.id,
                    priority: data.priority || 1,
                    objective: data.objective || 'impressions',
                    budget_mxn: 0,
                    budget_spent: 0,
                    billing_model: billingModel,
                    cost_per_impression: (await getConfig(adminLive)).cpi || 0.05,
                    show_in_feed: data.show_in_feed !== false,
                    show_in_live_sidebar: data.show_in_live_sidebar !== false,
                    is_active: true,
                    approval_status: 'approved',
                    impressions: 0,
                    clicks: 0,
                    start_date: data.start_date || null,
                    end_date: data.end_date || null,
                    is_platform_promo: true,
                })
                .select()
                .single();

            if (error) throw error;
            if (!campaign?.id) throw new Error('La campaña no se guardó (sin id)');

            return NextResponse.json({ campaign });
        }

        // ── UPDATE ──────────────────────────────────────────────────────────────
        if (action === 'update') {
            const { id, ...updates } = data;
            if (!id) return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
            const { error } = await adminLive.from('live_ad_campaigns').update(updates).eq('id', id);
            if (error) throw error;
            return NextResponse.json({ ok: true });
        }

        // ── DELETE ──────────────────────────────────────────────────────────────
        if (action === 'delete') {
            const { id } = data;
            if (!id) return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
            const { error } = await adminLive.from('live_ad_campaigns').delete().eq('id', id);
            if (error) throw error;
            return NextResponse.json({ ok: true });
        }

        // ── TOGGLE ──────────────────────────────────────────────────────────────
        if (action === 'toggle') {
            const { id, is_active } = data;
            if (!id) return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
            const { error } = await adminLive.from('live_ad_campaigns').update({ is_active }).eq('id', id);
            if (error) throw error;
            return NextResponse.json({ ok: true });
        }

        // ── APPROVE (admin only) ─────────────────────────────────────────────────
        if (action === 'approve') {
            if (!(await isAdmin(user.id, admin))) return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
            const { id } = data;
            const { error } = await adminLive.from('live_ad_campaigns').update({
                approval_status: 'approved',
                is_active: true,
                admin_note: null,
            }).eq('id', id);
            if (error) throw error;
            return NextResponse.json({ ok: true });
        }

        // ── REJECT (admin only) ──────────────────────────────────────────────────
        if (action === 'reject') {
            if (!(await isAdmin(user.id, admin))) return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
            const { id, admin_note } = data;
            const { error } = await adminLive.from('live_ad_campaigns').update({
                approval_status: 'rejected',
                is_active: false,
                admin_note: admin_note || null,
            }).eq('id', id);
            if (error) throw error;
            return NextResponse.json({ ok: true });
        }

        // ── NEEDS REVISION (admin only) ──────────────────────────────────────────
        if (action === 'needs_revision') {
            if (!(await isAdmin(user.id, admin))) return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
            const { id, admin_note } = data;
            if (!admin_note) return NextResponse.json({ error: 'Nota requerida' }, { status: 400 });
            const { error } = await adminLive.from('live_ad_campaigns').update({
                approval_status: 'needs_revision',
                is_active: false,
                admin_note,
            }).eq('id', id);
            if (error) throw error;
            return NextResponse.json({ ok: true });
        }

        // ── FINALIZE (admin only) — pausa y marca como finalizada ───────────────
        if (action === 'finalize') {
            if (!(await isAdmin(user.id, admin))) return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
            const { id } = data;
            const { error } = await adminLive.from('live_ad_campaigns').update({
                is_active: false,
                approval_status: 'rejected',
                admin_note: 'Finalizada por el administrador',
            }).eq('id', id);
            if (error) throw error;
            return NextResponse.json({ ok: true });
        }

        // ── DEDUCT BUDGET (per_impression model) ────────────────────────────────
        if (action === 'deduct_budget') {
            const { campaign_id } = data;
            const { data: camp } = await adminLive.from('live_ad_campaigns')
                .select('id, budget_mxn, budget_spent, cost_per_impression, billing_model, advertiser_id, title, is_platform_promo')
                .eq('id', campaign_id).single();
            if (!camp || camp.billing_model !== 'per_impression') return NextResponse.json({ ok: true });
            if (camp.is_platform_promo === true) {
                return NextResponse.json({ ok: true, skipped: 'platform_promo' });
            }

            const cpi = camp.cost_per_impression || 0.05;
            const newSpent = (camp.budget_spent || 0) + cpi;
            const exhausted = newSpent >= (camp.budget_mxn || 0);

            if (camp.advertiser_id) {
                const impDebit = await debitFromLedger(
                    camp.advertiser_id,
                    cpi,
                    `Impresión publicidad: ${camp.title}`,
                    'ads_impression',
                    `ads-imp-${campaign_id}-${Date.now()}`,
                );
                if (!impDebit.ok) {
                    return NextResponse.json(
                        { error: impDebit.error || 'No se pudo registrar el cobro por impresión', ok: false },
                        { status: 402 },
                    );
                }
            }

            await adminLive.from('live_ad_campaigns').update({
                budget_spent: newSpent,
                ...(exhausted ? { is_active: false } : {}),
            }).eq('id', campaign_id);

            return NextResponse.json({ ok: true, exhausted });
        }

        // ── SET CONFIG (admin only) ──────────────────────────────────────────────
        if (action === 'set_config') {
            if (!(await isAdmin(user.id, admin))) return NextResponse.json({ error: 'Sin permisos' }, { status: 403 });
            const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
            if (typeof data.auto_approve === 'boolean') updates.auto_approve = data.auto_approve;
            if (data.billing_model) updates.billing_model = data.billing_model;
            if (data.cpi !== undefined) updates.cpi = parseFloat(data.cpi);
            await adminLive.from('live_ads_config').update(updates).eq('id', 1);
            return NextResponse.json({ ok: true });
        }

        return NextResponse.json({ error: 'Acción no válida' }, { status: 400 });
    } catch (e: any) {
        console.error('[Ads Manage] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// GET: campañas del usuario autenticado (con reporte)
export async function GET(req: NextRequest) {
    try {
        const authHeader = req.headers.get('authorization');
        const token = authHeader?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const admin = supabaseAdmin();
        const adminLive = supabaseLiveDataAdmin();
        const { data: { user } } = await admin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 });

        const adminUser = await isAdmin(user.id, admin);

        // Admin ve todas; usuario normal solo las suyas
        let query = adminLive.from('live_ad_campaigns').select('*').order('created_at', { ascending: false });
        if (!adminUser) query = query.eq('advertiser_id', user.id);

        const { data: campaigns, error } = await query;
        if (error) throw error;

        const raw = campaigns || [];
        const withEngagement = await enrichCampaignRowsWithEngagement(adminLive, raw);

        // Config de publicidad
        const config = await getConfig(adminLive);

        return NextResponse.json({ campaigns: withEngagement, config, is_admin: adminUser });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
