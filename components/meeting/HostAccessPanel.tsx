'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Shield, Copy, Check, Key, Users, Clock, CheckCircle, XCircle, Bell, Globe, Lock, UserCheck, RefreshCw, Eye, Send } from 'lucide-react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';

async function authJsonFetch(url: string, init: RequestInit & { json?: unknown } = {}) {
    const { json: jsonBody, ...rest } = init;
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    const headers: Record<string, string> = {
        ...((rest.headers as Record<string, string>) || {}),
        'Content-Type': 'application/json',
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const body = jsonBody !== undefined ? JSON.stringify(jsonBody) : rest.body;
    return fetch(url, { ...rest, headers, body });
}
import { useLiveSessionGifts, getDonorTotalMxn } from '../live/BeneficenciaDonors';

// ═══════════════════════════════════════════════════════════════════════════════
// HostAccessPanel — Manages live session access with clear UX for each mode.
// ═══════════════════════════════════════════════════════════════════════════════

interface AccessRequest {
    id: string;
    user_id: string;
    status: string;
    created_at: string;
    full_name?: string | null;
    nickname?: string | null;
    avatar_url?: string | null;
}

interface HostAccessPanelProps {
    sessionId: string;
    isHost: boolean;
}

export function HostAccessPanel({ sessionId, isHost }: HostAccessPanelProps) {
    const [accessType, setAccessType] = useState<string>('public');
    const [accessCode, setAccessCode] = useState<string | null>(null);
    const [copied, setCopied] = useState<'code' | 'link' | null>(null);
    const [requests, setRequests] = useState<AccessRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(false);
    const [panelError, setPanelError] = useState<string | null>(null);
    const channelRef = useRef<any>(null);

    const gifts = useLiveSessionGifts(sessionId);

    const requestsSorted = useMemo(() => {
        const label = (r: AccessRequest) => r.full_name || r.nickname || '';
        const statusOrder = (s: string) => (s === 'pending' ? 0 : s === 'approved' ? 1 : 2);
        return [...requests].sort((a, b) => {
            if (statusOrder(a.status) !== statusOrder(b.status)) return statusOrder(a.status) - statusOrder(b.status);
            const db = getDonorTotalMxn(gifts, b.user_id, label(b));
            const da = getDonorTotalMxn(gifts, a.user_id, label(a));
            if (db !== da) return db - da;
            return label(a).localeCompare(label(b), 'es', { sensitivity: 'base' });
        });
    }, [requests, gifts]);

    /** Carga tipo de acceso, código y solicitudes vía API (service role + host); sin depender del JWT del proyecto Live en el navegador. */
    const loadAll = useCallback(async () => {
        try {
            const res = await authJsonFetch(`/api/live/session-access?session_id=${encodeURIComponent(sessionId)}`);
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                setPanelError(typeof json.error === 'string' ? json.error : 'No se pudo cargar la configuración de acceso');
                return;
            }
            setPanelError(null);
            setAccessType(json.access_type || 'public');
            setAccessCode(json.access_code ?? null);
            setRequests(Array.isArray(json.requests) ? json.requests : []);
        } catch {
            setPanelError('Error de red al cargar acceso');
        }
    }, [sessionId]);

    useEffect(() => {
        if (!isHost) return;
        let poll: ReturnType<typeof setInterval> | undefined;
        const init = async () => {
            setLoading(true);
            await loadAll();
            setLoading(false);
        };
        void init();

        const channel = supabaseLiveBrowser
            .channel(`access-${sessionId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'live_access',
                    filter: `session_id=eq.${sessionId}`,
                },
                () => {
                    void loadAll();
                }
            )
            .subscribe();

        channelRef.current = channel;

        poll = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
                void loadAll();
            }
        }, 15000);

        return () => {
            channel.unsubscribe();
            if (poll) clearInterval(poll);
        };
    }, [isHost, sessionId, loadAll]);

    const changeAccessType = async (newType: string) => {
        setUpdating(true);
        setPanelError(null);
        try {
            const res = await authJsonFetch('/api/live/session-access', {
                method: 'PATCH',
                json: { session_id: sessionId, access_type: newType },
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                setPanelError(typeof json.error === 'string' ? json.error : 'No se pudo guardar el tipo de acceso');
                return;
            }
            setAccessType(json.access_type || newType);
            setAccessCode(json.access_code ?? null);
        } finally {
            setUpdating(false);
        }
    };

    const regenerateCode = async () => {
        setUpdating(true);
        setPanelError(null);
        try {
            const res = await authJsonFetch('/api/live/session-access', {
                method: 'PATCH',
                json: { session_id: sessionId, regenerate_code: true },
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                setPanelError(typeof json.error === 'string' ? json.error : 'No se pudo generar código');
                return;
            }
            if (json.access_code) setAccessCode(json.access_code);
        } finally {
            setUpdating(false);
        }
    };

    const handleAction = async (userId: string, action: 'approve' | 'reject') => {
        const newStatus = action === 'approve' ? 'approved' : 'rejected';
        const prev = requests;
        setRequests((r) =>
            r.map((x) => (x.user_id === userId ? { ...x, status: newStatus } : x))
        );
        setPanelError(null);
        try {
            const res = await authJsonFetch('/api/live/access', {
                method: 'PATCH',
                json: { session_id: sessionId, user_id: userId, action },
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                setPanelError(typeof json.error === 'string' ? json.error : 'No se pudo actualizar la solicitud');
                setRequests(prev);
                return;
            }
            await loadAll();
        } catch {
            setPanelError('Error de red');
            setRequests(prev);
        }
    };

    const copyToClipboard = (text: string, type: 'code' | 'link') => {
        navigator.clipboard.writeText(text);
        setCopied(type);
        setTimeout(() => setCopied(null), 2000);
    };

    if (!isHost) return null;

    const pendingRequests = requests.filter(r => r.status === 'pending');
    const approvedRequests = requests.filter(r => r.status === 'approved');
    const linkUrl = typeof window !== 'undefined' ? `${window.location.origin}/live/${sessionId}` : '';

    const accessOptions = [
        {
            id: 'public',
            label: 'Público',
            icon: Globe,
            color: 'green',
            desc: 'Cualquiera puede entrar'
        },
        {
            id: 'code',
            label: 'Por Código',
            icon: Key,
            color: 'purple',
            desc: 'Necesitan un código'
        },
        {
            id: 'approval',
            label: 'Con Aprobación',
            icon: UserCheck,
            color: 'yellow',
            desc: 'Tú apruebas cada entrada'
        },
    ];

    return (
        <div className="space-y-3">
            {loading && (
                <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-4 text-center text-[11px] text-gray-400">
                    Cargando configuración de acceso…
                </div>
            )}
            {panelError && (
                <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-3 py-2 text-[11px] text-red-200">
                    {panelError}
                </div>
            )}
            {/* Access Type Selector */}
            <div className={`space-y-2 ${loading ? 'opacity-50 pointer-events-none' : ''}`}>
                <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1.5">
                    <Shield className="w-3 h-3" /> Tipo de Acceso
                </h4>
                <div className="grid grid-cols-3 gap-1.5">
                    {accessOptions.map(opt => {
                        const isActive = accessType === opt.id;
                        const colorClasses = {
                            green: isActive ? 'bg-green-600/20 text-green-300 border-green-500/40' : '',
                            purple: isActive ? 'bg-purple-600/20 text-purple-300 border-purple-500/40' : '',
                            yellow: isActive ? 'bg-yellow-600/20 text-yellow-300 border-yellow-500/40' : '',
                        }[opt.color] || '';

                        return (
                            <button
                                key={opt.id}
                                onClick={() => changeAccessType(opt.id)}
                                disabled={updating}
                                className={`flex flex-col items-center gap-1 p-2 rounded-xl text-[10px] font-bold transition-all border ${isActive
                                    ? colorClasses
                                    : 'bg-white/5 text-gray-500 border-transparent hover:bg-white/10 hover:text-gray-300'
                                    }`}
                            >
                                <opt.icon className="w-4 h-4" />
                                {opt.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* ═══════ Viewer Preview — What the viewer sees ═══════ */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                <p className="text-[10px] text-gray-500 font-bold uppercase mb-2 flex items-center gap-1">
                    <Eye className="w-3 h-3" /> Lo que verán tus espectadores
                </p>

                {accessType === 'public' && (
                    <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-2.5">
                        <p className="text-green-400 text-xs font-bold flex items-center gap-1.5">
                            <Globe className="w-3.5 h-3.5" /> Entrada libre
                        </p>
                        <p className="text-green-400/70 text-[10px] mt-0.5">
                            Cualquier persona con el enlace podrá entrar directamente sin restricciones.
                        </p>
                    </div>
                )}

                {accessType === 'code' && (
                    <div className="bg-purple-500/10 border border-purple-500/20 rounded-lg p-2.5">
                        <p className="text-purple-400 text-xs font-bold flex items-center gap-1.5">
                            <Key className="w-3.5 h-3.5" /> Pantalla de código
                        </p>
                        <p className="text-purple-400/70 text-[10px] mt-0.5">
                            Al entrar al enlace verán un campo para ingresar el código. Sin código correcto, no pueden entrar.
                        </p>
                        {/* Mini preview */}
                        <div className="mt-2 bg-black/40 rounded-lg p-2 flex flex-col items-center gap-1.5">
                            <div className="w-full bg-white/10 rounded-md h-6 flex items-center justify-center">
                                <span className="text-white/30 text-[10px] font-mono tracking-widest">X X X X X X</span>
                            </div>
                            <div className="w-full bg-purple-600/40 rounded-md h-5 flex items-center justify-center">
                                <span className="text-white/60 text-[9px] font-bold">Entrar</span>
                            </div>
                        </div>
                    </div>
                )}

                {accessType === 'approval' && (
                    <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-2.5">
                        <p className="text-yellow-400 text-xs font-bold flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5" /> Solicitud de acceso
                        </p>
                        <p className="text-yellow-400/70 text-[10px] mt-0.5">
                            Al entrar verán un botón "Solicitar acceso". Su solicitud aparecerá aquí abajo y tú decides si los dejas entrar.
                        </p>
                        {/* Mini preview */}
                        <div className="mt-2 bg-black/40 rounded-lg p-2 flex flex-col items-center gap-1.5">
                            <div className="w-full bg-yellow-600/40 rounded-md h-5 flex items-center justify-center">
                                <span className="text-white/60 text-[9px] font-bold">Solicitar acceso</span>
                            </div>
                            <span className="text-white/30 text-[8px]">Esperando aprobación...</span>
                        </div>
                    </div>
                )}
            </div>

            {/* ═══════ Access Code Section ═══════ */}
            {accessType === 'code' && accessCode && (
                <div className="bg-gradient-to-r from-purple-900/30 to-blue-900/30 rounded-xl p-3 border border-purple-500/20">
                    <p className="text-[10px] text-gray-400 mb-1.5 font-bold">CÓDIGO DE ACCESO</p>
                    <div className="flex items-center gap-2">
                        <div className="flex-1 bg-black/40 rounded-lg px-3 py-2 font-mono text-xl font-black text-white tracking-[0.3em] text-center select-all">
                            {accessCode}
                        </div>
                        <button onClick={() => copyToClipboard(accessCode, 'code')}
                            className="p-2 bg-white/10 rounded-lg hover:bg-white/20 transition-all" title="Copiar código">
                            {copied === 'code' ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4 text-gray-400" />}
                        </button>
                        <button onClick={regenerateCode} disabled={updating}
                            className="p-2 bg-white/10 rounded-lg hover:bg-white/20 transition-all" title="Generar nuevo código">
                            <RefreshCw className={`w-4 h-4 text-gray-400 ${updating ? 'animate-spin' : ''}`} />
                        </button>
                    </div>
                    <p className="text-[9px] text-purple-400/60 mt-1.5 flex items-center gap-1">
                        <Send className="w-3 h-3" /> Comparte este código con quienes quieras que entren
                    </p>
                </div>
            )}

            {/* ═══════ Share Link ═══════ */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
                <p className="text-[10px] text-gray-400 mb-1.5 font-bold">ENLACE DEL LIVE</p>
                <div className="flex items-center gap-2">
                    <code className="flex-1 text-[10px] text-blue-400 font-mono truncate bg-black/30 rounded-lg px-2.5 py-2">
                        {linkUrl}
                    </code>
                    <button onClick={() => copyToClipboard(linkUrl, 'link')}
                        className="px-3 py-2 bg-blue-600/20 text-blue-400 rounded-lg text-[10px] font-bold hover:bg-blue-600/30 transition-all">
                        {copied === 'link' ? '✅' : 'Copiar'}
                    </button>
                </div>
            </div>

            {/* ═══════ Pending Requests (Approval mode) ═══════ */}
            {accessType === 'approval' && (
                <div className="space-y-2">
                    <h4 className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1.5">
                        <Bell className="w-3 h-3" /> Solicitudes
                        {pendingRequests.length > 0 && (
                            <span className="bg-red-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full animate-pulse">
                                {pendingRequests.length}
                            </span>
                        )}
                    </h4>

                    {pendingRequests.length === 0 && approvedRequests.length === 0 ? (
                        <div className="text-center py-4">
                            <Clock className="w-6 h-6 text-gray-600 mx-auto mb-1.5" />
                            <p className="text-gray-600 text-xs">No hay solicitudes aún</p>
                            <p className="text-gray-700 text-[10px] mt-0.5">Aparecerán aquí cuando alguien quiera entrar</p>
                        </div>
                    ) : (
                        <div className="space-y-1.5 max-h-60 overflow-y-auto live-scroll">
                            {requestsSorted.map(req => {
                                const donated = getDonorTotalMxn(gifts, req.user_id, req.full_name || req.nickname);
                                return (
                                <div key={req.id || req.user_id} className={`flex items-center gap-2 rounded-xl p-2.5 border ${req.status === 'pending' ? 'bg-yellow-500/10 border-yellow-500/20' :
                                    req.status === 'approved' ? 'bg-green-500/10 border-green-500/20' :
                                        'bg-red-500/10 border-red-500/20'
                                    }`}>
                                    {req.avatar_url ? (
                                        <img src={req.avatar_url} alt="" className="w-7 h-7 rounded-full object-cover" />
                                    ) : (
                                        <div className="w-7 h-7 rounded-full bg-gray-700 flex items-center justify-center text-[10px] font-bold text-gray-400">
                                            {(req.full_name || req.nickname || req.user_id)?.[0]?.toUpperCase() || '?'}
                                        </div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <p className="text-white text-[11px] font-bold truncate">
                                                {req.full_name?.trim() || req.nickname?.trim() || `Usuario ${req.user_id.slice(0, 8)}`}
                                            </p>
                                            {donated > 0 && (
                                                <span className="text-[9px] font-black text-emerald-400 bg-emerald-400/10 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                                    +${donated.toLocaleString('es-MX')}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[9px] text-gray-500 mt-0.5">
                                            {req.status === 'pending' ? '⏳ Esperando tu aprobación' :
                                                req.status === 'approved' ? '✅ Aprobado — ya puede entrar' : '❌ Rechazado'}
                                        </p>
                                    </div>
                                    {req.status === 'pending' && (
                                        <div className="flex gap-1">
                                            <button onClick={() => handleAction(req.user_id, 'approve')}
                                                className="p-1.5 bg-green-600/20 text-green-400 rounded-lg hover:bg-green-600/40 transition-all"
                                                title="Aprobar">
                                                <CheckCircle className="w-3.5 h-3.5" />
                                            </button>
                                            <button onClick={() => handleAction(req.user_id, 'reject')}
                                                className="p-1.5 bg-red-600/20 text-red-400 rounded-lg hover:bg-red-600/40 transition-all"
                                                title="Rechazar">
                                                <XCircle className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
