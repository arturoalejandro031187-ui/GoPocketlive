'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import {
    Radio, Heart, MessageCircle, Share2, ChevronLeft, ChevronRight,
    Users, Gift, Loader2, X, Phone, PhoneIncoming, Bell, Send,
    Disc3, Square, Eye, DollarSign,
} from 'lucide-react';
import { liveEventTypeMeta } from '@/lib/social/liveEventTypeMeta';
import { LiveSidebarAd } from '@/components/live/LiveSidebarAd';

// ─── Soundboard ──────────────────────────────────────────────────────────────
const SOUNDS = [
    { emoji: '👏', name: 'Aplausos' }, { emoji: '😂', name: 'Risa' },
    { emoji: '🥁', name: 'Redoble' }, { emoji: '🔔', name: 'Campana' },
    { emoji: '📯', name: 'Bocina'  }, { emoji: '🤯', name: 'Wow'     },
    { emoji: '👎', name: 'Abucheo' }, { emoji: '🎵', name: 'Intro'   },
    { emoji: '🎶', name: 'Outro'   }, { emoji: '🔄', name: 'Trans.'  },
    { emoji: '✨', name: 'Ding'    }, { emoji: '❌', name: 'Error'   },
];

type StudioTab = 'soundboard' | 'llamadas' | 'shoutouts' | 'episodios';
interface Caller   { id: string; name: string; status: 'waiting' | 'onair' | 'done'; }
interface Shoutout { id: string; name: string; msg: string; amount: number; status: 'queue' | 'read'; }

type SessionRow = {
    id: string;
    title: string | null;
    description: string | null;
    status: string;
    viewer_count: number | null;
    thumbnail_url: string | null;
    event_type: string | null;
    host_id: string | null;
};

type HostProfile = {
    display_name: string;
    avatar_url: string | null;
    nickname: string | null;
};

type ChatLine = { id: string; user: string; text: string };

