'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import { ArrowLeft, Lock, Loader2, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';

export default function ResetPasswordPage() {
    const router = useRouter();
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPw, setShowPw] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    // When the user clicks the link in their email, they arrive here with a hash fragment
    // like #access_token=...&refresh_token=...&type=recovery
    // Supabase JS client automatically intercepts this hash, sets the session, and triggers
    // an auth state change. We can just check if we have a valid session to allow reset.
    useEffect(() => {
        const checkSession = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                // Not authenticated via recovery link. They shouldn't be here.
                setError('Enlace inválido o expirado. Por favor solicita uno nuevo.');
            }
        };
        
        checkSession();

        // Listen for the 'PASSWORD_RECOVERY' event if we want to be strict,
        // but checking the session is usually enough.
        const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'PASSWORD_RECOVERY') {
                setError('');
            }
        });

        return () => {
            authListener.subscription.unsubscribe();
        };
    }, []);

    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        
        if (password !== confirmPassword) {
            setError('Las contraseñas no coinciden');
            return;
        }

        if (password.length < 6) {
            setError('La contraseña debe tener al menos 6 caracteres');
            return;
        }

        setLoading(true);

        try {
            const { error: updateError } = await supabase.auth.updateUser({
                password: password
            });
            
            if (updateError) throw updateError;
            
            setSuccess(true);
            
            // Redirect to login or dashboard after a short delay
            setTimeout(() => {
                router.push('/login');
            }, 3000);
            
        } catch (err: any) {
            setError(err.message || 'Error al actualizar la contraseña');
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
                    <h1 className="text-xl font-bold text-gray-900 text-center mb-1">Nueva Contraseña</h1>
                    <p className="text-xs text-gray-500 text-center mb-6">Ingresa tu nueva contraseña para tu cuenta</p>

                    {error && (
                        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs text-center">{error}</div>
                    )}
                    
                    {success && (
                        <div className="mb-6 p-4 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm flex flex-col items-center gap-2 text-center">
                            <CheckCircle2 className="w-8 h-8 text-green-500" />
                            <p className="font-semibold">¡Contraseña actualizada!</p>
                            <p className="text-xs text-green-700">Tu contraseña ha sido cambiada con éxito. Redirigiendo al inicio de sesión...</p>
                        </div>
                    )}

                    {!success && !error.includes('inválido o expirado') && (
                        <form onSubmit={handleUpdatePassword} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Nueva Contraseña</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                                        <Lock className="h-4 w-4" />
                                    </div>
                                    <input 
                                        type={showPw ? 'text' : 'password'} 
                                        value={password} 
                                        onChange={e => setPassword(e.target.value)} 
                                        required
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl pl-10 pr-10 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-shadow"
                                        placeholder="••••••••" 
                                    />
                                    <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Confirmar Contraseña</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                                        <Lock className="h-4 w-4" />
                                    </div>
                                    <input 
                                        type={showPw ? 'text' : 'password'} 
                                        value={confirmPassword} 
                                        onChange={e => setConfirmPassword(e.target.value)} 
                                        required
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl pl-10 pr-10 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-shadow"
                                        placeholder="••••••••" 
                                    />
                                </div>
                            </div>
                            
                            <button type="submit" disabled={loading || !password || !confirmPassword}
                                className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-xl text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Guardar nueva contraseña'}
                            </button>
                        </form>
                    )}

                    {error.includes('inválido o expirado') && (
                        <div className="mt-4 flex justify-center">
                            <Link href="/recuperar" className="text-sm font-semibold text-red-600 hover:text-red-700 bg-red-50 px-4 py-2 rounded-lg border border-red-100 transition-colors">
                                Solicitar nuevo enlace
                            </Link>
                        </div>
                    )}
                </div>

                <Link href="/login" className="flex items-center justify-center gap-1.5 mt-6 text-xs text-gray-500 hover:text-gray-700 transition-colors font-medium">
                    <ArrowLeft className="w-3.5 h-3.5" /> Volver a iniciar sesión
                </Link>
            </div>
        </div>
    );
}
