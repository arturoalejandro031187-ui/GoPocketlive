import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

async function getUser(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
  if (!token) return null;
  const adminAuth = supabaseAdminAuth();
  const { data: { user }, error } = await adminAuth.auth.getUser(token);
  if (error || !user) return null;
  return user;
}

export async function GET(req: NextRequest) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = supabaseAdminLive();
  const { data } = await db
    .from('notification_channel_settings')
    .select('push_enabled, email_enabled, updated_at')
    .eq('user_id', user.id)
    .maybeSingle();

  return NextResponse.json({
    push_enabled: data?.push_enabled !== false,
    email_enabled: data?.email_enabled !== false,
    updated_at: data?.updated_at || null,
  });
}

export async function PATCH(req: NextRequest) {
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  let body: { push_enabled?: boolean; email_enabled?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  if (typeof body.push_enabled !== 'boolean' && typeof body.email_enabled !== 'boolean') {
    return NextResponse.json({ error: 'push_enabled o email_enabled requerido' }, { status: 400 });
  }

  const db = supabaseAdminLive();
  const { data: cur } = await db
    .from('notification_channel_settings')
    .select('push_enabled, email_enabled')
    .eq('user_id', user.id)
    .maybeSingle();

  const push =
    typeof body.push_enabled === 'boolean' ? body.push_enabled : (cur?.push_enabled ?? true);
  const email =
    typeof body.email_enabled === 'boolean' ? body.email_enabled : (cur?.email_enabled ?? true);

  const { error } = await db.from('notification_channel_settings').upsert(
    {
      user_id: user.id,
      push_enabled: push,
      email_enabled: email,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
