import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';

const ALLOWED_MODES = ['none', 'profile_only', 'canal_only', 'unified', 'separate'] as const;
type SubMode = typeof ALLOWED_MODES[number];

// PATCH /api/profile/subscription-settings
// Guarda los campos de suscripción (perfil + canal) del perfil personal en la BD Live.
export async function PATCH(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const { data: { user }, error: authErr } = await supabaseAdminAuth().auth.getUser(token);
        if (authErr || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const body = await req.json().catch(() => ({}));

        // Modo de suscripción
        const raw_mode = String(body.subscription_mode || 'none');
        const subscription_mode: SubMode = ALLOWED_MODES.includes(raw_mode as SubMode) ? raw_mode as SubMode : 'none';

        // Derivar flags de la columna canal/perfil según el modo
        const profileModes = ['profile_only', 'unified', 'separate'];
        const canalModes = ['canal_only', 'unified', 'separate'];
        const subscription_enabled = profileModes.includes(subscription_mode);
        const canal_subscription_enabled = canalModes.includes(subscription_mode);

        const benefits = typeof body.subscription_benefits === 'string'
            ? body.subscription_benefits.trim().slice(0, 2000) || null
            : null;
        const canal_benefits = typeof body.canal_subscription_benefits === 'string'
            ? body.canal_subscription_benefits.trim().slice(0, 3000) || null
            : null;

        function parsePrice(v: unknown): number | null {
            if (v === null || v === undefined || v === '') return null;
            const n = Number(v);
            return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
        }

        const updatePayload = {
            // Modo y flags
            subscription_mode,
            subscription_enabled,
            canal_subscription_enabled,
            // Precios del perfil
            subscription_benefits: benefits,
            subscription_price_daily: parsePrice(body.subscription_price_daily),
            subscription_price_weekly: parsePrice(body.subscription_price_weekly),
            subscription_price_monthly: parsePrice(body.subscription_price_monthly),
            subscription_price_six_months: parsePrice(body.subscription_price_six_months),
            // Precios del canal
            canal_subscription_benefits: canal_benefits,
            canal_subscription_price_daily: parsePrice(body.canal_subscription_price_daily),
            canal_subscription_price_weekly: parsePrice(body.canal_subscription_price_weekly),
            canal_subscription_price_monthly: parsePrice(body.canal_subscription_price_monthly),
            canal_subscription_price_six_months: parsePrice(body.canal_subscription_price_six_months),
            updated_at: new Date().toISOString(),
        };

        const liveAdmin = supabaseAdminLive();
        const { error: liveErr } = await liveAdmin
            .from('profiles')
            .update(updatePayload)
            .eq('id', user.id);

        if (liveErr) {
            const msg = liveErr.message || JSON.stringify(liveErr);
            if (/subscription|canal_subscription|schema cache|PGRST204/i.test(msg)) {
                return NextResponse.json(
                    { error: 'Las columnas de suscripción no existen aún. Ejecuta el SQL de migración en Supabase.' },
                    { status: 503 }
                );
            }
            return NextResponse.json({ error: msg }, { status: 500 });
        }

        // Sincronizar canal por defecto (multi-canal)
        await liveAdmin
            .from('creator_channels')
            .update({
                subscription_mode,
                canal_subscription_benefits: updatePayload.canal_subscription_benefits,
                canal_subscription_price_daily: updatePayload.canal_subscription_price_daily,
                canal_subscription_price_weekly: updatePayload.canal_subscription_price_weekly,
                canal_subscription_price_monthly: updatePayload.canal_subscription_price_monthly,
                canal_subscription_price_six_months: updatePayload.canal_subscription_price_six_months,
            } as any)
            .eq('owner_id', user.id)
            .eq('is_default', true);

        return NextResponse.json({ ok: true, subscription_mode, subscription_enabled, canal_subscription_enabled });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
