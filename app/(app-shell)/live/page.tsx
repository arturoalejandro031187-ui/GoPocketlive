'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { Loader2, Radio, RefreshCw, ExternalLink } from 'lucide-react';

type HostSession = {
    id: string;
    title: string | null;
    status: string;
};

function LiveStudioContent() {
    const searchParams = useSearchParams();
    const preferredId = searchParams.get('session');

    const [userId, setUserId] = useState<string | null>(null);
    const [sessions, setSessions] = useState<HostSession[]>([]);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const { data: auth } = await supabase.auth.getUser();
            const uid = auth.user?.id ?? null;
            setUserId(uid);
            if (!uid) {
                setSessions([]);
                return;
            }
            const { data, error } = await supabase
                .from('live_sessions')
                .select('id, title, status')
                .eq('host_id', uid)
                .in('status', ['live', 'active'])
                .order('created_at', { ascending: false })
                .limit(12);
            if (error) {
                console.error('[live studio] live_sessions:', error);
                setSessions([]);
                return;
            }
            setSessions((data as HostSession[]) || []);
        } catch (e) {
            console.error('[live studio]', e);
            setSessions([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    useEffect(() => {
        const { data: sub } = supabase.auth.onAuthStateChange(() => {
            void load();
        });
        return () => sub.subscription.unsubscribe();
    }, [load]);

    const activeSessionId = useMemo(() => {
        if (!sessions.length) return null;
        if (preferredId && sessions.some((s) => s.id === preferredId)) return preferredId;
        return sessions[0]?.id ?? null;
    }, [preferredId, sessions]);

    const activeTitle = useMemo(() => {
        const s = sessions.find((x) => x.id === activeSessionId);
        return s?.title?.trim() || 'Tu transmisión';
    }, [sessions, activeSessionId]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <Loader2 className="w-10 h-10 text-pink-500 animate-spin" aria-hidden />
            </div>
        );
    }

    if (!userId) {
        return (
            <div className="min-h-[50vh] flex flex-col items-center justify-center px-4 text-center">
                <Radio className="w-14 h-14 text-pink-200 mb-4" aria-hidden />
                <h1 className="text-xl font-black text-gray-900 mb-2">Inicia sesión para abrir tu estudio</h1>
                <p className="text-sm text-gray-500 max-w-md mb-6">
                    Aquí se carga tu sala de transmisión con cámara, audio y herramientas. Necesitas una cuenta para
                    conectarla.
                </p>
                <Link
                    href="/login"
                    className="inline-flex items-center gap-2 text-sm font-bold text-white bg-gray-900 px-6 py-3 rounded-xl hover:bg-gray-800"
                >
                    Iniciar sesión
                </Link>
            </div>
        );
    }

    if (!activeSessionId) {
        return (
            <div className="min-h-[50vh] flex flex-col items-center justify-center px-4 text-center max-w-lg mx-auto py-10">
                <Radio className="w-14 h-14 text-gray-200 mb-4" aria-hidden />
                <h1 className="text-xl font-black text-gray-900 mb-2">No tienes un live activo</h1>
                <p className="text-sm text-gray-500 mb-6">
                    Cuando inicies una transmisión desde tu panel, el estudio aparecerá aquí automáticamente, con la
                    misma pantalla y configuración que en la sala completa.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <Link
                        href="/dashboard/panel"
                        className="inline-flex items-center justify-center gap-2 text-sm font-bold text-white bg-gradient-to-r from-pink-500 to-red-500 px-6 py-3 rounded-xl shadow-md hover:opacity-95"
                    >
                        Ir al panel de transmisión
                    </Link>
                    <Link
                        href="/dashboard/crear"
                        className="inline-flex items-center justify-center gap-2 text-sm font-bold text-gray-700 border border-gray-200 bg-white px-6 py-3 rounded-xl hover:bg-gray-50"
                    >
                        Crear evento
                    </Link>
                </div>
            </div>
        );
    }

    const studioSrc = `/live/${activeSessionId}`;

    return (
        <div className="flex flex-col h-[calc(100dvh-3.75rem)] lg:h-[100dvh] max-h-[100dvh] min-h-0 w-full bg-gray-950">
            <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-black/40 text-white">
                <div className="min-w-0 flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600/90 shrink-0">
                        <Radio className="w-4 h-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-white/60">Estudio en vivo</p>
                        <p className="text-sm font-bold truncate">{activeTitle}</p>
                    </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={() => void load()}
                        className="p-2 rounded-lg text-white/80 hover:bg-white/10"
                        aria-label="Actualizar estado del live"
                    >
                        <RefreshCw className="w-4 h-4" />
                    </button>
                    <a
                        href={studioSrc}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white/90 border border-white/20 hover:bg-white/10"
                    >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Nueva pestaña
                    </a>
                </div>
            </div>
            <div className="flex-1 min-h-0 w-full relative bg-black">
                <iframe
                    key={activeSessionId}
                    title="GoPocket Studio"
                    src={studioSrc}
                    className="absolute inset-0 w-full h-full border-0"
                    allow="camera; microphone; display-capture; autoplay; fullscreen; clipboard-write"
                />
            </div>
        </div>
    );
}

export default function LiveStudioPage() {
    return (
        <Suspense
            fallback={
                <div className="flex items-center justify-center min-h-[50vh] bg-gray-50">
                    <Loader2 className="w-10 h-10 text-pink-500 animate-spin" aria-hidden />
                </div>
            }
        >
            <LiveStudioContent />
        </Suspense>
    );
}
