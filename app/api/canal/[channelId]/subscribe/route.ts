import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { pocketDebit, pocketCredit } from '@/lib/wallet/pocketTransfer';
import { loadPostGiftFeeSettings, splitPostGiftCoins } from '@/lib/social/postGiftFees';
import { resolvePostGiftTreasuryUserIdAsync } from '@/lib/social/postGiftTreasuryResolve';
import { addIntervalToEnd, type SubscriptionPlanInterval } from '@/lib/business/businessSubscription';
import { resolvePublicChannel } from '@/lib/creatorChannels/resolvePublicChannel';

export const dynamic = 'force-dynamic';

const ALLOWED_PERIODS: SubscriptionPlanInterval[] = ['daily', 'weekly', 'monthly', 'six_months'];
const CANAL_MODES_WITH_SUB = ['canal_only', 'unified', 'separate'];
const RECHARGE_HINT = 'Recarga saldo en PocketCash';

function canalPriceColumn(period: SubscriptionPlanInterval): string {
    switch (period) {
        case 'daily':       return 'canal_subscription_price_daily';
        case 'weekly':      return 'canal_subscription_price_weekly';
        case 'monthly':     return 'canal_subscription_price_monthly';
        case 'six_months':  return 'canal_subscription_price_six_months';
    }
}

function readPrice(row: Record<string, unknown>, period: SubscriptionPlanInterval): number {
    const v = row[canalPriceColumn(period)];
    if (v == null) return NaN;
    return typeof v === 'number' ? v : Number(v);
}

// POST /api/canal/[channelId]/subscribe
// Cobra con PocketCash, acredita al creador (menos comisión), registra en canal_subscriptions.
export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ channelId: string }> }
) {
    const { channelId } = await params;
    if (!channelId) return NextResponse.json({ error: 'channelId requerido' }, { status: 400 });

    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const { data: { user }, error: authErr } = await supabaseAdminAuth().auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    let body: { period?: string };
    try { body = await req.json(); } catch {
        return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
    }

    const period = body.period as SubscriptionPlanInterval;
    if (!period || !ALLOWED_PERIODS.includes(period)) {
        return NextResponse.json({ error: 'Periodo inválido. Usa: daily, weekly, monthly, six_months' }, { status: 400 });
    }

    const db = supabaseAdminLive();

    const resolved = await resolvePublicChannel(db, channelId, { viewerUserId: user.id });
    if ('error' in resolved) {
        return NextResponse.json({ error: resolved.error }, { status: resolved.status });
    }
    const { channel } = resolved;
    const ownerId = channel.owner_id;

    if (user.id === ownerId) {
        return NextResponse.json({ error: 'No puedes suscribirte a tu propio canal' }, { status: 400 });
    }

    const mode = String(channel.subscription_mode || 'none');
    if (!CANAL_MODES_WITH_SUB.includes(mode)) {
        return NextResponse.json({ error: 'Este canal no acepta suscripciones' }, { status: 400 });
    }

    const priceRow = {
        canal_subscription_price_daily: channel.canal_subscription_price_daily,
        canal_subscription_price_weekly: channel.canal_subscription_price_weekly,
        canal_subscription_price_monthly: channel.canal_subscription_price_monthly,
        canal_subscription_price_six_months: channel.canal_subscription_price_six_months,
    } as Record<string, unknown>;

    const gross = readPrice(priceRow, period);
    if (!Number.isFinite(gross) || gross <= 0) {
        return NextResponse.json({ error: `El periodo "${period}" no está disponible o el precio no es válido` }, { status: 400 });
    }

    // ── Comisiones (mismo sistema que suscripciones de perfil) ──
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
    const periodLabel = period === 'six_months' ? '6 meses' : period === 'monthly' ? '1 mes' : period === 'weekly' ? '1 semana' : '1 día';

    // ── 1. Cobrar al suscriptor ──
    const debit = await pocketDebit(
        user.id,
        gross,
        txId,
        `Suscripción canal (${periodLabel})`,
        'canal_subscription'
    );
    if (!debit.ok) {
        const insufficient =
            (debit.error || '').toLowerCase().includes('saldo') ||
            (debit.error || '').toLowerCase().includes('insufficient') ||
            (debit.error || '').toLowerCase().includes('balance');
        return NextResponse.json({
            error: debit.error || 'No se pudo completar el pago con PocketCash',
            code: insufficient ? 'INSUFFICIENT_FUNDS' : 'DEBIT_FAILED',
            balance: debit.balance,
            recharge_hint: RECHARGE_HINT,
        }, { status: insufficient ? 402 : 400 });
    }

    // ── 2. Acreditar al creador (neto, sin comisión) ──
    const creditCreator = await pocketCredit(
        ownerId,
        recipientNetCoins,
        `${txId}-to-creator`,
        `Ingreso suscripción canal (${periodLabel})`,
        'canal_subscription'
    );
    if (!creditCreator.ok) {
        // Reembolso completo si el crédito falla
        await pocketCredit(user.id, gross, `${txId}-refund`, 'Reembolso suscripción canal (error)', 'canal_subscription');
        return NextResponse.json({ error: 'Error al acreditar al creador. Se reembolsó el pago.' }, { status: 500 });
    }

    // ── 3. Comisión a tesorería ──
    if (treasuryTotalCoins > 0.0001 && treasuryUserId) {
        await pocketCredit(
            treasuryUserId,
            treasuryTotalCoins,
            `${txId}-platform`,
            `Comisión suscripción canal (${periodLabel})`,
            'canal_subscription'
        );
    }

    // ── 4. Registrar/extender suscripción en BD ──
    const nowIso = new Date().toISOString();
    const scope = mode === 'unified' ? 'unified' : 'canal';

    // Verificar si ya hay una suscripción activa (para extender)
    const { data: prev } =
        channel.id !== channel.owner_id
            ? await db
                  .from('canal_subscriptions')
                  .select('id, expires_at')
                  .eq('subscriber_id', user.id)
                  .eq('channel_owner_id', ownerId)
                  .eq('channel_id', channel.id)
                  .eq('status', 'active')
                  .gt('expires_at', nowIso)
                  .order('expires_at', { ascending: false })
                  .limit(1)
                  .maybeSingle()
            : await db
                  .from('canal_subscriptions')
                  .select('id, expires_at')
                  .eq('subscriber_id', user.id)
                  .eq('channel_owner_id', ownerId)
                  .eq('status', 'active')
                  .gt('expires_at', nowIso)
                  .order('expires_at', { ascending: false })
                  .limit(1)
                  .maybeSingle();

    // Calcular nueva fecha de expiración (extendiendo si ya tiene activa)
    const base = prev?.expires_at
        ? new Date(Math.max(Date.now(), new Date(String(prev.expires_at)).getTime()))
        : new Date();
    const expiresAtDate = addIntervalToEnd(base, period);
    const expires_at = expiresAtDate.toISOString();
    const starts_at = nowIso;

    // Marcar anterior como renovada
    if (prev?.id) {
        await db.from('canal_subscriptions').update({ status: 'expired' }).eq('id', prev.id);
    }

    const insertRow: Record<string, unknown> = {
        subscriber_id: user.id,
        channel_owner_id: ownerId,
        scope,
        period,
        amount_paid_mxn: gross,
        platform_fee_mxn: platformFeeCoins,
        fee_iva_mxn: feeIvaCoins,
        net_to_creator_mxn: recipientNetCoins,
        status: 'active',
        starts_at,
        expires_at,
        pocketcash_tx_id: txId,
    };
    if (channel.id !== channel.owner_id) {
        insertRow.channel_id = channel.id;
    }

    const { data: inserted, error: insErr } = await db
        .from('canal_subscriptions')
        .insert(insertRow as any)
        .select('*')
        .single();

    if (insErr) {
        console.error('[canal/subscribe] insert falló tras cobro', txId, insErr);
        return NextResponse.json({
            error: 'El pago se procesó pero hubo un error al registrar la suscripción. Contacta soporte con ID: ' + txId,
        }, { status: 500 });
    }

    return NextResponse.json({
        ok: true,
        expires_at,
        scope,
        period,
        amount_paid_mxn: gross,
        pocket_balance: debit.balance,
        subscription: inserted,
    });
}

