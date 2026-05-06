'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Gift, Loader2, Sparkles, Copy, Check } from 'lucide-react';

type ChallengeRow = {
    id: number;
    title: string;
    description: string;
    points: number;
    progress: number;
    goal: number;
    completed: boolean;
};

type MePayload = {
    enrollment: {
        participating: boolean;
        participating_at: string | null;
        referral_code: string;
        referred_by_user_id: string | null;
        total_points: number;
    };
    challenges: ChallengeRow[];
};

export default function RecompensasPage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState('');
    const [data, setData] = useState<MePayload | null>(null);
    const [copied, setCopied] = useState(false);

    const load = useCallback(async () => {
        setErr('');
        const { data: s } = await supabase.auth.getSession();
        const token = s.session?.access_token;
        if (!token) {
            window.location.href = '/login?redirectTo=' + encodeURIComponent('/dashboard/recompensas');
            return;
        }
        const res = await fetch('/api/rewards/me', { headers: { authorization: `Bearer ${token}` } });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) {
            setErr(j.error || 'No se pudo cargar el programa.');
            setData(null);
            setLoading(false);
            return;
        }
        setData(j as MePayload);
        setLoading(false);
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const participate = async () => {
        setSaving(true);
        setErr('');
        try {
            const { data: s } = await supabase.auth.getSession();
            const token = s.session?.access_token;
            if (!token) return;
            const res = await fetch('/api/rewards/participate', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                setErr(j.error || 'Error al participar');
                return;
            }
            await load();
        } finally {
            setSaving(false);
        }
    };

    const copyCode = async () => {
        if (!data?.enrollment.referral_code) return;
        await navigator.clipboard.writeText(data.enrollment.referral_code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    if (loading) {
        return (
            <div className="flex min-h-[40vh] items-center justify-center text-gray-500 gap-2">
                <Loader2 className="w-5 h-5 animate-spin" /> Cargando…
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
            <div className="flex items-start gap-3 mb-6">
                <div className="rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 p-3 text-white shadow-lg">
                    <Gift className="w-7 h-7" />
                </div>
                <div>
                    <h1 className="text-2xl font-black text-gray-900 tracking-tight">Programa de recompensas</h1>
                    <p className="text-sm text-gray-600 mt-1">
                        Gana puntos con retos y referidos. Los puntos podrán canjearse por beneficios en fases posteriores
                        (solo acumulación por ahora).
                    </p>
                </div>
            </div>

            {err ? (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>
            ) : null}

            {data && (
                <>
                    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm mb-6">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">Tus puntos</p>
                                <p className="text-3xl font-black text-gray-900">{data.enrollment.total_points}</p>
                            </div>
                            {!data.enrollment.participating ? (
                                <button
                                    type="button"
                                    onClick={() => void participate()}
                                    disabled={saving}
                                    className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white shadow hover:bg-rose-700 disabled:opacity-50 min-h-[44px]"
                                >
                                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                                    Deseo participar en el programa
                                </button>
                            ) : (
                                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
                                    Participando desde{' '}
                                    {data.enrollment.participating_at
                                        ? new Date(data.enrollment.participating_at).toLocaleDateString('es-MX')
                                        : '—'}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm mb-8">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500 mb-2">Tu código de referido</p>
                        <div className="flex flex-wrap items-center gap-2">
                            <code className="text-lg font-mono font-bold tracking-widest bg-gray-100 px-4 py-2 rounded-xl border border-gray-200">
                                {data.enrollment.referral_code}
                            </code>
                            <button
                                type="button"
                                onClick={() => void copyCode()}
                                className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 min-h-[44px]"
                            >
                                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                                {copied ? 'Copiado' : 'Copiar'}
                            </button>
                        </div>
                        <p className="text-xs text-gray-500 mt-3">
                            Compártelo al registrarse un amigo (campo opcional en el registro). El referido cuenta cuando
                            completa su perfil y el referidor participa en el programa.
                        </p>
                    </div>

                    <h2 className="text-lg font-bold text-gray-900 mb-3">Retos</h2>
                    <ul className="space-y-3">
                        {data.challenges.map((c) => (
                            <li
                                key={c.id}
                                className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="font-bold text-gray-900">
                                        {c.id}. {c.title}{' '}
                                        <span className="text-rose-600">+{c.points} pts</span>
                                    </p>
                                    <p className="text-xs text-gray-600 mt-1">{c.description}</p>
                                    <div className="mt-2 h-2 rounded-full bg-gray-100 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full ${c.completed ? 'bg-emerald-500' : 'bg-rose-500'}`}
                                            style={{ width: `${Math.min(100, (c.progress / Math.max(1, c.goal)) * 100)}%` }}
                                        />
                                    </div>
                                    <p className="text-[11px] text-gray-500 mt-1">
                                        {c.progress} / {c.goal}
                                        {c.completed ? ' · Completado' : ''}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </div>
    );
}
