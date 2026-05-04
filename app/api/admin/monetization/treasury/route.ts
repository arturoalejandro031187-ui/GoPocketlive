import { NextRequest, NextResponse } from 'next/server';
import { requireAdminForLiveData } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

/** GET: resumen de la cuenta tesorería (balance + últimos ingresos platform_fee). Solo admins. */
export async function GET(req: NextRequest) {
  try {
    await requireAdminForLiveData(req, { staffMenuKey: 'admin_monetizacion' });
    const admin = supabaseLiveDataAdmin();

    const { data: treasuryRow } = await admin
      .from('platform_settings')
      .select('key, value')
      .eq('key', 'treasury_user_id')
      .maybeSingle();

    const treasuryUserId = (treasuryRow as any)?.value?.user_id ?? null;
    if (!treasuryUserId) {
      return NextResponse.json({
        ok: true,
        treasury_user_id: null,
        message: 'No hay cuenta tesorería configurada. Configúrala en esta misma página.',
        balance: 0,
        available_balance: 0,
        held_balance: 0,
        recent_platform_fee: [],
      });
    }

    const { data: wallet } = await admin
      .from('wallets')
      .select('balance, available_balance, held_balance')
      .eq('user_id', treasuryUserId)
      .maybeSingle();

    const { data: recentTx } = await admin
      .from('wallet_transactions')
      .select('id, amount, type, description, created_at, metadata')
      .eq('user_id', treasuryUserId)
      .eq('type', 'platform_fee')
      .order('created_at', { ascending: false })
      .limit(30);

    return NextResponse.json({
      ok: true,
      treasury_user_id: treasuryUserId,
      balance: Number(wallet?.balance ?? 0),
      available_balance: Number(wallet?.available_balance ?? 0),
      held_balance: Number(wallet?.held_balance ?? 0),
      recent_platform_fee: recentTx ?? [],
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
  }
}
