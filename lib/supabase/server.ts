import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { normalizeSupabaseUrl } from './normalize-url';

export async function createServerClientWrapper() {
  const cookieStore = await cookies();
  const url = normalizeSupabaseUrl((process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim());
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Server Component sin poder escribir cookies: el middleware refresca la sesión.
        }
      },
    },
  });
}

// Export alias to maintain compatibility with existing imports
export { createServerClientWrapper as createServerClient };
