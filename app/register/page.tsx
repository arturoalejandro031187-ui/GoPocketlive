'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import { Eye, EyeOff, ArrowLeft, Mail } from 'lucide-react';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';
import { combineLastNamesForStorage } from '@/lib/auth/combineLastNamesForStorage';

export default function RegisterPage() {
    const searchParams = useSearchParams();
    const redirectTo = searchParams.get('redirectTo');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastNamePaternal, setLastNamePaternal] = useState('');
    const [lastNameMaternal, setLastNameMaternal] = useState('');
    const [nickname, setNickname] = useState('');
    const [phone, setPhone] = useState('');
    const [showPw, setShowPw] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [referralCode, setReferralCode] = useState('');

    useEffect(() => {
        const ref = searchParams.get('ref') || searchParams.get('referral') || '';
        if (ref.trim()) setReferralCode(ref.trim().toUpperCase());
    }, [searchParams]);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const { last_name: lastNames, error: lastErr } = combineLastNamesForStorage(lastNamePaternal, lastNameMaternal);
            if (lastErr) {
                setError(lastErr);
                setLoading(false);
                return;
            }
            const fullName = `${firstName.trim()} ${lastNames}`.trim();
            const refNorm = referralCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
            const { data, error: authError } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        display_name: firstName.trim(),
                        first_name: firstName.trim(),
                        last_name: lastNames.trim(),
                        nickname: nickname.trim(),
                        phone: phone.trim(),
                        ...(fullName ? { full_name: fullName } : {}),
                        ...(refNorm.length >= 4 ? { referral_code: refNorm } : {}),
                    },
                },
            });
            if (authError) throw authError;
            
            // Si Supabase devuelve una sesión, significa que la confirmación de email está desactivada
            // y el usuario ya está autenticado. Lo redirigimos directo.
            if (data?.session) {
                window.location.href = redirectTo || '/dashboard';
            } else {
                setSuccess(true);
            }
        } catch (err: any) {
            setError(err.message || 'Error al registrarse');
        } finally {
            setLoading(false);
        }
    };

    if (success) {
        return (
            <div className="min-h-screen bg-[#F0F2F5] flex items-center justify-center px-4">
                <div className="w-full max-w-md bg-white rounded-3xl border border-gray-100 p-8 shadow-2xl text-center animate-in zoom-in-95 duration-300">
                    <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-50 mb-6">
                        <Mail className="h-10 w-10 text-red-500" />
                    </div>
                    <h1 className="text-2xl font-black text-gray-900 mb-3">¡Casi listo!</h1>
                    <p className="text-[15px] text-gray-600 mb-6 leading-relaxed">
                        Hemos enviado un enlace de confirmación a <br/>
                        <strong className="text-gray-900 font-bold">{email}</strong>
                    </p>
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-8 text-left shadow-sm">
                        <p className="text-xs text-amber-800 font-bold mb-1">💡 ¿No recibes el correo?</p>
                        <p className="text-xs text-amber-700 leading-relaxed">
                            Revisa tu carpeta de Spam o Correo no deseado. Si sigue sin llegar, verifica que escribiste correctamente tu dirección o contacta a soporte.
                        </p>
                    </div>
                    <Link href={redirectTo ? `/login?redirectTo=${encodeURIComponent(redirectTo)}` : '/login'} 
                        className="inline-flex w-full items-center justify-center rounded-xl adm-bg-solid px-6 py-3.5 text-sm font-black text-white shadow-lg transition-transform hover:scale-[1.02] active:scale-95">
                        IR A INICIAR SESIÓN
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
            <div className="w-full max-w-sm">
                <div className="flex justify-center mb-8">
                    <GoPocketLiveLogo size="md" />
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
                    <h1 className="text-xl font-bold text-gray-900 text-center mb-1">Crear Cuenta</h1>
                    <p className="text-xs text-gray-500 text-center mb-6">Tu cuenta funciona en GoPocket y GoPocket Live</p>
                    <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                        Verifica bien tus nombres y apellidos; podrás corregirlos en cualquier momento en Mi perfil.
                    </div>

                    {error && (
                        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-sm">{error}</div>
                    )}

                    <form onSubmit={handleRegister} className="space-y-4">
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Nombre(s)</label>
                            <input type="text" value={firstName} onChange={e => setFirstName(e.target.value)} required
                                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500"
                                placeholder="Tus nombres" />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Apellido paterno</label>
                            <input type="text" value={lastNamePaternal} onChange={e => setLastNamePaternal(e.target.value)} required
                                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500"
                                placeholder="Tu apellido paterno" />
                            <p className="mt-1 text-[10px] text-gray-500 leading-snug">
                                Si no usas el campo de abajo, escribe aquí los dos apellidos separados por un espacio (ej. Zamora Reyes).
                            </p>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Apellido materno</label>
                            <input type="text" value={lastNameMaternal} onChange={e => setLastNameMaternal(e.target.value)}
                                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500"
                                placeholder="Opcional si ya pusiste ambos arriba" />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Apodo</label>
                            <input type="text" value={nickname} onChange={e => setNickname(e.target.value)} required
                                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500"
                                placeholder="Tu apodo único" />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Teléfono</label>
                            <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} required
                                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500"
                                placeholder="+52..." />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                                Código de referido <span className="text-gray-400 font-normal">(opcional)</span>
                            </label>
                            <input
                                type="text"
                                value={referralCode}
                                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500 font-mono tracking-wide"
                                placeholder="Ej. ABC12XY3"
                                maxLength={16}
                                autoComplete="off"
                            />
                            <p className="mt-1 text-[10px] text-gray-500">También puedes usar el enlace con ?ref=TUCODIGO</p>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Correo electrónico</label>
                            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
                                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500"
                                placeholder="tu@correo.com" />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Contraseña</label>
                            <div className="relative">
                                <input type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required minLength={6}
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 pr-10 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500"
                                    placeholder="Mínimo 6 caracteres" />
                                <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">
                                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>
                        <button type="submit" disabled={loading}
                            className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-xl text-sm transition-colors disabled:opacity-50">
                            {loading ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin inline-block" /> : 'REGÍSTRATE'}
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
                            if (finalRedirectTo.startsWith('/')) {
                                finalRedirectTo = `${origin}${finalRedirectTo}`;
                            }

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
                        Regístrate con Google
                    </button>

                    <div className="mt-4 text-center text-xs text-gray-500">
                        ¿Ya tienes cuenta? <Link href={redirectTo ? `/login?redirectTo=${encodeURIComponent(redirectTo)}` : '/login'} className="text-red-600 hover:text-red-500 font-semibold">Inicia sesión</Link>
                    </div>
                </div>

                <Link href="/" className="flex items-center justify-center gap-1.5 mt-4 text-xs text-gray-500 hover:text-gray-700">
                    <ArrowLeft className="w-3.5 h-3.5" /> Volver al inicio
                </Link>
            </div>
        </div>
    );
}
