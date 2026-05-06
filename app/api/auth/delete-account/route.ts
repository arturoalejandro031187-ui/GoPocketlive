import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * DELETE /api/auth/delete-account
 *
 * Flujo seguro:
 * 1. Verifica el JWT del usuario (getUser)
 * 2. Reautentica con la contraseña actual para confirmar identidad
 * 3. Borra datos UGC del usuario (posts, stories, tokens push, etc.)
 * 4. Elimina la cuenta con el admin client
 *
 * Body: { password: string }  ← reautenticación requerida
 */
export async function DELETE(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') ?? '';
    const accessToken = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!accessToken) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { password } = (await req.json().catch(() => ({}))) as { password?: string };
    if (!password) {
      return NextResponse.json({ error: 'Contraseña requerida para confirmar eliminación' }, { status: 400 });
    }

    // ── Supabase clients ──────────────────────────────────────────────────────
    const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const anonKey     = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const serviceKey  = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    const userClient  = createClient(supabaseUrl, anonKey);
    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Verify the JWT and get the user
    const { data: { user }, error: userErr } = await userClient.auth.getUser(accessToken);
    if (userErr || !user) {
      return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });
    }

    const email = user.email;
    if (!email) {
      return NextResponse.json({ error: 'Cuenta sin email asociado' }, { status: 400 });
    }

    // 2. Reautenticate to confirm identity
    const { error: signInErr } = await userClient.auth.signInWithPassword({ email, password });
    if (signInErr) {
      return NextResponse.json(
        { error: 'Contraseña incorrecta. Ingresa tu contraseña actual para confirmar.' },
        { status: 403 }
      );
    }

    // 3. Delete user data (best-effort — RLS may cascade automatically)
    const uid = user.id;
    await Promise.allSettled([
      adminClient.from('push_tokens').delete().eq('user_id', uid),
      adminClient.from('live_chat_messages').delete().eq('user_id', uid),
      adminClient.from('stories').delete().eq('user_id', uid),
      adminClient.from('social_posts').delete().eq('user_id', uid),
      adminClient.from('dm_messages').delete().eq('sender_id', uid),
    ]);

    // 4. Delete the auth account (only admin client can do this)
    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(uid);
    if (deleteErr) {
      console.error('[delete-account]', deleteErr);
      return NextResponse.json({ error: 'No se pudo eliminar la cuenta. Contacta soporte.' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'Cuenta eliminada correctamente.' });
  } catch (e) {
    console.error('[delete-account] unexpected error:', e);
    return NextResponse.json({ error: 'Error interno del servidor.' }, { status: 500 });
  }
}
