'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import {
    Radio, Users, Heart, Send, ShoppingCart, Ticket, Gift,
    Sparkles, X, Share2, ChevronRight, MessageCircle, Star,
    Tv, Mic, GraduationCap, Briefcase, Music, BookOpen, Gamepad2
} from 'lucide-react';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';
import { TombolaDigital } from '@/components/sorteos/TombolaDigital';
import { DiscountRoulette } from '@/components/sorteos/DiscountRoulette';

const EVENT_TYPE_META: Record<string, { label: string; icon: any; color: string }> = {
    venta_live: { label: 'Venta Live', icon: Tv, color: '#f44336' },
    masterclass: { label: 'Masterclass', icon: GraduationCap, color: '#9c27b0' },
    servicio: { label: 'Servicio', icon: Briefcase, color: '#2196f3' },
    podcast: { label: 'Podcast', icon: Mic, color: '#ff9800' },
    concierto: { label: 'Concierto', icon: Music, color: '#e91e63' },
    rifa: { label: 'Rifa', icon: Ticket, color: '#4caf50' },
    beneficencia: { label: 'Beneficencia', icon: Heart, color: '#00bcd4' },
    streamer: { label: 'Streamer', icon: Gamepad2, color: '#673ab7' },
    despacho: { label: 'Despacho', icon: Briefcase, color: '#607d8b' },
    curso: { label: 'Curso', icon: BookOpen, color: '#ff5722' },
};

interface ChatMessage {
    id: string;
    user: string;
    text: string;
    isGift?: boolean;
    giftAmount?: number;
}

interface Product {
    id: string;
    name: string;
    price: number;
    image: string | null;
}

