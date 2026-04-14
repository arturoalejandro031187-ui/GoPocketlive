import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { MirrorBridge } from '@/lib/bridge/mirror';
import { isPocketCashBridgeConfigured, pocketCashBridgeFetchBalance } from '@/lib/bridge/wallet';

/**
 * Saldo para la UI del Live (badge, tienda de regalos).
 * Misma prioridad que `/api/dashboard/monedero`: PocketCash central si está configurado;
 * si no, `wallets` en Supabase Live (topups Conekta, RPCs locales).
 * Tras leer PocketCash, se espeja en Live para que el ledger local no quede en 0 desfasado.
 */
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;

        if (isPocketCashBridgeConfigured()) {
            const bal = await pocketCashBridgeFetchBalance(userId);
            if (bal.ok) {
                const n = Number.isFinite(bal.balance) ? bal.balance : 0;
                void MirrorBridge.syncWalletBalance(userId, n);
                return NextResponse.json({ ok: true, balance: n, source: 'pocketcash' as const });
            }
            console.warn('[Balance Bridge] PocketCash no disponible, usando Live:', bal.error);
        }

        const admin = supabaseLiveDataAdmin();
        const { data: wallet, error } = await admin
            .from('wallets')
            .select('balance, available_balance')
            .eq('user_id', userId)
            .maybeSingle();

        if (error) {
            console.error('[Balance Bridge] DB error:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const raw = wallet?.available_balance ?? wallet?.balance ?? 0;
        const balance = typeof raw === 'number' ? raw : Number(raw);
        return NextResponse.json({
            ok: true,
            balance: Number.isFinite(balance) ? balance : 0,
            source: 'live' as const,
        });
    } catch (e: any) {
        console.error('[Balance Bridge] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
