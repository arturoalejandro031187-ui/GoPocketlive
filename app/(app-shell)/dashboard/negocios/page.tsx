'use client';

import { useEffect, useState, Suspense, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { Building2, ExternalLink, Loader2, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import {
    BusinessProfileEditForm,
    type BusinessDashboardEditRow,
} from '@/components/business/BusinessProfileEditForm';
import { useBusinessProfile } from '@/hooks/useBusinessProfile';

type Row = BusinessDashboardEditRow & {
    avatar_url: string | null;
    cover_url?: string | null;
    is_active: boolean;
    unread_notifications_count?: number;
    publication_paused?: boolean;
    deletion_scheduled_at?: string | null;
};

function NegociosInner() {
    const searchParams = useSearchParams();
    const highlightId = searchParams.get('edit')?.trim() || '';
    const { refreshProfiles } = useBusinessProfile();

    const [rows, setRows] = useState<Row[]>([]);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [actionId, setActionId] = useState<string | null>(null);

    const reload = useCallback(async () => {
        setLoading(true);
        setErr(null);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const tok = sessionData.session?.access_token;
            if (!tok) {
                setErr('Inicia sesión para ver tus negocios.');
                setToken(null);
                return;
            }
            setToken(tok);
            const res = await fetch('/api/business-profiles', {
                headers: { Authorization: `Bearer ${tok}` },
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || 'No se pudo cargar');
            setRows((json.profiles || []) as Row[]);
        } catch (e: unknown) {
            setErr(e instanceof Error ? e.message : 'Error');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void reload();
    }, [reload]);

    const editing = highlightId ? rows.find((p) => p.id === highlightId) : undefined;

    const patchBusiness = useCallback(
        async (profileId: string, body: Record<string, unknown>) => {
            if (!token) return;
            setActionId(profileId);
            try {
                const res = await fetch(`/api/business-profiles/${encodeURIComponent(profileId)}`, {
                    method: 'PATCH',
                    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                });
                const j = await res.json().catch(() => ({}));
                if (!res.ok) {
                    toast.error(typeof j.error === 'string' ? j.error : 'Error');
                    return;
                }
                toast.success('Cambios guardados');
                await reload();
                if (j.profile) {
                    refreshProfiles();
                }
            } finally {
                setActionId(null);
            }
        },
        [token, reload, refreshProfiles],
    );

    const handleSaved = useCallback(
        (p: BusinessDashboardEditRow) => {
            setRows((prev) =>
                prev.map((r) =>
                    r.id === p.id
                        ? {
                              ...r,
                              ...p,
                              unread_notifications_count: r.unread_notifications_count,
                          }
                        : r
                )
            );
            void refreshProfiles();
        },
        [refreshProfiles]
    );

    if (loading) {
        return (
            <div className="flex justify-center py-24">
                <Loader2 className="w-10 h-10 animate-spin text-pink-600" />
            </div>
        );
    }

    if (err) {
        return (
            <div className="max-w-lg mx-auto mt-12 rounded-2xl bg-white border border-gray-200 p-6 text-center text-gray-700">
                {err}
            </div>
        );
    }

    return (
        <div className="max-w-3xl mx-auto px-4 py-8">
            <div className="flex items-start justify-between gap-4 mb-8">
                <div>
                    <h1 className="text-2xl font-black text-gray-900 tracking-tight">Mis empresas</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Gestiona tus perfiles de negocio. El muro de cada una es{' '}
                        <code className="text-xs bg-gray-100 px-1 rounded">/negocio/@…</code> (no es lo mismo que tu perfil de
                        persona en <code className="text-xs bg-gray-100 px-1 rounded">/perfil/…</code>). Suscripciones PocketCash y
                        la audiencia de cada publicación solo se configuran y usan ahí, en el muro del negocio.
                    </p>
                </div>
                <Link
                    href="/negocio/crear"
                    className="shrink-0 rounded-xl bg-gradient-to-r from-pink-600 to-rose-600 text-white text-sm font-bold px-4 py-2.5 shadow-md hover:opacity-95"
                >
                    + Crear
                </Link>
            </div>

            {highlightId && token && editing ? (
                <div className="mb-8">
                    <BusinessProfileEditForm profile={editing} accessToken={token} onSaved={handleSaved} />
                </div>
            ) : highlightId && !editing ? (
                <div className="mb-6 rounded-xl border border-amber-100 bg-amber-50 text-amber-900 text-sm px-3 py-2">
                    No encontramos esa empresa en tu cuenta. El enlace de edición puede estar desactualizado.
                </div>
            ) : null}

            {rows.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center text-gray-500">
                    <Building2 className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                    <p className="font-semibold text-gray-700">Aún no tienes un perfil de empresa</p>
                    <Link href="/negocio/crear" className="inline-block mt-4 text-pink-600 font-bold text-sm hover:underline">
                        Crear perfil de empresa
                    </Link>
                </div>
            ) : (
                <ul className="space-y-3">
                    {rows.map((p) => {
                        const slug = String(p.handle || '').replace(/^@+/, '');
                        const isHi = highlightId && p.id === highlightId;
                        return (
                            <li
                                key={p.id}
                                className={`rounded-2xl border bg-white p-4 flex items-center gap-4 shadow-sm ${
                                    isHi ? 'border-pink-400 ring-2 ring-pink-100' : 'border-gray-100'
                                }`}
                            >
                                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-pink-500 to-rose-600 flex items-center justify-center text-white font-black text-lg overflow-hidden shrink-0">
                                    {p.avatar_url ? (
                                        <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        (p.name[0] || '?').toUpperCase()
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-bold text-gray-900 truncate">{p.name}</p>
                                    <p className="text-sm text-gray-500">@{slug}</p>
                                    {p.publication_paused ? (
                                        <p className="text-[11px] font-bold text-amber-700 mt-1">
                                            Publicación pausada (solo tú ves el muro público)
                                        </p>
                                    ) : null}
                                    {p.deletion_scheduled_at ? (
                                        <p className="text-[11px] font-bold text-red-600 mt-0.5">
                                            Borrado definitivo el{' '}
                                            {new Date(p.deletion_scheduled_at).toLocaleString('es-MX', {
                                                dateStyle: 'medium',
                                                timeStyle: 'short',
                                            })}
                                        </p>
                                    ) : null}
                                </div>
                                <div className="flex flex-col sm:flex-row gap-2 shrink-0 items-stretch sm:items-end">
                                    <Link
                                        href={`/negocio/${encodeURIComponent(slug)}`}
                                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50"
                                    >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                        Ver muro
                                    </Link>
                                    <Link
                                        href={`/dashboard/negocios?edit=${encodeURIComponent(p.id)}`}
                                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-gray-900 text-white px-3 py-2 text-xs font-bold hover:bg-gray-800"
                                    >
                                        <Pencil className="w-3.5 h-3.5" />
                                        Editar datos
                                    </Link>
                                    <div className="flex flex-wrap gap-1.5 justify-end">
                                        <button
                                            type="button"
                                            disabled={actionId === p.id}
                                            onClick={() =>
                                                void patchBusiness(p.id, { publication_paused: !p.publication_paused })
                                            }
                                            className="rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 text-[10px] font-bold text-gray-800 hover:bg-gray-100 disabled:opacity-50"
                                        >
                                            {p.publication_paused ? 'Reanudar' : 'Pausar'}
                                        </button>
                                        {p.deletion_scheduled_at ? (
                                            <button
                                                type="button"
                                                disabled={actionId === p.id}
                                                onClick={() =>
                                                    void patchBusiness(p.id, { cancel_scheduled_deletion: true })
                                                }
                                                className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                                            >
                                                Cancelar borrado
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                disabled={actionId === p.id}
                                                onClick={() => {
                                                    if (
                                                        typeof window !== 'undefined' &&
                                                        !window.confirm(
                                                            'Se programará el borrado total del perfil de empresa en 7 días (contenido en R2). ¿Continuar?',
                                                        )
                                                    ) {
                                                        return;
                                                    }
                                                    void patchBusiness(p.id, { schedule_deletion: true });
                                                }}
                                                className="rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[10px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                                            >
                                                Borrar en 7 días
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

export default function NegociosDashboardPage() {
    return (
        <Suspense
            fallback={
                <div className="flex justify-center py-24">
                    <Loader2 className="w-10 h-10 animate-spin text-pink-600" />
                </div>
            }
        >
            <NegociosInner />
        </Suspense>
    );
}
