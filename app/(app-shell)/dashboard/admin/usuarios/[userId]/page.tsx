'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import {
    ArrowLeft,
    Loader2,
    Ban,
    ShieldOff,
    Coins,
    Users,
    FileDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { buildAdminPdfBlob, triggerPdfDownload, type PdfSection } from '@/lib/admin/adminUserPdf';

type Detail = {
    profile: { id: string; nickname: string | null; full_name: string | null; avatar_url?: string | null; created_at?: string };
    registration_email?: string | null;
    stats: { channel_count: number; social_followers_count: number; channel_followers_count: number };
    ban: { ban_type: string; suspend_until?: string | null; reason?: string | null } | null;
    gocoins_balance: number;
};

export default function AdminUsuarioDetallePage() {
    const params = useParams();
    const userId = String(params.userId || '').trim();

    const [token, setToken] = useState<string | null>(null);
    const [detail, setDetail] = useState<Detail | null>(null);
    const [followersSocial, setFollowersSocial] = useState<unknown[]>([]);
    const [followersChannel, setFollowersChannel] = useState<unknown[]>([]);
    const [gocoins, setGocoins] = useState<{ movements: unknown[]; balance: number; ledger_available?: boolean } | null>(null);
    const [subs, setSubs] = useState<unknown>(null);
    const [purchases, setPurchases] = useState<unknown>(null);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState<'resumen' | 'seguidores' | 'gocoins' | 'subs' | 'compras'>('resumen');

    const [suspendDays, setSuspendDays] = useState('7');
    const [banReason, setBanReason] = useState('');
    const [gocoinDelta, setGocoinDelta] = useState('');
    const [gocoinNote, setGocoinNote] = useState('');
    const [reverseEntryId, setReverseEntryId] = useState('');
    const [reverseNote, setReverseNote] = useState('');

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
        const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setToken(s?.access_token ?? null));
        return () => sub.subscription.unsubscribe();
    }, []);

    const authH = useCallback(() => {
        if (!token) return null;
        return { Authorization: `Bearer ${token}` } as Record<string, string>;
    }, [token]);

    const reloadAll = useCallback(async () => {
        const h = authH();
        if (!h || !userId) return;
        setLoading(true);
        try {
            const [d, fs, fc, gc, sb, pr] = await Promise.all([
                fetch(`/api/admin/users/${encodeURIComponent(userId)}`, { headers: h }),
                fetch(
                    `/api/admin/users/${encodeURIComponent(userId)}/followers?kind=social&pageSize=50`,
                    { headers: h },
                ),
                fetch(
                    `/api/admin/users/${encodeURIComponent(userId)}/followers?kind=channel&pageSize=50`,
                    { headers: h },
                ),
                fetch(`/api/admin/users/${encodeURIComponent(userId)}/gocoins`, { headers: h }),
                fetch(`/api/admin/users/${encodeURIComponent(userId)}/subscriptions`, { headers: h }),
                fetch(`/api/admin/users/${encodeURIComponent(userId)}/purchases`, { headers: h }),
            ]);
            const jd = await d.json().catch(() => ({}));
            if (d.ok) setDetail(jd);
            const jfs = await fs.json().catch(() => ({}));
            if (fs.ok) setFollowersSocial(Array.isArray(jfs.followers) ? jfs.followers : []);
            const jfc = await fc.json().catch(() => ({}));
            if (fc.ok) setFollowersChannel(Array.isArray(jfc.rows) ? jfc.rows : []);
            const jgc = await gc.json().catch(() => ({}));
            if (gc.ok) setGocoins(jgc);
            const jsb = await sb.json().catch(() => ({}));
            if (sb.ok) setSubs(jsb);
            const jpr = await pr.json().catch(() => ({}));
            if (pr.ok) setPurchases(jpr);
        } finally {
            setLoading(false);
        }
    }, [authH, userId]);

    useEffect(() => {
        void reloadAll();
    }, [reloadAll]);

    async function postBan(action: 'suspend' | 'permanent' | 'unban') {
        const h = authH();
        if (!h) return;
        const body: Record<string, unknown> = { action, user_id: userId };
        if (action === 'suspend') body.days = Number(suspendDays) || 7;
        if (banReason.trim()) body.reason = banReason.trim();
        const r = await fetch('/api/admin/ban-user', {
            method: 'POST',
            headers: { ...h, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
            toast.error(typeof j.error === 'string' ? j.error : 'Error');
            return;
        }
        toast.success('Sanción actualizada');
        await reloadAll();
    }

    async function postAdjust() {
        const h = authH();
        if (!h) return;
        const delta = Math.trunc(Number(gocoinDelta));
        if (!Number.isFinite(delta) || delta === 0) {
            toast.error('Indica un entero distinto de 0');
            return;
        }
        const r = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/gocoins/adjust`, {
            method: 'POST',
            headers: { ...h, 'Content-Type': 'application/json' },
            body: JSON.stringify({ delta, note: gocoinNote }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
            toast.error(typeof j.error === 'string' ? j.error : 'Error');
            return;
        }
        toast.success(`Saldo: ${j.balance}`);
        setGocoinDelta('');
        setGocoinNote('');
        await reloadAll();
    }

    async function postReverse() {
        const h = authH();
        if (!h) return;
        const id = reverseEntryId.trim();
        if (!id) {
            toast.error('Pega el ID de entrada del libro (ledger)');
            return;
        }
        const r = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/gocoins/reverse`, {
            method: 'POST',
            headers: { ...h, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ledger_entry_id: id, note: reverseNote }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) {
            toast.error(typeof j.error === 'string' ? j.error : 'Error');
            return;
        }
        toast.success('Reverso registrado');
        setReverseEntryId('');
        setReverseNote('');
        await reloadAll();
    }

    function pdfResumen() {
        if (!detail) return;
        const subtitle = `Generado ${new Date().toLocaleString('es-MX')} · Usuario ${detail.profile.id}`;
        const sections: PdfSection[] = [
            {
                heading: 'Perfil',
                lines: [
                    `Email de registro: ${detail.registration_email || '—'}`,
                    `Nickname: ${detail.profile.nickname || '—'}`,
                    `Nombre: ${detail.profile.full_name || '—'}`,
                    `Alta: ${detail.profile.created_at || '—'}`,
                ],
            },
            {
                heading: 'Estadísticas',
                lines: [
                    `Canales: ${detail.stats.channel_count}`,
                    `Seguidores (perfil): ${detail.stats.social_followers_count}`,
                    `Seguidores (canales sumados): ${detail.stats.channel_followers_count}`,
                    `GoCoins (saldo actual): ${detail.gocoins_balance}`,
                ],
            },
            {
                heading: 'Sanción',
                lines: detail.ban
                    ? [
                          `Tipo: ${detail.ban.ban_type}`,
                          `Hasta: ${detail.ban.suspend_until || '—'}`,
                          `Motivo: ${detail.ban.reason || '—'}`,
                      ]
                    : ['Sin sanción activa registrada.'],
            },
        ];
        const blob = buildAdminPdfBlob(`Usuario — ${detail.profile.nickname || detail.profile.id.slice(0, 8)}`, sections, subtitle);
        triggerPdfDownload(blob, `usuario-${detail.profile.id.slice(0, 8)}-resumen.pdf`);
    }

    function pdfGocoins() {
        if (!gocoins || !detail) return;
        const m = (gocoins.movements || []) as Array<Record<string, unknown>>;
        const lines = m.slice(0, 120).map((row) =>
            JSON.stringify({
                fecha: row.created_at,
                fuente: row.source,
                delta: row.delta_for_user,
                contra: row.counterparty_label || row.counterparty_id,
                detalle: row.detail,
            }),
        );
        const sections: PdfSection[] = [
            { heading: 'Saldo', lines: [`${gocoins.balance} GoCoins`] },
            { heading: 'Movimientos (parcial)', lines: lines.length ? lines : ['Sin movimientos'] },
        ];
        const blob = buildAdminPdfBlob(`GoCoins — ${detail.profile.id.slice(0, 8)}`, sections);
        triggerPdfDownload(blob, `gocoins-${detail.profile.id.slice(0, 8)}.pdf`);
    }

    if (!userId) return null;

    return (
        <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
            <Link
                href="/dashboard/admin/usuarios"
                className="inline-flex items-center gap-1 text-sm font-bold text-violet-700 hover:underline"
            >
                <ArrowLeft className="w-4 h-4" /> Volver al listado
            </Link>

            {loading && !detail ? (
                <div className="flex justify-center py-20">
                    <Loader2 className="w-10 h-10 animate-spin text-violet-600" />
                </div>
            ) : !detail ? (
                <p className="text-red-600 text-sm">No se pudo cargar el usuario.</p>
            ) : (
                <>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-black text-gray-900">
                                {detail.profile.nickname || detail.profile.full_name || 'Usuario'}
                            </h1>
                            {detail.registration_email ? (
                                <p className="text-sm text-gray-800 mt-1 break-all" title={detail.registration_email}>
                                    {detail.registration_email}
                                </p>
                            ) : (
                                <p className="text-xs text-gray-400 mt-1">Sin email de registro (Auth)</p>
                            )}
                            <p className="text-xs text-gray-500 font-mono mt-1">{detail.profile.id}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => pdfResumen()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-800 hover:bg-gray-50"
                        >
                            <FileDown className="w-4 h-4" /> PDF resumen
                        </button>
                    </div>

                    <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
                        {(
                            [
                                ['resumen', 'Resumen / sanción'],
                                ['seguidores', 'Seguidores'],
                                ['gocoins', 'GoCoins'],
                                ['subs', 'Suscripciones'],
                                ['compras', 'Compras tienda'],
                            ] as const
                        ).map(([k, label]) => (
                            <button
                                key={k}
                                type="button"
                                onClick={() => setTab(k)}
                                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                                    tab === k ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-700'
                                }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    {tab === 'resumen' && (
                        <div className="space-y-4">
                            <div className="grid sm:grid-cols-3 gap-3">
                                <div className="rounded-xl border bg-white p-4">
                                    <p className="text-[10px] font-bold uppercase text-gray-400">Canales</p>
                                    <p className="text-2xl font-black">{detail.stats.channel_count}</p>
                                </div>
                                <div className="rounded-xl border bg-white p-4">
                                    <p className="text-[10px] font-bold uppercase text-gray-400">Seguidores perfil</p>
                                    <p className="text-2xl font-black">{detail.stats.social_followers_count}</p>
                                </div>
                                <div className="rounded-xl border bg-white p-4">
                                    <p className="text-[10px] font-bold uppercase text-gray-400">Seguidores canales</p>
                                    <p className="text-2xl font-black">{detail.stats.channel_followers_count}</p>
                                </div>
                            </div>

                            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 space-y-3">
                                <p className="text-sm font-black text-amber-950 flex items-center gap-2">
                                    <Ban className="w-4 h-4" /> Sanciones
                                </p>
                                {detail.ban ? (
                                    <p className="text-xs text-amber-900">
                                        <strong>{detail.ban.ban_type}</strong>
                                        {detail.ban.suspend_until ? ` · hasta ${detail.ban.suspend_until}` : ''}
                                        <br />
                                        {detail.ban.reason}
                                    </p>
                                ) : (
                                    <p className="text-xs text-amber-900">Sin bloqueo activo.</p>
                                )}
                                <div className="flex flex-wrap gap-2 items-end">
                                    <label className="text-[11px] font-bold text-amber-900">
                                        Días (suspensión)
                                        <input
                                            value={suspendDays}
                                            onChange={(e) => setSuspendDays(e.target.value)}
                                            className="ml-2 w-16 rounded border px-2 py-1 text-sm"
                                        />
                                    </label>
                                    <input
                                        value={banReason}
                                        onChange={(e) => setBanReason(e.target.value)}
                                        placeholder="Motivo (opcional)"
                                        className="flex-1 min-w-[120px] rounded border px-2 py-1 text-sm"
                                    />
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => void postBan('suspend')}
                                        className="rounded-lg bg-amber-700 text-white text-xs font-bold px-3 py-2"
                                    >
                                        Suspender
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void postBan('permanent')}
                                        className="rounded-lg bg-red-700 text-white text-xs font-bold px-3 py-2"
                                    >
                                        Bloqueo permanente
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void postBan('unban')}
                                        className="rounded-lg border border-emerald-600 text-emerald-800 text-xs font-bold px-3 py-2 inline-flex items-center gap-1"
                                    >
                                        <ShieldOff className="w-3.5 h-3.5" /> Quitar sanción
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {tab === 'seguidores' && (
                        <div className="space-y-6">
                            <section>
                                <p className="text-sm font-black text-gray-800 mb-2 flex items-center gap-2">
                                    <Users className="w-4 h-4" /> Perfil (social_follows)
                                </p>
                                <ul className="text-xs space-y-1 max-h-64 overflow-y-auto border rounded-xl p-2 bg-white">
                                    {followersSocial.length === 0 ? (
                                        <li className="text-gray-500">—</li>
                                    ) : (
                                        followersSocial.map((x: unknown, i: number) => {
                                            const row = x as { follower?: { nickname?: string; id?: string }; followed_at?: string };
                                            return (
                                                <li key={i} className="flex justify-between gap-2 border-b border-gray-50 py-1">
                                                    <span>{row.follower?.nickname || row.follower?.id}</span>
                                                    <span className="text-gray-400 shrink-0">{row.followed_at}</span>
                                                </li>
                                            );
                                        })
                                    )}
                                </ul>
                            </section>
                            <section>
                                <p className="text-sm font-black text-gray-800 mb-2">Canales (channel_follows)</p>
                                <ul className="text-xs space-y-1 max-h-64 overflow-y-auto border rounded-xl p-2 bg-white">
                                    {followersChannel.length === 0 ? (
                                        <li className="text-gray-500">—</li>
                                    ) : (
                                        followersChannel.map((x: unknown, i: number) => {
                                            const row = x as {
                                                follower?: { nickname?: string; id?: string };
                                                channel?: { slug?: string; display_name?: string };
                                                followed_at?: string;
                                            };
                                            return (
                                                <li key={i} className="flex justify-between gap-2 border-b border-gray-50 py-1">
                                                    <span>
                                                        {row.follower?.nickname || row.follower?.id} →{' '}
                                                        {row.channel?.display_name || row.channel?.slug}
                                                    </span>
                                                    <span className="text-gray-400 shrink-0">{row.followed_at}</span>
                                                </li>
                                            );
                                        })
                                    )}
                                </ul>
                            </section>
                        </div>
                    )}

                    {tab === 'gocoins' && gocoins && (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-lg font-black flex items-center gap-2">
                                    <Coins className="w-6 h-6 text-teal-600" />
                                    Saldo: {gocoins.balance.toLocaleString('es-MX')} GC
                                </p>
                                <button
                                    type="button"
                                    onClick={() => pdfGocoins()}
                                    className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold"
                                >
                                    <FileDown className="w-4 h-4" /> PDF movimientos
                                </button>
                            </div>
                            {!gocoins.ledger_available && (
                                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                    Ejecuta la migración <code className="text-[10px]">20260524120000_gocoin_ledger_admin.sql</code> en Live
                                    para registrar ajustes admin en el libro.
                                </p>
                            )}
                            <div className="rounded-xl border bg-white p-4 space-y-2">
                                <p className="text-xs font-black uppercase text-gray-500">Ajuste manual</p>
                                <div className="flex flex-wrap gap-2">
                                    <input
                                        value={gocoinDelta}
                                        onChange={(e) => setGocoinDelta(e.target.value)}
                                        placeholder="Delta (+ o - entero)"
                                        className="rounded border px-2 py-1.5 text-sm w-32"
                                    />
                                    <input
                                        value={gocoinNote}
                                        onChange={(e) => setGocoinNote(e.target.value)}
                                        placeholder="Nota"
                                        className="rounded border px-2 py-1.5 text-sm flex-1 min-w-[160px]"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => void postAdjust()}
                                        className="rounded-lg bg-teal-600 text-white text-xs font-bold px-3 py-2"
                                    >
                                        Aplicar
                                    </button>
                                </div>
                            </div>
                            <div className="rounded-xl border bg-white p-4 space-y-2">
                                <p className="text-xs font-black uppercase text-gray-500">Revertir entrada del libro</p>
                                <p className="text-[11px] text-gray-600">
                                    Solo filas del libro admin (UUID en columna id de gocoin_ledger_entries), no regalos en posts.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    <input
                                        value={reverseEntryId}
                                        onChange={(e) => setReverseEntryId(e.target.value)}
                                        placeholder="UUID entrada ledger"
                                        className="rounded border px-2 py-1.5 text-sm flex-1 font-mono text-[11px]"
                                    />
                                    <input
                                        value={reverseNote}
                                        onChange={(e) => setReverseNote(e.target.value)}
                                        placeholder="Nota reverso"
                                        className="rounded border px-2 py-1.5 text-sm flex-1"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => void postReverse()}
                                        className="rounded-lg bg-gray-900 text-white text-xs font-bold px-3 py-2"
                                    >
                                        Revertir
                                    </button>
                                </div>
                            </div>
                            <ul className="text-[11px] max-h-96 overflow-y-auto border rounded-xl divide-y bg-white">
                                {(gocoins.movements || []).map((m: unknown, i: number) => {
                                    const row = m as Record<string, unknown>;
                                    return (
                                        <li key={i} className="p-2 flex justify-between gap-2">
                                            <span className="text-gray-600">{String(row.created_at)}</span>
                                            <span className="font-mono">{String(row.source)}</span>
                                            <span className={Number(row.delta_for_user) < 0 ? 'text-red-600' : 'text-emerald-700'}>
                                                {Number(row.delta_for_user) > 0 ? '+' : ''}
                                                {String(row.delta_for_user)}
                                            </span>
                                            <span className="truncate max-w-[140px] text-gray-500">
                                                {String(row.counterparty_label || row.counterparty_id || '—')}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}

                    {tab === 'subs' && subs && (
                        <div className="text-xs space-y-4">
                            <pre className="bg-gray-50 border rounded-xl p-3 overflow-x-auto whitespace-pre-wrap">
                                {JSON.stringify(subs, null, 2)}
                            </pre>
                            <button
                                type="button"
                                onClick={() => {
                                    const blob = buildAdminPdfBlob(
                                        'Suscripciones',
                                        [{ heading: 'JSON', lines: [JSON.stringify(subs, null, 2)] }],
                                        detail.profile.id,
                                    );
                                    triggerPdfDownload(blob, `suscripciones-${detail.profile.id.slice(0, 8)}.pdf`);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 font-bold"
                            >
                                <FileDown className="w-4 h-4" /> PDF
                            </button>
                        </div>
                    )}

                    {tab === 'compras' && purchases && (
                        <div className="text-xs space-y-4">
                            <pre className="bg-gray-50 border rounded-xl p-3 overflow-x-auto whitespace-pre-wrap">
                                {JSON.stringify(purchases, null, 2)}
                            </pre>
                            <button
                                type="button"
                                onClick={() => {
                                    const blob = buildAdminPdfBlob(
                                        'Compras tienda digital',
                                        [{ heading: 'JSON', lines: [JSON.stringify(purchases, null, 2)] }],
                                        detail.profile.id,
                                    );
                                    triggerPdfDownload(blob, `compras-${detail.profile.id.slice(0, 8)}.pdf`);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 font-bold"
                            >
                                <FileDown className="w-4 h-4" /> PDF
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
