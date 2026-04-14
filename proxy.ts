import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { normalizeSupabaseUrl } from '@/lib/supabase/normalize-url';

const supabaseUrl = normalizeSupabaseUrl((process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim());
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

/**
 * Next.js 16+ usa `proxy.ts` en lugar de `middleware.ts` cuando coexisten.
 * Refresca la sesión Supabase en cookies en cada solicitud que coincida con `matcher`.
 */
export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  await supabase.auth.getUser();

  return supabaseResponse;
}

export const config = {
  matcher: [
    // Excluye solo /api/*, estáticos de Next y extensiones comunes (latencia en fetches API).
    // Nunca excluir /auth/* (en especial /auth/callback): el proxy debe ejecutarse al volver de
    // OAuth para que createServerClient pueda escribir las cookies de sesión; si no, Google falla.
    '/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
