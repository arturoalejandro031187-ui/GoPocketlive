'use client';

import { useState, useEffect, useCallback } from 'react';
import {
    Flag, Trash2, CheckCircle, XCircle, RefreshCw,
    Eye, ShieldAlert, Loader2, Ban, Clock, UserX, ShieldCheck,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

type Profile = { full_name: string | null; nickname: string | null; avatar_url: string | null };
type ReportedPost = { id: string; body: string | null; images: string[]; user_id: string; created_at: string; profiles: Profile | null };
type Report = {
    id: string;
    post_id: string;
    reporter_user_id: string;
    reason: string;
    status: 'pending' | 'reviewed' | 'dismissed';
    admin_note: string | null;
    created_at: string;
    reviewed_at: string | null;
    social_posts: ReportedPost | null;
};

function timeAgo(date: string) {
    const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (s < 60) return 'ahora';
    if (s < 3600) return `${Math.floor(s / 60)} min`;
    if (s < 86400) return `${Math.floor(s / 3600)} h`;
    return `${Math.floor(s / 86400)} d`;
}

// ── Ban Modal ───────────────────────────────────────────────────────────────
interface BanModalProps {
    userId: string;
    displayName: string;
    onClose: () => void;
    onDone: (msg: string) => void;
}

function BanModal({ userId, displayName, onClose, onDone }: BanModalProps) {
    const [mode, setMode] = useState<'choose' | 'suspend' | 'permanent'>('choose');
    const [days, setDays] = useState('3');
    const [reason, setReason] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const sendBan = async (action: 'suspend' | 'permanent' | 'unban') => {
        setLoading(true);
        setError(null);
        try {
            const { data: sess } = await supabase.auth.getSession();
            let bearer = sess.session?.access_token?.trim() || '';
            if (!bearer) {
                const { data: ref } = await supabase.auth.refreshSession();
                bearer = ref.session?.access_token?.trim() || '';
            }
            if (!bearer) throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
            const res = await fetch('/api/admin/ban-user', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${bearer}` },
                body: JSON.stringify({ action, user_id: userId, days: Number(days), reason }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Error al aplicar sanción');
            onDone(
                action === 'suspend'
                    ? `✅ Usuario suspendido por ${days} días.`
                    : action === 'permanent'
                    ? '🚫 Usuario bloqueado permanentemente.'
                    : '✅ Sanción levantada.'
            );
        } catch (e: any) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <div className="fixed inset-0 z-[400] bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="fixed inset-0 z-[401] flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">
                    {/* Header */}
                    <div className="bg-gray-900 text-white px-5 py-4">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Sanción de usuario</p>
                        <p className="font-bold text-base truncate">{displayName}</p>
                    </div>

                    <div className="p-5 space-y-4">
                        {mode === 'choose' && (
                            <>
                                <p className="text-sm text-gray-600">¿Qué acción deseas aplicar a este usuario?</p>
                                <div className="space-y-2">
                                    <button
                                        onClick={() => setMode('suspend')}
                                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 transition-colors text-left"
                                    >
                                        <Clock className="w-5 h-5 text-orange-500 shrink-0" />
                                        <div>
                                            <p className="text-sm font-bold text-orange-800">Suspender temporalmente</p>
                                            <p className="text-xs text-orange-600">El usuario no podrá acceder durante X días</p>
                                        </div>
                                    </button>
                                    <button
                                        onClick={() => setMode('permanent')}
                                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 transition-colors text-left"
                                    >
                                        <Ban className="w-5 h-5 text-red-500 shrink-0" />
                                        <div>
                                            <p className="text-sm font-bold text-red-800">Bloqueo permanente</p>
                                            <p className="text-xs text-red-600">El usuario queda bloqueado indefinidamente</p>
                                        </div>
                                    </button>
                                    <button
                                        onClick={() => sendBan('unban')}
                                        disabled={loading}
                                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-green-200 bg-green-50 hover:bg-green-100 transition-colors text-left disabled:opacity-60"
                                    >
                                        <ShieldCheck className="w-5 h-5 text-green-500 shrink-0" />
                                        <div>
                                            <p className="text-sm font-bold text-green-800">Levantar sanción</p>
                                            <p className="text-xs text-green-600">Restaurar acceso si estaba sancionado</p>
                                        </div>
                                    </button>
                                </div>
                            </>
                        )}

                        {mode === 'suspend' && (
                            <>
                                <div className="flex items-center gap-2 text-orange-700 mb-1">
                                    <Clock className="w-4 h-4" />
                                    <p className="text-sm font-bold">Suspensión temporal</p>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Número de días</label>
                                    <div className="flex items-center gap-2">
                                        {[1, 3, 7, 14, 30].map(d => (
                                            <button
                                                key={d}
                                                onClick={() => setDays(String(d))}
                                                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                                                    days === String(d)
                                                        ? 'bg-orange-500 text-white border-orange-500'
                                                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                                                }`}
                                            >
                                                {d}d
                                            </button>
                                        ))}
                                        <input
                                            type="number"
                                            min="1"
                                            max="365"
                                            value={days}
                                            onChange={e => setDays(e.target.value)}
                                            className="w-16 border border-gray-200 rounded-lg px-2 py-1 text-xs text-center outline-none focus:ring-2 focus:ring-orange-300"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Motivo (opcional)</label>
                                    <textarea
                                        rows={2}
                                        value={reason}
                                        onChange={e => setReason(e.target.value)}
                                        placeholder="Describe el motivo de la suspensión..."
                                        className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-orange-200 resize-none"
                                    />
                                </div>
                            </>
                        )}

                        {mode === 'permanent' && (
                            <>
                                <div className="flex items-center gap-2 text-red-700 mb-1">
                                    <UserX className="w-4 h-4" />
                                    <p className="text-sm font-bold">Bloqueo permanente</p>
                                </div>
                                <p className="text-xs text-gray-500 bg-red-50 border border-red-100 rounded-xl px-3 py-2">
                                    ⚠️ Esta acción bloqueará al usuario indefinidamente. Solo el administrador podrá revertirla.
                                </p>
                                <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wide">Motivo (opcional)</label>
                                    <textarea
                                        rows={2}
                                        value={reason}
                                        onChange={e => setReason(e.target.value)}
                                        placeholder="Motivo del bloqueo permanente..."
                                        className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-red-200 resize-none"
                                    />
                                </div>
                            </>
                        )}

                        {error && (
                            <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">⚠️ {error}</p>
                        )}

                        <div className="flex gap-2 pt-1">
                            <button onClick={onClose} className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold rounded-xl transition-colors">
                                Cancelar
                            </button>
                            {mode !== 'choose' && (
                                <button
                                    onClick={() => sendBan(mode)}
                                    disabled={loading}
                                    className={`flex-1 py-2.5 text-white text-sm font-bold rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2 ${
                                        mode === 'suspend' ? 'bg-orange-500 hover:bg-orange-600' : 'bg-red-600 hover:bg-red-700'
                                    }`}
                                >
                                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === 'suspend' ? <Clock className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
                                    {mode === 'suspend' ? `Suspender ${days}d` : 'Bloquear'}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}

// ── Main Page ───────────────────────────────────────────────────────────────
export default function AdminModerationPage() {
    const [reports, setReports] = useState<Report[]>([]);
    const [statusFilter, setStatusFilter] = useState<'pending' | 'reviewed' | 'dismissed'>('pending');
    const [loading, setLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [banTarget, setBanTarget] = useState<{ userId: string; displayName: string } | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    const loadReports = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            let { data: sess } = await supabase.auth.getSession();
            let access = sess.session?.access_token?.trim() || null;
            if (!access) {
                const { data: refreshed } = await supabase.auth.refreshSession();
                access = refreshed.session?.access_token?.trim() || null;
            }
            if (!access) {
                setReports([]);
                setError('Sesión no válida. Cierra sesión y vuelve a entrar.');
                return;
            }

            const fetchOnce = async (bearer: string) =>
                fetch(`/api/social/reports?status=${statusFilter}`, {
                    headers: { authorization: `Bearer ${bearer}` },
                });

            let res = await fetchOnce(access);
            if (res.status === 401) {
                const { data: refreshed } = await supabase.auth.refreshSession();
                const next = refreshed.session?.access_token?.trim();
                if (next) {
                    access = next;
                    res = await fetchOnce(next);
                }
            }

            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Error al cargar denuncias');
            setReports(data.reports || []);
        } catch (e: any) {
            setError(e.message);
            setReports([]);
        } finally {
            setLoading(false);
        }
    }, [statusFilter]);

    useEffect(() => { void loadReports(); }, [loadReports]);

    useEffect(() => {
        const { data: sub } = supabase.auth.onAuthStateChange(() => {
            void loadReports();
        });
        return () => sub.subscription.unsubscribe();
    }, [loadReports]);

    const getBearer = async (): Promise<string | null> => {
        const { data } = await supabase.auth.getSession();
        let t = data.session?.access_token?.trim() || null;
        if (!t) {
            const { data: r } = await supabase.auth.refreshSession();
            t = r.session?.access_token?.trim() || null;
        }
        return t;
    };

    const dismissReport = async (reportId: string) => {
        const bearer = await getBearer();
        if (!bearer) return;
        setActionLoading(reportId + '_dismiss');
        try {
            await fetch('/api/social/reports', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${bearer}` },
                body: JSON.stringify({ id: reportId, status: 'dismissed' }),
            });
            setReports(p => p.filter(r => r.id !== reportId));
        } finally {
            setActionLoading(null);
        }
    };

    const deletePost = async (postId: string, reportId: string) => {
        const bearer = await getBearer();
        if (!bearer) return;
        if (!confirm('¿Eliminar esta publicación? Esta acción no puede deshacerse.')) return;
        setActionLoading(reportId + '_delete');
        try {
            await fetch(`/api/social/reports?post_id=${postId}&report_id=${reportId}`, {
                method: 'DELETE',
                headers: { authorization: `Bearer ${bearer}` },
            });
            setReports(p => p.filter(r => r.id !== reportId));
        } finally {
            setActionLoading(null);
        }
    };

    const TABS: { label: string; value: 'pending' | 'reviewed' | 'dismissed'; color: string }[] = [
        { label: 'Pendientes', value: 'pending', color: 'text-orange-600 border-orange-500' },
        { label: 'Revisadas', value: 'reviewed', color: 'text-green-600 border-green-500' },
        { label: 'Descartadas', value: 'dismissed', color: 'text-gray-500 border-gray-400' },
    ];

    return (
        <div className="p-4 sm:p-6 max-w-4xl space-y-6">
            {/* Ban Modal */}
            {banTarget && (
                <BanModal
                    userId={banTarget.userId}
                    displayName={banTarget.displayName}
                    onClose={() => setBanTarget(null)}
                    onDone={(msg) => {
                        setBanTarget(null);
                        setSuccessMsg(msg);
                        setTimeout(() => setSuccessMsg(null), 4000);
                    }}
                />
            )}

            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <ShieldAlert className="w-7 h-7 text-orange-500" />
                        Moderación de Contenido
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Publicaciones denunciadas. Elimina contenido y sanciona usuarios.
                    </p>
                </div>
                <button
                    onClick={loadReports}
                    disabled={loading}
                    className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-sm rounded-xl transition-colors disabled:opacity-60"
                >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    Actualizar
                </button>
            </div>

            {/* Success toast */}
            {successMsg && (
                <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800 font-semibold">
                    {successMsg}
                </div>
            )}

            {/* Tabs */}
            <div className="flex border-b border-gray-200 gap-6">
                {TABS.map(tab => (
                    <button
                        key={tab.value}
                        onClick={() => setStatusFilter(tab.value)}
                        className={`pb-2 text-sm font-bold transition-colors border-b-2 ${
                            statusFilter === tab.value
                                ? tab.color
                                : 'text-gray-400 border-transparent hover:text-gray-600'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Error */}
            {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                    ⚠️ {error}
                </div>
            )}

            {/* Content */}
            {loading ? (
                <div className="flex items-center justify-center py-16 gap-3 text-gray-400">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span className="text-sm font-medium">Cargando denuncias...</span>
                </div>
            ) : error ? null : reports.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                    <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center mb-4">
                        <CheckCircle className="w-8 h-8 text-green-400" />
                    </div>
                    <p className="text-gray-600 font-semibold">
                        No hay denuncias {statusFilter === 'pending' ? 'pendientes' : statusFilter === 'reviewed' ? 'revisadas' : 'descartadas'}
                    </p>
                    <p className="text-gray-400 text-sm mt-1">¡Todo está en orden!</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {reports.map(report => {
                        const post = report.social_posts;
                        const isDeleting = actionLoading === report.id + '_delete';
                        const isDismissing = actionLoading === report.id + '_dismiss';
                        const authorName = post?.profiles?.nickname || post?.profiles?.full_name || 'Usuario';

                        return (
                            <div
                                key={report.id}
                                className="rounded-2xl border border-orange-100 bg-white shadow-sm overflow-hidden"
                            >
                                {/* Report header */}
                                <div className="bg-orange-50 px-4 py-3 flex items-start justify-between gap-3 border-b border-orange-100">
                                    <div className="flex items-center gap-2 flex-1 min-w-0">
                                        <Flag className="w-4 h-4 text-orange-500 shrink-0" />
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-orange-700 truncate">
                                                Motivo: {report.reason}
                                            </p>
                                            <p className="text-[11px] text-orange-500 mt-0.5">
                                                Denunciado hace {timeAgo(report.created_at)} · ID: {report.id.slice(0, 8)}…
                                            </p>
                                        </div>
                                    </div>
                                    <span className={`shrink-0 text-[10px] font-black uppercase tracking-widest px-2 py-1 rounded-full ${
                                        report.status === 'pending' ? 'bg-orange-100 text-orange-700' :
                                        report.status === 'reviewed' ? 'bg-green-100 text-green-700' :
                                        'bg-gray-100 text-gray-500'
                                    }`}>
                                        {report.status === 'pending' ? 'Pendiente' : report.status === 'reviewed' ? 'Revisada' : 'Descartada'}
                                    </span>
                                </div>

                                {/* Post content */}
                                <div className="px-4 py-3">
                                    {post ? (
                                        <div className="space-y-2">
                                            <div className="flex items-center gap-2">
                                                {post.profiles?.avatar_url && (
                                                    <img src={post.profiles.avatar_url} alt="" className="w-7 h-7 rounded-full object-cover" />
                                                )}
                                                <div>
                                                    <p className="text-xs font-bold text-gray-800">{authorName}</p>
                                                    <p className="text-[10px] text-gray-400">{timeAgo(post.created_at)}</p>
                                                </div>
                                            </div>
                                            {post.body && (
                                                <p className="text-sm text-gray-700 bg-gray-50 rounded-lg px-3 py-2 whitespace-pre-wrap border border-gray-100">
                                                    {post.body}
                                                </p>
                                            )}
                                            {post.images && post.images.length > 0 && (
                                                <div className="flex gap-2 flex-wrap">
                                                    {post.images.slice(0, 3).map((url, i) => {
                                                        const isVideo = url.match(/\.(mp4|webm|m3u8)(\?.*)?$/i);
                                                        return (
                                                            <div key={i} className="relative group h-24 w-auto min-w-[6rem] max-w-sm">
                                                                {isVideo ? (
                                                                    <video 
                                                                        src={url} 
                                                                        className="h-full w-full object-cover rounded-lg border border-gray-100 bg-black" 
                                                                        controls
                                                                    />
                                                                ) : (
                                                                    <a href={url} target="_blank" rel="noopener noreferrer">
                                                                        <img src={url} alt="" className="h-full w-24 object-cover rounded-lg border border-gray-100 hover:opacity-90 transition-opacity" />
                                                                    </a>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <p className="text-sm text-gray-400 italic">La publicación ya no existe (fue eliminada).</p>
                                    )}
                                </div>

                                {/* Actions */}
                                {report.status === 'pending' && (
                                    <div className="px-4 py-3 border-t border-gray-50 bg-gray-50/50 flex flex-wrap gap-2">
                                        {/* Left: User actions */}
                                        {post && (
                                            <div className="flex flex-wrap gap-2 flex-1">
                                                <a
                                                    href={`/perfil/${post.profiles?.nickname?.replace(/^@+/, '') || post.user_id}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 transition-colors"
                                                >
                                                    <Eye className="w-3.5 h-3.5" /> Ver perfil
                                                </a>
                                                <button
                                                    onClick={() => setBanTarget({ userId: post.user_id, displayName: authorName })}
                                                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                                                >
                                                    <Ban className="w-3.5 h-3.5 text-red-500" /> Sancionar usuario
                                                </button>
                                            </div>
                                        )}
                                        {/* Right: Report actions */}
                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                onClick={() => dismissReport(report.id)}
                                                disabled={!!actionLoading}
                                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-60"
                                            >
                                                {isDismissing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                                                Descartar
                                            </button>
                                            {post && (
                                                <button
                                                    onClick={() => deletePost(post.id, report.id)}
                                                    disabled={!!actionLoading}
                                                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-500 hover:bg-red-600 rounded-lg transition-colors disabled:opacity-60"
                                                >
                                                    {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                                    Eliminar publicación
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
