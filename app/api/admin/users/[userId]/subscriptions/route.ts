import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/users/[userId]/subscriptions — suscripciones de canal y de muros de negocio (como suscriptor).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ userId: string }> }) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_usuarios');
    if (auth instanceof NextResponse) return auth;
    const { db } = auth;

    const { userId } = await ctx.params;
    const uid = String(userId || '').trim().toLowerCase();
    if (!uid) return NextResponse.json({ error: 'userId requerido' }, { status: 400 });

    const nowIso = new Date().toISOString();

    const [{ data: canalRows, error: cErr }, { data: bizRows, error: bErr }] = await Promise.all([
        db
            .from('canal_subscriptions')
            .select(
                'id, subscriber_id, channel_owner_id, channel_id, status, period, scope, amount_paid_mxn, starts_at, expires_at',
            )
            .eq('subscriber_id', uid)
            .order('expires_at', { ascending: false })
            .limit(100),
        db
            .from('business_profile_subscriptions')
            .select(
                'id, business_profile_id, subscriber_user_id, plan_interval, gross_mxn, status, starts_at, ends_at, created_at',
            )
            .eq('subscriber_user_id', uid)
            .order('ends_at', { ascending: false })
            .limit(100),
    ]);

    if (cErr) console.warn('[admin/subscriptions] canal', cErr);
    if (bErr) console.warn('[admin/subscriptions] business', bErr);

    const chIds = [...new Set((canalRows || []).map((r: { channel_id?: string }) => r.channel_id).filter(Boolean))] as string[];
    const bpIds = [...new Set((bizRows || []).map((r: { business_profile_id: string }) => r.business_profile_id))];

    const [{ data: channels }, { data: businesses }] = await Promise.all([
        chIds.length ? db.from('creator_channels').select('id, slug, display_name, owner_id').in('id', chIds) : { data: [] },
        bpIds.length ? db.from('business_profiles').select('id, name, handle').in('id', bpIds) : { data: [] },
    ]);

    const chMap = Object.fromEntries((channels || []).map((c: { id: string }) => [c.id, c]));
    const bpMap = Object.fromEntries((businesses || []).map((b: { id: string }) => [b.id, b]));

    const canal_enriched = (canalRows || []).map((r: Record<string, unknown>) => ({
        ...r,
        channel: r.channel_id ? chMap[String(r.channel_id)] : null,
        is_active: r.status === 'active' && r.expires_at && new Date(String(r.expires_at)) > new Date(nowIso),
    }));

    const biz_enriched = (bizRows || []).map((r: Record<string, unknown>) => ({
        ...r,
        business: bpMap[String(r.business_profile_id)] || null,
        is_active: r.status === 'active' && r.ends_at && new Date(String(r.ends_at)) > new Date(nowIso),
    }));

    return NextResponse.json({
        canal_subscriptions: canal_enriched,
        business_subscriptions: biz_enriched,
    });
}
