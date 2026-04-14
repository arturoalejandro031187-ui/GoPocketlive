'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import {
    Megaphone, Eye, MousePointer, BarChart2, Power, CheckCircle,
    XCircle, AlertTriangle, RefreshCw, DollarSign, TrendingUp,
    Wallet, Globe, Radio, Loader2, ToggleLeft, ToggleRight,
    BadgeCheck, Clock, Heart, MessageCircle,
} from 'lucide-react';

interface Campaign {
    id: string;
    title: string;
    caption?: string;
    content_url: string;
    advertiser_name?: string;
    advertiser_id?: string;
    objective: string;
    budget_mxn: number;
    budget_spent: number;
    billing_model: string;
    approval_status: string;
    admin_note?: string;
    is_active: boolean;
    impressions: number;
    clicks: number;
    reaction_count?: number;
    comment_count?: number;
    show_in_feed: boolean;
    show_in_live_sidebar: boolean;
    created_at: string;
}

interface AdsConfig {
    auto_approve: boolean;
    billing_model: 'fixed' | 'per_impression';
    cpi: number;
}

const OBJ_LABELS: Record<string, string> = {
    impressions:     '👁️ Visibilidad',
    clicks:          '👆 Clicks',
    profile_traffic: '🧑 Perfil',
    messages:        '💬 Mensajes',
    reactions:       '❤️ Reacciones',
};

