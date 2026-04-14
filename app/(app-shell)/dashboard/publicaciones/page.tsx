'use client';

import { useState, useEffect } from 'react';
import { supabase, supabaseLiveBrowser } from '@/lib/supabase/client';
import Link from 'next/link';
import {
    FileText, Search, Eye, Clock, Edit, Pause, Archive, Copy, Play,
    Tv, Mic, GraduationCap, Ticket, Heart, Gamepad2, Briefcase, Music, BookOpen,
    Plus, Filter, MoreVertical, ChevronRight, Trash2
} from 'lucide-react';

const EVENT_TYPE_META: Record<string, { label: string; icon: any; color: string }> = {
    venta_live: { label: 'Venta Live', icon: Tv, color: '#f44336' },
    masterclass: { label: 'Masterclass', icon: GraduationCap, color: '#9c27b0' },
    servicio: { label: 'Servicio', icon: Briefcase, color: '#2196f3' },
    podcast: { label: 'Podcast', icon: Mic, color: '#ff9800' },
    concierto: { label: 'Concierto', icon: Music, color: '#e91e63' },
    rifa: { label: 'Rifa', icon: Ticket, color: '#4caf50' },
    beneficencia: { label: 'Beneficencia', icon: Heart, color: '#00bcd4' },
    streamer: { label: 'Streamer', icon: Gamepad2, color: '#673ab7' },
    despacho: { label: '21 Black', icon: Briefcase, color: '#607d8b' },
    curso: { label: 'Curso', icon: BookOpen, color: '#ff5722' },
};

const STATUS_LABELS: Record<string, { label: string; color: string; bg: string }> = {
    active: { label: 'Activo', color: '#4caf50', bg: '#e8f5e9' },
    draft: { label: 'Borrador', color: '#ff9800', bg: '#fff3e0' },
    ended: { label: 'Finalizado', color: '#607d8b', bg: '#eceff1' },
    cancelled: { label: 'Cancelado', color: '#f44336', bg: '#ffebee' },
    paused: { label: 'Pausado', color: '#9c27b0', bg: '#f3e5f5' },
    scheduled: { label: 'Programado', color: '#2196f3', bg: '#e3f2fd' },
};

interface Publication {
    id: string;
    title: string;
    status: string;
    event_type: string;
    viewer_count: number;
    created_at: string;
    thumbnail_url: string | null;
    price?: number;
    started_at: string | null;
    scheduled_at: string | null;
}

