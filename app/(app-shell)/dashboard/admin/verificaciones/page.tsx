'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import {
    Award,
    BadgeCheck,
    Loader2,
    RefreshCw,
    Save,
    ShieldOff,
    UserCheck,
    XCircle,
} from 'lucide-react';

type TaxRates = {
    iva_no_rfc: number;
    isr_no_rfc: number;
    iva_with_rfc: number;
    isr_with_rfc: number;
};

type AppRow = {
    id: string;
    full_name: string | null;
    first_name: string | null;
    last_name: string | null;
    nickname: string | null;
    avatar_url: string | null;
    phone: string | null;
    birth_date: string | null;
    bank_name: string | null;
    clabe: string | null;
    bank_holder_name: string | null;
    rfc: string | null;
    ine_back_url: string | null;
    creator_contract_url: string | null;
    creator_contract_uploaded_at: string | null;
    creator_application_status: string | null;
    creator_application_submitted_at: string | null;
    creator_application_admin_note: string | null;
    profile_verified_at: string | null;
    content_creator_badge_at: string | null;
};

const TABS = [
    { id: 'pending', label: 'Pendientes' },
    { id: 'approved', label: 'Aprobadas' },
    { id: 'rejected', label: 'Rechazadas' },
    { id: 'all', label: 'Todas (no none)' },
] as const;

