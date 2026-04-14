'use client';

import { useState, useEffect, useCallback } from 'react';
import { Key, Shield, ChevronUp, ChevronDown, Copy, Check } from 'lucide-react';
import { AccessRequestsPanel } from '@/components/meeting/AccessRequestsPanel';
import { supabase } from '@/lib/supabase/client';

type Props = {
    sessionId: string;
    accessType: string | null | undefined;
    accessCode: string | null | undefined;
};

/**
 * Barra del anfitrión: muestra código de sala y/o panel para aprobar entradas (live_access pending).
 */
export function HostAccessControlBar({ sessionId, accessType, accessCode }: Props) {
    const [expanded, setExpanded] = useState(true);
    const [authToken, setAuthToken] = useState('');
    const [copied, setCopied] = useState(false);
    /** Respaldo si el estado de sesión aún no trae access_code (p. ej. justo al entrar desde el estudio). */
    const [stashedCode, setStashedCode] = useState<string | null>(null);

    useEffect(() => {
        void supabase.auth.getSession().then(({ data }) => {
            setAuthToken(data.session?.access_token || '');
        });
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined' || accessType !== 'code') return;
        try {
            const raw = sessionStorage.getItem(`gopocket_access_gate_${sessionId}`);
            if (!raw) return;
            const parsed = JSON.parse(raw) as { code?: string };
            if (parsed?.code && String(parsed.code).trim()) {
                setStashedCode(String(parsed.code).trim());
            }
        } catch {
            /* ignore */
        }
    }, [sessionId, accessType]);

    const effectiveCode = (accessCode && String(accessCode).trim()) || stashedCode || '';

    const onCopy = useCallback(async () => {
        if (!effectiveCode) return;
        try {
            await navigator.clipboard.writeText(effectiveCode);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            setCopied(false);
        }
    }, [effectiveCode]);

    if (!accessType || accessType === 'public') return null;

    const showCode = accessType === 'code' && !!effectiveCode.trim();
    const showApproval = accessType === 'approval';

    return (
        <div
            className={`fixed z-[8500] max-w-[min(100vw-1rem,20rem)] rounded-2xl border border-white/15 bg-[#1a1b1e]/95 backdrop-blur-md shadow-2xl transition-all ${
                expanded ? 'bottom-20 left-3 sm:bottom-6 sm:left-4' : 'bottom-20 left-3 sm:bottom-6 sm:left-4'
            }`}
        >
            <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 text-left"
            >
                <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-amber-200/90">
                    <Shield className="w-3.5 h-3.5" />
                    Acceso al live
                </span>
                {expanded ? <ChevronDown className="w-4 h-4 text-white/50" /> : <ChevronUp className="w-4 h-4 text-white/50" />}
            </button>

            {expanded && (
                <div className="p-3 space-y-3">
                    {showCode && (
                        <div className="rounded-xl bg-purple-500/10 border border-purple-500/25 p-3">
                            <p className="text-[9px] font-bold text-purple-300/80 uppercase tracking-wider mb-1 flex items-center gap-1">
                                <Key className="w-3 h-3" /> Código para espectadores
                            </p>
                            <div className="flex items-center gap-2">
                                <span className="flex-1 font-mono text-xl font-black tracking-[0.2em] text-white text-center py-1">
                                    {effectiveCode}
                                </span>
                                <button
                                    type="button"
                                    onClick={onCopy}
                                    className="shrink-0 p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                                    title="Copiar"
                                >
                                    {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                                </button>
                            </div>
                            <p className="text-[9px] text-white/40 mt-2 leading-snug">
                                Comparte este código; quien entre debe introducirlo tras iniciar sesión.
                            </p>
                        </div>
                    )}

                    {accessType === 'code' && !showCode && (
                        <p className="text-[10px] text-amber-400/90 leading-snug">
                            No hay código en la sesión. Recarga la página o crea el live de nuevo con «Por código».
                        </p>
                    )}

                    {showApproval && (
                        <div className="rounded-xl border border-yellow-500/20 overflow-hidden max-h-[min(50vh,280px)] flex flex-col">
                            {authToken ? (
                                <AccessRequestsPanel sessionId={sessionId} authToken={authToken} />
                            ) : (
                                <p className="text-[10px] text-white/40 p-3">Inicia sesión para gestionar solicitudes.</p>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
