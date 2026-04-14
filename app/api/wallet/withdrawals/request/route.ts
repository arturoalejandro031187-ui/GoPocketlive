import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const authAdmin = supabaseAuthAdmin();
    const admin = supabaseLiveDataAdmin();
    const { data: { user } } = await authAdmin.auth.getUser(token);
    if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

    const { amount_coins } = await req.json();
    const amount = Number(amount_coins);
    if (!amount || amount <= 0) return NextResponse.json({ error: 'Monto inválido' }, { status: 400 });

    const MIN_WITHDRAW_COINS = 1000;
    if (amount < MIN_WITHDRAW_COINS) {
      return NextResponse.json(
        { error: `El retiro mínimo es de ${MIN_WITHDRAW_COINS} coins` },
        { status: 400 }
      );
    }

    const { data: profile } = await admin
      .from('profiles')
      .select('content_creator_badge_at')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile?.content_creator_badge_at) {
      return NextResponse.json(
        {
          error:
            'Solo los creadores de contenido verificados pueden retirar. Completa tu solicitud en el perfil y espera la aprobación del equipo.',
        },
        { status: 403 }
      );
    }

    const { data: rpcData, error: rpcErr } = await admin.rpc('request_withdrawal', {
      p_user_id: user.id,
      p_amount_coins: amount,
    });

    if (rpcErr) {
      const msg = rpcErr.message || 'No se pudo solicitar retiro';
      if (msg.toLowerCase().includes('saldo')) return NextResponse.json({ error: 'Saldo insuficiente' }, { status: 400 });
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    return NextResponse.json({ ok: true, request: rpcData?.[0] || null });
  } catch (e: any) {
    console.error('[WithdrawRequest] internal error:', e);
    return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
  }
}

