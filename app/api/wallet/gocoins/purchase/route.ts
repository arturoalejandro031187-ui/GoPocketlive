import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { pocketDebit, pocketCredit } from '@/lib/wallet/pocketTransfer';
import { findGocoinPackageById } from '@/lib/gocoins/packages';

export const dynamic = 'force-dynamic';

/** POST /api/wallet/gocoins/purchase — body: { package_id: string } */
export async function POST(req: NextRequest) {
    const txId = req.headers.get('x-transaction-id') || crypto.randomUUID();
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const body = await req.json().catch(() => ({}));
        const packageId = typeof body.package_id === 'string' ? body.package_id.trim() : '';
        const pkg = findGocoinPackageById(packageId);
        if (!pkg) {
            return NextResponse.json({ error: 'Paquete no válido' }, { status: 400 });
        }

        const price = Number(pkg.priceMXN);
        const coins = Number(pkg.coins);
        if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(coins) || coins <= 0) {
            return NextResponse.json({ error: 'Datos de paquete inválidos' }, { status: 400 });
        }

        const concept = `Compra Tienda GoCoins (${coins.toLocaleString('es-MX')} GC)`;
        const debit = await pocketDebit(userId, price, txId, concept, 'gocoin_purchase');
        if (!debit.ok) {
            const insufficient =
                (debit.error || '').toLowerCase().includes('saldo') ||
                (debit.error || '').toLowerCase().includes('insufficient');
            return NextResponse.json(
                {
                    error: debit.error || 'No se pudo completar el cargo en PocketCash',
                    code: insufficient ? 'INSUFFICIENT_FUNDS' : 'DEBIT_FAILED',
                    balance: debit.balance,
                },
                { status: insufficient ? 402 : 400 }
            );
        }

        const admin = supabaseLiveDataAdmin();
        const { data: rpcData, error: rpcErr } = await admin.rpc('gocoin_apply_delta', {
            p_user_id: userId,
            p_delta: Math.floor(coins),
        });

        if (rpcErr) {
            console.error('[gocoins/purchase] rpc after debit', rpcErr, txId);
            const refund = await pocketCredit(
                userId,
                price,
                `${txId}-refund`,
                'Reembolso: error al acreditar GoCoins',
                'gocoin_purchase'
            );
            if (!refund.ok) {
                console.error('[gocoins/purchase] CRITICAL refund failed', txId, refund);
            }
            return NextResponse.json({ error: 'No se pudieron acreditar los GoCoins. Se reembolsó el cargo en PocketCash.' }, { status: 500 });
        }

        const raw = rpcData as unknown;
        const newGocoins = typeof raw === 'string' ? parseInt(raw, 10) : Math.floor(Number(raw));

        return NextResponse.json({
            ok: true,
            pocket_balance: debit.balance,
            gocoins_balance: Number.isFinite(newGocoins) ? newGocoins : null,
            package: { id: pkg.id, coins: pkg.coins, priceMXN: pkg.priceMXN },
        });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 });
    }
}
