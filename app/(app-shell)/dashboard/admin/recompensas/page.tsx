'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Loader2, RefreshCcw } from 'lucide-react';

type Row = {
    user_id: string;
    nickname: string | null;
    total_points: number;
    referral_code: string;
    participating_at: string | null;
};

export default function AdminRecompensasPage() {
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState('');
    const [rows, setRows] = useState<Row[]>([]);

    const load = useCallback(async () => {
        setErr('');
        setLoading(true);
        const { data: s } = await supabase.auth.getSession();
        const token = s.session?.access_token;
        if (!token) {
            window.location.href = '/login?redirectTo=' + encodeURIComponent('/dashboard/admin/recompensas');
            return;
        }
        const res = await fetch('/api/admin/rewards/participants?limit=120', {
            headers: { authorization: `Bearer ${token}` },
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) {
            setErr(j.error || 'Sin acceso o error al cargar.');
            setRows([]);
            setLoading(false);
            return;
        }
        setRows((j.participants || []) as Row[]);
        setLoading(false);
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    return (
        <div className="mx-auto max-w-5xl px-4 py-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <h1 className="text-2xl font-black text-gray-900">Recompensas — participantes</h1>
                <button
                    type="button"
                    onClick={() => void load()}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50 min-h-[44px]"
                >
                    <RefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    Actualizar
                </button>
            </div>

            {err ? (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{err}</div>
            ) : null}

            {loading ? (
                <div className="flex items-center gap-2 text-gray-500 py-12 justify-center">
                    <Loader2 className="w-5 h-5 animate-spin" /> Cargando…
                </div>
            ) : (
                <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
                    <table className="min-w-full text-sm">
                        <thead className="bg-gray-50 text-left text-[11px] uppercase tracking-wide text-gray-500">
                            <tr>
                                <th className="px-4 py-3">Usuario</th>
                                <th className="px-4 py-3">Puntos</th>
                                <th className="px-4 py-3">Código</th>
                                <th className="px-4 py-3">Desde</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((r) => (
                                <tr key={r.user_id} className="border-t border-gray-100">
                                    <td className="px-4 py-3 font-medium text-gray-900">
                                        {r.nickname ? `@${r.nickname}` : r.user_id.slice(0, 8)}…
                                    </td>
                                    <td className="px-4 py-3 font-bold">{r.total_points}</td>
                                    <td className="px-4 py-3 font-mono text-xs">{r.referral_code}</td>
                                    <td className="px-4 py-3 text-gray-600">
                                        {r.participating_at ? new Date(r.participating_at).toLocaleString('es-MX') : '—'}
                                    </td>
                                </tr>
                            ))}
                            {rows.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                                        No hay participantes o la migración aún no está aplicada en Live.
                                    </td>
                                </tr>
                            ) : null}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
