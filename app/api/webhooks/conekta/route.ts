import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { creditToLedger } from '@/lib/ledger/direct';

function readRawBody(req: NextRequest) {
  return req.text();
}

function verifyDigestSignature(payloadUtf8: string, digestBase64: string, publicKeyPem: string) {
  const signature = Buffer.from(digestBase64, 'base64');
  const verifierOk = crypto.verify(
    'sha256',
    Buffer.from(payloadUtf8, 'utf8'),
    crypto.createPublicKey(publicKeyPem),
    signature
  );
  return verifierOk;
}

export async function POST(req: NextRequest) {
  try {
    const publicKey = (process.env.CONEKTA_WEBHOOK_PUBLIC_KEY || '').trim();
    const digest = req.headers.get('digest') || req.headers.get('DIGEST');
    const payload = await readRawBody(req);

    if (!publicKey) {
      return NextResponse.json({ error: 'Webhook key no configurada' }, { status: 500 });
    }
    if (!digest) {
      return NextResponse.json({ error: 'Falta header DIGEST' }, { status: 400 });
    }

    const isValid = verifyDigestSignature(payload, digest, publicKey);
    if (!isValid) {
      return NextResponse.json({ error: 'Firma invalida' }, { status: 401 });
    }

    const event = JSON.parse(payload);
    const type = event?.type;
    const obj = event?.data?.object;

    // Detectar order_id / metadata
    const orderId: string | null =
      (obj?.object === 'order' && obj?.id) ||
      (obj?.order_id) ||
      null;

    const topupId: string | null =
      obj?.metadata?.topup_id ||
      event?.data?.object?.metadata?.topup_id ||
      null;

    // Solo manejamos pagos confirmados
    const paidTypes = new Set(['order.paid', 'charge.paid']);
    if (!paidTypes.has(type)) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const admin = supabaseLiveDataAdmin();

    // Buscar el topup por ID o por provider_ref
    let topupRowId = topupId;
    if (!topupRowId && orderId) {
      const { data: t } = await admin
        .from('wallet_topups')
        .select('id')
        .eq('provider', 'conekta')
        .eq('provider_ref', orderId)
        .maybeSingle();
      topupRowId = t?.id || null;
    }

    if (!topupRowId) {
      console.warn('[ConektaWebhook] paid event without topup match:', { type, orderId });
      return NextResponse.json({ ok: true, unmatched: true });
    }

    // Obtener detalles del topup (idempotencia + datos para acreditar)
    const { data: topupRow, error: topupErr } = await admin
      .from('wallet_topups')
      .select('id, user_id, coins_granted, status, provider_ref')
      .eq('id', topupRowId)
      .maybeSingle();

    if (topupErr || !topupRow) {
      console.error('[ConektaWebhook] topup not found:', topupRowId);
      return NextResponse.json({ error: 'Topup no encontrado' }, { status: 404 });
    }

    // Idempotencia: si ya esta pagado, no acreditar de nuevo
    if (topupRow.status === 'paid') {
      console.log('[ConektaWebhook] topup already paid (idempotent):', topupRowId);
      return NextResponse.json({ ok: true, idempotent: true });
    }

    const userId = topupRow.user_id as string;
    const coinsGranted = Number(topupRow.coins_granted);

    if (!userId || coinsGranted <= 0) {
      return NextResponse.json({ error: 'Datos de topup invalidos' }, { status: 400 });
    }

    // ─── ACREDITAR AL LEDGER CENTRAL (PocketCash) ────────────────────────────
    // Esto hace que el saldo se vea en GoPocket, GoPocket Live Y PocketCash.
    const ledgerResult = await creditToLedger(
      userId,
      coinsGranted,
      'Recarga PocketCash (Conekta)',
      'topup',
      topupRowId
    );

    if (!ledgerResult.ok) {
      console.error('[ConektaWebhook] creditToLedger failed:', ledgerResult.error);
      return NextResponse.json({ error: 'No se pudo acreditar al Ledger: ' + ledgerResult.error }, { status: 500 });
    }
    // ─────────────────────────────────────────────────────────────────────────

    // Marcar topup como pagado en el proyecto Live (para idempotencia)
    await admin.from('wallet_topups').update({
      status: 'paid',
      provider_ref: orderId || topupRow.provider_ref,
      paid_at: new Date().toISOString(),
    }).eq('id', topupRowId);

    console.log('[ConektaWebhook] Topup acreditado al Ledger:', {
      user_id: userId,
      coins: coinsGranted,
      new_balance: ledgerResult.balance,
      topup_id: topupRowId,
    });

    return NextResponse.json({
      ok: true,
      user_id: userId,
      coins: coinsGranted,
      new_ledger_balance: ledgerResult.balance,
    });

  } catch (e: any) {
    console.error('[ConektaWebhook] internal error:', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
