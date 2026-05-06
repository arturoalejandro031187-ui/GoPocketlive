'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import { Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';

export default function LoginPage() {
    const searchParams = useSearchParams();
    const redirectTo = searchParams.get('redirectTo');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPw, setShowPw] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
            if (authError) throw authError;
            // Redirect back to originating page, or fallback to dashboard
            window.location.href = redirectTo || '/dashboard';
        } catch (err: any) {
            setError(err.message || 'Error al iniciar sesión');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
            <div className="w-full max-w-sm">
                {/* Logo */}
                <div className="flex justify-center mb-8">
                    <GoPocketLiveLogo size="md" />
                </div>

                {/* Form */}
                <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
                    <h1 className="text-xl font-bold text-gray-900 text-center mb-1">Iniciar Sesión</h1>
                    <p className="text-xs text-gray-500 text-center mb-6">Usa tus credenciales de GoPocket</p>

                    {error && (
                        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-sm">{error}</div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Correo electrónico</label>
                            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
                                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
                                placeholder="tu@correo.com" />
                        </div>
                        <div>
                            <div className="flex justify-between items-center mb-1.5">
                                <label className="block text-xs font-semibold text-gray-600">Contraseña</label>
                                <Link href="/recuperar" className="text-xs text-red-600 hover:text-red-700 font-medium transition-colors">¿Olvidaste tu contraseña?</Link>
                            </div>
                            <div className="relative">
                                <input type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 pr-10 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
                                    placeholder="••••••••" />
                                <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">
                                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>
                        <button type="submit" disabled={loading}
                            className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-xl text-sm transition-colors disabled:opacity-50">
                            {loading ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin inline-block" /> : 'Entrar'}
                        </button>
                    </form>

                    {/* Divider */}
                    <div className="flex items-center gap-3 my-5">
                        <div className="flex-1 h-px bg-gray-200" />
                        <span className="text-[10px] text-gray-400 font-medium">O CONTINÚA CON</span>
                        <div className="flex-1 h-px bg-gray-200" />
                    </div>

                    {/* Google OAuth */}
                    <button
                        onClick={async () => {
                            const origin = window.location.origin;
                            let finalRedirectTo = redirectTo || '/dashboard';
                            
                            // If we are crossing domains (or ensuring we land on the correct one), make it absolute
                            if (finalRedirectTo.startsWith('/')) {
                                finalRedirectTo = `${origin}${finalRedirectTo}`;
                            }

                            // Use current origin for callback to avoid cross-project auth failures
                            const callbackUrl = `${origin}/auth/callback?redirectTo=${encodeURIComponent(finalRedirectTo)}`;

                            await supabase.auth.signInWithOAuth({
                                provider: 'google',
                                options: { redirectTo: callbackUrl },
                            });
                        }}
                        className="w-full flex items-center justify-center gap-3 bg-gray-50 hover:bg-gray-100 text-gray-800 font-semibold py-3 rounded-xl text-sm border border-gray-300 transition-colors"
                    >
                        <svg className="w-4 h-4" viewBox="0 0 24 24">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                        </svg>
                        Social
                    </button>

                    <div className="mt-4 text-center text-xs text-gray-500">
                        ¿No tienes cuenta? <Link href={redirectTo ? `/register?redirectTo=${encodeURIComponent(redirectTo)}` : '/register'} className="text-red-600 hover:text-red-500 font-semibold">Regístrate</Link>
                    </div>
                </div>

                <Link href="/" className="flex items-center justify-center gap-1.5 mt-4 text-xs text-gray-500 hover:text-gray-700 transition-colors">
                    <ArrowLeft className="w-3.5 h-3.5" /> Volver al inicio
                </Link>
            </div>
        </div>
    );
}
