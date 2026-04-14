import { NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export async function GET() {
  try {
    const admin = supabaseLiveDataAdmin();
    const { data, error } = await admin
      .from('coin_packages')
      .select('id, title, coins, price_mxn_cents, is_active, sort_order')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('[CoinPackages] fetch error:', error);
      return NextResponse.json({ error: 'Error al obtener paquetes' }, { status: 500 });
    }

    return NextResponse.json({ ok: true, packages: data || [] });
  } catch (e: any) {
    console.error('[CoinPackages] internal error:', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