export default function AdminVerificacionesPage() {
    const [loading, setLoading] = useState(true);
    const [token, setToken] = useState<string | null>(null);
    const [tab, setTab] = useState<(typeof TABS)[number]['id']>('pending');
    const [q, setQ] = useState('');
    const [profiles, setProfiles] = useState<AppRow[]>([]);
    const [tax, setTax] = useState<TaxRates | null>(null);
    const [taxDraft, setTaxDraft] = useState<TaxRates | null>(null);
    const [savingTax, setSavingTax] = useState(false);
    const [actingId, setActingId] = useState<string | null>(null);
    const [rejectNote, setRejectNote] = useState<Record<string, string>>({});

    const loadList = useCallback(async (t: string, search: string, tok: string) => {
        const u = new URL('/api/admin/creator-applications', window.location.origin);
        u.searchParams.set('status', t);
        if (search.trim()) u.searchParams.set('q', search.trim());
        const res = await fetch(u.toString(), { headers: { authorization: `Bearer ${tok}` } });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Error al cargar solicitudes');
        setProfiles(Array.isArray(data.profiles) ? data.profiles : []);
    }, []);

    const loadTax = useCallback(async (tok: string) => {
        const res = await fetch('/api/admin/creator-tax', { headers: { authorization: `Bearer ${tok}` } });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.rates) {
            setTax(data.rates);
            setTaxDraft(data.rates);
        }
    }, []);

    useEffect(() => {
        (async () => {
            const { data: { session } } = await supabase.auth.getSession();
            setToken(session?.access_token ?? null);
            if (!session?.access_token) setLoading(false);
        })();
    }, []);

    useEffect(() => {
        if (!token) return;
        void loadTax(token);
    }, [token, loadTax]);

    useEffect(() => {
        if (!token) return;
        let c = false;
        (async () => {
            setLoading(true);
            try {
                await loadList(tab, q, token);
            } catch (e: any) {
                if (!c) alert(e?.message || 'Error');
            } finally {
                if (!c) setLoading(false);
            }
        })();
        return () => {
            c = true;
        };
    }, [tab, token, loadList, q]);

    const refresh = async () => {
        if (!token) return;
        setLoading(true);
        try {
            await loadList(tab, q, token);
        } finally {
            setLoading(false);
        }
    };

    const postAction = async (userId: string, action: string, note?: string | null) => {
        if (!token) return;
        setActingId(userId);
        try {
            const res = await fetch('/api/admin/creator-applications', {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ userId, action, note: note ?? null }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(data.error || 'Error');
                return;
            }
            await loadList(tab, q, token);
        } finally {
            setActingId(null);
        }
    };

    const saveTax = async () => {
        if (!token || !taxDraft) return;
        setSavingTax(true);
        try {
            const res = await fetch('/api/admin/creator-tax', {
                method: 'PUT',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify(taxDraft),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(data.error || 'No se pudo guardar');
                return;
            }
            setTax(data.rates);
            setTaxDraft(data.rates);
            alert('Tasas actualizadas');
        } finally {
            setSavingTax(false);
        }
    };

    if (!token && !loading) {
        return (
            <div className="p-6 max-w-3xl">
                <p className="text-gray-600">Inicia sesión para acceder al panel.</p>
            </div>
        );
    }

    return (
        <div className="p-6 max-w-5xl space-y-8">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <UserCheck className="w-7 h-7 text-purple-600" />
                    Verificaciones y creadores
                </h1>
                <p className="text-sm text-gray-600 mt-1">
                    Revisa INE, aprueba solicitudes de creador (insignia amarilla), otorga verificación azul y ajusta retenciones IVA/ISR.
                </p>
            </div>

            <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
                <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wide">Retenciones para creadores (RFC)</h2>
                <p className="text-xs text-gray-500">
                    Sin RFC válido se aplican las tasas “sin RFC”; con RFC en formato válido, las tasas “con RFC”. Los porcentajes son configurables.
                </p>
                {taxDraft ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {(
                            [
                                ['iva_no_rfc', 'IVA sin RFC %'],
                                ['isr_no_rfc', 'ISR sin RFC %'],
                                ['iva_with_rfc', 'IVA con RFC %'],
                                ['isr_with_rfc', 'ISR con RFC %'],
                            ] as const
                        ).map(([key, label]) => (
                            <div key={key}>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">{label}</label>
                                <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    step={0.5}
                                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
                                    value={taxDraft[key]}
                                    onChange={(e) =>
                                        setTaxDraft((prev) =>
                                            prev ? { ...prev, [key]: Number(e.target.value) || 0 } : prev
                                        )
                                    }
                                />
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-gray-500">Cargando tasas…</p>
                )}
                <button
                    type="button"
                    onClick={() => void saveTax()}
                    disabled={savingTax || !taxDraft}
                    className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold px-4 py-2 rounded-xl disabled:opacity-50"
                >
                    {savingTax ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Guardar tasas
                </button>
                {tax && (
                    <p className="text-xs text-gray-500">
                        Vigente: sin RFC IVA {tax.iva_no_rfc}% + ISR {tax.isr_no_rfc}% · con RFC IVA {tax.iva_with_rfc}% + ISR{' '}
                        {tax.isr_with_rfc}%
                    </p>
                )}
            </section>

            <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
                <div className="flex flex-wrap items-center gap-3 justify-between">
                    <div className="flex flex-wrap gap-2">
                        {TABS.map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setTab(t.id)}
                                className={`px-3 py-1.5 rounded-xl text-sm font-semibold transition-colors ${
                                    tab === t.id
                                        ? 'bg-purple-100 text-purple-800'
                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => void refresh()}
                        className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        Actualizar
                    </button>
                </div>
                <div className="flex gap-2">
                    <input
                        type="search"
                        placeholder="Buscar por apodo, nombre o UUID…"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-gray-200 text-sm"
                    />
                </div>

                {loading ? (
                    <div className="flex justify-center py-12">
                        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
                    </div>
                ) : profiles.length === 0 ? (
                    <p className="text-sm text-gray-500 py-8 text-center">No hay registros en esta vista.</p>
                ) : (
                    <ul className="space-y-4">
                        {profiles.map((p) => (
                            <li
                                key={p.id}
                                className="border border-gray-100 rounded-xl p-4 flex flex-col gap-3 bg-gray-50/50"
                            >
                                <div className="flex flex-wrap gap-3 items-start justify-between">
                                    <div className="flex gap-3 min-w-0">
                                        <div className="w-12 h-12 rounded-full overflow-hidden bg-gray-200 shrink-0">
                                            {p.avatar_url ? (
                                                <img src={p.avatar_url} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center text-gray-500 text-lg font-bold">
                                                    {(p.nickname || p.full_name || '?').charAt(0).toUpperCase()}
                                                </div>
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="font-bold text-gray-900 truncate">
                                                {p.full_name || [p.first_name, p.last_name].filter(Boolean).join(' ') || 'Sin nombre'}
                                            </p>
                                            <p className="text-xs text-gray-500">@{p.nickname || '—'}</p>
                                            <p className="text-[10px] text-gray-400 font-mono mt-0.5 break-all">{p.id}</p>
                                            <div className="flex flex-wrap gap-2 mt-2 text-[10px]">
                                                <span className="px-2 py-0.5 rounded-full bg-white border border-gray-200">
                                                    Solicitud: {p.creator_application_status || 'none'}
                                                </span>
                                                {p.profile_verified_at && (
                                                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 inline-flex items-center gap-1">
                                                        <BadgeCheck className="w-3 h-3" /> Verificado
                                                    </span>
                                                )}
                                                {p.content_creator_badge_at && (
                                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 inline-flex items-center gap-1">
                                                        <Award className="w-3 h-3" /> Creador
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                    <div>
                                        <p className="font-semibold text-gray-700 mb-1">INE frente</p>
                                        {p.ine_front_url ? (
                                            <a
                                                href={p.ine_front_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-blue-600 hover:underline break-all"
                                            >
                                                Ver imagen
                                            </a>
                                        ) : (
                                            <span className="text-gray-400">No subida</span>
                                        )}
                                    </div>
                                    <div>
                                        <p className="font-semibold text-gray-700 mb-1">INE reverso</p>
                                        {p.ine_back_url ? (
                                            <a
                                                href={p.ine_back_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-blue-600 hover:underline break-all"
                                            >
                                                Ver imagen
                                            </a>
                                        ) : (
                                            <span className="text-gray-400">No subida</span>
                                        )}
                                    </div>
                                    <div className="sm:col-span-2">
                                        <p className="font-semibold text-gray-700 mb-1">Contrato Firmado (PDF)</p>
                                        {p.creator_contract_url ? (
                                            <div className="flex items-center gap-2">
                                                <a
                                                    href={p.creator_contract_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-amber-600 font-bold hover:underline break-all"
                                                >
                                                    Ver Contrato Firmado
                                                </a>
                                                {p.creator_contract_uploaded_at && (
                                                    <span className="text-[10px] text-gray-400">
                                                        (Subido el {new Date(p.creator_contract_uploaded_at).toLocaleString()})
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <span className="text-red-400 font-medium">Contrato no subido</span>
                                        )}
                                    </div>
                                    <div className="sm:col-span-2 text-gray-600 space-y-0.5 pt-1 border-t border-gray-100">
                                        <p>
                                            <span className="font-semibold">Titular CLABE:</span> {p.bank_holder_name || '—'}
                                        </p>
                                        <p>
                                            <span className="font-semibold">RFC:</span> {p.rfc || '—'}
                                        </p>
                                        <p>
                                            <span className="font-semibold">Tel:</span> {p.phone || '—'}
                                        </p>
                                    </div>
                                    {p.creator_application_admin_note && (
                                        <div className="sm:col-span-2 text-amber-800 bg-amber-50 rounded-lg px-3 py-2">
                                            <span className="font-semibold">Nota admin: </span>
                                            {p.creator_application_admin_note}
                                        </div>
                                    )}
                                </div>

                                <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-200">
                                    {p.creator_application_status === 'pending' && (
                                        <>
                                            <button
                                                type="button"
                                                disabled={actingId === p.id}
                                                onClick={() => void postAction(p.id, 'approve_creator', null)}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold disabled:opacity-50"
                                            >
                                                <Award className="w-3.5 h-3.5" />
                                                Aprobar creador
                                            </button>
                                            <button
                                                type="button"
                                                disabled={actingId === p.id}
                                                onClick={() =>
                                                    void postAction(
                                                        p.id,
                                                        'reject_creator',
                                                        rejectNote[p.id] || 'Rechazado desde panel'
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
                                            >
                                                <XCircle className="w-3.5 h-3.5" />
                                                Rechazar
                                            </button>
                                            <input
                                                type="text"
                                                placeholder="Motivo rechazo (opcional)"
                                                value={rejectNote[p.id] || ''}
                                                onChange={(e) =>
                                                    setRejectNote((prev) => ({ ...prev, [p.id]: e.target.value }))
                                                }
                                                className="flex-1 min-w-[160px] px-2 py-1.5 rounded-lg border border-gray-200 text-xs"
                                            />
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        disabled={actingId === p.id}
                                        onClick={() => void postAction(p.id, 'set_verified', null)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-50"
                                    >
                                        <BadgeCheck className="w-3.5 h-3.5" />
                                        Verificado (azul)
                                    </button>
                                    <button
                                        type="button"
                                        disabled={actingId === p.id}
                                        onClick={() => void postAction(p.id, 'clear_verified', null)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 text-xs font-semibold hover:bg-gray-100 disabled:opacity-50"
                                    >
                                        <ShieldOff className="w-3.5 h-3.5" />
                                        Quitar verificado
                                    </button>
                                    <button
                                        type="button"
                                        disabled={actingId === p.id}
                                        onClick={() => void postAction(p.id, 'clear_creator_badge', null)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-200 text-amber-900 text-xs font-semibold hover:bg-amber-50 disabled:opacity-50"
                                    >
                                        Quitar insignia creador
                                    </button>
                                    <button
                                        type="button"
                                        disabled={actingId === p.id}
                                        onClick={() =>
                                            void postAction(
                                                p.id,
                                                'reset_application',
                                                'Solicitud reiniciada; el usuario puede volver a enviar.'
                                            )
                                        }
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 text-xs font-semibold hover:bg-gray-100 disabled:opacity-50"
                                    >
                                        Reiniciar solicitud
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
