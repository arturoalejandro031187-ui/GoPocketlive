'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { supabaseLive } from '@/lib/supabase/multi-client';
import Link from 'next/link';
import {
    Radio, Play, Users, Eye, Clock, Settings, Plus, Lock, Unlock,
    Tv, Mic, GraduationCap, Ticket, Heart, Gamepad2, Briefcase, Music, BookOpen,
    Video, MonitorPlay, ChevronRight, Zap, BarChart3, Calendar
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

interface LiveEvent {
    id: string;
    title: string;
    status: string;
    event_type: string;
    viewer_count: number;
    created_at: string;
    thumbnail_url: string | null;
    is_private: boolean;
    price: number;
    started_at: string | null;
    scheduled_at: string | null;
    max_participants: number | null;
}

export default function LivesPanelPage() {
    const [events, setEvents] = useState<LiveEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState<'all' | 'live' | 'scheduled' | 'private'>('all');
    const [stats, setStats] = useState({ total: 0, live: 0, scheduled: 0, private: 0, totalViewers: 0 });

    useEffect(() => {
        const load = async () => {
            const { data: userData } = await supabase.auth.getUser();
            if (!userData?.user) return;

            const { data } = await supabaseLive
                .from('live_sessions')
                .select('*')
                .eq('host_id', userData.user.id)
                .order('created_at', { ascending: false });

            const rows: LiveEvent[] = (data || []).map((s: any) => ({
                id: s.id,
                title: s.title || 'Sin título',
                status: s.status || 'draft',
                event_type: s.event_type || 'venta_live',
                viewer_count: s.viewer_count || 0,
                created_at: s.created_at,
                thumbnail_url: s.thumbnail_url,
                is_private: s.is_private || false,
                price: s.price || 0,
                started_at: s.started_at,
                scheduled_at: s.scheduled_at,
                max_participants: s.max_participants,
            }));

            setEvents(rows);
            setStats({
                total: rows.length,
                live: rows.filter(e => e.status === 'active').length,
                scheduled: rows.filter(e => e.status === 'scheduled').length,
                private: rows.filter(e => e.is_private).length,
                totalViewers: rows.reduce((s, e) => s + e.viewer_count, 0),
            });
            setLoading(false);
        };
        load();
    }, []);

    const filtered = events.filter(e => {
        if (tab === 'live') return e.status === 'active';
        if (tab === 'scheduled') return e.status === 'scheduled';
        if (tab === 'private') return e.is_private;
        return true;
    });

    if (loading) {
        return <div className="p-6"><div className="animate-pulse space-y-4"><div className="h-8 bg-gray-200 rounded w-48" /><div className="grid grid-cols-4 gap-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 bg-gray-200 rounded-xl" />)}</div>{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 bg-gray-200 rounded-xl" />)}</div></div>;
    }

    return (
        <div className="p-6 max-w-5xl">
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <Radio className="w-6 h-6 text-red-500" /> Panel de Lives
                </h1>
                <Link href="/dashboard/crear"
                    className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 rounded-xl text-sm transition-colors">
                    <Plus className="w-4 h-4" /> Nuevo Live
                </Link>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
                {[
                    { label: 'Total', value: stats.total, icon: BarChart3, color: 'text-blue-500', bg: 'bg-blue-50' },
                    { label: 'En vivo', value: stats.live, icon: Zap, color: 'text-red-500', bg: 'bg-red-50' },
                    { label: 'Programados', value: stats.scheduled, icon: Calendar, color: 'text-orange-500', bg: 'bg-orange-50' },
                    { label: 'Privados', value: stats.private, icon: Lock, color: 'text-purple-500', bg: 'bg-purple-50' },
                    { label: 'Viewers', value: stats.totalViewers, icon: Users, color: 'text-green-500', bg: 'bg-green-50' },
                ].map((s, i) => (
                    <div key={i} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                        <div className="flex items-center gap-2">
                            <div className={`w-8 h-8 rounded-lg ${s.bg} flex items-center justify-center`}>
                                <s.icon className={`w-4 h-4 ${s.color}`} />
                            </div>
                            <div>
                                <p className="text-lg font-bold text-gray-900">{s.value}</p>
                                <p className="text-[10px] text-gray-500">{s.label}</p>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Tabs */}
            <div className="flex gap-2 mb-6 overflow-x-auto">
                {[
                    { id: 'all' as const, label: 'Todos', count: stats.total },
                    { id: 'live' as const, label: 'En vivo', count: stats.live },
                    { id: 'scheduled' as const, label: 'Programados', count: stats.scheduled },
                    { id: 'private' as const, label: 'Privados', count: stats.private },
                ].map(t => (
                    <button key={t.id} onClick={() => setTab(t.id)}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${tab === t.id ? 'bg-red-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                        {t.label}
                        <span className={`text-xs px-1.5 py-0.5 rounded-full ${tab === t.id ? 'bg-white/20' : 'bg-gray-100'}`}>{t.count}</span>
                    </button>
                ))}
            </div>

            {/* Events */}
            {filtered.length > 0 ? (
                <div className="space-y-3">
                    {filtered.map(ev => {
                        const meta = EVENT_TYPE_META[ev.event_type] || EVENT_TYPE_META.venta_live;
                        const Icon = meta.icon;
                        const isLive = ev.status === 'active';

                        return (
                            <div key={ev.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-center gap-4">
                                    <div className={`w-24 h-16 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0 relative ${isLive ? 'ring-2 ring-red-500' : ''}`}>
                                        {ev.thumbnail_url ? (
                                            <img src={ev.thumbnail_url} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center">
                                                <Icon className="w-5 h-5" style={{ color: meta.color }} />
                                            </div>
                                        )}
                                        {isLive && (
                                            <span className="absolute top-1 left-1 flex items-center gap-0.5 bg-red-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded">
                                                <span className="w-1 h-1 bg-white rounded-full animate-pulse" /> LIVE
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <h3 className="font-semibold text-sm text-gray-900 truncate">{ev.title}</h3>
                                            {ev.is_private && <Lock className="w-3 h-3 text-purple-500 flex-shrink-0" />}
                                        </div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded"
                                                style={{ color: meta.color, background: `${meta.color}20` }}>
                                                <Icon className="w-3 h-3" /> {meta.label}
                                            </span>
                                            <span className="text-xs text-gray-400 flex items-center gap-1">
                                                <Eye className="w-3 h-3" /> {ev.viewer_count}
                                            </span>
                                            {ev.price > 0 && (
                                                <span className="text-xs font-bold text-green-600">${ev.price.toLocaleString('es-MX')}</span>
                                            )}
                                            {ev.max_participants && (
                                                <span className="text-xs text-gray-400 flex items-center gap-1">
                                                    <Users className="w-3 h-3" /> máx. {ev.max_participants}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        {isLive ? (
                                            <Link href={`/live/${ev.id}`}
                                                className="flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white font-bold px-3 py-2 rounded-lg text-xs transition-colors">
                                                <MonitorPlay className="w-3.5 h-3.5" /> Control
                                            </Link>
                                        ) : (
                                            <Link href={`/live/${ev.id}`}
                                                className="flex items-center gap-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium px-3 py-2 rounded-lg text-xs transition-colors">
                                                <Play className="w-3.5 h-3.5" /> Iniciar
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <Video className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-500">No hay lives{tab !== 'all' ? ` ${tab === 'live' ? 'en vivo' : tab === 'scheduled' ? 'programados' : 'privados'}` : ''}</h3>
                    <p className="text-sm text-gray-400 mt-1">Crea un evento y empieza a transmitir</p>
                    <Link href="/dashboard/crear"
                        className="inline-flex items-center gap-2 mt-5 bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl transition-colors">
                        <Plus className="w-5 h-5" /> Crear Live
                    </Link>
                </div>
            )}
        </div>
    );
}
