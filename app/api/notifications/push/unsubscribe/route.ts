import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const adminAuth = supabaseAdminAuth();
  const { data: { user }, error: authErr } = await adminAuth.auth.getUser(token);
  if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: { endpoint?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
  const db = supabaseAdminLive();

  if (endpoint) {
    const { error } = await db.from('push_subscriptions').delete().eq('user_id', user.id).eq('endpoint', endpoint);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { error } = await db.from('push_subscriptions').delete().eq('user_id', user.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
