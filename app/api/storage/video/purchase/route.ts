import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { getVideoStoragePlan, VIDEO_STORAGE_FREE_QUOTA_BYTES } from '@/lib/storage/videoStorageCatalog';
import { pocketDebit, pocketCredit } from '@/lib/wallet/pocketTransfer';
import { loadLiveMonetizationSettings } from '@/lib/platform/liveMonetization';
import { resolvePlatformTreasuryUserIdAsync } from '@/lib/platform/treasuryResolve';
import { fetchPocketCashBalance } from '@/lib/storage/pocketCashBalance';

export const dynamic = 'force-dynamic';

/**
 * POST /api/storage/video/purchase
 * Compra mensual de cuota: cobra PocketCash y registra suscripción de 30 días.
 * Los planes se ACUMULAN — cada compra suma su quota_bytes a las suscripciones vigentes.
 * Al vencer, solo se bloquean nuevas subidas. Los archivos existentes NO se eliminan.
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();
        const body = await req.json().catch(() => ({}));
        const planId = typeof body.plan_id === 'string' ? body.plan_id.trim() : '';
        const plan = getVideoStoragePlan(planId);
        if (!plan) {
            return NextResponse.json({ error: 'Plan no válido' }, { status: 400 });
        }

        // Asegurar fila base
        const { data: existing } = await admin.from('user_video_storage').select('quota_bytes, used_bytes').eq('user_id', userId).maybeSingle();
        if (!existing) {
            await admin.from('user_video_storage').insert({
                user_id: userId,
                quota_bytes: VIDEO_STORAGE_FREE_QUOTA_BYTES,
                used_bytes: 0,
            });
        }

        const mon = await loadLiveMonetizationSettings(admin);
        const treasuryUserId = await resolvePlatformTreasuryUserIdAsync({ treasuryUserId: mon.treasuryUserId });
        if (!treasuryUserId) {
            return NextResponse.json(
                { error: 'Cuenta de tesorería no configurada (Admin → Monetización). No se puede cobrar PocketCash.' },
                { status: 503 },
            );
        }

        const price = Math.max(0, Math.round(plan.price_mxn));
        if (price <= 0) {
            return NextResponse.json({ error: 'Plan sin precio válido' }, { status: 400 });
        }

        // Verificar saldo PocketCash
        const balanceBefore = await fetchPocketCashBalance(userId);
        if (balanceBefore < price) {
            return NextResponse.json(
                {
                    error: `Saldo PocketCash insuficiente. Tienes $${balanceBefore.toLocaleString('es-MX')} MXN y el plan cuesta $${price.toLocaleString('es-MX')} MXN.`,
                    code: 'INSUFFICIENT_POCKETCASH',
                    balance: balanceBefore,
                },
                { status: 402 },
            );
        }

        // Cobrar PocketCash
        const txRef = `vstor_${userId.slice(0, 8)}_${plan.id}_${Date.now()}`;
        const debit = await pocketDebit(userId, price, txRef, `Almacén vídeo (30 días): ${plan.name}`, 'video_storage');
        if (!debit.ok) {
            return NextResponse.json(
                { error: debit.error || 'No se pudo debitar PocketCash', balance: debit.balance },
                { status: 402 },
            );
        }

        // Registrar suscripción de 30 días y recalcular cuota acumulada
        const { data: rpcResult, error: rpcErr } = await admin.rpc('storage_video_purchase_plan', {
            p_user_id:     userId,
            p_plan_id:     plan.id,
            p_plan_name:   plan.name,
            p_quota_bytes: plan.quota_bytes,
            p_price_mxn:   price,
            p_tx_ref:      txRef,
        });

        if (rpcErr) {
            console.error('[storage/video/purchase] purchase_plan RPC', rpcErr);
            // Reembolso automático si falla el registro
            await pocketCredit(userId, price, `${txRef}-refund`, 'Reembolso: error al registrar suscripción de vídeo', 'video_storage');
            return NextResponse.json({ error: 'Error al registrar suscripción. Se reembolsó el cargo.' }, { status: 500 });
        }

        // Acreditar tesorería
        const creditT = await pocketCredit(
            treasuryUserId,
            price,
            `${txRef}-treasury`,
            `Venta almacén vídeo 30d: ${plan.name} (usuario ${userId})`,
            'video_storage_sale',
        );
        if (!creditT.ok) {
            console.error('[storage/video/purchase] tesorería no acreditada', txRef, creditT.error);
        }

        const payload = rpcResult as { ok?: boolean; quota_bytes?: number; used_bytes?: number; subscription_id?: string } | null;
        const newBalance = await fetchPocketCashBalance(userId);

        return NextResponse.json({
            ok: true,
            plan_id: plan.id,
            plan_name: plan.name,
            quota_added_bytes: plan.quota_bytes,
            expires_in_days: 30,
            pocket_balance_mxn: newBalance,
            storage:
                payload && typeof payload.quota_bytes === 'number'
                    ? { quota_bytes: payload.quota_bytes, used_bytes: payload.used_bytes ?? 0 }
                    : undefined,
        });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[storage/video/purchase]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
