import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const adminAuth = supabaseAdminAuth();
  const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
  if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: { ids?: string[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const ids = Array.isArray(body.ids) ? body.ids.filter((x) => typeof x === 'string' && x.length > 0) : [];
  if (ids.length === 0) return NextResponse.json({ ok: true, updated: 0 });

  const db = supabaseAdminLive();

  const u1 = await db.from('notifications').update({ is_read: true }).in('id', ids).eq('user_id', user.id);
  if (!u1.error) return NextResponse.json({ ok: true, updated: ids.length });

  const u2 = await db.from('notifications').update({ read: true }).in('id', ids).eq('user_id', user.id);
  if (!u2.error) return NextResponse.json({ ok: true, updated: ids.length });

  return NextResponse.json({ error: u1.error?.message || u2.error?.message || 'update failed' }, { status: 500 });
}
