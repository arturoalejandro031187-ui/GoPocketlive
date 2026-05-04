import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/users/[userId]/gocoins/reverse
 * body: { ledger_entry_id: uuid, note?: string } — revierte una fila del libro (solo movimientos registrados ahí).
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ userId: string }> }) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_usuarios');
    if (auth instanceof NextResponse) return auth;
    const { user: adminUser } = auth;

    const { userId } = await ctx.params;
    const targetId = String(userId || '').trim().toLowerCase();
    if (!targetId) return NextResponse.json({ error: 'userId requerido' }, { status: 400 });

    let body: { ledger_entry_id?: unknown; note?: unknown };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const ledgerEntryId = typeof body.ledger_entry_id === 'string' ? body.ledger_entry_id.trim() : '';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 2000) : '';

    if (!/^[0-9a-f-]{36}$/i.test(ledgerEntryId)) {
        return NextResponse.json({ error: 'ledger_entry_id inválido' }, { status: 400 });
    }

    const live = supabaseLiveDataAdmin();
    const { data: belongs } = await live
        .from('gocoin_ledger_entries')
        .select('id, user_id')
        .eq('id', ledgerEntryId)
        .maybeSingle();

    if (!belongs || String((belongs as { user_id: string }).user_id).toLowerCase() !== targetId) {
        return NextResponse.json({ error: 'La entrada no pertenece a este usuario' }, { status: 400 });
    }

    const { data, error } = await live.rpc('gocoin_admin_reverse_entry', {
        p_entry_id: ledgerEntryId,
        p_admin_id: adminUser.id,
        p_note: note || null,
    });

    if (error) {
        const msg = error.message || '';
        if (msg.includes('ALREADY_REVERSED')) {
            return NextResponse.json({ error: 'Esta entrada ya fue revertida' }, { status: 409 });
        }
        if (msg.includes('ENTRY_NOT_FOUND')) {
            return NextResponse.json({ error: 'Entrada no encontrada' }, { status: 404 });
        }
        if (msg.includes('does not exist') || msg.includes('function')) {
            return NextResponse.json(
                { error: 'Ejecuta la migración gocoin_ledger en Supabase Live (gocoin_admin_reverse_entry).' },
                { status: 503 },
            );
        }
        return NextResponse.json({ error: msg }, { status: 500 });
    }

    const row = Array.isArray(data) ? data[0] : data;
    const r = row as { out_entry_id?: string; out_balance?: unknown } | null;
    return NextResponse.json({
        ok: true,
        reversal_entry_id: r?.out_entry_id,
        balance: typeof r?.out_balance === 'number' ? r.out_balance : Number(r?.out_balance),
    });
}
