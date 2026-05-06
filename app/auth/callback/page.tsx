'use client';

import { useEffect, useState, Suspense } from 'react';
import { supabase } from '@/lib/supabase/client';
import { useSearchParams } from 'next/navigation';
import { isProfileMissingRequiredData } from '@/lib/auth/requiredProfile';

/**
 * Callback OAuth / magic link con flujo PKCE (`@supabase/ssr` + cookies).
 * El cliente procesa `?code=` (y fragmentos legacy) con `detectSessionInUrl`.
 */
function AuthCallbackHandler() {
    const searchParams = useSearchParams();
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const routeAfterSession = async (redirectTo: string, accessToken: string, email: string | null | undefined) => {
            try {
                await fetch('/api/auth/ensure-profile', {
                    method: 'POST',
                    headers: { authorization: `Bearer ${accessToken}` },
                }).catch(() => undefined);

                const profileRes = await fetch('/api/profile', {
                    headers: { authorization: `Bearer ${accessToken}` },
                });
                const profileJson = await profileRes.json().catch(() => ({}));
                const p = (profileJson?.profile || {}) as Record<string, unknown>;
                const missing = isProfileMissingRequiredData(
                    {
                        first_name: String(p.first_name || ''),
                        last_name: String(p.last_name || ''),
                        nickname: String(p.nickname || ''),
                        phone: String(p.phone || ''),
                    },
                    email
                );
                if (missing) {
                    window.location.href = `/complete-profile?redirectTo=${encodeURIComponent(redirectTo)}`;
                    return;
                }
            } catch {
                // Si falla la consulta del perfil, dejamos avanzar al redirect original.
            }
            window.location.href = redirectTo;
        };

        const handleCallback = async () => {
            try {
                const oauthError = searchParams.get('error_description') || searchParams.get('error');
                if (oauthError) {
                    setError(oauthError);
                    return;
                }

                const redirectTo = searchParams.get('redirectTo') || searchParams.get('next') || '/dashboard';

                // Una sola getSession: dispara intercambio PKCE (detectSessionInUrl) y devuelve sesión si ya está lista
                const { data: { session: initial }, error: sessionErr } = await supabase.auth.getSession();
                if (sessionErr) {
                    console.error('[Auth Callback] getSession:', sessionErr);
                }
                if (initial) {
                    await routeAfterSession(redirectTo, initial.access_token, initial.user?.email);
                    return;
                }

                const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
                    if (event === 'SIGNED_IN' && session) {
                        subscription.unsubscribe();
                        void routeAfterSession(redirectTo, session.access_token, session.user?.email);
                    }
                });

                setTimeout(() => {
                    subscription.unsubscribe();
                    setError('No se pudo completar la autenticación. Intenta de nuevo.');
                }, 8000);
            } catch (err: unknown) {
                console.error('[Auth Callback] Error:', err);
                const message = err instanceof Error ? err.message : 'Error de autenticación';
                setError(message);
            }
        };

        void handleCallback();
    }, [searchParams]);

    if (error) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
                <div className="w-full max-w-sm text-center">
                    <div className="text-5xl mb-4">⚠️</div>
                    <h1 className="text-xl font-bold text-gray-900 mb-2">Error de autenticación</h1>
                    <p className="text-sm text-gray-500 mb-6">{error}</p>
                    <a href="/login" className="text-red-600 hover:text-red-500 text-sm font-semibold">
                        Volver a iniciar sesión →
                    </a>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-4">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-red-500 border-t-transparent" />
            <p className="text-gray-500 text-sm">Iniciando sesión...</p>
        </div>
    );
}

export default function AuthCallbackPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-4">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-red-500 border-t-transparent" />
                <p className="text-gray-500 text-sm">Cargando...</p>
            </div>
        }>
            <AuthCallbackHandler />
        </Suspense>
    );
}
