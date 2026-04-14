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

// POST /api/business-profiles/[id]/subscriptions — suscribir o extender (PocketCash bruto; neto al dueño)
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id: businessProfileId } = await params;
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authErr,
    } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let body: { plan_interval?: string };
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }
    const plan = body.plan_interval as SubscriptionPlanInterval;
    if (!plan || !PLANS.includes(plan)) {
        return NextResponse.json({ error: 'plan_interval inválido' }, { status: 400 });
    }

    const db = supabaseAdminLive();
    const { data: bp, error: bpErr } = await db
        .from('business_profiles')
        .select(
            'id, owner_id, subscription_enabled, subscription_price_daily, subscription_price_weekly, subscription_price_monthly, subscription_price_six_months'
        )
        .eq('id', businessProfileId)
        .eq('is_active', true)
        .maybeSingle();

    if (bpErr) return NextResponse.json({ error: bpErr.message }, { status: 500 });
    if (!bp) return NextResponse.json({ error: 'Negocio no encontrado' }, { status: 404 });

    const ownerId = String((bp as { owner_id: string }).owner_id);
    if (ownerId === user.id) {
        return NextResponse.json({ error: 'No puedes suscribirte a tu propio negocio' }, { status: 400 });
    }
    if (!(bp as { subscription_enabled?: boolean }).subscription_enabled) {
        return NextResponse.json({ error: 'Este negocio no tiene suscripciones activadas' }, { status: 403 });
    }

    const gross = readGrossFromRow(bp as Record<string, unknown>, plan);
    if (!Number.isFinite(gross) || gross <= 0) {
        return NextResponse.json({ error: 'Este plan no está disponible o el precio no es válido' }, { status: 400 });
    }

    const feeSettings = await loadPostGiftFeeSettings(db);
    const { platformFeeCoins, feeIvaCoins, recipientNetCoins, treasuryTotalCoins } = splitPostGiftCoins(
        gross,
        feeSettings.feeBps,
        feeSettings.ivaOnFeeBps
    );
    const treasuryUserId = await resolvePostGiftTreasuryUserIdAsync(feeSettings);
    if (treasuryTotalCoins > 0.0001 && !treasuryUserId) {
        return NextResponse.json(
            {
                error:
                    'Falta cuenta de tesorería para comisiones. Configúrala en Admin → Monetización o variables de tesorería.',
            },
            { status: 503 }
        );
    }

    const txId = randomUUID();
    const conceptDebit = `Suscripción muro negocio (${plan})`;
    const debit = await pocketDebit(user.id, gross, txId, conceptDebit, 'business_subscription');
    if (!debit.ok) {
        const insufficient =
            (debit.error || '').toLowerCase().includes('saldo') ||
            (debit.error || '').toLowerCase().includes('insufficient');
        return NextResponse.json(
            {
                error: debit.error || 'No se pudo completar el pago',
                code: insufficient ? 'INSUFFICIENT_FUNDS' : 'DEBIT_FAILED',
                balance: debit.balance,
                recharge_hint: RECHARGE_HINT,
            },
            { status: insufficient ? 402 : 400 }
        );
    }

    const creditOwner = await pocketCredit(
        ownerId,
        recipientNetCoins,
        `${txId}-to-owner`,
        `Ingreso suscripción muro negocio (${plan})`,
        'business_subscription'
    );
    if (!creditOwner.ok) {
        await pocketCredit(user.id, gross, `${txId}-refund`, 'Reembolso suscripción negocio (error al acreditar)', 'business_subscription');
        return NextResponse.json({ error: creditOwner.error || 'No se pudo acreditar al negocio' }, { status: 500 });
    }

    if (treasuryTotalCoins > 0.0001 && treasuryUserId) {
        const creditTreasury = await pocketCredit(
            treasuryUserId,
            treasuryTotalCoins,
            `${txId}-platform`,
            `Comisión suscripción negocio (${plan})`,
            'business_subscription'
        );
        if (!creditTreasury.ok) {
            console.error('[business-subscriptions] tesorería no acreditada', txId, creditTreasury.error);
        }
    }

    const nowIso = new Date().toISOString();
    const { data: prev } = await db
        .from('business_profile_subscriptions')
        .select('id, ends_at')
        .eq('business_profile_id', businessProfileId)
        .eq('subscriber_user_id', user.id)
        .eq('status', 'active')
        .gt('ends_at', nowIso)
        .maybeSingle();

    const base = prev?.ends_at
        ? new Date(Math.max(Date.now(), new Date(String(prev.ends_at)).getTime()))
        : new Date();
    const endsAt = addIntervalToEnd(base, plan);

    if (prev?.id) {
        const { error: exErr } = await db
            .from('business_profile_subscriptions')
            .update({ status: 'expired' })
            .eq('id', prev.id);
        if (exErr) {
            console.error('[business-subscriptions] no se pudo cerrar suscripción previa', exErr);
        }
    }

    const { data: inserted, error: insErr } = await db
        .from('business_profile_subscriptions')
        .insert({
            business_profile_id: businessProfileId,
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
        .select('id, ends_at, plan_interval, gross_mxn, net_to_creator_mxn')
        .single();

    if (insErr) {
        console.error('[business-subscriptions] insert falló tras cobro; conciliar', txId, insErr);
        return NextResponse.json(
            {
                error:
                    'El cobro se registró pero no se pudo guardar la suscripción. Contacta soporte con el código: ' + txId,
            },
            { status: 500 }
        );
    }

    return NextResponse.json({
        ok: true,
        subscription: inserted,
        fees: {
            gross_mxn: gross,
            platform_fee_mxn: platformFeeCoins,
            fee_iva_mxn: feeIvaCoins,
            net_to_creator_mxn: recipientNetCoins,
        },
    });
}
