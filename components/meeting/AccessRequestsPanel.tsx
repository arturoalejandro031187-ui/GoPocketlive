'use client';

import { useState, useEffect, useRef } from 'react';
import { Check, X, Clock, UserPlus, Bell } from 'lucide-react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';

interface AccessRequest {
    id: string;
    session_id: string;
    user_id: string;
    status: string;
    created_at: string;
    profile?: {
        full_name: string | null;
        nickname: string | null;
        avatar_url: string | null;
    };
}

interface AccessRequestsPanelProps {
    sessionId: string;
    authToken: string;
}

/**
 * AccessRequestsPanel — Panel for the host to see and manage access requests.
 * Uses Supabase realtime to show new requests instantly.
 */
export function AccessRequestsPanel({ sessionId, authToken }: AccessRequestsPanelProps) {
    const [requests, setRequests] = useState<AccessRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const audioRef = useRef<HTMLAudioElement | null>(null);

    // Fetch initial requests
    useEffect(() => {
        fetchRequests();
    }, [sessionId]);

    // Subscribe to realtime changes
    useEffect(() => {
        const channel = supabaseLiveBrowser
            .channel(`access-${sessionId}`)
            .on('postgres_changes', {
                event: '*',
                schema: 'public',
                table: 'live_access',
                filter: `session_id=eq.${sessionId}`
            }, (payload) => {
                if (payload.eventType === 'INSERT') {
                    const row = payload.new as { status?: string };
                    if (!row?.status || !['pending', 'approved', 'rejected'].includes(row.status)) return;
                    // New access request — fetch profile and add
                    fetchRequestProfile(payload.new as any).then(req => {
                        if (req) {
                            setRequests(prev => [req, ...prev]);
                            // Play notification sound
                            try {
                                audioRef.current?.play();
                            } catch { }
                        }
                    });
                } else if (payload.eventType === 'UPDATE') {
                    const st = (payload.new as any)?.status as string | undefined;
                    if (st === 'requested' || st === 'cancelled') {
                        setRequests(prev => prev.filter(r => r.id !== (payload.new as any).id));
                        return;
                    }
                    setRequests(prev =>
                        prev.map(r => r.id === (payload.new as any).id
                            ? { ...r, status: (payload.new as any).status }
                            : r
                        )
                    );
                }
            })
            .subscribe();

        return () => { supabaseLiveBrowser.removeChannel(channel); };
    }, [sessionId]);

    async function fetchRequests() {
        setLoading(true);
        try {
            // Solo filas de acceso a la sala (pending/approved/rejected). Excluye `requested` = mano alzada / voz.
            const { data } = await supabaseLiveBrowser
                .from('live_access')
                .select('*')
                .eq('session_id', sessionId)
                .in('status', ['pending', 'approved', 'rejected'])
                .order('created_at', { ascending: false });

            if (data) {
                // Fetch profiles for all users
                const userIds = data.map((r: any) => r.user_id);
                const { data: profiles } = await supabaseLiveBrowser
                    .from('profiles')
                    .select('id, full_name, nickname, avatar_url')
                    .in('id', userIds);

                const profileMap: Record<string, any> = {};
                (profiles || []).forEach((p: any) => { profileMap[p.id] = p; });

                setRequests(data.map((r: any) => ({
                    ...r,
                    profile: profileMap[r.user_id] || null
                })));
            }
        } catch (e) {
            console.error('[AccessPanel] Error loading requests:', e);
        }
        setLoading(false);
    }

    async function fetchRequestProfile(req: any): Promise<AccessRequest | null> {
        try {
            const { data: profile } = await supabaseLiveBrowser
                .from('profiles')
                .select('id, full_name, nickname, avatar_url')
                .eq('id', req.user_id)
                .maybeSingle();

            return { ...req, profile: profile || null };
        } catch {
            return { ...req, profile: null };
        }
    }

    async function handleAction(userId: string, action: 'approve' | 'reject') {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;

            await fetch('/api/live/access', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`
                },
                body: JSON.stringify({
                    session_id: sessionId,
                    user_id: userId,
                    action
                })
            });

            // Optimistic update
            setRequests(prev =>
                prev.map(r => r.user_id === userId
                    ? { ...r, status: action === 'approve' ? 'approved' : 'rejected' }
                    : r
                )
            );
        } catch (e) {
            console.error('[AccessPanel] Error:', e);
        }
    }

    const pendingRequests = requests.filter(r => r.status === 'pending');
    const processedRequests = requests.filter(r => r.status !== 'pending');

    return (
        <div className="flex flex-col h-full">
            {/* Notification sound */}
            <audio ref={audioRef} src="data:audio/wav;base64,UklGRj4AAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YRoAAABkAGQAZABkAGQAZABkAGQAZABkAGQAZAA=" preload="auto" />

            {/* Header */}
            <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white">Solicitudes de acceso</h3>
                {pendingRequests.length > 0 && (
                    <span className="ml-auto bg-yellow-500 text-black text-xs font-bold px-2 py-0.5 rounded-full animate-pulse">
                        {pendingRequests.length}
                    </span>
                )}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {loading && (
                    <div className="text-center text-white/40 text-sm py-8">Cargando...</div>
                )}

                {!loading && requests.length === 0 && (
                    <div className="text-center text-white/30 text-sm py-8">
                        <Bell className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        No hay solicitudes
                    </div>
                )}

                {/* Pending requests first */}
                {pendingRequests.map(req => (
                    <div key={req.id} className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-3 animate-in slide-in-from-top duration-300">
                        <div className="flex items-center gap-3 mb-2">
                            {req.profile?.avatar_url ? (
                                <img src={req.profile.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover" />
                            ) : (
                                <div className="w-8 h-8 rounded-full bg-yellow-500/20 flex items-center justify-center text-yellow-400 text-xs font-bold">
                                    {(req.profile?.full_name || req.profile?.nickname || '?')[0]}
                                </div>
                            )}
                            <div className="flex-1 min-w-0">
                                <p className="text-white text-sm font-medium truncate">
                                    {req.profile?.full_name || req.profile?.nickname || 'Usuario'}
                                </p>
                                <div className="flex items-center gap-1 text-yellow-400/70 text-xs">
                                    <Clock className="w-3 h-3" />
                                    Esperando
                                </div>
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={() => handleAction(req.user_id, 'approve')}
                                className="flex-1 py-2 bg-green-600 hover:bg-green-500 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1 transition-all active:scale-95"
                            >
                                <Check className="w-3.5 h-3.5" /> Aprobar
                            </button>
                            <button
                                onClick={() => handleAction(req.user_id, 'reject')}
                                className="flex-1 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 text-xs font-bold rounded-lg flex items-center justify-center gap-1 transition-all active:scale-95"
                            >
                                <X className="w-3.5 h-3.5" /> Rechazar
                            </button>
                        </div>
                    </div>
                ))}

                {/* Processed requests */}
                {processedRequests.map(req => (
                    <div key={req.id} className={`rounded-xl p-3 flex items-center gap-3 ${req.status === 'approved' ? 'bg-green-500/5 border border-green-500/10' : 'bg-red-500/5 border border-red-500/10'}`}>
                        {req.profile?.avatar_url ? (
                            <img src={req.profile.avatar_url} alt="" className="w-7 h-7 rounded-full object-cover opacity-60" />
                        ) : (
                            <div className="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-white/30 text-xs font-bold">
                                {(req.profile?.full_name || req.profile?.nickname || '?')[0]}
                            </div>
                        )}
                        <p className="text-white/50 text-sm truncate flex-1">
                            {req.profile?.full_name || req.profile?.nickname || 'Usuario'}
                        </p>
                        <span className={`text-xs font-medium ${req.status === 'approved' ? 'text-green-400/70' : 'text-red-400/70'}`}>
                            {req.status === 'approved' ? '✓ Aprobado' : '✗ Rechazado'}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}
