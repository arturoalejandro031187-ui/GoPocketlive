'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { supabaseLive } from '@/lib/supabase/multi-client';
import Link from 'next/link';
import {
    Radio, Plus, Clock, Users, Eye, Settings, Camera, MonitorPlay,
    Tv, Mic, GraduationCap, Ticket, Heart, Gamepad2,
    Briefcase, Music, BookOpen, Zap, Play, Video,
    ChevronRight, Lock, Unlock, Calendar, StopCircle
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
    curso: { label: 'Subastas Live', icon: BookOpen, color: '#ff5722' },
};

interface LiveSession {
    id: string;
    title: string;
    status: string;
    viewer_count: number;
    started_at: string | null;
    scheduled_at: string | null;
    created_at: string;
    thumbnail_url: string | null;
    event_type: string;
    is_private: boolean;
    price: number;
}

export default function PanelTransmisionPage() {
    const [sessions, setSessions] = useState<LiveSession[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeLive, setActiveLive] = useState<LiveSession | null>(null);

    useEffect(() => {
        const load = async () => {
            const { data: userData } = await supabase.auth.getUser();
            if (!userData?.user) { window.location.href = '/login'; return; }

            const { data } = await supabaseLive
                .from('live_sessions')
                .select('*')
                .eq('host_id', userData.user.id)
                .order('created_at', { ascending: false });

            const rows: LiveSession[] = (data || []).map((s: any) => ({
                id: s.id,
                title: s.title || 'Sin título',
                status: s.status || 'draft',
                viewer_count: s.viewer_count || 0,
                started_at: s.started_at,
                scheduled_at: s.scheduled_at,
                created_at: s.created_at,
                thumbnail_url: s.thumbnail_url,
                event_type: s.event_type || 'venta_live',
                is_private: s.is_private || false,
                price: s.price || 0,
            }));

            const active = rows.find((s) => s.status === 'live');
            setActiveLive(active || null);
            setSessions(rows);
            setLoading(false);
        };
        load();
    }, []);

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    const readySessions = sessions.filter(s => s.status === 'draft' || s.status === 'scheduled');

    return (
        <div className="p-6 max-w-5xl">
            <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                <Radio className="w-6 h-6 text-red-500" /> Panel de Transmisión
            </h1>

            {/* Active Live Banner */}
            {activeLive ? (
                <div className="bg-gradient-to-r from-red-600 to-pink-600 rounded-2xl p-6 mb-6 shadow-lg relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-10 -mt-10" />
                    <div className="absolute bottom-0 left-0 w-24 h-24 bg-white/5 rounded-full -ml-8 -mb-8" />

                    <div className="flex items-center gap-2 mb-3">
                        <span className="flex items-center gap-1.5 bg-white/20 text-white text-xs font-black px-3 py-1.5 rounded-full animate-pulse">
                            <span className="w-2 h-2 bg-white rounded-full" /> EN VIVO AHORA
                        </span>
                        <span className="text-white/60 text-xs flex items-center gap-1">
                            <Users className="w-3 h-3" /> {activeLive.viewer_count} viewers
                        </span>
                    </div>

                    <h2 className="text-xl font-bold text-white mb-1">{activeLive.title}</h2>
                    <p className="text-sm text-white/60 mb-4">
                        Iniciado {activeLive.started_at ? new Date(activeLive.started_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : 'hace un momento'}
                    </p>

                    <div className="flex gap-3">
                        <Link href={`/live/${activeLive.id}`}
                            className="flex items-center gap-2 bg-white text-red-600 font-bold px-5 py-3 rounded-xl text-sm hover:bg-gray-100 transition-colors shadow-lg">
                            <MonitorPlay className="w-4 h-4" /> Ir al Control Room
                        </Link>
                        <button className="flex items-center gap-2 bg-white/20 text-white font-bold px-5 py-3 rounded-xl text-sm hover:bg-white/30 transition-colors">
                            <StopCircle className="w-4 h-4" /> Finalizar Live
                        </button>
                    </div>
                </div>
            ) : (
                /* Start Streaming CTA */
                <div className="bg-gradient-to-br from-gray-900 to-gray-800 rounded-2xl p-8 mb-6 text-center relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-full opacity-10">
                        <div className="absolute top-4 left-1/4 w-2 h-2 bg-red-500 rounded-full animate-ping" />
                        <div className="absolute top-8 right-1/3 w-1.5 h-1.5 bg-blue-500 rounded-full animate-ping" style={{ animationDelay: '0.5s' }} />
                        <div className="absolute bottom-6 left-1/3 w-1.5 h-1.5 bg-green-500 rounded-full animate-ping" style={{ animationDelay: '1s' }} />
                    </div>

                    <div className="w-20 h-20 rounded-full bg-red-600/20 flex items-center justify-center mx-auto mb-5 ring-4 ring-red-600/10">
                        <Video className="w-10 h-10 text-red-500" />
                    </div>

                    <h2 className="text-xl font-bold text-white mb-2">¿Listo para transmitir?</h2>
                    <p className="text-sm text-gray-400 mb-6 max-w-md mx-auto">
                        Inicia una transmisión en vivo para vender productos, dar una masterclass, hacer un podcast y mucho más
                    </p>

                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                        <Link href="/dashboard/crear"
                            className="inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3.5 rounded-xl text-sm transition-all hover:scale-105 shadow-lg shadow-red-600/25">
                            <Plus className="w-5 h-5" /> Crear Nuevo Evento
                        </Link>
                        {readySessions.length > 0 && (
                            <button onClick={() => document.getElementById('ready-events')?.scrollIntoView({ behavior: 'smooth' })}
                                className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white font-bold px-6 py-3.5 rounded-xl text-sm transition-colors">
                                <Play className="w-5 h-5" /> Iniciar Evento Existente
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Quick Actions */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
                {[
                    { label: 'Venta Live', icon: Tv, color: '#f44336', type: 'venta_live', href: '/dashboard/crear?type=venta_live' },
                    { label: 'Masterclass', icon: GraduationCap, color: '#9c27b0', type: 'masterclass', href: '/dashboard/crear?type=masterclass' },
                    { label: 'Podcast', icon: Mic, color: '#ff9800', type: 'podcast', href: '/dashboard/podcast' },
                    { label: 'Concierto', icon: Music, color: '#e91e63', type: 'concierto', href: '/dashboard/crear?type=concierto' },
                ].map(q => (
                    <Link key={q.type} href={q.href}
                        className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3 hover:shadow-md transition-all hover:-translate-y-0.5 group shadow-sm">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110"
                            style={{ background: `${q.color}15` }}>
                            <q.icon className="w-5 h-5" style={{ color: q.color }} />
                        </div>
                        <div>
                            <p className="text-sm font-bold text-gray-900">{q.label}</p>
                            <p className="text-[10px] text-gray-400">Crear nuevo</p>
                        </div>
                    </Link>
                ))}
            </div>

            {/* Ready to Start Events */}
            {readySessions.length > 0 && (
                <div id="ready-events" className="mb-8">
                    <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-gray-900">
                        <Zap className="w-5 h-5 text-orange-500" /> Listos para transmitir
                    </h2>
                    <div className="space-y-3">
                        {readySessions.slice(0, 5).map(session => {
                            const meta = EVENT_TYPE_META[session.event_type] || EVENT_TYPE_META.venta_live;
                            const Icon = meta.icon;

                            return (
                                <div key={session.id}
                                    className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow flex items-center gap-4">
                                    <div className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0"
                                        style={{ background: `${meta.color}15` }}>
                                        <Icon className="w-6 h-6" style={{ color: meta.color }} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-semibold text-sm text-gray-900 truncate">{session.title}</h3>
                                            {session.is_private && <Lock className="w-3 h-3 text-purple-500" />}
                                        </div>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded"
                                                style={{ color: meta.color, background: `${meta.color}20` }}>
                                                {meta.label}
                                            </span>
                                            {session.price > 0 && (
                                                <span className="text-xs font-bold text-green-600">${session.price.toLocaleString('es-MX')}</span>
                                            )}
                                            {session.scheduled_at && (
                                                <span className="text-xs text-gray-400 flex items-center gap-1">
                                                    <Calendar className="w-3 h-3" />
                                                    {new Date(session.scheduled_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        disabled={loading}
                                        onClick={async () => {
                                            if (session.status === 'scheduled' || session.status === 'draft') {
                                                try {
                                                    const { data: sessionData } = await supabase.auth.getSession();
                                                    const token = sessionData.session?.access_token;
                                                    await fetch('/api/live', {
                                                        method: 'PATCH',
                                                        headers: {
                                                            'Content-Type': 'application/json',
                                                            ...(token ? { authorization: `Bearer ${token}` } : {})
                                                        },
                                                        body: JSON.stringify({ session_id: session.id, action: 'start' }),
                                                    });
                                                } catch (err) {
                                                    console.error('Error starting session:', err);
                                                }
                                            }
                                            window.location.href = `/live/${session.id}`;
                                        }}
                                        className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition-colors shadow-sm disabled:opacity-50">
                                        <Play className="w-3.5 h-3.5" /> Iniciar Live
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Recent Broadcasts */}
            {sessions.filter((s) => s.status === 'ended' || s.status === 'live').length > 0 && (
                <div>
                    <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-gray-900">
                        <Clock className="w-5 h-5 text-gray-500" /> Transmisiones recientes
                    </h2>
                    <div className="space-y-2">
                        {sessions.filter((s) => s.status === 'ended' || s.status === 'live').slice(0, 10).map((session) => {
                            const meta = EVENT_TYPE_META[session.event_type] || EVENT_TYPE_META.venta_live;
                            const Icon = meta.icon;
                            const isLive = session.status === 'live';

                            return (
                                <Link key={session.id} href={`/live/${session.id}`}
                                    className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 p-3 hover:bg-gray-50 transition-colors group shadow-sm">
                                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${isLive ? 'bg-red-50 ring-2 ring-red-500' : ''}`}
                                        style={{ background: isLive ? undefined : `${meta.color}10` }}>
                                        {isLive ? (
                                            <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                                        ) : (
                                            <Icon className="w-4 h-4" style={{ color: meta.color }} />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h3 className="text-sm font-medium text-gray-900 truncate group-hover:text-red-500 transition-colors">
                                            {session.title}
                                        </h3>
                                        <p className="text-xs text-gray-400 flex items-center gap-2">
                                            <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {session.viewer_count}</span>
                                            <span>{session.started_at ? new Date(session.started_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) : 'Sin inicio'}</span>
                                        </p>
                                    </div>
                                    <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-gray-500" />
                                </Link>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
