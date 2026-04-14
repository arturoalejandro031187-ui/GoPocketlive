'use client';

import { useState, useEffect, useCallback } from 'react';
import { Lock, Key, Clock, UserX, Shield, ArrowLeft, CheckCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';

interface AccessGateOverlayProps {
    sessionId: string;
    accessType: 'code' | 'approval' | 'invitation';
    accessStatus?: 'none' | 'pending' | 'rejected' | 'unauthenticated' | 'approved';
    sessionTitle?: string;
    onAccessGranted: () => void;
}

/**
 * AccessGateOverlay — full-screen overlay shown to users who don't have access.
 * Handles code entry, approval requests, and invitation-only messaging.
 */
export function AccessGateOverlay({
    sessionId,
    accessType,
    accessStatus = 'none',
    sessionTitle,
    onAccessGranted
}: AccessGateOverlayProps) {
    const [code, setCode] = useState('');
    const [status, setStatus] = useState(accessStatus);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // 30-second auto-refresh fallback (user request)
    useEffect(() => {
        if (status !== 'pending') return;
        const refreshInterval = setInterval(() => {
            window.location.reload();
        }, 30000); // 30 seconds
        return () => clearInterval(refreshInterval);
    }, [status]);

    // Poll for approval status when pending
    useEffect(() => {
        if (status !== 'pending') return;

        const interval = setInterval(async () => {
            try {
                // Get session for user ID and token
                const { data: { session } } = await supabase.auth.getSession();
                const userId = session?.user?.id;
                if (!userId) return;

                // Build query with sessionId and userId
                const url = `/api/live/access?session_id=${sessionId}&user_id=${userId}`;
                const headers: Record<string, string> = {};
                if (session?.access_token) {
                    headers['Authorization'] = `Bearer ${session.access_token}`;
                }

                const res = await fetch(url, { headers });
                const data = await res.json();

                if (data.hasAccess || data.status === 'approved') {
                    setStatus('approved');
                    // Auto-refresh for immediate entry
                    setTimeout(() => window.location.reload(), 500);
                } else if (data.status === 'rejected') {
                    setStatus('rejected');
                }
            } catch { }
        }, 3000);

        return () => clearInterval(interval);
    }, [status, sessionId]);

    const handleSubmitCode = useCallback(async () => {
        if (!code.trim()) return;
        setLoading(true);
        setError('');

        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                setError('Debes iniciar sesión para acceder');
                setLoading(false);
                return;
            }

            const res = await fetch('/api/live/access', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`
                },
                body: JSON.stringify({ session_id: sessionId, code: code.trim() })
            });

            const data = await res.json();
            if (data.granted) {
                onAccessGranted();
            } else {
                setError(data.error || 'Código incorrecto');
            }
        } catch (e: any) {
            setError('Error de conexión');
        }
        setLoading(false);
    }, [code, sessionId, onAccessGranted]);

    const handleRequestAccess = useCallback(async () => {
        setLoading(true);
        setError('');

        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                setError('Debes iniciar sesión para solicitar acceso');
                setLoading(false);
                return;
            }

            const res = await fetch('/api/live/access', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`
                },
                body: JSON.stringify({ session_id: sessionId })
            });

            const data = await res.json();
            if (data.granted) {
                onAccessGranted();
            } else if (data.status === 'pending') {
                setStatus('pending');
            } else {
                setError(data.error || 'No se pudo solicitar acceso');
            }
        } catch (e: any) {
            setError('Error de conexión');
        }
        setLoading(false);
    }, [sessionId, onAccessGranted]);

    return (
        <div className="fixed inset-0 z-[10000] bg-gradient-to-br from-gray-900 via-black to-gray-900 flex flex-col items-center justify-center p-6">
            {/* Background effect */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(120,80,255,0.08),transparent_70%)]" />

            <Link href="/live" className="absolute top-6 left-6 z-10 flex items-center gap-2 text-white/60 hover:text-white transition-colors text-sm">
                <ArrowLeft className="w-4 h-4" /> Volver
            </Link>

            <div className="relative z-10 w-full max-w-sm text-center">
                {/* Icon */}
                <div className={`w-20 h-20 mx-auto mb-6 rounded-2xl flex items-center justify-center ${status === 'approved' ? 'bg-green-500/20' :
                        status === 'pending' ? 'bg-yellow-500/20' :
                            status === 'rejected' ? 'bg-red-500/20' :
                                'bg-purple-500/20'
                    }`}>
                    {status === 'approved' ? <CheckCircle className="w-10 h-10 text-green-400" /> :
                        status === 'pending' ? <Clock className="w-10 h-10 text-yellow-400 animate-pulse" /> :
                        status === 'rejected' ? <UserX className="w-10 h-10 text-red-400" /> :
                            accessType === 'code' ? <Key className="w-10 h-10 text-purple-400" /> :
                                accessType === 'invitation' ? <Shield className="w-10 h-10 text-purple-400" /> :
                                    <Lock className="w-10 h-10 text-purple-400" />}
                </div>

                {/* Title */}
                <h2 className="text-xl font-bold text-white mb-2">
                    {status === 'pending' ? 'Esperando aprobación' :
                        status === 'rejected' ? 'Acceso denegado' :
                            status === 'approved' ? '¡Acceso aprobado!' :
                                accessType === 'code' ? 'Código de acceso requerido' :
                                    accessType === 'invitation' ? 'Solo por invitación' :
                                        'Solicitar acceso'}
                </h2>

                {sessionTitle && (
                    <p className="text-white/50 text-sm mb-1 truncate">{sessionTitle}</p>
                )}

                <p className="text-white/40 text-sm mb-8">
                    {status === 'pending' ? 'Tu solicitud ha sido enviada. El anfitrión debe aprobarla para que puedas entrar.' :
                        status === 'rejected' ? 'El anfitrión ha rechazado tu solicitud de acceso.' :
                            status === 'approved' ? 'El anfitrión ha aprobado tu acceso. Haz clic para entrar.' :
                                accessType === 'code' ? 'Ingresa el código que te compartió el anfitrión.' :
                                    accessType === 'invitation' ? 'Esta sesión es privada. Solo pueden acceder usuarios invitados por el anfitrión.' :
                                        'El anfitrión debe aprobar tu entrada a esta sesión.'}
                </p>

                {/* Code Entry Form */}
                {accessType === 'code' && status !== 'pending' && status !== 'rejected' && (
                    <div className="space-y-3 mb-4">
                        <input
                            type="text"
                            value={code}
                            onChange={(e) => setCode(e.target.value.toUpperCase())}
                            placeholder="XXXXXX"
                            maxLength={6}
                            className="w-full px-4 py-3.5 bg-white/10 border border-white/20 rounded-xl text-center text-white text-2xl tracking-[0.5em] font-mono placeholder:text-white/20 placeholder:tracking-[0.5em] focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/20 transition-all"
                            onKeyDown={(e) => e.key === 'Enter' && handleSubmitCode()}
                        />
                        <button
                            onClick={handleSubmitCode}
                            disabled={loading || code.length < 4}
                            className="w-full py-3.5 bg-purple-600 hover:bg-purple-500 disabled:bg-purple-600/30 disabled:text-white/30 text-white font-bold rounded-xl transition-all active:scale-95"
                        >
                            {loading ? 'Verificando...' : 'Entrar'}
                        </button>
                    </div>
                )}

                {/* Request Approval Button */}
                {accessType === 'approval' && status === 'none' && (
                    <button
                        onClick={handleRequestAccess}
                        disabled={loading}
                        className="w-full py-3.5 bg-purple-600 hover:bg-purple-500 disabled:bg-purple-600/50 text-white font-bold rounded-xl transition-all active:scale-95 mb-4"
                    >
                        {loading ? 'Enviando solicitud...' : 'Solicitar acceso'}
                    </button>
                )}

                {/* Pending Animation */}
                {status === 'pending' && (
                    <div className="flex gap-1.5 justify-center mb-4">
                        <div className="w-2 h-2 bg-yellow-400 rounded-full animate-bounce [animation-delay:0ms]" />
                        <div className="w-2 h-2 bg-yellow-400 rounded-full animate-bounce [animation-delay:150ms]" />
                        <div className="w-2 h-2 bg-yellow-400 rounded-full animate-bounce [animation-delay:300ms]" />
                    </div>
                )}

                {/* Approved — show enter button */}
                {status === 'approved' && (
                    <button
                        onClick={() => window.location.reload()}
                        className="w-full py-4 bg-green-600 hover:bg-green-500 text-white font-bold text-lg rounded-xl transition-all active:scale-95 mb-4 animate-pulse"
                    >
                        🎉 Ingresar al Live
                    </button>
                )}

                {/* Rejected — retry */}
                {status === 'rejected' && accessType === 'approval' && (
                    <button
                        onClick={() => { setStatus('none'); setError(''); }}
                        className="w-full py-3.5 bg-white/10 hover:bg-white/15 text-white font-medium rounded-xl transition-all mb-4"
                    >
                        Intentar de nuevo
                    </button>
                )}

                {/* Error Message */}
                {error && (
                    <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg px-4 py-2 mb-4">
                        {error}
                    </p>
                )}

                {/* Login prompt for unauthenticated users */}
                {status === 'unauthenticated' && (
                    <Link
                        href={`/login?redirect=/live/${sessionId}`}
                        className="block w-full py-3.5 bg-white text-black font-bold rounded-xl text-center hover:bg-gray-200 transition-all active:scale-95"
                    >
                        Iniciar sesión
                    </Link>
                )}
            </div>
        </div>
    );
}
