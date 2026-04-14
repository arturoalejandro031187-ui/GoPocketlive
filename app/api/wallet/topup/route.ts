import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

function getBaseUrl(req: NextRequest) {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  if (envUrl) return envUrl.replace(/\/+$/, '');
  const proto = req.headers.get('x-forwarded-proto') || 'https';
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  return `${proto}://${host}`;
}

function conektaAuthHeader(privateKey: string) {
  // Conekta usa Basic Auth con la key como username y password vacía.
  const token = Buffer.from(`${privateKey}:`).toString('base64');
  return `Basic ${token}`;
}

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const authAdmin = supabaseAuthAdmin();
    const admin = supabaseLiveDataAdmin();
    const { data: { user } } = await authAdmin.auth.getUser(token);
    if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

    const { package_id } = await req.json();
    if (!package_id) return NextResponse.json({ error: 'package_id requerido' }, { status: 400 });

    const { data: pkg, error: pkgErr } = await admin
      .from('coin_packages')
      .select('id, title, coins, price_mxn_cents, is_active')
      .eq('id', package_id)
      .maybeSingle();

    if (pkgErr || !pkg || pkg.is_active !== true) {
      return NextResponse.json({ error: 'Paquete inválido o inactivo' }, { status: 400 });
    }

    // Crear registro interno primero (idempotencia por provider_ref después)
    const { data: topup, error: topupErr } = await admin
      .from('wallet_topups')
      .insert({
        user_id: user.id,
        package_id: pkg.id,
        amount_mxn_cents: pkg.price_mxn_cents,
        coins_granted: pkg.coins,
        provider: 'conekta',
        status: 'pending',
      })
      .select('id')
      .single();

    if (topupErr || !topup) {
      console.error('[Topup] insert error:', topupErr);
      return NextResponse.json({ error: 'No se pudo crear la recarga' }, { status: 500 });
    }

    const conektaKey = (process.env.CONEKTA_PRIVATE_KEY || '').trim();
    if (!conektaKey) return NextResponse.json({ error: 'Conekta no configurado' }, { status: 500 });

    const baseUrl = getBaseUrl(req);
    const successUrl = `${baseUrl}/dashboard/monedero?topup=success`;
    const failureUrl = `${baseUrl}/dashboard/monedero?topup=failed`;

    // Crear Orden con Checkout (HostedPayment)
    // Nota: unit_price en centavos.
    const payload = {
      currency: 'MXN',
      customer_info: {
        name: user.user_metadata?.full_name || user.email || 'Usuario',
        email: user.email,
      },
      line_items: [
        {
          name: `PocketCash · ${pkg.title}`,
          unit_price: pkg.price_mxn_cents,
          quantity: 1,
        },
      ],
      checkout: {
        type: 'HostedPayment',
        allowed_payment_methods: ['card'],
        expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
        success_url: successUrl,
        failure_url: failureUrl,
        monthly_installments_enabled: false,
      },
      metadata: {
        kind: 'wallet_topup',
        topup_id: topup.id,
        user_id: user.id,
        package_id: pkg.id,
        coins: pkg.coins,
      },
    };

    const conektaRes = await fetch('https://api.conekta.io/orders', {
      method: 'POST',
      headers: {
        accept: 'application/vnd.conekta-v2.2.0+json',
        'content-type': 'application/json',
        authorization: conektaAuthHeader(conektaKey),
        'Accept-Language': 'es',
      },
      body: JSON.stringify(payload),
    });

    const conektaData = await conektaRes.json().catch(() => null);
    if (!conektaRes.ok) {
      console.error('[Topup] conekta create order failed:', conektaRes.status, conektaData);
      return NextResponse.json({ error: 'No se pudo iniciar el pago' }, { status: 502 });
    }

    const providerRef = conektaData?.id || null;
    const checkoutUrl = conektaData?.checkout?.url || conektaData?.checkout?.payment_url || null;

    if (providerRef) {
      await admin.from('wallet_topups').update({ provider_ref: providerRef }).eq('id', topup.id);
    }

    if (!checkoutUrl) {
      console.warn('[Topup] conekta order created but checkout url missing:', conektaData);
      return NextResponse.json({ error: 'Pago creado, pero falta URL de checkout' }, { status: 502 });
    }

    return NextResponse.json({ ok: true, topup_id: topup.id, provider_ref: providerRef, checkout_url: checkoutUrl });
  } catch (e: any) {
    console.error('[Topup] internal error:', e);
    return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
  }
}