export default function PublicacionesPage() {
    const [items, setItems] = useState<Publication[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterType, setFilterType] = useState('all');
    const [filterStatus, setFilterStatus] = useState('all');
    const [menuOpen, setMenuOpen] = useState<string | null>(null);

    useEffect(() => {
        const load = async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData.session?.access_token;
            if (!token) { setLoading(false); return; }

            try {
                const res = await fetch('/api/events/mine', {
                    headers: { authorization: `Bearer ${token}` },
                });
                const data = await res.json();
                if (res.ok) {
                    setItems((data.events || []) as Publication[]);
                }
            } catch (err) {
                console.error('Failed to load publications:', err);
            }
            setLoading(false);
        };
        load();
    }, []);

    const handleStatusChange = async (id: string, newStatus: string) => {
        await supabaseLiveBrowser.from('live_sessions').update({ status: newStatus }).eq('id', id);
        setItems(prev => prev.map(p => p.id === id ? { ...p, status: newStatus } : p));
        setMenuOpen(null);
    };

    const filtered = items.filter(p => {
        if (filterType !== 'all' && p.event_type !== filterType) return false;
        if (filterStatus !== 'all' && p.status !== filterStatus) return false;
        if (search && !p.title.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
    });

    if (loading) {
        return (
            <div className="p-6">
                <div className="animate-pulse space-y-4">
                    <div className="h-8 bg-gray-200 rounded w-48" />
                    {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-20 bg-gray-200 rounded-xl" />)}
                </div>
            </div>
        );
    }

    return (
        <div className="p-6 max-w-5xl">
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <FileText className="w-6 h-6 text-blue-500" /> Mis Publicaciones
                </h1>
                <Link href="/dashboard/crear"
                    className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 rounded-xl text-sm transition-colors">
                    <Plus className="w-4 h-4" /> Nuevo
                </Link>
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-3 mb-6">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input value={search} onChange={e => setSearch(e.target.value)}
                        placeholder="Buscar publicaciones..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-red-200" />
                </div>
                <select value={filterType} onChange={e => setFilterType(e.target.value)}
                    className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm">
                    <option value="all">Todos los tipos</option>
                    {Object.entries(EVENT_TYPE_META).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                    ))}
                </select>
                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                    className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm">
                    <option value="all">Todos los estados</option>
                    {Object.entries(STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                    ))}
                </select>
            </div>

            <p className="text-xs text-gray-400 mb-3">{filtered.length} publicación{filtered.length !== 1 ? 'es' : ''}</p>

            {/* List */}
            {filtered.length > 0 ? (
                <div className="space-y-3">
                    {filtered.map(pub => {
                        const evMeta = EVENT_TYPE_META[pub.event_type] || EVENT_TYPE_META.venta_live;
                        const EvIcon = evMeta.icon;
                        const st = STATUS_LABELS[pub.status] || STATUS_LABELS.draft;

                        return (
                            <div key={pub.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow relative">
                                <div className="flex items-center gap-4">
                                    <div className="w-20 h-14 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                                        {pub.thumbnail_url ? (
                                            <img src={pub.thumbnail_url} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center">
                                                <EvIcon className="w-5 h-5" style={{ color: evMeta.color }} />
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <h3 className="font-semibold text-sm text-gray-900 truncate">{pub.title || 'Sin título'}</h3>
                                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                                            <span className="flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded"
                                                style={{ color: evMeta.color, background: `${evMeta.color}20` }}>
                                                <EvIcon className="w-3 h-3" /> {evMeta.label}
                                            </span>
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                                                style={{ color: st.color, background: st.bg }}>
                                                {st.label}
                                            </span>
                                            <span className="text-xs text-gray-400 flex items-center gap-1">
                                                <Eye className="w-3 h-3" /> {pub.viewer_count || 0}
                                            </span>
                                            {pub.price && pub.price > 0 && (
                                                <span className="text-xs font-bold text-green-600">${pub.price.toLocaleString('es-MX')}</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 flex-shrink-0">
                                        <span className="text-xs text-gray-400 hidden sm:block">
                                            {new Date(pub.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}
                                        </span>
                                        <div className="relative">
                                            <button onClick={() => setMenuOpen(menuOpen === pub.id ? null : pub.id)}
                                                className="p-2 hover:bg-gray-100 rounded-lg">
                                                <MoreVertical className="w-4 h-4 text-gray-500" />
                                            </button>
                                            {menuOpen === pub.id && (
                                                <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-10 py-1 w-40">
                                                    <Link href={`/live/${pub.id}`}
                                                        className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                                                        <Play className="w-3.5 h-3.5" /> Ir al Live
                                                    </Link>
                                                    {pub.status === 'active' && (
                                                        <button onClick={() => handleStatusChange(pub.id, 'paused')}
                                                            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                                                            <Pause className="w-3.5 h-3.5" /> Pausar
                                                        </button>
                                                    )}
                                                    {pub.status === 'paused' && (
                                                        <button onClick={() => handleStatusChange(pub.id, 'active')}
                                                            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                                                            <Play className="w-3.5 h-3.5" /> Reactivar
                                                        </button>
                                                    )}
                                                    <button onClick={() => handleStatusChange(pub.id, 'cancelled')}
                                                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50">
                                                        <Trash2 className="w-3.5 h-3.5" /> Cancelar
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-500">No hay publicaciones</h3>
                    <p className="text-sm text-gray-400 mt-1">Crea tu primer evento para aparecer aquí</p>
                    <Link href="/dashboard/crear"
                        className="inline-flex items-center gap-2 mt-5 bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl transition-colors">
                        <Plus className="w-5 h-5" /> Crear Evento
                    </Link>
                </div>
            )}
        </div>
    );
}
