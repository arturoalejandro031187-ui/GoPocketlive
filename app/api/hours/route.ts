import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { getLiveHoursStatus, LIVE_PACKAGES } from '@/lib/live/hours';
import { pocketCashBridgeFetchBalance } from '@/lib/bridge/wallet';
import { loadLiveMonetizationSettings } from '@/lib/platform/liveMonetization';
import { resolvePlatformTreasuryUserIdAsync } from '@/lib/platform/treasuryResolve';
import { pocketCredit } from '@/lib/wallet/pocketTransfer';

// ─── GET: estado actual de horas ──────────────────────────────────────────────
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const adminMain = supabaseAdmin();
        const userId = auth.effectiveUserId;

        const adminLive = supabaseLiveDataAdmin();

        // 1. Ejecutar consultas en paralelo (Promise.all)
        const [profileRes, balanceRes, activeLiveRes] = await Promise.all([
            adminMain.from('profiles').select('plan_type, pro_subscription_end').eq('id', userId).single(),
            pocketCashBridgeFetchBalance(userId),
            adminLive.from('live_sessions').select('started_at').eq('host_id', userId).eq('status', 'live').maybeSingle()
        ]);

        const { data: profile } = profileRes;
        const { data: activeLive } = activeLiveRes;
        
        let planType = profile?.plan_type ?? 'basic';
        if ((planType === 'platinum' || planType === 'pro') && profile?.pro_subscription_end) {
            if (new Date() > new Date(profile.pro_subscription_end)) planType = 'basic';
        }

        // 2. Status de horas (depende del planType)
        const status = await getLiveHoursStatus(userId, planType);

        // 3. Resultado de PocketCash estructurado
        const pocketCashInfo = balanceRes.ok 
            ? {
                amount: balanceRes.balance,
                status: 'ok' as const,
                source: (balanceRes as any).source || 'ledger',
                correlation_id: `h-req-${Date.now()}`
              }
            : {
                amount: 0,
                status: 'error' as const,
                error: (balanceRes as any).error || 'unknown_error',
                source: 'unknown',
                correlation_id: `h-req-${Date.now()}`
              };

        // 4. Calcular si hay live activo y sus segundos
        let isLive = false;
        let activeSessionSecs = 0;
        if (activeLive?.started_at) {
            isLive = true;
            activeSessionSecs = Math.floor((Date.now() - new Date(activeLive.started_at).getTime()) / 1000);
        }

        return NextResponse.json({ 
            ...status, 
            packages: LIVE_PACKAGES, 
            pocket_cash: pocketCashInfo,
            is_live: isLive,
            active_session_secs: activeSessionSecs
        });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// ─── POST: comprar paquete de horas con PocketCash (TRANSACCIÓN DISTRIBUIDA) ──
export async function POST(req: NextRequest) {
    let ledgerTxId: string | undefined;
    let userId: string | undefined;

    try {
        const auth = await requireAuth(req);
        userId = auth.effectiveUserId;
        const adminLive = supabaseLiveDataAdmin();
        const { package_id } = await req.json();

        // 1. Validar paquete en el catálogo estricto del servidor
        const pkg = LIVE_PACKAGES.find(p => p.id === package_id);
        if (!pkg) return NextResponse.json({ error: 'Paquete no válido' }, { status: 400 });

        console.log(`[Live Hours] Iniciando compra: User=${userId}, Pkg=${package_id}, Price=${pkg.price_mxn}`);

        const mon = await loadLiveMonetizationSettings(adminLive);
        const treasuryUserId = await resolvePlatformTreasuryUserIdAsync({ treasuryUserId: mon.treasuryUserId });
        if (!treasuryUserId) {
            return NextResponse.json(
                {
                    error:
                        'Falta cuenta de tesorería para registrar el ingreso. Configura Admin → Monetización o el correo de tesorería en Auth.',
                },
                { status: 503 }
            );
        }

        // 2. Débito en Ledger PocketCash (Fuente única de verdad)
        const debit = await import('@/lib/ledger/direct').then(m => m.debitFromLedger(
            userId!,
            pkg.price_mxn,
            `Compra de horas Live (${pkg.hours}h)`,
            'live_hours_purchase',
            pkg.id
        ));

        if (!debit.ok) {
            console.warn(`[Live Hours] Débito fallido: ${debit.error}`);
            return NextResponse.json({ 
                error: debit.error || 'Saldo insuficiente o error de Ledger',
                code: 'insufficient_funds' 
            }, { status: 400 });
        }

        ledgerTxId = debit.transactionId;
        console.log(`[Live Hours] Débito exitoso. LedgerTxId: ${ledgerTxId}`);

        // 3. Acreditación de minutos en Base de Datos Live (Usando RPC atómica)
        const { data: newTotalMinutes, error: liveError } = await adminLive
            .rpc('accredit_live_minutes', {
                p_user_id: userId,
                p_minutes: pkg.minutes
            });

        // ─── GESTIÓN DE FALLO PARCIAL ──────────────────────────────────────────
        if (liveError) {
            console.error('[Live Hours] ERROR CRÍTICO: Débito OK pero acreditación falló.', liveError);
            
            // Intentar reembolso automático (Compensación)
            const refund = await import('@/lib/ledger/direct').then(m => m.creditToLedger(
                userId!,
                pkg.price_mxn,
                `REEMBOLSO: Fallo en acreditación de horas (${pkg.id})`,
                'refund',
                ledgerTxId
            ));

            if (refund.ok) {
                console.log('[Live Hours] Reembolso exitoso ejecutado.');
                return NextResponse.json({ error: 'Error al acreditar horas. Tu dinero ha sido reembolsado.' }, { status: 500 });
            } else {
                console.error('[Live Hours] ERROR CATASTRÓFICO: Falló el reembolso automático.', refund.error);
                return NextResponse.json({ error: 'Error grave en transacción. Por favor contacta a soporte.' }, { status: 500 });
            }
        }

        // 4. Mismo monedero tesorería que comisiones (ingreso por venta de horas)
        const treasuryIn = await pocketCredit(
            treasuryUserId,
            pkg.price_mxn,
            `${ledgerTxId}-hours-treasury`,
            `Venta paquete horas Live (${pkg.hours}h)`,
            'live_hours_purchase'
        );
        if (!treasuryIn.ok) {
            console.error(
                '[Live Hours] CRITICAL: minutos acreditados pero tesorería no acreditada; conciliar',
                ledgerTxId,
                treasuryIn.error
            );
        }

        // 5. Éxito
        const newMinutes = newTotalMinutes ?? 0;
        console.log(`[Live Hours] Compra completada. Nuevos minutos: ${newMinutes}`);

        return NextResponse.json({
            ok: true,
            minutes_added: pkg.minutes,
            new_balance_minutes: newMinutes,
            new_pocket_cash: debit.balance, // El balance retornado por debitFromLedger
        });

    } catch (e: any) {
        console.error('[Live Hours] Excepción en POST:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
