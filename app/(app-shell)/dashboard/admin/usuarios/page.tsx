'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { Users, Loader2, Search, ChevronRight, ExternalLink } from 'lucide-react';

type Row = {
    id: string;
    nickname: string | null;
    full_name: string | null;
    avatar_url?: string | null;
    created_at?: string;
    registration_email?: string | null;
    channel_count: number;
    social_followers_count: number;
    channel_followers_count: number;
};

export default function AdminUsuariosPage() {
    const [token, setToken] = useState<string | null>(null);
    const [allowed, setAllowed] = useState<boolean | null>(null);
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [rows, setRows] = useState<Row[]>([]);
    const [total, setTotal] = useState(0);
    const pageSize = 25;

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
        const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setToken(s?.access_token ?? null));
        return () => sub.subscription.unsubscribe();
    }, []);

    const checkPing = useCallback(async () => {
        if (!token) {
            setAllowed(false);
            return;
        }
        const r = await fetch('/api/admin/ping', { headers: { Authorization: `Bearer ${token}` } });
        setAllowed(r.ok);
    }, [token]);

    const load = useCallback(async () => {
        if (!token || !allowed) {
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const sp = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
            if (q.trim().length >= 2) sp.set('q', q.trim());
            const r = await fetch(`/api/admin/users?${sp}`, { headers: { Authorization: `Bearer ${token}` } });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) {
                setRows([]);
                setTotal(0);
                return;
            }
            setRows(Array.isArray(j.users) ? j.users : []);
            setTotal(typeof j.total === 'number' ? j.total : 0);
        } finally {
            setLoading(false);
        }
    }, [token, allowed, page, q]);

    useEffect(() => {
        void checkPing();
    }, [checkPing]);

    useEffect(() => {
        if (allowed) void load();
        else if (allowed === false) setLoading(false);
    }, [allowed, load]);

    if (!token) {
        return (
            <div className="p-6 text-center text-gray-600">
                Inicia sesión para acceder al panel de usuarios.
            </div>
        );
    }

    if (allowed === false) {
        return (
            <div className="p-6 max-w-lg mx-auto rounded-2xl border border-amber-200 bg-amber-50 text-amber-950 text-sm">
                No tienes permisos de administrador de plataforma (tabla <code className="text-xs">live_administrators</code> o variable{' '}
                <code className="text-xs">PLATFORM_OWNER_USER_IDS</code>).
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
            <div>
                <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
                    <Users className="w-8 h-8 adm-icon" />
                    Usuarios de la plataforma
                </h1>
                <p className="text-sm text-gray-600 mt-1">
                    Busca por nombre, nickname o UUID. Cada fila muestra el email de registro (cuenta). Conteos: canales del
                    creador, seguidores de perfil y seguidores en canales.
                </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                        value={q}
                        onChange={(e) => {
                            setQ(e.target.value);
                            setPage(1);
                        }}
                        placeholder="Buscar (mín. 2 caracteres) o pegar UUID…"
                        className="w-full rounded-xl border border-gray-200 pl-10 pr-3 py-2.5 text-sm"
                    />
                </div>
                <button
                    type="button"
                    onClick={() => void load()}
                    className="rounded-xl bg-gray-900 text-white px-4 py-2.5 text-sm font-bold hover:bg-gray-800"
                >
                    Buscar
                </button>
            </div>

            {loading ? (
                <div className="flex justify-center py-20">
                    <Loader2 className="w-10 h-10 animate-spin adm-icon" />
                </div>
            ) : (
                <>
                    <p className="text-xs text-gray-500">
                        Total: <strong>{total}</strong> — Página {page}
                    </p>
                    <ul className="space-y-2">
                        {rows.map((u) => {
                            const label = u.nickname?.trim() || u.full_name?.trim() || u.id.slice(0, 8);
                            return (
                                <li key={u.id}>
                                    <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-sm">
                                        <div className="min-w-0">
                                            <Link
                                                href={`/perfil/${encodeURIComponent(u.id)}`}
                                                className="font-bold text-[var(--admin-p)] underline hover:text-[var(--admin-p-ink)] truncate flex items-center gap-1 w-fit" 
                                                target="_blank" 
                                                rel="noopener noreferrer"
                                            >
                                                {label} <ExternalLink className="w-3 h-3 opacity-50" />
                                            </Link>
                                            {u.registration_email ? (
                                                <p className="text-[11px] text-gray-700 truncate mt-0.5" title={u.registration_email}>
                                                    {u.registration_email}
                                                </p>
                                            ) : (
                                                <p className="text-[11px] text-gray-400 truncate mt-0.5">Sin email en Auth</p>
                                            )}
                                            <p className="text-[11px] text-gray-500 truncate">{u.id}</p>
                                            <p className="text-[11px] text-gray-600 mt-1">
                                                Canales: <strong>{u.channel_count}</strong> · Seguidores perfil:{' '}
                                                <strong>{u.social_followers_count}</strong> · Seguidores en canales:{' '}
                                                <strong>{u.channel_followers_count}</strong>
                                            </p>
                                        </div>
                                        <Link
                                            href={`/dashboard/admin/usuarios/${encodeURIComponent(u.id)}`}
                                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-gray-500 hover:bg-gray-50 hover:text-gray-700 shrink-0 border"
                                            title="Ver detalle admin"
                                        >
                                            Admin
                                            <ChevronRight className="w-4 h-4" />
                                        </Link>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    {total > pageSize && (
                        <div className="flex gap-2 justify-center pt-4">
                            <button
                                type="button"
                                disabled={page <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-40"
                            >
                                Anterior
                            </button>
                            <button
                                type="button"
                                disabled={page * pageSize >= total}
                                onClick={() => setPage((p) => p + 1)}
                                className="rounded-lg border px-3 py-1.5 text-sm disabled:opacity-40"
                            >
                                Siguiente
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
