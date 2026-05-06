'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import { ArrowLeft, Mail, Loader2, CheckCircle2 } from 'lucide-react';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';

export default function RecuperarPage() {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    const handleReset = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess(false);
        setLoading(true);

        try {
            const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
                // Ensure we redirect them to the reset password page on our live domain
                redirectTo: `${window.location.origin}/reset-password`,
            });
            
            if (resetError) throw resetError;
            
            setSuccess(true);
            setEmail('');
        } catch (err: any) {
            setError(err.message || 'Error al solicitar el enlace de recuperación');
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
                    <h1 className="text-xl font-bold text-gray-900 text-center mb-1">Recuperar Contraseña</h1>
                    <p className="text-xs text-gray-500 text-center mb-6">Ingresa tu correo para recibir un enlace de recuperación</p>

                    {error && (
                        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs text-center">{error}</div>
                    )}
                    
                    {success && (
                        <div className="mb-6 p-4 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm flex flex-col items-center gap-2 text-center">
                            <CheckCircle2 className="w-8 h-8 text-green-500" />
                            <p className="font-semibold">¡Revisa tu correo!</p>
                            <p className="text-xs text-green-700">Te hemos enviado un enlace para restablecer tu contraseña. Revisa también tu carpeta de spam.</p>
                        </div>
                    )}

                    {!success && (
                        <form onSubmit={handleReset} className="space-y-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Correo electrónico</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                                        <Mail className="h-4 w-4" />
                                    </div>
                                    <input 
                                        type="email" 
                                        value={email} 
                                        onChange={e => setEmail(e.target.value)} 
                                        required
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl pl-10 pr-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-shadow"
                                        placeholder="tu@correo.com" 
                                    />
                                </div>
                            </div>
                            
                            <button type="submit" disabled={loading || !email}
                                className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-xl text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Enviar enlace de recuperación'}
                            </button>
                        </form>
                    )}

                </div>

                <Link href="/login" className="flex items-center justify-center gap-1.5 mt-6 text-xs text-gray-500 hover:text-gray-700 transition-colors font-medium">
                    <ArrowLeft className="w-3.5 h-3.5" /> Volver a iniciar sesión
                </Link>
            </div>
        </div>
    );
}
