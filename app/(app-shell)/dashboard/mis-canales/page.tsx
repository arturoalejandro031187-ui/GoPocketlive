'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { Loader2, Tv, Plus, ChevronRight, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { normalizeChannelDisplayNameForUniqueness } from '@/lib/creatorChannels/normalizeDisplayName';

interface ChRow {
    id: string;
    slug: string;
    display_name: string | null;
    avatar_url?: string | null;
    is_default?: boolean;
    created_at?: string;
    publication_paused?: boolean;
    deletion_scheduled_at?: string | null;
}

export default function MisCanalesPage() {
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [channels, setChannels] = useState<ChRow[]>([]);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [actionId, setActionId] = useState<string | null>(null);

    const authHeaders = useCallback(() => {
        if (!token) return null;
        return { Authorization: `Bearer ${token}` } as Record<string, string>;
    }, [token]);

    const load = useCallback(async () => {
        const h = authHeaders();
        if (!h) {
            setLoading(false);
            return;
        }
        const res = await fetch('/api/creator-channels', { headers: h });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) {
            toast.error(typeof j.error === 'string' ? j.error : 'Error al cargar');
            setChannels([]);
        } else {
            setChannels(Array.isArray(j.channels) ? j.channels : []);
        }
        setLoading(false);
    }, [authHeaders]);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
        const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
            setToken(session?.access_token ?? null);
        });
        return () => sub.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!token) {
            setLoading(false);
            return;
        }
        void load();
    }, [token, load]);

    async function createChannel() {
        const n = name.trim();
        if (!n) {
            toast.error('Escribe un nombre');
            return;
        }
        const h = authHeaders();
        if (!h) return;
        if (channels.length >= 6) {
            toast.error('Máximo 6 canales');
            return;
        }
        const norm = normalizeChannelDisplayNameForUniqueness(n);
        if (
            norm.length > 0 &&
            channels.some(
                (c) =>
                    typeof c.display_name === 'string' &&
                    normalizeChannelDisplayNameForUniqueness(c.display_name) === norm,
            )
        ) {
            toast.error('Ya tienes un canal con ese nombre. Elige otro distinto.');
            return;
        }
        setBusy(true);
        try {
            const res = await fetch('/api/creator-channels', {
                method: 'POST',
                headers: { ...h, 'Content-Type': 'application/json' },
                body: JSON.stringify({ display_name: n }),
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast.error(typeof j.error === 'string' ? j.error : 'No se pudo crear');
                return;
            }
            toast.success('Canal creado');
            setName('');
            await load();
        } finally {
            setBusy(false);
        }
    }

    async function patchChannel(channelId: string, body: Record<string, unknown>) {
        const h = authHeaders();
        if (!h) return;
        setActionId(channelId);
        try {
            const res = await fetch(`/api/creator-channels/${encodeURIComponent(channelId)}`, {
                method: 'PATCH',
                headers: { ...h, 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                toast.error(typeof j.error === 'string' ? j.error : 'Error');
                return;
            }
            toast.success('Cambios guardados');
            await load();
        } finally {
            setActionId(null);
        }
    }

    if (!token && !loading) {
        return (
            <div className="mx-auto max-w-lg px-4 py-16 text-center">
                <p className="text-gray-600">Inicia sesión para gestionar tus canales.</p>
                <Link href="/login" className="mt-4 inline-flex items-center gap-2 text-[#E91E63] font-bold">
                    Entrar <ChevronRight className="h-4 w-4" />
                </Link>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-3xl px-4 py-10">
            <div className="flex items-start justify-between gap-4 mb-8">
                <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#E91E63]">Creador</p>
                    <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
                        <Tv className="h-7 w-7 text-violet-600" />
                        Mis canales
                    </h1>
                    <p className="mt-2 text-sm text-gray-600">
                        Hasta <strong>6 canales</strong> independientes: nombre, portada, suscripciones y vídeos R2 por separado.
                    </p>
                </div>
                <Link
                    href="/dashboard/almacen-videos"
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50"
                >
                    Almacén R2
                    <ExternalLink className="h-3.5 w-3.5 opacity-60" />
                </Link>
            </div>

            {loading ? (
                <div className="flex justify-center py-20">
                    <Loader2 className="h-10 w-10 animate-spin text-violet-600" />
                </div>
            ) : (
                <div className="space-y-8">
                    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                        <h2 className="text-sm font-black text-gray-800 mb-3 flex items-center gap-2">
                            <Plus className="h-4 w-4 text-[#E91E63]" />
                            Crear otro canal
                        </h2>
                        {channels.length >= 6 ? (
                            <p className="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
                                Ya tienes el máximo de 6 canales.
                            </p>
                        ) : (
                            <div className="flex flex-col sm:flex-row gap-2">
                                <div className="flex-1 space-y-1">
                                <input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Nombre del canal (marca o tema)"
                                    maxLength={120}
                                    className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
                                />
                                <p className="text-[11px] text-gray-500 px-0.5">
                                    Cada nombre debe ser único entre <strong>tus</strong> canales (no se distinguen mayúsculas ni acentos para comparar).
                                </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void createChannel()}
                                    className="rounded-xl bg-[#E91E63] px-4 py-2.5 text-sm font-black text-white hover:bg-pink-700 disabled:opacity-50"
                                >
                                    {busy ? 'Creando…' : 'Crear'}
                                </button>
                            </div>
                        )}
                    </div>

                    <ul className="space-y-3">
                        {channels.map((c) => {
                            const label = c.display_name?.trim() || c.slug;
                            const initial = label.slice(0, 1).toUpperCase() || '?';
                            const avatar = c.avatar_url?.trim();
                            return (
                            <li
                                key={c.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-white px-4 py-3 shadow-sm"
                            >
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border border-gray-200 bg-gradient-to-br from-violet-100 to-gray-100 shadow-inner">
                                        <div
                                            className="absolute inset-0 flex items-center justify-center text-lg font-black text-violet-700/90"
                                            aria-hidden
                                        >
                                            {initial}
                                        </div>
                                        {avatar ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={avatar}
                                                alt=""
                                                className="absolute inset-0 h-full w-full object-cover"
                                                onError={(e) => {
                                                    e.currentTarget.remove();
                                                }}
                                            />
                                        ) : null}
                                    </div>
                                    <div className="min-w-0">
                                    <p className="font-black text-gray-900 truncate">{label}</p>
                                    <p className="text-xs text-gray-500 truncate">
                                        /canal/{c.slug}
                                        {c.is_default ? ' · principal' : ''}
                                    </p>
                                    {c.publication_paused ? (
                                        <p className="text-[11px] font-bold text-amber-700 mt-0.5">
                                            Publicación pausada (solo tú ves el canal público)
                                        </p>
                                    ) : null}
                                    {c.deletion_scheduled_at ? (
                                        <p className="text-[11px] font-bold text-red-600 mt-0.5">
                                            Borrado definitivo el{' '}
                                            {new Date(c.deletion_scheduled_at).toLocaleString('es-MX', {
                                                dateStyle: 'medium',
                                                timeStyle: 'short',
                                            })}
                                        </p>
                                    ) : null}
                                    </div>
                                </div>
                                <div className="flex flex-col items-end gap-2">
                                <div className="flex flex-wrap items-center justify-end gap-2">
                                    <Link
                                        href={`/dashboard/canal-videos?channel=${encodeURIComponent(c.id)}`}
                                        className="text-xs font-bold text-[#E91E63] hover:underline"
                                    >
                                        Gestionar
                                    </Link>
                                    <span className="text-gray-300">·</span>
                                    <Link
                                        href={`/canal/${encodeURIComponent(c.id)}`}
                                        className="text-xs font-bold text-violet-600 hover:underline"
                                    >
                                        Ver público
                                    </Link>
                                </div>
                                <div className="flex flex-wrap justify-end gap-1.5">
                                    <button
                                        type="button"
                                        disabled={actionId === c.id}
                                        onClick={() =>
                                            void patchChannel(c.id, { publication_paused: !c.publication_paused })
                                        }
                                        className="rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                                    >
                                        {c.publication_paused ? 'Reanudar publicación' : 'Pausar publicación'}
                                    </button>
                                    {c.deletion_scheduled_at ? (
                                        <button
                                            type="button"
                                            disabled={actionId === c.id}
                                            onClick={() => void patchChannel(c.id, { cancel_scheduled_deletion: true })}
                                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                                        >
                                            Cancelar borrado
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled={actionId === c.id}
                                            onClick={() => {
                                                if (
                                                    typeof window !== 'undefined' &&
                                                    !window.confirm(
                                                        'Se programará el borrado total del canal en 7 días (vídeos R2 incluidos). ¿Continuar?',
                                                    )
                                                ) {
                                                    return;
                                                }
                                                void patchChannel(c.id, { schedule_deletion: true });
                                            }}
                                            className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                                        >
                                            Programar eliminación (7 días)
                                        </button>
                                    )}
                                </div>
                                </div>
                            </li>
                            );
                        })}
                    </ul>

                    {channels.length === 0 && !loading && (
                        <p className="text-sm text-gray-500">
                            No se encontraron canales. Ejecuta la migración SQL en Supabase o recarga más tarde.
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}
