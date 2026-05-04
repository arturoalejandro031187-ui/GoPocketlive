import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/users/[userId]/gocoins/adjust
 * body: { delta: number, note?: string } — delta entero ≠ 0 (positivo acredita, negativo descuenta).
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ userId: string }> }) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_usuarios');
    if (auth instanceof NextResponse) return auth;
    const { user: adminUser } = auth;

    const { userId } = await ctx.params;
    const targetId = String(userId || '').trim().toLowerCase();
    if (!targetId) return NextResponse.json({ error: 'userId requerido' }, { status: 400 });

    let body: { delta?: unknown; note?: unknown };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const delta = Math.trunc(Number(body.delta));
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : '';

    if (!Number.isFinite(delta) || delta === 0) {
        return NextResponse.json({ error: 'delta debe ser un entero distinto de 0' }, { status: 400 });
    }

    const live = supabaseLiveDataAdmin();
    const { data, error } = await live.rpc('gocoin_admin_adjust', {
        p_user_id: targetId,
        p_delta: delta,
        p_admin_id: adminUser.id,
        p_note: note || null,
    });

    if (error) {
        const msg = error.message || '';
        if (msg.includes('INSUFFICIENT_GOCOINS') || msg.includes('23514')) {
            return NextResponse.json({ error: 'Saldo GoCoins insuficiente para este ajuste' }, { status: 400 });
        }
        if (msg.includes('does not exist') || msg.includes('function')) {
            return NextResponse.json(
                { error: 'Ejecuta la migración gocoin_ledger en Supabase Live (gocoin_admin_adjust).' },
                { status: 503 },
            );
        }
        return NextResponse.json({ error: msg }, { status: 500 });
    }

    const row = Array.isArray(data) ? data[0] : data;
    const r = row as { out_entry_id?: string; out_balance?: unknown } | null;
    return NextResponse.json({
        ok: true,
        entry_id: r?.out_entry_id,
        balance: typeof r?.out_balance === 'number' ? r.out_balance : Number(r?.out_balance),
    });
}
