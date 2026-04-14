import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';

// PATCH /api/profile/subscription-settings
// Guarda SOLO los campos de suscripción del perfil personal en la BD Live.
// Evita que el proceso de merge Auth↔Live borre los valores.
export async function PATCH(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const { data: { user }, error: authErr } = await supabaseAdminAuth().auth.getUser(token);
        if (authErr || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const body = await req.json().catch(() => ({}));

        const enabled = Boolean(body.subscription_enabled);
        const benefits = typeof body.subscription_benefits === 'string'
            ? body.subscription_benefits.trim().slice(0, 2000) || null
            : null;

        function parsePrice(v: unknown): number | null {
            if (v === null || v === undefined || v === '') return null;
            const n = Number(v);
            return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
        }

        const updatePayload = {
            subscription_enabled: enabled,
            subscription_benefits: benefits,
            subscription_price_daily: parsePrice(body.subscription_price_daily),
            subscription_price_weekly: parsePrice(body.subscription_price_weekly),
            subscription_price_monthly: parsePrice(body.subscription_price_monthly),
            subscription_price_six_months: parsePrice(body.subscription_price_six_months),
            updated_at: new Date().toISOString(),
        };

        // Solo guardamos en Live — es donde viven las columnas de suscripción.
        const liveAdmin = supabaseAdminLive();
        const { error: liveErr } = await liveAdmin
            .from('profiles')
            .update(updatePayload)
            .eq('id', user.id);

        if (liveErr) {
            const msg = liveErr.message || JSON.stringify(liveErr);
            if (/subscription|schema cache|PGRST204/i.test(msg)) {
                return NextResponse.json(
                    { error: 'Las columnas de suscripción no existen aún. Ejecuta el SQL de migración en Supabase.' },
                    { status: 503 }
                );
            }
            return NextResponse.json({ error: msg }, { status: 500 });
        }

        return NextResponse.json({ ok: true, subscription_enabled: enabled });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
