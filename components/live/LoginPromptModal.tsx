'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { X, LogIn, UserPlus, Eye, EyeOff } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════════════
// LoginPromptModal — Shown when anonymous viewers try to interact (chat, Q&A, etc.)
// Provides inline login/register without leaving the live page
// ═══════════════════════════════════════════════════════════════════════════════

interface LoginPromptModalProps {
    sessionId: string;
    onClose: () => void;
    onSuccess: () => void;
    message?: string;
}

export function LoginPromptModal({ sessionId, onClose, onSuccess, message }: LoginPromptModalProps) {
    const [mode, setMode] = useState<'login' | 'register'>('login');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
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
            onSuccess();
        } catch (err: any) {
            setError(err.message || 'Error al iniciar sesión');
        } finally {
            setLoading(false);
        }
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const { error: signUpError } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: { full_name: name || email.split('@')[0] },
                },
            });
            if (signUpError) throw signUpError;
            // Auto-login after registration
            const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
            if (loginError) throw loginError;
            onSuccess();
        } catch (err: any) {
            setError(err.message || 'Error al registrarse');
        } finally {
            setLoading(false);
        }
    };

    const handleGoogle = async () => {
        const origin = window.location.origin;
        // Ensure absolute URL for redirect
        const targetUrl = `${origin}/live/${sessionId}`;
        
        const callbackUrl = `${origin}/auth/callback?redirectTo=${encodeURIComponent(targetUrl)}`;

        await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: callbackUrl },
        });
    };

    return (
        <div className="fixed inset-0 z-[3000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200" onClick={onClose}>
            <div className="w-full max-w-sm bg-[#1a1b1e] rounded-3xl border border-white/10 p-6 shadow-2xl animate-in slide-in-from-bottom-4 duration-300" onClick={e => e.stopPropagation()}>
                {/* Close */}
                <button onClick={onClose} className="absolute top-4 right-4 text-gray-500 hover:text-white">
                    <X className="w-5 h-5" />
                </button>

                {/* Header */}
                <div className="text-center mb-5">
                    <div className="w-12 h-12 bg-red-500/20 rounded-2xl flex items-center justify-center mx-auto mb-3">
                        <LogIn className="w-6 h-6 text-red-400" />
                    </div>
                    <h2 className="text-lg font-black text-white">
                        {mode === 'login' ? 'Inicia sesión' : 'Regístrate'}
                    </h2>
                    <p className="text-xs text-gray-500 mt-1">
                        {message || 'Para participar en el live necesitas una cuenta'}
                    </p>
                </div>

                {error && (
                    <div className="mb-4 p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">{error}</div>
                )}

                <form onSubmit={mode === 'login' ? handleLogin : handleRegister} className="space-y-3">
                    {mode === 'register' && (
                        <input value={name} onChange={e => setName(e.target.value)}
                            placeholder="Tu nombre" required
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-500" />
                    )}
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                        placeholder="correo@ejemplo.com" required
                        className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-500" />
                    <div className="relative">
                        <input type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                            placeholder="Contraseña" required minLength={6}
                            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 pr-10 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-500" />
                        <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">
                            {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                    </div>
                    <button type="submit" disabled={loading}
                        className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3 rounded-xl text-sm transition-colors disabled:opacity-50">
                        {loading ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin inline-block" /> :
                            mode === 'login' ? 'Entrar' : 'Crear cuenta'}
                    </button>
                </form>

                {/* Toggle */}
                <p className="text-center text-xs text-gray-500 mt-4">
                    {mode === 'login' ? (
                        <>¿No tienes cuenta? <button onClick={() => setMode('register')} className="text-red-400 font-bold">Regístrate</button></>
                    ) : (
                        <>¿Ya tienes cuenta? <button onClick={() => setMode('login')} className="text-red-400 font-bold">Inicia sesión</button></>
                    )}
                </p>
                <p className="text-center text-[10px] text-gray-600 mt-2">
                    También puedes registrarte en gopocket.com.mx
                </p>
            </div>
        </div>
    );
}
