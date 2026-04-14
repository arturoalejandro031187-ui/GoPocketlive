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

    const { session_id, plan_id } = await req.json();
    if (!session_id) return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
    if (!plan_id) return NextResponse.json({ error: 'plan_id requerido' }, { status: 400 });

    const { data: session, error: sessErr } = await admin
      .from('live_sessions')
      .select('host_id')
      .eq('id', session_id)
      .maybeSingle();

    if (sessErr || !session?.host_id) {
      return NextResponse.json({ error: 'Sesión no encontrada' }, { status: 404 });
    }

    // Si el plan es el fallback 'basic', el streamer debe crear un plan real para suscripciones
    if (plan_id === 'basic') {
      return NextResponse.json({ error: 'El streamer aún no configuró planes de suscripción' }, { status: 400 });
    }

    const { data: rpcData, error: rpcErr } = await admin.rpc('subscribe_to_streamer', {
      p_streamer_id: session.host_id,
      p_user_id: user.id,
      p_plan_id: plan_id,
    });

    if (rpcErr) {
      const msg = rpcErr.message || 'No se pudo suscribir';
      if (msg.toLowerCase().includes('saldo')) return NextResponse.json({ error: 'Saldo insuficiente' }, { status: 400 });
      if (msg.toLowerCase().includes('plan')) return NextResponse.json({ error: 'Plan inválido' }, { status: 400 });
      return NextResponse.json({ error: msg }, { status: 500 });
    }

    return NextResponse.json({ ok: true, subscription: rpcData?.[0] || null });
  } catch (e: any) {
    console.error('[Subscribe] internal error:', e);
    return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
  }
}

