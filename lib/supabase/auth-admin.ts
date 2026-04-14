import { supabaseAdmin } from '@/lib/supabase/admin';

/** Solo para `auth.getUser(token)` con JWT del proyecto principal (Auth). */
export function supabaseAuthAdmin() {
  return supabaseAdmin();
}
