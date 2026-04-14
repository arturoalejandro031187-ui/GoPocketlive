import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { normalizeNotificationRow } from '../_normalize';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const adminAuth = supabaseAdminAuth();
  const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
  if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '30', 10) || 30));

  const db = supabaseAdminLive();
  const { data: rows, error } = await db
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    if (/does not exist|relation/i.test(error.message || '')) {
      return NextResponse.json({ rows: [], unread_count: 0 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const normalized = (rows || []).map((r) => normalizeNotificationRow(r as Record<string, unknown>));

  let unreadCount = normalized.filter((r) => r.is_read === false).length;
  const unreadQ = await db
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('is_read', false);
  if (!unreadQ.error && typeof unreadQ.count === 'number') {
    unreadCount = unreadQ.count;
  } else {
    const alt = await db
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('read', false);
    if (!alt.error && typeof alt.count === 'number') unreadCount = alt.count;
  }

  return NextResponse.json({
    rows: normalized,
    unread_count: unreadCount,
  });
}