// GET /api/canal/[channelId]/subscribe — verifica si el viewer es suscriptor activo
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ channelId: string }> }
) {
    const { channelId } = await params;
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ isSubscribed: false });

        const { data: { user }, error: authErr } = await supabaseAdminAuth().auth.getUser(token);
        if (authErr || !user) return NextResponse.json({ isSubscribed: false });

        const liveAdmin = supabaseAdminLive();
        const resolved = await resolvePublicChannel(liveAdmin, channelId, { viewerUserId: user.id });
        if ('error' in resolved) return NextResponse.json({ isSubscribed: false });

        const { channel } = resolved;
        const { data } =
            channel.id !== channel.owner_id
                ? await liveAdmin
                      .from('canal_subscriptions')
                      .select('status, expires_at, scope')
                      .eq('subscriber_id', user.id)
                      .eq('channel_owner_id', channel.owner_id)
                      .eq('channel_id', channel.id)
                      .eq('status', 'active')
                      .gt('expires_at', new Date().toISOString())
                      .order('expires_at', { ascending: false })
                      .limit(1)
                      .maybeSingle()
                : await liveAdmin
                      .from('canal_subscriptions')
                      .select('status, expires_at, scope')
                      .eq('subscriber_id', user.id)
                      .eq('channel_owner_id', channel.owner_id)
                      .eq('status', 'active')
                      .gt('expires_at', new Date().toISOString())
                      .order('expires_at', { ascending: false })
                      .limit(1)
                      .maybeSingle();

        if (!data) return NextResponse.json({ isSubscribed: false });
        return NextResponse.json({ isSubscribed: true, expiresAt: data.expires_at, scope: data.scope });
    } catch {
        return NextResponse.json({ isSubscribed: false });
    }
}
