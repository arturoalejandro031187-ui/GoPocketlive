import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { pocketCredit, pocketDebit } from '@/lib/wallet/pocketTransfer';
import { loadPostGiftFeeSettings, splitPostGiftCoins } from '@/lib/social/postGiftFees';
import { resolvePostGiftTreasuryUserIdAsync } from '@/lib/social/postGiftTreasuryResolve';
import { addIntervalToEnd, type SubscriptionPlanInterval } from '@/lib/business/businessSubscription';

export const dynamic = 'force-dynamic';

const PLANS: SubscriptionPlanInterval[] = ['daily', 'weekly', 'monthly', 'six_months'];

const RECHARGE_HINT = 'Recarga saldo en PocketCash';

function planPriceColumn(plan: SubscriptionPlanInterval): string {
    switch (plan) {
        case 'daily':
            return 'subscription_price_daily';
        case 'weekly':
            return 'subscription_price_weekly';
        case 'monthly':
            return 'subscription_price_monthly';
        case 'six_months':
            return 'subscription_price_six_months';
    }
}

function readGrossFromRow(row: Record<string, unknown>, plan: SubscriptionPlanInterval): number {
    const v = row[planPriceColumn(plan)];
    if (v == null) return NaN;
    return typeof v === 'number' ? v : Number(v);
}

// POST /api/profile/[userId]/subscriptions — suscribir o extender suscripción personal
export async function POST(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
    const { userId: creatorId } = await params;
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authErr,
    } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (creatorId === user.id) {
        return NextResponse.json({ error: 'No puedes suscribirte a tu propio perfil' }, { status: 400 });
    }

    let body: { plan_interval?: string };
    try { body = await req.json(); } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }
    const plan = body.plan_interval as SubscriptionPlanInterval;
    if (!plan || !PLANS.includes(plan)) {
        return NextResponse.json({ error: 'plan_interval inválido' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const { data: creatorProfile, error: profErr } = await db
        .from('profiles')
        .select('id, subscription_enabled, subscription_price_daily, subscription_price_weekly, subscription_price_monthly, subscription_price_six_months')
        .eq('id', creatorId)
        .maybeSingle();

    if (profErr) return NextResponse.json({ error: profErr.message }, { status: 500 });
    if (!creatorProfile) return NextResponse.json({ error: 'Perfil no encontrado' }, { status: 404 });

    if (!creatorProfile.subscription_enabled) {
        return NextResponse.json({ error: 'Este perfil no tiene las suscripciones activadas' }, { status: 403 });
    }

    const gross = readGrossFromRow(creatorProfile as Record<string, unknown>, plan);
    if (!Number.isFinite(gross) || gross <= 0) {
        return NextResponse.json({ error: 'Este plan no está disponible o el precio no es válido' }, { status: 400 });
    }

    // Configuración de comisiones
    const feeSettings = await loadPostGiftFeeSettings(db);
    const { platformFeeCoins, feeIvaCoins, recipientNetCoins, treasuryTotalCoins } = splitPostGiftCoins(
        gross,
        feeSettings.feeBps,
        feeSettings.ivaOnFeeBps
    );
    const treasuryUserId = await resolvePostGiftTreasuryUserIdAsync(feeSettings);

    if (treasuryTotalCoins > 0.0001 && !treasuryUserId) {
        return NextResponse.json({ error: 'Error de configuración en tesorería' }, { status: 503 });
    }

    const txId = randomUUID();
    const conceptDebit = `Suscripción perfil personal (${plan})`;
    
    // 1. Cobrar al suscriptor
    const debit = await pocketDebit(user.id, gross, txId, conceptDebit, 'profile_subscription');
    if (!debit.ok) {
        const insufficient = (debit.error || '').toLowerCase().includes('saldo') || (debit.error || '').toLowerCase().includes('insufficient');
        return NextResponse.json({
            error: debit.error || 'No se pudo completar el pago',
            code: insufficient ? 'INSUFFICIENT_FUNDS' : 'DEBIT_FAILED',
            balance: debit.balance,
            recharge_hint: RECHARGE_HINT,
        }, { status: insufficient ? 402 : 400 });
    }

    // 2. Acreditar al creador
    const creditCreator = await pocketCredit(
        creatorId,
        recipientNetCoins,
        `${txId}-to-creator`,
        `Ingreso suscripción perfil personal (${plan})`,
        'profile_subscription'
    );

    if (!creditCreator.ok) {
        // Refund if credit fails
        await pocketCredit(user.id, gross, `${txId}-refund`, 'Reembolso suscripción (error al acreditar)', 'profile_subscription');
        return NextResponse.json({ error: 'Error al acreditar al creador' }, { status: 500 });
    }

    // 3. Comisión a tesorería
    if (treasuryTotalCoins > 0.0001 && treasuryUserId) {
        await pocketCredit(
            treasuryUserId,
            treasuryTotalCoins,
            `${txId}-platform`,
            `Comisión suscripción perfil (${plan})`,
            'profile_subscription'
        );
    }

    // 4. Registrar suscripción en la BD Live
    const nowIso = new Date().toISOString();
    const { data: prev } = await db
        .from('user_profile_subscriptions')
        .select('id, ends_at')
        .eq('profile_user_id', creatorId)
        .eq('subscriber_user_id', user.id)
        .eq('status', 'active')
        .gt('ends_at', nowIso)
        .maybeSingle();

    const base = prev?.ends_at
        ? new Date(Math.max(Date.now(), new Date(String(prev.ends_at)).getTime()))
        : new Date();
    const endsAt = addIntervalToEnd(base, plan);

    if (prev?.id) {
        await db.from('user_profile_subscriptions').update({ status: 'expired' }).eq('id', prev.id);
    }

    const { data: inserted, error: insErr } = await db
        .from('user_profile_subscriptions')
        .insert({
            profile_user_id: creatorId,
            subscriber_user_id: user.id,
            plan_interval: plan,
            gross_mxn: gross,
            platform_fee_mxn: platformFeeCoins,
            fee_iva_mxn: feeIvaCoins,
            net_to_creator_mxn: recipientNetCoins,
            ends_at: endsAt.toISOString(),
            status: 'active',
            ledger_ref: txId,
        })
        .select('*')
        .single();

    if (insErr) {
        console.error('[profile-subscriptions] insert falló tras cobro', txId, insErr);
        return NextResponse.json({
            error: 'El pago se procesó pero hubo un error al registrar la suscripción. Contacta soporte con ID: ' + txId
        }, { status: 500 });
    }

    return NextResponse.json({ ok: true, subscription: inserted });
}
