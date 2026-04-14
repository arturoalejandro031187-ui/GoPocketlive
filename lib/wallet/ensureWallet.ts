import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Garantiza una fila en `wallets` para el usuario.
 * Evita "Monedero no encontrado" en RPCs (`send_live_gift`, etc.) cuando el usuario
 * existe en auth pero aún no tenía monedero creado (p. ej. solo app móvil / nuevo flujo).
 */
export async function ensureWalletForUser(
  admin: SupabaseClient,
  userId: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { data: existing, error: qErr } = await admin
    .from('wallets')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (qErr) return { ok: false, message: qErr.message };
  if (existing) return { ok: true };

  // Producción puede no tener `pocket_cash` en `wallets` (PostgREST falla si envías columna inexistente).
  const minimal = {
    user_id: userId,
    balance: 0,
    currency: 'MXN',
  };

  const withAvail = {
    user_id: userId,
    balance: 0,
    currency: 'MXN',
    available_balance: 0,
    held_balance: 0,
  };

  let { error } = await admin.from('wallets').insert(withAvail as Record<string, unknown>);
  if (error) {
    ({ error } = await admin.from('wallets').insert(minimal));
  }
  if (error) {
    ({ error } = await admin.from('wallets').insert({ user_id: userId, balance: 0 }));
  }

  if (error) {
    if (error.code === '23505') return { ok: true };
    return { ok: false, message: error.message };
  }

  return { ok: true };
}
