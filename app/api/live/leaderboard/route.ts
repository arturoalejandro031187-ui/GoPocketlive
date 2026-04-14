import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get('session_id');
    if (!sessionId) return NextResponse.json({ error: 'ID de sesión requerido' }, { status: 400 });

    const admin = supabaseLiveDataAdmin();
    const { data: rows, error } = await admin
      .from('live_gift_events')
      .select('sender_id, coins')
      .eq('session_id', sessionId)
      .eq('status', 'ok')
      .order('created_at', { ascending: false })
      .limit(5000);

    if (error) {
      console.error('[Leaderboard] fetch error:', error);
      return NextResponse.json({ error: 'Error al obtener leaderboard' }, { status: 500 });
    }

    const totals = new Map<string, number>();
    for (const r of rows || []) {
      if (!r.sender_id) continue;
      totals.set(r.sender_id, (totals.get(r.sender_id) || 0) + (Number((r as any).coins) || 0));
    }

    const top = Array.from(totals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([sender_id, total_coins]) => ({ sender_id, total_coins }));

    const senderIds = top.map(t => t.sender_id);
    const { data: profiles } = senderIds.length
      ? await admin.from('profiles').select('id, full_name, avatar_url, email, nickname').in('id', senderIds)
      : { data: [] as any[] };

    const profileMap = (profiles || []).reduce((acc: any, p: any) => {
      acc[p.id] = p;
      return acc;
    }, {});

    const formatted = top.map(t => ({
      user_id: t.sender_id,
      total_coins: t.total_coins,
      user: profileMap[t.sender_id]?.nickname || profileMap[t.sender_id]?.full_name || profileMap[t.sender_id]?.email || 'Usuario',
      avatar: profileMap[t.sender_id]?.avatar_url || null,
    }));

    return NextResponse.json({ ok: true, top: formatted });
  } catch (e: any) {
    console.error('[Leaderboard] internal error:', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

