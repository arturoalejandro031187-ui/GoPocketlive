import { NextRequest, NextResponse } from 'next/server';
import { requireAdminForLiveData } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export async function GET(req: NextRequest) {
  try {
    await requireAdminForLiveData(req, { staffMenuKey: 'admin_monetizacion' });
    const admin = supabaseLiveDataAdmin();

    const { data: rows } = await admin
      .from('platform_settings')
      .select('key, value')
      .in('key', [
        'platform_fee_bps',
        'treasury_user_id',
        'post_gift_fee_bps',
        'post_gift_iva_on_fee_bps',
      ]);

    const map = new Map<string, unknown>();
    for (const r of rows || []) {
      map.set(String((r as { key: string }).key), (r as { value: unknown }).value);
    }

    const bps = Number((map.get('platform_fee_bps') as { bps?: number })?.bps ?? 0);
    const treasuryUserId = (map.get('treasury_user_id') as { user_id?: string | null })?.user_id ?? null;
    const post_gift_fee_bps = Number((map.get('post_gift_fee_bps') as { bps?: number })?.bps ?? 1300);
    const post_gift_iva_on_fee_bps = Number((map.get('post_gift_iva_on_fee_bps') as { bps?: number })?.bps ?? 1600);

    return NextResponse.json({
      ok: true,
      bps,
      treasury_user_id: treasuryUserId,
      post_gift_fee_bps,
      post_gift_iva_on_fee_bps,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdminForLiveData(req, { staffMenuKey: 'admin_monetizacion' });
    const body = await req.json();
    const { bps, treasury_user_id, post_gift_fee_bps, post_gift_iva_on_fee_bps } = body;

    const nextBps = Number(bps);
    if (!Number.isFinite(nextBps) || nextBps < 0 || nextBps > 5000) {
      return NextResponse.json({ error: 'bps inválido (0 a 5000)' }, { status: 400 });
    }

    const admin = supabaseLiveDataAdmin();
    const now = new Date().toISOString();

    await admin
      .from('platform_settings')
      .upsert({ key: 'platform_fee_bps', value: { bps: nextBps }, updated_at: now }, { onConflict: 'key' });

    if (typeof treasury_user_id !== 'undefined') {
      await admin
        .from('platform_settings')
        .upsert({ key: 'treasury_user_id', value: { user_id: treasury_user_id || null }, updated_at: now }, { onConflict: 'key' });
    }

    if (typeof post_gift_fee_bps !== 'undefined') {
      const pg = Number(post_gift_fee_bps);
      if (!Number.isFinite(pg) || pg < 0 || pg > 5000) {
        return NextResponse.json({ error: 'post_gift_fee_bps inválido (0 a 5000)' }, { status: 400 });
      }
      await admin
        .from('platform_settings')
        .upsert({ key: 'post_gift_fee_bps', value: { bps: pg }, updated_at: now }, { onConflict: 'key' });
    }

    if (typeof post_gift_iva_on_fee_bps !== 'undefined') {
      const pi = Number(post_gift_iva_on_fee_bps);
      if (!Number.isFinite(pi) || pi < 0 || pi > 5000) {
        return NextResponse.json({ error: 'post_gift_iva_on_fee_bps inválido (0 a 5000)' }, { status: 400 });
      }
      await admin
        .from('platform_settings')
        .upsert({ key: 'post_gift_iva_on_fee_bps', value: { bps: pi }, updated_at: now }, { onConflict: 'key' });
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Error interno' }, { status: 500 });
  }
}

