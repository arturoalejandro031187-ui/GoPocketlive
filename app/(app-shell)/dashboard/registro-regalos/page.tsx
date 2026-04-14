'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { Gift, Loader2, MapPin, MessageCircle, BarChart3, Radio, Sparkles, Copy, Check } from 'lucide-react';
import { GoCoinSVG } from '@/components/gocoins/GoCoinSVG';

type DonationRow = {
    id: string;
    created_at: string;
    value_unit: string;
    amount: number;
    currency_label: string;
    gift_name?: string | null;
    sender: { id: string; nickname?: string | null; full_name?: string | null; avatar_url?: string | null };
    post: { id: string; snippet: string };
};

type TopDonor = {
    sender_id: string;
    total_amount: number;
    gift_count: number;
    profile: { nickname?: string | null; full_name?: string | null; avatar_url?: string | null } | null;
};

export default function RegistroRegalosPage() {
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const [data, setData] = useState<{
        gocoins_balance: number;
        stats: { gocoins_received_total: number; gocoin_donations_count: number; post_gift_events: number };
        donations_log: DonationRow[];
        top_donors: TopDonor[];
        top_posts: Array<{ post_id: string; total_amount: number; gift_count: number; body_snippet: string }>;
        live_top_sessions: Array<{ session_id: string; title: string | null; total_coins: number; gift_count: number }>;
        donations_by_state: Array<{ state: string; total_gocoins: number }>;
        views_by_state: Array<{ state: string; views: number }>;
        views_by_state_note: string;
    } | null>(null);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setErr(null);
        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session.session?.access_token;
            if (!token) {
                setErr('Inicia sesión para ver tu registro de regalos.');
                setData(null);
                return;
            }
            const res = await fetch('/api/dashboard/registro-regalos', {
                headers: { authorization: `Bearer ${token}` },
                cache: 'no-store',
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                setErr(typeof json.error === 'string' ? json.error : 'No se pudo cargar');
                setData(null);
                return;
            }
            setData(json);
        } catch {
            setErr('Error de red');
            setData(null);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const donorName = (p: TopDonor['profile'], id: string) => {
        const n = (p?.nickname || p?.full_name || '').replace(/^@/, '').trim();
        return n || `Usuario ${id.slice(0, 6)}`;
    };

    const thankText = (row: DonationRow) => {
        const who = (row.sender.nickname || row.sender.full_name || 'amigo').replace(/^@/, '');
        const amt = row.amount.toLocaleString('es-MX');
        return `¡Hola ${who}! Gracias por tu donación de ${amt} ${row.currency_label} en GoPocket. ¡Un abrazo! 🙏`;
    };

    const copyThank = async (row: DonationRow) => {
        try {
            await navigator.clipboard.writeText(thankText(row));
            setCopiedId(row.id);
            setTimeout(() => setCopiedId(null), 2000);
        } catch {
            setErr('No se pudo copiar al portapapeles');
        }
    };

    if (loading) {
        return (
            <div className="p-8 flex justify-center">
                <Loader2 className="w-10 h-10 text-teal-600 animate-spin" />
            </div>
        );
    }

    if (err && !data) {
        return (
            <div className="p-6 max-w-2xl">
                <p className="text-red-600 font-medium">{err}</p>
                <Link href="/login" className="text-teal-700 underline text-sm mt-2 inline-block">
                    Ir a iniciar sesión
                </Link>
            </div>
        );
    }

    const d = data!;

    return (
        <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <Gift className="w-7 h-7 text-teal-600" />
                        Registro de Regalos
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Donaciones recibidas en publicaciones (GoCoins y catálogo histórico) y resumen de regalos en vivo.
                    </p>
                </div>
                <Link
                    href="/live"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50"
                >
                    <Radio className="w-4 h-4 text-pink-600" />
                    Ir a Estudio Live
                </Link>
            </div>

            {/* Monedero GoCoins */}
            <div className="rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50 to-white p-5 shadow-sm flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-3">
                    <GoCoinSVG size={48} />
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Monedero de regalos GoCoins</p>
                        <p className="text-3xl font-black text-teal-700 tabular-nums">{d.gocoins_balance.toLocaleString('es-MX')} GC</p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link
                        href="/dashboard/pagos"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 text-white text-sm font-bold px-4 py-2.5 hover:bg-teal-700"
                    >
                        <Sparkles className="w-4 h-4" /> Tienda GoCoins
                    </Link>
                    <Link href="/dashboard/monedero" className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-4 py-2.5 text-sm font-semibold text-teal-900 hover:bg-teal-50">
                        Pagos liberados
                    </Link>
                </div>
            </div>

            {/* Estadísticas */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-[10px] font-bold uppercase text-gray-400 flex items-center gap-1">
                        <BarChart3 className="w-3.5 h-3.5" /> GoCoins recibidos (posts)
                    </p>
                    <p className="text-2xl font-black text-gray-900 mt-1 tabular-nums">
                        {d.stats.gocoins_received_total.toLocaleString('es-MX')}
                    </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-[10px] font-bold uppercase text-gray-400">Donaciones GoCoins</p>
                    <p className="text-2xl font-black text-gray-900 mt-1 tabular-nums">{d.stats.gocoin_donations_count}</p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-[10px] font-bold uppercase text-gray-400">Eventos en feed (posts)</p>
                    <p className="text-2xl font-black text-gray-900 mt-1 tabular-nums">{d.stats.post_gift_events}</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                    <h2 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                        <Gift className="w-4 h-4 text-pink-500" /> Mejores donadores (GoCoins en posts)
                    </h2>
                    {d.top_donors.length === 0 ? (
                        <p className="text-sm text-gray-500">Aún no hay donaciones GoCoins registradas.</p>
                    ) : (
                        <ul className="space-y-2">
                            {d.top_donors.map((t, i) => (
                                <li key={t.sender_id} className="flex items-center gap-3 p-2 rounded-xl bg-gray-50">
                                    <span className="text-xs font-black text-gray-400 w-5">{i + 1}</span>
                                    <Link href={`/perfil/${t.sender_id}`} className="shrink-0">
                                        {t.profile?.avatar_url ? (
                                            <img src={t.profile.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover ring-2 ring-white" />
                                        ) : (
                                            <div className="w-10 h-10 rounded-full bg-teal-200 flex items-center justify-center text-xs font-bold text-teal-900">
                                                {donorName(t.profile, t.sender_id).charAt(0)}
                                            </div>
                                        )}
                                    </Link>
                                    <div className="min-w-0 flex-1">
                                        <Link href={`/perfil/${t.sender_id}`} className="font-semibold text-sm text-gray-900 hover:text-teal-700 truncate block">
                                            {donorName(t.profile, t.sender_id)}
                                        </Link>
                                        <p className="text-xs text-gray-500">
                                            {t.total_amount.toLocaleString('es-MX')} GC · {t.gift_count} donaciones
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                    <h2 className="text-sm font-bold text-gray-900 mb-3">Publicaciones con más donaciones GoCoins</h2>
                    {d.top_posts.length === 0 ? (
                        <p className="text-sm text-gray-500">Sin datos aún.</p>
                    ) : (
                        <ul className="space-y-2">
                            {d.top_posts.map((p) => (
                                <li key={p.post_id} className="text-sm border border-gray-100 rounded-xl p-3 bg-gray-50/80">
                                    <p className="text-xs font-bold text-teal-700">{p.total_amount.toLocaleString('es-MX')} GC · {p.gift_count} veces</p>
                                    <p className="text-gray-700 line-clamp-2 mt-1">{p.body_snippet}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <h2 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                    <Radio className="w-4 h-4 text-red-500" /> Lives con más regalos (catálogo / eventos)
                </h2>
                {d.live_top_sessions.length === 0 ? (
                    <p className="text-sm text-gray-500">Sin regalos en vivo registrados o la tabla no está disponible.</p>
                ) : (
                    <ul className="divide-y divide-gray-100">
                        {d.live_top_sessions.map((l) => (
                            <li key={l.session_id} className="py-2 flex items-center justify-between gap-2">
                                <span className="text-sm font-medium text-gray-800 truncate">{l.title || 'Live sin título'}</span>
                                <Link href={`/live/${l.session_id}`} className="text-xs font-bold text-pink-600 shrink-0">
                                    Abrir
                                </Link>
                                <span className="text-xs text-gray-500 shrink-0 tabular-nums">
                                    {l.gift_count} reg. · {l.total_coins} PC
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                    <h2 className="text-sm font-bold text-gray-900 mb-2 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-amber-600" /> Donaciones por estado (GoCoins)
                    </h2>
                    <p className="text-xs text-gray-500 mb-3">
                        Agrupado por el <strong>estado</strong> que cada donador tiene en su perfil (si lo completó). No es geolocalización GPS.
                    </p>
                    {d.donations_by_state.length === 0 ? (
                        <p className="text-sm text-gray-500">Sin estados con donaciones GoCoins aún.</p>
                    ) : (
                        <ul className="space-y-1">
                            {d.donations_by_state.map((s) => (
                                <li key={s.state} className="flex justify-between text-sm py-1 border-b border-gray-50">
                                    <span>{s.state}</span>
                                    <span className="font-bold text-teal-700 tabular-nums">{s.total_gocoins.toLocaleString('es-MX')} GC</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
                <section className="rounded-2xl border border-dashed border-gray-300 bg-amber-50/40 p-4">
                    <h2 className="text-sm font-bold text-gray-900 mb-2">Vistas por estado</h2>
                    <p className="text-xs text-gray-600 leading-relaxed">{d.views_by_state_note}</p>
                </section>
            </div>

            <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm overflow-hidden">
                <h2 className="text-sm font-bold text-gray-900 mb-4">Registro de donaciones</h2>
                {d.donations_log.length === 0 ? (
                    <p className="text-sm text-gray-500">No hay donaciones en publicaciones todavía.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm min-w-[640px]">
                            <thead>
                                <tr className="text-left text-[10px] uppercase text-gray-400 border-b">
                                    <th className="pb-2 pr-2">Donador</th>
                                    <th className="pb-2 pr-2">Monto</th>
                                    <th className="pb-2 pr-2">Publicación</th>
                                    <th className="pb-2">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {d.donations_log.map((row) => (
                                    <tr key={row.id}>
                                        <td className="py-3 pr-2">
                                            <div className="flex items-center gap-2">
                                                <Link href={`/perfil/${row.sender.id}`}>
                                                    {row.sender.avatar_url ? (
                                                        <img src={row.sender.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover" />
                                                    ) : (
                                                        <div className="w-9 h-9 rounded-full bg-gray-200 flex items-center justify-center text-xs font-bold text-gray-600">
                                                            {(row.sender.nickname || row.sender.full_name || '?').charAt(0)}
                                                        </div>
                                                    )}
                                                </Link>
                                                <Link href={`/perfil/${row.sender.id}`} className="font-semibold text-gray-900 hover:text-teal-700 truncate max-w-[140px]">
                                                    {(row.sender.nickname || row.sender.full_name || 'Usuario').replace(/^@/, '')}
                                                </Link>
                                            </div>
                                        </td>
                                        <td className="py-3 pr-2 tabular-nums">
                                            <span className="font-bold">{row.amount.toLocaleString('es-MX')}</span>{' '}
                                            <span className="text-xs text-gray-500">{row.currency_label}</span>
                                        </td>
                                        <td className="py-3 pr-2 text-gray-600 max-w-[200px]">
                                            <span className="line-clamp-2">{row.post.snippet}</span>
                                        </td>
                                        <td className="py-3">
                                            <div className="flex flex-wrap gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => void copyThank(row)}
                                                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                                                >
                                                    {copiedId === row.id ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                                                    Copiar agradecimiento
                                                </button>
                                                <Link
                                                    href="/mensajes"
                                                    className="inline-flex items-center gap-1 rounded-lg bg-teal-600 text-white px-2 py-1 text-xs font-bold hover:bg-teal-700"
                                                >
                                                    <MessageCircle className="w-3.5 h-3.5" /> Mensajes
                                                </Link>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}
