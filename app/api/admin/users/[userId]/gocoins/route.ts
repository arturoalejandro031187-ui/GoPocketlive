import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';

export const dynamic = 'force-dynamic';

type UnifiedMovement = {
    id: string;
    source: 'ledger' | 'gift_post' | 'gift_video';
    created_at: string;
    delta_for_user: number;
    /** Positivo = recibió; negativo = envió (donación). */
    direction: 'in' | 'out' | 'neutral';
    counterparty_id: string | null;
    counterparty_label?: string;
    detail: Record<string, unknown>;
};

/**
 * GET /api/admin/users/[userId]/gocoins — saldo + movimientos unificados (libro admin + regalos en posts/vídeo).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ userId: string }> }) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_usuarios');
    if (auth instanceof NextResponse) return auth;
    const { db } = auth;

    const { userId } = await ctx.params;
    const uid = String(userId || '').trim().toLowerCase();
    if (!uid) return NextResponse.json({ error: 'userId requerido' }, { status: 400 });

    const { data: gw } = await db.from('gocoin_wallets').select('balance, updated_at').eq('user_id', uid).maybeSingle();
    const balance = gw ? Math.floor(Number((gw as { balance?: unknown }).balance ?? 0)) : 0;

    const movements: UnifiedMovement[] = [];

    const { data: ledgerRows, error: ledErr } = await db
        .from('gocoin_ledger_entries')
        .select('id, delta, balance_after, entry_type, admin_user_id, note, reversed_entry_id, created_at')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(200);

    if (!ledErr && ledgerRows) {
        for (const row of ledgerRows as Record<string, unknown>[]) {
            const delta = Math.floor(Number(row.delta ?? 0));
            movements.push({
                id: `ledger:${String(row.id)}`,
                source: 'ledger',
                created_at: String(row.created_at),
                delta_for_user: delta,
                direction: delta >= 0 ? 'in' : 'out',
                counterparty_id: row.admin_user_id ? String(row.admin_user_id) : null,
                detail: {
                    entry_type: row.entry_type,
                    balance_after: row.balance_after,
                    note: row.note,
                    reversed_entry_id: row.reversed_entry_id,
                },
            });
        }
    }

    const giftSelect =
        'id, sender_id, recipient_id, gross_coins, value_unit, created_at, post_id, video_file_id';
    const [{ data: giftsOut }, { data: giftsIn }] = await Promise.all([
        db
            .from('social_post_gifts')
            .select(giftSelect)
            .eq('value_unit', 'gocoin')
            .eq('sender_id', uid)
            .order('created_at', { ascending: false })
            .limit(200),
        db
            .from('social_post_gifts')
            .select(giftSelect)
            .eq('value_unit', 'gocoin')
            .eq('recipient_id', uid)
            .order('created_at', { ascending: false })
            .limit(200),
    ]);

    const giftMap = new Map<string, Record<string, unknown>>();
    for (const g of [...(giftsOut || []), ...(giftsIn || [])]) {
        const row = g as Record<string, unknown>;
        giftMap.set(String(row.id), row);
    }
    const gifts = [...giftMap.values()].sort(
        (a, b) => new Date(String(b.created_at)).getTime() - new Date(String(a.created_at)).getTime(),
    );

    for (const g of gifts) {
        const row = g as Record<string, unknown>;
        const sender = String(row.sender_id);
        const recip = String(row.recipient_id);
        const amount = Math.floor(Number(row.gross_coins ?? 0));
        const isSender = sender === uid;
        const isVideo = row.video_file_id != null;
        movements.push({
            id: `gift:${String(row.id)}`,
            source: isVideo ? 'gift_video' : 'gift_post',
            created_at: String(row.created_at),
            delta_for_user: isSender ? -amount : amount,
            direction: isSender ? 'out' : 'in',
            counterparty_id: isSender ? recip : sender,
            detail: {
                post_id: row.post_id,
                video_file_id: row.video_file_id,
                amount,
            },
        });
    }

    movements.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const cpIds = [...new Set(movements.map((m) => m.counterparty_id).filter(Boolean))] as string[];
    let labelMap: Record<string, string> = {};
    if (cpIds.length > 0) {
        const { data: profs } = await db.from('profiles').select('id, nickname, full_name').in('id', cpIds);
        labelMap = Object.fromEntries(
            (profs || []).map((p: { id: string; nickname?: string; full_name?: string }) => [
                p.id,
                (p.nickname || p.full_name || p.id).slice(0, 80),
            ]),
        );
    }

    const withLabels = movements.map((m) => ({
        ...m,
        counterparty_label: m.counterparty_id ? labelMap[m.counterparty_id] || m.counterparty_id : undefined,
    }));

    return NextResponse.json({
        user_id: uid,
        balance,
        wallet_updated_at: gw ? (gw as { updated_at?: string }).updated_at : null,
        movements: withLabels.slice(0, 250),
        ledger_available: !ledErr,
    });
}