export default function LiveViewerPage({ params }: { params: Promise<{ id: string }> }) {
    const [session, setSession] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [isLive, setIsLive] = useState(false);
    const [viewerCount, setViewerCount] = useState(0);
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [chatInput, setChatInput] = useState('');
    const [liked, setLiked] = useState(false);
    const [showTombola, setShowTombola] = useState(false);
    const [showRoulette, setShowRoulette] = useState(false);
    const [sidebarTab, setSidebarTab] = useState<'chat' | 'products' | 'info'>('chat');
    const [products] = useState<Product[]>([
        { id: '1', name: 'Producto Destacado', price: 299, image: null },
        { id: '2', name: 'Oferta Especial', price: 149, image: null },
    ]);
    const [eventId, setEventId] = useState('');

    useEffect(() => {
        const load = async () => {
            const { id } = await params;
            setEventId(id);
            const { data } = await supabase
                .from('live_sessions')
                .select(`*, host:profiles!host_id(id, full_name, nickname, avatar_url)`)
                .eq('id', id)
                .single();

            if (data) {
                setSession(data);
                setIsLive(data.status === 'active');
                setViewerCount(data.viewer_count || 0);
                // Add welcome message
                setChatMessages([
                    { id: 'welcome', user: 'GoPocket Live', text: `Bienvenido a "${data.title}"` },
                ]);
            }
            setLoading(false);
        };
        load();
    }, [params]);

    const sendChat = () => {
        if (!chatInput.trim()) return;
        setChatMessages(prev => [...prev, {
            id: Date.now().toString(),
            user: 'Tú',
            text: chatInput,
        }]);
        setChatInput('');
    };

    const sendGift = (amount: number) => {
        setChatMessages(prev => [...prev, {
            id: Date.now().toString(),
            user: 'Tú',
            text: `Envió un regalo de $${amount} 🎁`,
            isGift: true,
            giftAmount: amount,
        }]);
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!session) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-900">
                <div className="text-center">
                    <Radio className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <h1 className="text-xl font-bold">Evento no encontrado</h1>
                    <Link href="/" className="text-red-600 text-sm mt-4 block">← Volver al inicio</Link>
                </div>
            </div>
        );
    }

    const meta = EVENT_TYPE_META[session.event_type || 'venta_live'] || EVENT_TYPE_META.venta_live;
    const TypeIcon = meta.icon;
    const isRifa = session.event_type === 'rifa';
    const isVenta = session.event_type === 'venta_live';

    // Mock participants for tombola
    const mockParticipants = [
        { id: '1', name: 'María López' },
        { id: '2', name: 'Carlos Ramírez' },
        { id: '3', name: 'Ana García' },
        { id: '4', name: 'Roberto Cruz' },
        { id: '5', name: 'Elena Martínez' },
        { id: '6', name: 'Luis Herrera' },
        { id: '7', name: 'Patricia Sánchez' },
        { id: '8', name: 'Diego Torres' },
    ];

    return (
        <div className="min-h-screen bg-gray-50 text-gray-900">
            {/* Tombola & Roulette Overlays */}
            <TombolaDigital
                participants={mockParticipants}
                isOpen={showTombola}
                onClose={() => setShowTombola(false)}
            />
            <DiscountRoulette
                isOpen={showRoulette}
                onClose={() => setShowRoulette(false)}
            />

            {/* Header */}
            <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200">
                <div className="max-w-[1800px] mx-auto flex items-center justify-between px-4 py-2">
                    <GoPocketLiveLogo size="sm" />
                    <div className="flex items-center gap-2">
                        {isLive && (
                            <span className="flex items-center gap-1.5 bg-red-50 text-red-600 text-xs font-bold px-3 py-1 rounded-full">
                                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                                {viewerCount} viendo
                            </span>
                        )}
                        <button onClick={() => setLiked(!liked)}
                            className={`p-2 rounded-lg transition-colors ${liked ? 'text-red-500' : 'text-gray-400 hover:text-gray-700'}`}>
                            <Heart className="w-5 h-5" fill={liked ? 'currentColor' : 'none'} />
                        </button>
                        <button className="p-2 rounded-lg text-gray-400 hover:text-gray-700">
                            <Share2 className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </header>

            {/* Main Layout: Video + Sidebar */}
            <div className="max-w-[1800px] mx-auto flex flex-col lg:flex-row gap-0 lg:gap-4 px-0 lg:px-4 py-0 lg:py-4">
                {/* ═══════════ VIDEO / THUMBNAIL AREA ═══════════ */}
                <div className="flex-1">
                    <div className={`relative aspect-video bg-black rounded-none lg:rounded-2xl overflow-hidden ${isLive ? 'ring-2 ring-red-500' : ''}`}>
                        {session.thumbnail_url ? (
                            <img src={session.thumbnail_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                            <div className="w-full h-full bg-gradient-to-br from-gray-900 to-gray-800 flex items-center justify-center">
                                <Radio className="w-20 h-20 text-gray-700" />
                            </div>
                        )}

                        {/* Live badge overlay */}
                        {isLive && (
                            <div className="absolute top-4 left-4 flex items-center gap-2">
                                <span className="flex items-center gap-1.5 bg-red-600 text-white text-xs font-black px-3 py-1 rounded-md shadow-lg">
                                    <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                                    EN VIVO
                                </span>
                            </div>
                        )}

                        {/* Not live overlay */}
                        {!isLive && (
                            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                <div className="text-center">
                                    <span className="text-sm text-gray-300 bg-black/50 px-4 py-2 rounded-lg">
                                        {session.status === 'scheduled' ? '⏰ Próximamente' : '📹 Repetición'}
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* Sorteo Action Buttons — floating on video */}
                        {isLive && (
                            <div className="absolute bottom-4 right-4 flex flex-col gap-2">
                                <button onClick={() => setShowTombola(true)}
                                    className="bg-amber-500/90 hover:bg-amber-500 text-black font-bold px-3 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-lg hover:scale-105 transition-transform">
                                    <Sparkles className="w-4 h-4" /> Tómbola
                                </button>
                                <button onClick={() => setShowRoulette(true)}
                                    className="bg-purple-500/90 hover:bg-purple-500 text-white font-bold px-3 py-2 rounded-lg text-xs flex items-center gap-1.5 shadow-lg hover:scale-105 transition-transform">
                                    <Gift className="w-4 h-4" /> Ruleta
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Event Info */}
                    <div className="px-4 lg:px-0 mt-4">
                        <div className="flex items-center gap-2 mb-2">
                            <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded"
                                style={{ color: meta.color, background: `${meta.color}15` }}>
                                <TypeIcon className="w-3 h-3" /> {meta.label}
                            </span>
                        </div>
                        <h1 className="text-xl font-bold mb-2 text-gray-900">{session.title}</h1>
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center text-sm font-bold">
                                {session.host?.display_name?.[0]?.toUpperCase() || '?'}
                            </div>
                            <div>
                                <p className="font-semibold text-sm">{session.host?.display_name || 'Anónimo'}</p>
                                <p className="text-xs text-gray-500">{viewerCount} espectadores · {new Date(session.created_at).toLocaleDateString('es-MX')}</p>
                            </div>
                        </div>
                        {session.description && (
                            <p className="text-sm text-gray-500 bg-gray-100 rounded-xl p-4 border border-gray-200">
                                {session.description}
                            </p>
                        )}

                        {/* Rifa CTA */}
                        {isRifa && (
                            <Link href={`/rifa/${eventId}`}
                                className="mt-4 flex items-center justify-between bg-green-50 border border-green-200 rounded-xl p-4 group hover:border-green-400 transition-colors">
                                <div className="flex items-center gap-3">
                                    <Ticket className="w-8 h-8 text-green-500" />
                                    <div>
                                        <p className="font-bold text-sm text-gray-900">Comprar Boletos de Rifa</p>
                                        <p className="text-xs text-gray-500">¡Participa por increíbles premios!</p>
                                    </div>
                                </div>
                                <ChevronRight className="w-5 h-5 text-green-500 group-hover:translate-x-1 transition-transform" />
                            </Link>
                        )}
                    </div>
                </div>

                {/* ═══════════ SIDEBAR ═══════════ */}
                <div className="w-full lg:w-96 flex-shrink-0 mt-4 lg:mt-0">
                    <div className="bg-white lg:rounded-2xl border-t lg:border border-gray-200 flex flex-col h-[500px] lg:h-[calc(100vh-6rem)] shadow-sm">
                        {/* Sidebar Tabs */}
                        <div className="flex border-b border-gray-200">
                            {(['chat', 'products', 'info'] as const).map(tab => (
                                <button key={tab} onClick={() => setSidebarTab(tab)}
                                    className={`flex-1 py-3 text-xs font-bold text-center transition-colors border-b-2 ${sidebarTab === tab
                                        ? 'border-red-500 text-gray-900'
                                        : 'border-transparent text-gray-400 hover:text-gray-600'
                                        }`}>
                                    {tab === 'chat' && <><MessageCircle className="w-3.5 h-3.5 inline mr-1" />Chat</>}
                                    {tab === 'products' && <><ShoppingCart className="w-3.5 h-3.5 inline mr-1" />Productos</>}
                                    {tab === 'info' && <><Star className="w-3.5 h-3.5 inline mr-1" />Info</>}
                                </button>
                            ))}
                        </div>

                        {/* Chat Tab */}
                        {sidebarTab === 'chat' && (
                            <>
                                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                                    {chatMessages.map(msg => (
                                        <div key={msg.id} className={`text-sm ${msg.isGift ? 'bg-amber-50 border border-amber-200 rounded-lg p-2' : ''}`}>
                                            <span className={`font-bold text-xs mr-1.5 ${msg.isGift ? 'text-amber-600' : msg.user === 'GoPocket Live' ? 'text-red-500' : 'text-blue-500'}`}>
                                                {msg.user}
                                            </span>
                                            <span className={`text-xs ${msg.isGift ? 'text-amber-700' : 'text-gray-700'}`}>
                                                {msg.text}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                {/* Gift Buttons */}
                                <div className="px-3 pb-2 flex gap-1.5">
                                    {[10, 50, 100].map(amt => (
                                        <button key={amt} onClick={() => sendGift(amt)}
                                            className="flex items-center gap-1 bg-amber-50 hover:bg-amber-100 text-amber-600 text-[10px] font-bold px-2.5 py-1.5 rounded-lg border border-amber-200 transition-colors">
                                            🎁 ${amt}
                                        </button>
                                    ))}
                                </div>

                                {/* Chat Input */}
                                <div className="p-3 border-t border-gray-200">
                                    <div className="flex gap-2">
                                        <input type="text" value={chatInput}
                                            onChange={e => setChatInput(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && sendChat()}
                                            placeholder="Escribe un mensaje..."
                                            className="flex-1 bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500" />
                                        <button onClick={sendChat}
                                            className="bg-red-600 hover:bg-red-700 p-2 rounded-lg transition-colors">
                                            <Send className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* Products Tab */}
                        {sidebarTab === 'products' && (
                            <div className="flex-1 overflow-y-auto p-3 space-y-3">
                                {isVenta && products.length > 0 ? (
                                    products.map(product => (
                                        <div key={product.id} className="bg-gray-50 rounded-xl border border-gray-200 p-3 flex items-center gap-3 group hover:border-red-300 transition-colors">
                                            <div className="w-16 h-16 rounded-lg bg-gray-200 flex items-center justify-center flex-shrink-0">
                                                <ShoppingCart className="w-6 h-6 text-gray-400" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <h4 className="text-sm font-semibold truncate text-gray-900">{product.name}</h4>
                                                <p className="text-lg font-bold text-red-600">${product.price}</p>
                                            </div>
                                            <button className="bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold px-3 py-2 rounded-lg transition-colors">
                                                Comprar
                                            </button>
                                        </div>
                                    ))
                                ) : isRifa ? (
                                    <Link href={`/rifa/${eventId}`}
                                        className="block bg-green-50 border border-green-200 rounded-xl p-4 text-center hover:border-green-400 transition-colors">
                                        <Ticket className="w-10 h-10 text-green-500 mx-auto mb-2" />
                                        <p className="font-bold text-sm text-gray-900">Comprar Boletos</p>
                                        <p className="text-xs text-gray-500 mt-1">Participa en la rifa</p>
                                    </Link>
                                ) : (
                                    <div className="text-center py-8">
                                        <ShoppingCart className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                                        <p className="text-sm text-gray-500">No hay productos disponibles</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Info Tab */}
                        {sidebarTab === 'info' && (
                            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                                <div className="bg-gray-50 rounded-xl p-4 space-y-3 border border-gray-200">
                                    <div className="flex items-center gap-2">
                                        <TypeIcon className="w-5 h-5" style={{ color: meta.color }} />
                                        <span className="font-bold text-sm text-gray-900">{meta.label}</span>
                                    </div>
                                    <div className="text-xs text-gray-500 space-y-1">
                                        <p><strong className="text-gray-700">Presentador:</strong> {session.host?.nickname || session.host?.full_name || 'Vendedor'}</p>
                                        <p><strong className="text-gray-700">Estado:</strong> {isLive ? '🔴 En Vivo' : session.status === 'scheduled' ? '⏰ Programado' : '📹 Finalizado'}</p>
                                        <p><strong className="text-gray-700">Viewers:</strong> {viewerCount}</p>
                                        <p><strong className="text-gray-700">Creado:</strong> {new Date(session.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                                    </div>
                                </div>
                                {session.description && (
                                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
                                        <h4 className="font-bold text-xs text-gray-500 mb-2">Descripción</h4>
                                        <p className="text-sm text-gray-700">{session.description}</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