export default function LiveSalaViewerPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: sessionId } = use(params);

    // General
    const [session, setSession]     = useState<SessionRow | null>(null);
    const [host, setHost]           = useState<HostProfile | null>(null);
    const [loading, setLoading]     = useState(true);
    const [liked, setLiked]         = useState(false);
    const [rightTab, setRightTab]   = useState<'chat' | 'info' | 'tools'>('chat');
    const [chatOpen, setChatOpen]   = useState(false);
    const [chatInput, setChatInput] = useState('');
    const [lines, setLines]         = useState<ChatLine[]>([]);

    // Studio tools state
    const [isRecording, setIsRecording]     = useState(false);
    const [recordTime, setRecordTime]       = useState(0);
    const [studioTab, setStudioTab]         = useState<StudioTab>('soundboard');
    const [epTitle, setEpTitle]             = useState('');
    const [callers, setCallers]             = useState<Caller[]>([]);
    const [showAddCaller, setShowAddCaller] = useState(false);
    const [callerName, setCallerName]       = useState('');
    const [shoutouts, setShoutouts]         = useState<Shoutout[]>([]);
    const [totalShoutouts, setTotal]        = useState(0);
    const [simName, setSimName]             = useState('');
    const [simMsg, setSimMsg]               = useState('');
    const shoutoutPrice = 10;

    useEffect(() => {
        let cancelled = false;
        const run = async () => {
            setLoading(true);
            const { data: row, error } = await supabase
                .from('live_sessions')
                .select('id, title, description, status, viewer_count, thumbnail_url, event_type, host_id')
                .eq('id', sessionId)
                .maybeSingle();

            if (cancelled) return;

            if (error || !row) {
                setSession(null);
                setHost(null);
                setLoading(false);
                return;
            }

            setSession(row as SessionRow);

            const hid = (row as SessionRow).host_id;
            if (hid) {
                const { data: prof } = await supabase
                    .from('profiles')
                    .select('full_name, nickname, avatar_url')
                    .eq('id', hid)
                    .maybeSingle();
                if (!cancelled && prof) {
                    setHost({
                        display_name: (prof.nickname as string) || (prof.full_name as string) || 'Anfitrión',
                        avatar_url: (prof.avatar_url as string) || null,
                        nickname: (prof.nickname as string) || null,
                    });
                }
            } else {
                setHost(null);
            }

            setLines([
                {
                    id: 'welcome',
                    user: 'GoPocket Live',
                    text: `Bienvenido a «${(row as SessionRow).title || 'Live'}». El chat en vivo se conectará aquí en una siguiente versión.`,
                },
            ]);
            setLoading(false);
        };
        void run();
        return () => {
            cancelled = true;
        };
    }, [sessionId]);

    // Recording timer
    useEffect(() => {
        if (!isRecording) return;
        const t = setInterval(() => setRecordTime(p => p + 1), 1000);
        return () => clearInterval(t);
    }, [isRecording]);

    const isLive = session?.status === 'live' || session?.status === 'active';
    const viewers = session?.viewer_count ?? 0;
    const meta = liveEventTypeMeta(session?.event_type);
    const TypeIcon = meta.Icon;

    const fmtTime = (s: number) =>
        `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

    const addCaller = () => {
        if (!callerName.trim()) return;
        setCallers(p => [...p, { id: Date.now().toString(), name: callerName.trim(), status: 'waiting' }]);
        setCallerName(''); setShowAddCaller(false);
    };
    const addShoutout = () => {
        if (!simName.trim() || !simMsg.trim()) return;
        setShoutouts(p => [...p, { id: Date.now().toString(), name: simName, msg: simMsg, amount: shoutoutPrice, status: 'queue' }]);
        setTotal(p => p + shoutoutPrice);
        setSimName(''); setSimMsg('');
    };
    const queuedShoutout = shoutouts.find(s => s.status === 'queue');

    const share = useCallback(async () => {
        const url = typeof window !== 'undefined' ? window.location.href : '';
        try {
            if (navigator.share) {
                await navigator.share({ title: session?.title || 'GoPocket Live', url });
                return;
            }
        } catch {
            /* user cancelled */
        }
        try {
            await navigator.clipboard.writeText(url);
            alert('Enlace copiado al portapapeles');
        } catch {
            /* noop */
        }
    }, [session?.title]);

    const sendLine = () => {
        const t = chatInput.trim();
        if (!t) return;
        setLines((p) => [...p, { id: String(Date.now()), user: 'Tú', text: t }]);
        setChatInput('');
    };

    if (loading) {
        return (
            <div className="min-h-[50vh] flex items-center justify-center bg-gray-50">
                <Loader2 className="w-10 h-10 text-pink-500 animate-spin" />
            </div>
        );
    }

    if (!session) {
        return (
            <div className="min-h-[50vh] flex flex-col items-center justify-center bg-gray-50 px-4 text-center">
                <Radio className="w-14 h-14 text-gray-300 mb-3" />
                <p className="text-gray-800 font-bold mb-1">No se encontró esta transmisión</p>
                <Link href="/live" className="text-pink-600 text-sm font-semibold">
                    ← Volver a transmisiones
                </Link>
            </div>
        );
    }

    const hostInitial = (host?.display_name || '?')[0]?.toUpperCase() ?? '?';

    return (
        <div className="min-h-full bg-gray-50 text-gray-900 pb-24 lg:pb-8">
            <div className="max-w-[1100px] mx-auto px-3 sm:px-4 py-4 lg:py-6">
                <div className="flex flex-col lg:flex-row lg:items-start gap-5 lg:gap-6">
                    {/* ── Columna central: barra + video + acciones + chat (móvil: chat en drawer) ── */}
                    <div className="flex-1 min-w-0 w-full max-w-[600px] lg:max-w-[600px] mx-auto space-y-3">
                        <div className="flex items-center justify-between gap-2 text-xs">
                            <Link
                                href="/live"
                                className="inline-flex items-center gap-1 text-gray-500 hover:text-pink-600 font-semibold"
                            >
                                <ChevronLeft className="w-4 h-4" />
                                Transmisiones
                            </Link>
                            <Link
                                href={`/evento/${sessionId}`}
                                className="text-pink-600 font-bold hover:underline"
                            >
                                Sala completa →
                            </Link>
                        </div>

                        {/* Barra del evento — gradiente vivo del tipo de evento */}
                        <div
                            className="rounded-2xl overflow-hidden shadow-md flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 text-white flex-wrap"
                            style={{
                                background: `linear-gradient(105deg, ${meta.color} 0%, ${meta.color}cc 60%, ${meta.color}99 100%)`,
                            }}
                        >
                            <span className="text-[11px] font-black tracking-tight opacity-95 hidden sm:inline">
                                GoPocket
                            </span>
                            <span className="text-xs font-black text-white bg-white/10 px-2 py-0.5 rounded-md border border-white/20">
                                Live
                            </span>
                            {isLive ? (
                                <span className="flex items-center gap-1 text-[10px] font-black uppercase bg-red-600 px-2 py-0.5 rounded-md shrink-0">
                                    <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                                    En vivo
                                </span>
                            ) : (
                                <span className="text-[10px] font-bold uppercase bg-white/15 px-2 py-0.5 rounded-md">Offline</span>
                            )}
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-white/90 shrink-0">
                                <Users className="w-3.5 h-3.5" />
                                {viewers.toLocaleString()}
                            </span>
                            <span className="hidden sm:flex items-center gap-1.5 min-w-0 flex-1 justify-center px-2">
                                <TypeIcon className="w-4 h-4 shrink-0 opacity-90" />
                                <span className="truncate text-xs font-bold">{session.title || 'Live'}</span>
                            </span>
                            <div className="flex items-center gap-1 ml-auto sm:ml-0">
                                <span className="sm:hidden text-[10px] font-bold truncate max-w-[100px]">{meta.label}</span>
                                <button
                                    type="button"
                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10"
                                    aria-label="Anterior"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10"
                                    aria-label="Siguiente"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void share()}
                                    className="flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20"
                                >
                                    <Share2 className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">Compartir</span>
                                </button>
                            </div>
                        </div>
                        <p className="sm:hidden text-xs font-semibold text-gray-800 truncate -mt-1 px-1">{session.title}</p>

                        {/* Video 16:9 */}
                        <div
                            className={`relative w-full aspect-video rounded-2xl overflow-hidden bg-gray-900 shadow-sm border border-gray-100 ${
                                isLive ? 'ring-2 ring-red-500/40' : ''
                            }`}
                        >
                            {session.thumbnail_url ? (
                                <img src={session.thumbnail_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gray-800 to-gray-950">
                                    <Radio className="w-16 h-16 text-gray-600" />
                                </div>
                            )}
                            {isLive && (
                                <div className="absolute bottom-3 left-3 flex items-center gap-2">
                                    <span className="flex items-center gap-1.5 bg-black/55 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg backdrop-blur-sm">
                                        <Users className="w-3.5 h-3.5" />
                                        {viewers.toLocaleString()} viewers
                                    </span>
                                </div>
                            )}
                            {!isLive && (
                                <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                    <p className="text-sm text-white font-semibold bg-black/40 px-4 py-2 rounded-xl">
                                        Esta sesión no está en vivo ahora
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Host + acciones */}
                        <div className="bg-white border border-gray-100 rounded-2xl shadow-sm p-4 flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center text-sm font-bold text-white overflow-hidden ring-2 ring-white shadow shrink-0">
                                    {host?.avatar_url ? (
                                        <img src={host.avatar_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        hostInitial
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-gray-900 truncate">
                                        @
                                        {host?.nickname ||
                                            (host?.display_name ?? 'anfitrion').replace(/\s+/g, '').toLowerCase()}
                                    </p>
                                    <div className="flex items-center gap-2 mt-0.5">
                                        {isLive && (
                                            <span className="text-[10px] font-black uppercase text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                                                En vivo
                                            </span>
                                        )}
                                        <span className="text-[11px] text-gray-400">{meta.label}</span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                                <button
                                    type="button"
                                    onClick={() => setLiked((v) => !v)}
                                    className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${
                                        liked
                                            ? 'border-pink-300 bg-pink-50 text-pink-600'
                                            : 'border-gray-200 bg-white text-gray-600 hover:border-pink-200'
                                    }`}
                                >
                                    <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                                    Llevíte
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setChatOpen(true)}
                                    className="lg:hidden flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border border-gray-200 bg-white text-gray-600"
                                >
                                    <MessageCircle className="w-4 h-4" />
                                    Chat
                                </button>
                                <button
                                    type="button"
                                    onClick={() => void share()}
                                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                                >
                                    <Share2 className="w-4 h-4" />
                                    Compartir
                                </button>
                            </div>
                        </div>

                        {/* Chat escritorio (columna centro) */}
                        <div className="hidden lg:block bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100 bg-gray-50/80">
                                <span className="text-xs font-black text-gray-700 uppercase tracking-wide flex items-center gap-2">
                                    <MessageCircle className="w-4 h-4 text-pink-500" />
                                    Chat en vivo
                                </span>
                                <span className="text-[10px] font-bold text-gray-400">{lines.length}</span>
                            </div>
                            <div className="h-56 overflow-y-auto p-3 space-y-2 text-sm">
                                {lines.map((m) => (
                                    <div key={m.id} className="flex gap-2">
                                        <div className="w-7 h-7 rounded-full bg-gray-200 shrink-0 text-[10px] font-bold flex items-center justify-center text-gray-600">
                                            {(m.user[0] || '?').toUpperCase()}
                                        </div>
                                        <div className="min-w-0">
                                            <span className="text-xs font-bold text-gray-800">{m.user}</span>
                                            <p className="text-xs text-gray-600 leading-snug">{m.text}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="p-3 border-t border-gray-100 flex gap-2">
                                <input
                                    value={chatInput}
                                    onChange={(e) => setChatInput(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && sendLine()}
                                    placeholder="Escribe un mensaje…"
                                    className="flex-1 text-sm border border-gray-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-pink-200"
                                />
                                <button
                                    type="button"
                                    onClick={sendLine}
                                    className="px-4 py-2 rounded-xl bg-pink-600 text-white text-xs font-bold"
                                >
                                    Enviar
                                </button>
                            </div>
                        </div>

                        <button
                            type="button"
                            className="w-full py-3.5 rounded-2xl text-sm font-black text-white bg-gradient-to-r from-pink-500 to-red-500 shadow-md hover:opacity-95 active:scale-[0.99] transition-transform"
                        >
                            Enviar regalo 🎁
                        </button>
                    </div>

                    {/* ── Panel derecho (solo lg): tabs claros + anuncio ── */}
                    <aside className="hidden lg:flex flex-col w-full lg:w-[280px] shrink-0 gap-3 sticky top-4 self-start">
                        <div className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden flex flex-col max-h-[calc(100dvh-5rem)]">
                            <div className="flex border-b border-gray-100">
                                {(
                                    [
                                        { id: 'chat' as const, label: 'Chat' },
                                        { id: 'info' as const, label: 'Info' },
                                        { id: 'tools' as const, label: 'Herramientas' },
                                    ] as const
                                ).map((t) => (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setRightTab(t.id)}
                                        className={`flex-1 py-2.5 text-[10px] font-black uppercase tracking-wide transition-colors ${
                                            rightTab === t.id
                                                ? 'text-pink-600 border-b-2 border-pink-500 bg-pink-50/30'
                                                : 'text-gray-400 hover:text-gray-600'
                                        }`}
                                    >
                                        {t.label}
                                    </button>
                                ))}
                            </div>
                            <div className="p-3 overflow-y-auto min-h-[200px] max-h-[42vh] text-xs text-gray-600">
                                {rightTab === 'chat' && (
                                    <p className="leading-relaxed">
                                        Vista compacta del chat. La versión conectada al chat real del live llegará en la siguiente
                                        iteración (misma API que la sala clásica).
                                    </p>
                                )}
                                {rightTab === 'info' && (
                                    <div className="space-y-2">
                                        <p className="font-bold text-gray-800">{session.title}</p>
                                        {session.description ? (
                                            <p className="text-gray-500 whitespace-pre-wrap">{session.description}</p>
                                        ) : (
                                            <p className="text-gray-400">Sin descripción.</p>
                                        )}
                                    </div>
                                )}
                                {rightTab === 'tools' && (
                                    <div className="space-y-3">
                                        {/* Sub-tabs de herramientas */}
                                        <div className="flex gap-0.5 bg-gray-100 rounded-xl p-0.5">
                                            {([['soundboard','🎛️ FX'],['llamadas','📞'],['shoutouts','💰'],['episodios','📻']] as [StudioTab,string][]).map(([id,l]) => (
                                                <button key={id} onClick={() => setStudioTab(id)}
                                                    className={`flex-1 py-1.5 text-[9px] font-bold rounded-lg transition-colors ${studioTab === id ? 'bg-white text-pink-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                                                    {l}
                                                </button>
                                            ))}
                                        </div>

                                        {/* Soundboard */}
                                        {studioTab === 'soundboard' && (<>
                                            <div className="grid grid-cols-4 gap-1">
                                                {SOUNDS.map(s => (
                                                    <button key={s.name}
                                                        className="bg-white hover:bg-pink-50 border border-gray-200 hover:border-pink-300 rounded-xl p-1.5 text-center active:scale-95 transition-all shadow-sm">
                                                        <span className="text-base block">{s.emoji}</span>
                                                        <span className="text-[8px] text-gray-500 block">{s.name}</span>
                                                    </button>
                                                ))}
                                            </div>
                                            <div>
                                                <p className="text-[10px] font-bold text-gray-400 uppercase mb-1">Título del episodio</p>
                                                <input value={epTitle} onChange={e => setEpTitle(e.target.value)}
                                                    placeholder="Ej: Episodio 42…"
                                                    className="w-full bg-gray-50 border border-gray-200 text-gray-900 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-pink-400" />
                                            </div>
                                        </>)}

                                        {/* Llamadas */}
                                        {studioTab === 'llamadas' && (<>
                                            <button onClick={() => setShowAddCaller(true)}
                                                className="w-full bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 font-bold py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors">
                                                <PhoneIncoming className="w-3.5 h-3.5" /> Recibir llamada
                                            </button>
                                            {showAddCaller && (
                                                <div className="bg-gray-50 rounded-xl p-2.5 border border-gray-200 space-y-1.5">
                                                    <input value={callerName} onChange={e => setCallerName(e.target.value)}
                                                        placeholder="Nombre del oyente"
                                                        className="w-full bg-white border border-gray-200 text-gray-900 text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-pink-400" />
                                                    <div className="flex gap-1.5">
                                                        <button onClick={addCaller} className="flex-1 bg-green-500 hover:bg-green-600 text-white font-bold py-1.5 rounded-xl text-xs">Agregar</button>
                                                        <button onClick={() => { setShowAddCaller(false); setCallerName(''); }} className="bg-gray-200 text-gray-600 px-2.5 rounded-xl text-xs">✕</button>
                                                    </div>
                                                </div>
                                            )}
                                            {callers.length === 0 && !showAddCaller && <p className="text-xs text-gray-400 text-center py-3">Sin llamadas en espera</p>}
                                            {callers.map(c => (
                                                <div key={c.id} className={`bg-white rounded-xl p-2.5 border flex items-center gap-2 shadow-sm ${c.status === 'onair' ? 'border-green-300 bg-green-50' : 'border-gray-200'}`}>
                                                    <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${c.status === 'onair' ? 'bg-green-500 animate-pulse' : 'bg-gray-100'}`}>
                                                        <Phone className={`w-3 h-3 ${c.status === 'onair' ? 'text-white' : 'text-gray-400'}`} />
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-xs font-semibold text-gray-900 truncate">{c.name}</p>
                                                        <p className="text-[10px] text-gray-400">{c.status === 'waiting' ? '⏳ Espera' : c.status === 'onair' ? '🟢 Al aire' : '✓ Fin'}</p>
                                                    </div>
                                                    {c.status === 'waiting' && <button onClick={() => setCallers(p => p.map(x => x.id === c.id ? { ...x, status: 'onair' } : x))} className="text-[10px] bg-green-500 text-white font-bold px-2 py-1 rounded-lg">Al aire</button>}
                                                    {c.status === 'onair' && <button onClick={() => setCallers(p => p.map(x => x.id === c.id ? { ...x, status: 'done' } : x))} className="text-[10px] bg-red-500 text-white font-bold px-2 py-1 rounded-lg">Cortar</button>}
                                                </div>
                                            ))}
                                        </>)}

                                        {/* Saludos de pago */}
                                        {studioTab === 'shoutouts' && (<>
                                            <div className="bg-amber-50 rounded-xl p-2.5 border border-amber-100">
                                                <p className="text-[10px] font-bold text-amber-700">💰 Saludos de pago</p>
                                                <p className="text-[10px] text-amber-600 mt-0.5">Oyentes pagan <b>${shoutoutPrice} MXN</b> para un mensaje al aire</p>
                                            </div>
                                            <div className="bg-green-50 rounded-xl p-2.5 border border-green-100 text-center">
                                                <p className="text-lg font-bold text-green-600">${totalShoutouts.toLocaleString('es-MX')}</p>
                                                <p className="text-[10px] text-gray-400">{shoutouts.length} saludos recibidos</p>
                                            </div>
                                            <div className="bg-gray-50 rounded-xl p-2.5 border border-gray-200 space-y-1.5">
                                                <input value={simName} onChange={e => setSimName(e.target.value)} placeholder="Nombre del oyente"
                                                    className="w-full bg-white border border-gray-200 text-gray-900 text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-pink-400" />
                                                <input value={simMsg} onChange={e => setSimMsg(e.target.value)} placeholder="Mensaje del saludo"
                                                    className="w-full bg-white border border-gray-200 text-gray-900 text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-pink-400" />
                                                <button onClick={addShoutout} className="w-full bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold py-1.5 rounded-xl text-xs">📢 Enviar (${shoutoutPrice})</button>
                                            </div>
                                            {shoutouts.map(s => (
                                                <div key={s.id} className={`bg-white rounded-xl p-2.5 border shadow-sm ${s.status === 'queue' ? 'border-amber-300' : 'border-gray-200 opacity-60'}`}>
                                                    <div className="flex items-center gap-1.5 mb-0.5">
                                                        <span className="text-[10px] font-bold text-amber-600">{s.name}</span>
                                                        <span className="text-[10px] font-bold text-green-500">${s.amount}</span>
                                                        {s.status === 'read' && <span className="text-[10px] text-gray-400 ml-auto">✓</span>}
                                                    </div>
                                                    <p className="text-xs text-gray-700">&quot;{s.msg}&quot;</p>
                                                    {s.status === 'queue' && <button onClick={() => setShoutouts(p => p.map(x => x.id === s.id ? { ...x, status: 'read' as const } : x))} className="text-[10px] text-green-600 hover:underline font-medium mt-1 block">Marcar leído</button>}
                                                </div>
                                            ))}
                                            {shoutouts.length === 0 && <p className="text-xs text-gray-400 text-center py-3">Sin saludos pendientes</p>}
                                        </>)}

                                        {/* Episodios */}
                                        {studioTab === 'episodios' && (
                                            <div className="flex flex-col items-center py-4 gap-3">
                                                <Disc3 className={`w-10 h-10 ${isRecording ? 'text-pink-400 animate-spin' : 'text-gray-300'}`} />
                                                <div className="text-center">
                                                    <p className="text-xs font-semibold text-gray-700">{isRecording ? `Grabando… ${fmtTime(recordTime)}` : 'Sin grabación activa'}</p>
                                                    <p className="text-[10px] text-gray-400 mt-0.5">{isRecording ? 'Se guardará al detener' : 'Inicia la grabación para crear un episodio'}</p>
                                                </div>
                                                <button onClick={() => { if (isRecording) setIsRecording(false); else { setIsRecording(true); setRecordTime(0); } }}
                                                    className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold ${isRecording ? 'bg-red-100 border border-red-200 text-red-700' : 'bg-gradient-to-r from-pink-500 to-red-500 text-white'}`}>
                                                    {isRecording ? <><Square className="w-3.5 h-3.5" /> Detener</> : <><Disc3 className="w-3.5 h-3.5" /> Grabar</>}
                                                </button>
                                                {epTitle && <div className="w-full bg-pink-50 border border-pink-100 rounded-xl p-2 text-center"><p className="text-[10px] text-pink-600 font-bold">📻 {epTitle}</p></div>}
                                                <Link href="/dashboard/grabaciones" className="text-[10px] text-pink-600 hover:underline font-medium">Ver mis grabaciones →</Link>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="rounded-2xl overflow-hidden border border-gray-100 shadow-sm bg-white">
                            <LiveSidebarAd
                                fetchContext="shell"
                                columnSlots={1}
                                className="border-0 shadow-none rounded-none"
                            />
                        </div>
                    </aside>
                </div>
            </div>

            {/* Drawer chat móvil */}
            {chatOpen ? (
                <div className="lg:hidden fixed inset-0 z-[60] flex flex-col justify-end" role="dialog" aria-modal="true">
                    <button
                        type="button"
                        className="absolute inset-0 bg-black/40"
                        aria-label="Cerrar chat"
                        onClick={() => setChatOpen(false)}
                    />
                    <div className="relative bg-white rounded-t-2xl border-t border-gray-200 shadow-2xl max-h-[70vh] flex flex-col">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                            <span className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <MessageCircle className="w-4 h-4 text-pink-500" />
                                Chat en vivo
                            </span>
                            <button
                                type="button"
                                onClick={() => setChatOpen(false)}
                                className="p-2 rounded-full hover:bg-gray-100"
                                aria-label="Cerrar"
                            >
                                <X className="w-5 h-5 text-gray-500" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-3 space-y-2 text-sm">
                            {lines.map((m) => (
                                <div key={m.id} className="flex gap-2">
                                    <div className="w-7 h-7 rounded-full bg-gray-200 shrink-0 text-[10px] font-bold flex items-center justify-center text-gray-600">
                                        {(m.user[0] || '?').toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <span className="text-xs font-bold text-gray-800">{m.user}</span>
                                        <p className="text-xs text-gray-600 leading-snug">{m.text}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="p-3 border-t border-gray-100 flex gap-2 pb-6">
                            <input
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                                placeholder="Mensaje…"
                                className="flex-1 text-sm border border-gray-200 rounded-xl px-3 py-2"
                            />
                            <button
                                type="button"
                                onClick={() => {
                                    sendLine();
                                }}
                                className="px-4 rounded-xl bg-pink-600 text-white text-xs font-bold"
                            >
                                OK
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {/* FAB móvil */}
            {!chatOpen ? (
                <button
                    type="button"
                    onClick={() => setChatOpen(true)}
                    className="lg:hidden fixed bottom-5 right-5 z-50 w-14 h-14 rounded-full bg-gray-900 text-white shadow-xl flex items-center justify-center border border-gray-700 active:scale-95"
                    aria-label="Abrir chat"
                >
                    <MessageCircle className="w-6 h-6" />
                </button>
            ) : null}
        </div>
    );
}
