import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

// GET: listar cupones activos de una sesión
export async function GET(req: NextRequest) {
    const url = new URL(req.url);
    const sessionId = url.searchParams.get('session_id');
    if (!sessionId) return NextResponse.json({ error: 'session_id required' }, { status: 400 });

    const admin = supabaseAdmin();
    const { data, error } = await admin
        .from('live_coupons')
        .select('*')
        .eq('session_id', sessionId)
        .eq('is_active', true)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ coupons: data || [] });
}

// POST: crear cupón flash
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const admin = supabaseAdmin();
        const body = await req.json();
        const { session_id, code, discount_type, discount_value, duration_mins, max_uses } = body;

        if (!session_id || !code || !discount_type || !discount_value || !duration_mins) {
            return NextResponse.json({ error: 'Faltan campos requeridos' }, { status: 400 });
        }
        if (!['percent', 'fixed'].includes(discount_type)) {
            return NextResponse.json({ error: 'discount_type debe ser percent o fixed' }, { status: 400 });
        }
        if (discount_type === 'percent' && (discount_value < 1 || discount_value > 99)) {
            return NextResponse.json({ error: 'El descuento porcentual debe ser entre 1 y 99' }, { status: 400 });
        }

        // Verify session belongs to this host
        const { data: session } = await admin
            .from('live_sessions')
            .select('id, host_id, status')
            .eq('id', session_id)
            .single();

        if (!session || session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
        }
        if (session.status !== 'live') {
            return NextResponse.json({ error: 'La sesión no está en vivo' }, { status: 400 });
        }

        // Check no duplicate active code
        const { data: existing } = await admin
            .from('live_coupons')
            .select('id')
            .eq('session_id', session_id)
            .eq('code', code.toUpperCase())
            .eq('is_active', true)
            .maybeSingle();

        if (existing) {
            return NextResponse.json({ error: 'Ya existe un cupón activo con ese código' }, { status: 409 });
        }

        const expiresAt = new Date(Date.now() + duration_mins * 60 * 1000).toISOString();

        const { data: coupon, error } = await admin
            .from('live_coupons')
            .insert({
                session_id,
                host_id: auth.effectiveUserId,
                code: code.toUpperCase().trim(),
                discount_type,
                discount_value: Number(discount_value),
                expires_at: expiresAt,
                max_uses: max_uses ? Number(max_uses) : null,
                is_active: true,
                uses_count: 0,
            })
            .select()
            .single();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        return NextResponse.json({ ok: true, coupon });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// DELETE: expirar cupón manualmente
export async function DELETE(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const admin = supabaseAdmin();
        const body = await req.json();
        const { coupon_id } = body;

        if (!coupon_id) return NextResponse.json({ error: 'coupon_id required' }, { status: 400 });

        const { data: coupon } = await admin
            .from('live_coupons')
            .select('id, host_id')
            .eq('id', coupon_id)
            .single();

        if (!coupon || coupon.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
        }

        await admin.from('live_coupons').update({ is_active: false }).eq('id', coupon_id);

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