export default function AdminPublicidadPage() {
    const [campaigns, setCampaigns]     = useState<Campaign[]>([]);
    const [config, setConfig]           = useState<AdsConfig>({ auto_approve: false, billing_model: 'fixed', cpi: 0.05 });
    const [loading, setLoading]         = useState(true);
    const [saving, setSaving]           = useState(false);
    const [activeTab, setActiveTab]     = useState<'pending' | 'all'>('pending');
    const [noteModal, setNoteModal]     = useState<{ id: string; title: string } | null>(null);
    const [noteText, setNoteText]       = useState('');
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    const getToken = async () => {
        const { data } = await supabase.auth.getSession();
        return data.session?.access_token || '';
    };

    const loadData = useCallback(async () => {
        try {
            const token = await getToken();
            const res = await fetch('/api/ads/manage', { headers: { authorization: `Bearer ${token}` } });
            const data = await res.json();
            setCampaigns(data.campaigns || []);
            setConfig(data.config ?? { auto_approve: false, billing_model: 'fixed', cpi: 0.05 });
        } catch { }
        setLoading(false);
    }, []);

    useEffect(() => { loadData(); }, [loadData]);

    const postAction = async (body: Record<string, unknown>) => {
        const token = await getToken();
        const res = await fetch('/api/ads/manage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify(body),
        });
        return res.json();
    };

    const handleApprove = async (id: string) => {
        setActionLoading(id + '-approve');
        await postAction({ action: 'approve', id });
        await loadData();
        setActionLoading(null);
    };

    const handleReject = async (id: string, note?: string) => {
        setActionLoading(id + '-reject');
        await postAction({ action: 'reject', id, admin_note: note || 'No cumple con los requisitos de publicidad.' });
        await loadData();
        setActionLoading(null);
    };

    const handleNeedsRevision = async () => {
        if (!noteModal || !noteText.trim()) return;
        setActionLoading(noteModal.id + '-revision');
        await postAction({ action: 'needs_revision', id: noteModal.id, admin_note: noteText });
        setNoteModal(null);
        setNoteText('');
        await loadData();
        setActionLoading(null);
    };

    const handleFinalize = async (id: string) => {
        if (!confirm('¿Finalizar esta campaña? Se pausará de inmediato.')) return;
        setActionLoading(id + '-finalize');
        await postAction({ action: 'finalize', id });
        await loadData();
        setActionLoading(null);
    };

    const saveConfig = async (updates: Partial<AdsConfig>) => {
        setSaving(true);
        const newConfig = { ...config, ...updates };
        setConfig(newConfig as AdsConfig);
        await postAction({ action: 'set_config', ...updates });
        setSaving(false);
    };

    const ctr = (c: Campaign) => c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(1) : '0.0';
    const pct = (c: Campaign) => c.budget_mxn > 0 ? Math.min(100, ((c.budget_spent ?? 0) / c.budget_mxn) * 100) : 0;

    const pending = campaigns.filter(c => c.approval_status === 'pending');
    const allActive = campaigns.filter(c => c.approval_status === 'approved');
    const displayed = activeTab === 'pending' ? pending : allActive;

    const totalImpressions = campaigns.reduce((s, c) => s + (c.impressions || 0), 0);
    const totalClicks = campaigns.reduce((s, c) => s + (c.clicks || 0), 0);
    const totalReactions = campaigns.reduce((s, c) => s + (c.reaction_count || 0), 0);
    const totalComments = campaigns.reduce((s, c) => s + (c.comment_count || 0), 0);
    const totalSpent = campaigns.reduce((s, c) => s + (c.budget_spent || 0), 0);
    const totalBudget = campaigns.reduce((s, c) => s + (c.budget_mxn || 0), 0);

    return (
        <div className="p-6 max-w-6xl">
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <Megaphone className="w-6 h-6 text-pink-500" /> Admin Publicidad
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">Modera campañas, configura el sistema y visualiza reportes</p>
                </div>
                <button onClick={loadData} className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 transition-colors">
                    <RefreshCw className="w-4 h-4 text-gray-600" />
                </button>
            </div>

            {/* ── SECCIÓN A: Configuración ──────────────────────────────────── */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-6">
                <h2 className="text-sm font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <BadgeCheck className="w-4 h-4 text-purple-500" /> Configuración del sistema
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Auto-approve toggle */}
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                        <div>
                            <p className="text-sm font-bold text-gray-800">Aprobación automática</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                {config.auto_approve ? 'ON — Se aprueba al publicar' : 'OFF — Revisión manual requerida'}
                            </p>
                        </div>
                        <button
                            onClick={() => saveConfig({ auto_approve: !config.auto_approve })}
                            disabled={saving}
                            className="flex-shrink-0 transition-opacity disabled:opacity-50">
                            {config.auto_approve
                                ? <ToggleRight className="w-10 h-10 text-green-500" />
                                : <ToggleLeft className="w-10 h-10 text-gray-400" />}
                        </button>
                    </div>

                    {/* Billing model */}
                    <div className="p-4 bg-gray-50 rounded-xl">
                        <p className="text-sm font-bold text-gray-800 mb-2">Modelo de cobro</p>
                        <div className="grid grid-cols-2 gap-2">
                            {(['fixed', 'per_impression'] as const).map(m => (
                                <button key={m} onClick={() => saveConfig({ billing_model: m })}
                                    className={`text-xs font-bold py-2 px-3 rounded-lg transition-all ${config.billing_model === m
                                        ? 'bg-pink-600 text-white shadow'
                                        : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'}`}>
                                    {m === 'fixed' ? '💰 Presupuesto fijo' : '📊 Por impresión'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* CPI */}
                    <div className="p-4 bg-gray-50 rounded-xl">
                        <p className="text-sm font-bold text-gray-800 mb-2">Costo por impresión (CPI)</p>
                        <div className="flex items-center gap-2">
                            <span className="text-gray-400 text-sm">$</span>
                            <input
                                type="number" step="0.01" min="0.01"
                                value={config.cpi}
                                onChange={e => setConfig(prev => ({ ...prev, cpi: parseFloat(e.target.value) || 0.05 }))}
                                onBlur={e => saveConfig({ cpi: parseFloat(e.target.value) || 0.05 })}
                                disabled={config.billing_model !== 'per_impression'}
                                className="flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none disabled:opacity-40 disabled:bg-gray-100"
                            />
                            <span className="text-gray-400 text-xs">MXN/imp.</span>
                        </div>
                        {config.billing_model !== 'per_impression' && (
                            <p className="text-[10px] text-gray-400 mt-1">Activa "Por impresión" para editar.</p>
                        )}
                    </div>
                </div>
            </div>

            {/* ── STATS ────────────────────────────────────────────────────────── */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
                {[
                    { icon: Clock,        label: 'Pendientes',     val: pending.length,                  box: 'bg-amber-50',  iconC: 'text-amber-500',  valC: 'text-amber-700',  sub: 'text-amber-600' },
                    { icon: Eye,          label: 'Impresiones',    val: totalImpressions.toLocaleString(), box: 'bg-blue-50',   iconC: 'text-blue-500',   valC: 'text-blue-700',   sub: 'text-blue-600' },
                    { icon: MousePointer, label: 'Clicks',         val: totalClicks.toLocaleString(),    box: 'bg-green-50',  iconC: 'text-green-500',  valC: 'text-green-700',  sub: 'text-green-600' },
                    { icon: Heart,        label: 'Reacciones',     val: totalReactions.toLocaleString(),   box: 'bg-pink-50',   iconC: 'text-pink-500',   valC: 'text-pink-700',   sub: 'text-pink-600' },
                    { icon: MessageCircle, label: 'Comentarios',   val: totalComments.toLocaleString(),  box: 'bg-cyan-50',   iconC: 'text-cyan-500',   valC: 'text-cyan-700',   sub: 'text-cyan-600' },
                    { icon: Wallet,       label: 'Presupuesto',    val: `$${totalBudget.toFixed(0)}`,     box: 'bg-purple-50', iconC: 'text-purple-500', valC: 'text-purple-700', sub: 'text-purple-600' },
                    { icon: TrendingUp,   label: 'Gastado',        val: `$${totalSpent.toFixed(0)}`,       box: 'bg-red-50',    iconC: 'text-red-500',    valC: 'text-red-700',    sub: 'text-red-600' },
                ].map(({ icon: Icon, label, val, box, iconC, valC, sub }) => (
                    <div key={label} className={`${box} rounded-xl p-3 text-center`}>
                        <Icon className={`w-4 h-4 ${iconC} mx-auto mb-1`} />
                        <div className={`text-lg font-black ${valC}`}>{val}</div>
                        <div className={`text-[9px] ${sub} font-bold uppercase`}>{label}</div>
                    </div>
                ))}
            </div>

            {/* ── TABS ─────────────────────────────────────────────────────────── */}
            <div className="flex gap-2 mb-4">
                <button onClick={() => setActiveTab('pending')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${activeTab === 'pending'
                        ? 'bg-amber-500 text-white shadow'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                    <Clock className="w-3.5 h-3.5" /> Pendientes
                    {pending.length > 0 && <span className="bg-white/30 text-white rounded-full px-1.5 py-0.5 text-[10px] font-black">{pending.length}</span>}
                </button>
                <button onClick={() => setActiveTab('all')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${activeTab === 'all'
                        ? 'bg-green-600 text-white shadow'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                    <CheckCircle className="w-3.5 h-3.5" /> Campañas activas
                    {allActive.length > 0 && <span className="bg-white/30 text-white rounded-full px-1.5 py-0.5 text-[10px] font-black">{allActive.length}</span>}
                </button>
            </div>

            {/* ── CAMPAIGN LIST ─────────────────────────────────────────────── */}
            {loading ? (
                <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
            ) : displayed.length === 0 ? (
                <div className="text-center py-16 text-gray-400">
                    <Megaphone className="w-10 h-10 mx-auto mb-3 opacity-40" />
                    <p className="text-sm">{activeTab === 'pending' ? 'No hay campañas pendientes ✅' : 'No hay campañas activas'}</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {displayed.map(c => (
                        <div key={c.id} className="bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-md transition-all">
                            <div className="flex items-start gap-4 p-4">
                                {/* Imagen */}
                                <div className="w-24 h-24 rounded-xl overflow-hidden bg-gray-100 flex-shrink-0">
                                    <img src={c.content_url} alt={c.title} className="w-full h-full object-cover" />
                                </div>

                                {/* Info */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-2 mb-1">
                                        <div>
                                            <h3 className="text-sm font-bold text-gray-900">{c.title}</h3>
                                            <p className="text-xs text-gray-500 mt-0.5">Por: <strong>{c.advertiser_name}</strong></p>
                                            {c.caption && <p className="text-xs text-gray-400 mt-1 italic line-clamp-2">"{c.caption}"</p>}
                                        </div>
                                        <div className="flex items-center gap-1 flex-shrink-0 flex-wrap justify-end">
                                            {OBJ_LABELS[c.objective] && (
                                                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                                                    {OBJ_LABELS[c.objective]}
                                                </span>
                                            )}
                                            {c.show_in_feed && <Globe className="w-3.5 h-3.5 text-blue-400" />}
                                            {c.show_in_live_sidebar && <Radio className="w-3.5 h-3.5 text-red-400" />}
                                        </div>
                                    </div>

                                    {/* Métricas inline */}
                                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mt-2 bg-gray-50 rounded-xl p-2">
                                        {[
                                            { label: 'Impresiones', val: (c.impressions || 0).toLocaleString(), icon: Eye },
                                            { label: 'Clicks', val: (c.clicks || 0).toLocaleString(), icon: MousePointer },
                                            { label: 'Reacciones', val: (c.reaction_count ?? 0).toLocaleString(), icon: Heart },
                                            { label: 'Comentarios', val: (c.comment_count ?? 0).toLocaleString(), icon: MessageCircle },
                                            { label: 'CTR', val: `${ctr(c)}%`, icon: BarChart2 },
                                            { label: 'Presupuesto', val: `$${c.budget_mxn?.toFixed(0) ?? 0}`, icon: DollarSign },
                                            { label: 'Gastado', val: `$${(c.budget_spent ?? 0).toFixed(0)}`, icon: TrendingUp },
                                        ].map(({ label, val, icon: Icon }) => {
                                            const primary =
                                                (c.objective === 'impressions' && label === 'Impresiones') ||
                                                (c.objective === 'clicks' && label === 'Clicks') ||
                                                (c.objective === 'profile_traffic' && label === 'Clicks') ||
                                                (c.objective === 'messages' && label === 'Comentarios') ||
                                                (c.objective === 'reactions' && label === 'Reacciones');
                                            return (
                                                <div key={label} className={`text-center ${primary ? 'ring-1 ring-pink-300 bg-white rounded-lg py-0.5' : ''}`}>
                                                    <Icon className="w-3 h-3 text-gray-400 mx-auto" />
                                                    <div className="text-xs font-bold text-gray-700">{val}</div>
                                                    <div className="text-[9px] text-gray-400">{label}</div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Barra de presupuesto */}
                                    {c.budget_mxn > 0 && (
                                        <div className="mt-2">
                                            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                                <div className="h-full rounded-full transition-all"
                                                    style={{ width: `${pct(c)}%`, background: pct(c) > 80 ? '#f44336' : pct(c) > 50 ? '#ff9800' : '#4caf50' }} />
                                            </div>
                                            <p className="text-[9px] text-gray-400 mt-0.5">{pct(c).toFixed(0)}% del presupuesto usado · Modelo: {c.billing_model === 'fixed' ? 'Fijo' : 'Por impresión'}</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Botones de acción */}
                            <div className="border-t border-gray-100 px-4 py-3 bg-gray-50 flex items-center gap-2 flex-wrap">
                                {activeTab === 'pending' ? (
                                    <>
                                        <button onClick={() => handleApprove(c.id)}
                                            disabled={actionLoading === c.id + '-approve'}
                                            className="flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors">
                                            {actionLoading === c.id + '-approve' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                                            Aprobar
                                        </button>
                                        <button onClick={() => setNoteModal({ id: c.id, title: c.title })}
                                            disabled={!!actionLoading}
                                            className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors">
                                            <AlertTriangle className="w-3.5 h-3.5" /> Pedir revisión
                                        </button>
                                        <button onClick={() => handleReject(c.id)}
                                            disabled={!!actionLoading}
                                            className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors">
                                            {actionLoading === c.id + '-reject' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                                            Rechazar
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        <span className="text-[10px] text-green-600 font-bold flex items-center gap-1">
                                            <CheckCircle className="w-3 h-3" /> Activa
                                        </span>
                                        <button onClick={() => handleFinalize(c.id)}
                                            disabled={actionLoading === c.id + '-finalize'}
                                            className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-800 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors ml-auto">
                                            {actionLoading === c.id + '-finalize' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" />}
                                            Finalizar campaña
                                        </button>
                                        <button onClick={() => handleReject(c.id, 'Cancelada por el administrador.')}
                                            disabled={!!actionLoading}
                                            className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors">
                                            <XCircle className="w-3.5 h-3.5" /> Cancelar
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ── MODAL NOTAS ─────────────────────────────────────────────────── */}
            {noteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
                        <h3 className="text-base font-bold text-gray-900 mb-1">Pedir revisión</h3>
                        <p className="text-xs text-gray-500 mb-4">Campaña: <strong>{noteModal.title}</strong></p>
                        <textarea
                            value={noteText} onChange={e => setNoteText(e.target.value)} rows={4}
                            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-amber-500 outline-none resize-none mb-4"
                            placeholder="Explica al anunciante qué debe cambiar..." />
                        <div className="flex gap-2">
                            <button onClick={() => { setNoteModal(null); setNoteText(''); }}
                                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold rounded-xl transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleNeedsRevision} disabled={!noteText.trim() || !!actionLoading}
                                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold rounded-xl transition-colors disabled:opacity-50">
                                Enviar nota
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
