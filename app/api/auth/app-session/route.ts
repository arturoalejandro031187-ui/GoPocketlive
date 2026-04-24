import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { normalizeSupabaseUrl } from '@/lib/supabase/normalize-url';

export const dynamic = 'force-dynamic';

/**
 * GET /api/auth/app-session
 *
 * Endpoint exclusivo para la app móvil GoPocket Live.
 * Recibe access_token + refresh_token de la sesión nativa y los convierte
 * en cookies de sesión SSR para que Next.js (@supabase/ssr) reconozca al usuario.
 *
 * Query params:
 *  - at:       access_token  (JWT de Supabase)
 *  - rt:       refresh_token
 *  - redirect: ruta destino relativa (ej. /dashboard/registro-regalos)
 *
 * Flujo:
 *  1. Valida los tokens con supabase.auth.setSession()
 *  2. Si son válidos, el createServerClient escribe las cookies automáticamente
 *  3. Redirige a `redirect` con sesión activa
 *  4. Si falla, redirige a /login con mensaje de error
 */
export async function GET(req: NextRequest) {
    const { searchParams } = req.nextUrl;
    const at       = searchParams.get('at') || '';
    const rt       = searchParams.get('rt') || '';
    const redirect = searchParams.get('redirect') || '/';

    // Validar ruta de destino (evitar open redirect)
    const safePath = redirect.startsWith('/') ? redirect : `/${redirect}`;

    if (!at || !rt) {
        return NextResponse.redirect(new URL('/login?error=missing_tokens', req.url));
    }

    try {
        const cookieStore = await cookies();
        const url = normalizeSupabaseUrl((process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim());
        const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

        // Respuesta de redirección que llevaremos con las cookies seteadas
        const response = NextResponse.redirect(new URL(safePath, req.url));

        // createServerClient con setAll que escribe en la respuesta (no en cookieStore que es read-only aquí)
        const supabase = createServerClient(url, key, {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value, options }) => {
                        response.cookies.set(name, value, {
                            ...options,
                            // Asegurar que sean accesibles en el dominio completo
                            path: '/',
                            sameSite: 'lax',
                            secure: process.env.NODE_ENV === 'production',
                        });
                    });
                },
            },
        });

        // Establecer la sesión → esto dispara setAll con las cookies correctas
        const { data, error } = await supabase.auth.setSession({
            access_token:  at,
            refresh_token: rt,
        });

        if (error || !data.session) {
            console.warn('[app-session] setSession error:', error?.message);
            return NextResponse.redirect(new URL('/login?error=invalid_session', req.url));
        }

        // Redirigir a la página destino — ya con las cookies de sesión en la respuesta
        return response;

    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error desconocido';
        console.error('[app-session] Error inesperado:', msg);
        return NextResponse.redirect(new URL('/login?error=server_error', req.url));
    }
}
