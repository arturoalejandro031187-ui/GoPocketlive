'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import {
    ArrowLeft, Play, Clock, Users, Calendar, MapPin, Shield, CreditCard,
    MessageCircle, Send, Star, Heart, Share2, ShoppingCart, UserPlus,
    ChevronLeft, ChevronRight, Radio, Eye, Tv, Mic, GraduationCap,
    Ticket, Gamepad2, Briefcase, Music, BookOpen, CheckCircle2, Banknote,
    Smartphone, Building2, Tag
} from 'lucide-react';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';

// ═══════════════════════════════════════════════════════════════════════════════
// Event Detail / Listing Page — Full product-style listing for live events
// Shows: Gallery, Description, Price, Payment Methods, Q&A, Host Info
// ═══════════════════════════════════════════════════════════════════════════════

const EVENT_TYPE_META: Record<string, { label: string; icon: any; color: string; emoji: string }> = {
    venta_live: { label: 'Venta Live', icon: Tv, color: '#f44336', emoji: '🛒' },
    masterclass: { label: 'Masterclass', icon: GraduationCap, color: '#9c27b0', emoji: '🎓' },
    servicio: { label: 'Servicio', icon: Briefcase, color: '#2196f3', emoji: '💼' },
    podcast: { label: 'Podcast', icon: Mic, color: '#ff9800', emoji: '🎙️' },
    concierto: { label: 'Concierto', icon: Music, color: '#e91e63', emoji: '🎵' },
    rifa: { label: 'Rifa', icon: Ticket, color: '#4caf50', emoji: '🎰' },
    beneficencia: { label: 'Beneficencia', icon: Heart, color: '#00bcd4', emoji: '❤️' },
    streamer: { label: 'Streamer', icon: Gamepad2, color: '#673ab7', emoji: '🎮' },
    despacho: { label: 'Despacho', icon: Briefcase, color: '#607d8b', emoji: '⚖️' },
    curso: { label: 'Curso', icon: BookOpen, color: '#ff5722', emoji: '📚' },
};

const PAYMENT_METHODS = [
    { name: 'Tarjeta de Crédito/Débito', icon: CreditCard, desc: 'Visa, Mastercard, AMEX' },
    { name: 'Transferencia SPEI', icon: Building2, desc: 'Pago inmediato' },
    { name: 'Efectivo (OXXO)', icon: Banknote, desc: 'Paga en OXXO' },
    { name: 'PocketCash', icon: Smartphone, desc: 'Saldo disponible' },
];

export default function EventDetailPage() {
    const { id } = useParams();
    const [event, setEvent] = useState<any>(null);
    const [host, setHost] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [currentImage, setCurrentImage] = useState(0);
    const [question, setQuestion] = useState('');
    const [questions, setQuestions] = useState<{ text: string; time: string; user: string; answer: string | null }[]>([]);
    const [liked, setLiked] = useState(false);
    const [user, setUser] = useState<any>(null);
    const [showEmojis, setShowEmojis] = useState(false);
    const [contactWarning, setContactWarning] = useState('');
    const [cartAdded, setCartAdded] = useState(false);
    const [following, setFollowing] = useState(false);

    const QA_EMOJIS = ['😊', '🤔', '👍', '❤️', '🙏', '🎉', '💯', '🔥', '👀', '😍', '💰', '⭐', '✅', '🛒', '📦', '🎁', '👏', '💪', '🙌', '😎'];

    useEffect(() => {
        supabase.auth.getUser().then(({ data }) => setUser(data?.user || null));
    }, []);

    useEffect(() => {
        const load = async () => {
            try {
                const res = await fetch(`/api/events/${id}`);
                const data = await res.json();
                if (res.ok) {
                    setEvent(data.event);
                    setHost(data.host);
                }
            } catch (err) {
                console.error('Failed to load event:', err);
            }
            setLoading(false);
        };
        if (id) load();
    }, [id]);

    // Check follow status
    useEffect(() => {
        if (!id || !user) return;
        supabase.auth.getSession().then(({ data }) => {
            const token = data.session?.access_token;
            if (!token) return;
            fetch(`/api/follow?seller_id=${(event as any)?.host_id || ''}`, {
                headers: { authorization: `Bearer ${token}` },
            }).then(r => r.json()).then(d => setFollowing(d.following)).catch(() => { });
        });
    }, [user, event]);

    const toggleFollow = async () => {
        if (!event?.host_id) return;
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) { alert('Inicia sesión para seguir'); return; }
        try {
            const res = await fetch('/api/follow', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                body: JSON.stringify({ seller_id: event.host_id }),
            });
            const data = await res.json();
            if (res.ok) setFollowing(data.following);
        } catch { }
    };

    // Load existing questions
    useEffect(() => {
        if (!id) return;
        fetch(`/api/questions?event_id=${id}`)
            .then(r => r.json())
            .then(data => {
                if (data.questions) {
                    setQuestions(data.questions.map((q: any) => ({
                        text: q.text,
                        time: new Date(q.created_at).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
                        user: q.asker_name || 'Anónimo',
                        answer: q.answer || null,
                    })));
                }
            })
            .catch(() => { });
    }, [id]);

    const handleAskQuestion = async () => {
        if (!question.trim()) return;
        setContactWarning('');

        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) { setContactWarning('⚠️ Inicia sesión para hacer preguntas'); return; }

        try {
            const res = await fetch('/api/questions', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                body: JSON.stringify({ event_id: id, text: question }),
            });
            const data = await res.json();
            if (!res.ok) {
                setContactWarning(`⚠️ ${data.error}`);
                return;
            }
            setQuestions(prev => [...prev, {
                text: question,
                time: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
                user: user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Tú',
                answer: null,
            }]);
            setQuestion('');
        } catch {
            setContactWarning('⚠️ Error al enviar pregunta');
        }
    };

    const addToCart = async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) { alert('Inicia sesión para agregar al carrito'); return; }

        try {
            const res = await fetch('/api/cart', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                body: JSON.stringify({
                    event_id: event?.id,
                    title: event?.title,
                    price: event?.price || 0,
                    event_type: event?.event_type,
                    thumbnail_url: event?.thumbnail_url,
                    seller_name: host?.display_name || 'Vendedor',
                }),
            });
            if (res.ok) {
                setCartAdded(true);
                setTimeout(() => setCartAdded(false), 3000);
            }
        } catch {
            alert('Error al agregar al carrito');
        }
    };

    const insertEmoji = (emoji: string) => {
        setQuestion(prev => prev + emoji);
        setShowEmojis(false);
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="animate-spin w-8 h-8 border-4 border-red-200 border-t-red-600 rounded-full" />
            </div>
        );
    }

    if (!event) {
        return (
            <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-4">
                <p className="text-gray-500">Evento no encontrado</p>
                <Link href="/" className="text-red-600 font-bold hover:underline">← Volver al inicio</Link>
            </div>
        );
    }

    const meta = EVENT_TYPE_META[event.event_type] || EVENT_TYPE_META.venta_live;
    const EvIcon = meta.icon;
    const isLive = event.status === 'active' || event.status === 'live';
    const isScheduled = event.status === 'scheduled';
    const price = event.price || null;

    // Build image gallery from thumbnail and any additional images
    const images: string[] = [];
    if (event.thumbnail_url) images.push(event.thumbnail_url);
    // If no images, we'll show the placeholder

    const nextImage = () => setCurrentImage(prev => (prev + 1) % Math.max(images.length, 1));
    const prevImage = () => setCurrentImage(prev => (prev - 1 + Math.max(images.length, 1)) % Math.max(images.length, 1));

    return (
        <div className="min-h-screen bg-gray-50">
            {/* ═══ Top Nav ═══ */}
            <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
                <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Link href="/" className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors">
                            <ArrowLeft className="w-5 h-5 text-gray-600" />
                        </Link>
                        <GoPocketLiveLogo size="sm" />
                    </div>
                    <div className="flex items-center gap-2">
                        <button onClick={() => setLiked(!liked)}
                            className={`p-2 rounded-lg transition-colors ${liked ? 'text-red-500 bg-red-50' : 'text-gray-400 hover:bg-gray-100'}`}>
                            <Heart className="w-5 h-5" fill={liked ? 'currentColor' : 'none'} />
                        </button>
                        <button className="p-2 hover:bg-gray-100 rounded-lg text-gray-400">
                            <Share2 className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-6xl mx-auto px-4 py-6">
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">

                    {/* ═══ LEFT: Image Gallery ═══ */}
                    <div className="lg:col-span-3">
                        {/* Main Image */}
                        <div className="relative aspect-square rounded-2xl overflow-hidden bg-gray-100 shadow-lg">
                            {images.length > 0 ? (
                                <img src={images[currentImage]} alt={event.title}
                                    className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200 gap-3">
                                    <EvIcon className="w-16 h-16 text-gray-300" />
                                    <span className="text-gray-400 text-sm font-medium">Sin imagen</span>
                                </div>
                            )}

                            {/* Status badge */}
                            {isLive && (
                                <span className="absolute top-4 left-4 flex items-center gap-1.5 bg-red-600 text-white text-xs font-black px-3 py-1.5 rounded-lg shadow-lg animate-pulse">
                                    <span className="w-2 h-2 bg-white rounded-full" /> EN VIVO
                                </span>
                            )}
                            {isScheduled && (
                                <span className="absolute top-4 left-4 flex items-center gap-1.5 bg-amber-500 text-white text-xs font-black px-3 py-1.5 rounded-lg shadow-lg">
                                    <Calendar className="w-3.5 h-3.5" /> PRÓXIMO
                                </span>
                            )}

                            {/* Nav arrows */}
                            {images.length > 1 && (
                                <>
                                    <button onClick={prevImage} className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 hover:bg-white shadow-lg flex items-center justify-center">
                                        <ChevronLeft className="w-5 h-5" />
                                    </button>
                                    <button onClick={nextImage} className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/80 hover:bg-white shadow-lg flex items-center justify-center">
                                        <ChevronRight className="w-5 h-5" />
                                    </button>
                                </>
                            )}

                            {/* Image dots */}
                            {images.length > 1 && (
                                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5">
                                    {images.map((_, i) => (
                                        <button key={i} onClick={() => setCurrentImage(i)}
                                            className={`w-2.5 h-2.5 rounded-full transition-all ${i === currentImage ? 'bg-white scale-110' : 'bg-white/50'}`} />
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Thumbnail strip */}
                        {images.length > 1 && (
                            <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
                                {images.map((img, i) => (
                                    <button key={i} onClick={() => setCurrentImage(i)}
                                        className={`w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 border-2 transition-all ${i === currentImage ? 'border-red-500 shadow-md' : 'border-transparent opacity-60 hover:opacity-100'}`}>
                                        <img src={img} alt="" className="w-full h-full object-cover" />
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* ═══ Description Section ═══ */}
                        <div className="bg-white rounded-2xl border border-gray-200 p-6 mt-6 shadow-sm">
                            <h2 className="text-lg font-bold text-gray-900 mb-4">Descripción del evento</h2>
                            {event.description ? (
                                <div className="prose prose-sm max-w-none text-gray-700 event-description"
                                    dangerouslySetInnerHTML={{ __html: event.description }} />
                            ) : (
                                <p className="text-gray-400 text-sm italic">Sin descripción disponible</p>
                            )}
                        </div>

                        {/* ═══ Q&A Section ═══ */}
                        <div className="bg-white rounded-2xl border border-gray-200 p-6 mt-6 shadow-sm">
                            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                                <MessageCircle className="w-5 h-5 text-blue-500" />
                                Preguntas al vendedor
                            </h2>

                            {/* Contact warning */}
                            {contactWarning && (
                                <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4 flex items-start gap-2">
                                    <span className="text-amber-600 text-sm font-medium">{contactWarning}</span>
                                </div>
                            )}

                            {/* Ask question with emoji */}
                            <div className="flex gap-2 mb-5">
                                <div className="flex-1 relative">
                                    <input value={question} onChange={e => setQuestion(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handleAskQuestion()}
                                        placeholder="Escribe tu pregunta aquí..."
                                        className="w-full pl-4 pr-12 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 bg-gray-50"
                                    />
                                    {/* Emoji button inside input */}
                                    <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                        <button onClick={() => setShowEmojis(!showEmojis)} type="button"
                                            className="p-1.5 hover:bg-gray-200 rounded-lg text-lg transition-colors">
                                            😊
                                        </button>
                                        {showEmojis && (
                                            <div className="absolute bottom-full right-0 mb-2 bg-white border border-gray-200 rounded-xl shadow-xl z-20 p-2.5 flex gap-1 flex-wrap w-[220px]">
                                                {QA_EMOJIS.map(e => (
                                                    <button key={e} type="button" onClick={() => insertEmoji(e)}
                                                        className="text-xl p-1 hover:bg-gray-100 rounded-lg transition-colors">{e}</button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <button onClick={handleAskQuestion}
                                    className="bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-xl transition-colors flex items-center gap-1.5 text-sm font-bold flex-shrink-0">
                                    <Send className="w-4 h-4" /> Enviar
                                </button>
                            </div>

                            <p className="text-[10px] text-gray-400 mb-4 flex items-center gap-1">
                                🔒 Los datos de contacto están bloqueados para tu seguridad
                            </p>

                            {/* Questions list */}
                            {questions.length > 0 ? (
                                <div className="space-y-3">
                                    {questions.map((q, i) => (
                                        <div key={i}>
                                            <div className="bg-blue-50 rounded-xl p-3">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="text-xs font-bold text-blue-700">{q.user}</span>
                                                    <span className="text-[10px] text-blue-400">{q.time}</span>
                                                </div>
                                                <p className="text-sm text-gray-800">{q.text}</p>
                                            </div>
                                            {q.answer && (
                                                <div className="bg-green-50 rounded-xl p-3 ml-6 mt-1 border-l-2 border-green-400">
                                                    <p className="text-xs font-bold text-green-700 mb-1">Respuesta del vendedor</p>
                                                    <p className="text-sm text-gray-800">{q.answer}</p>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-gray-400 text-sm text-center py-4">
                                    Sé el primero en hacer una pregunta
                                </p>
                            )}
                        </div>
                    </div>

                    {/* ═══ RIGHT: Info & Actions ═══ */}
                    <div className="lg:col-span-2 space-y-5">
                        {/* Event type badge */}
                        <div className="flex items-center gap-2">
                            <span className="flex items-center gap-1.5 text-sm font-bold px-3 py-1.5 rounded-lg"
                                style={{ color: meta.color, background: `${meta.color}15` }}>
                                <EvIcon className="w-4 h-4" /> {meta.label}
                            </span>
                            {isLive && (
                                <span className="flex items-center gap-1 bg-red-100 text-red-600 text-xs font-black px-2 py-1 rounded-lg">
                                    <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" /> EN VIVO
                                </span>
                            )}
                        </div>

                        {/* Title */}
                        <h1 className="text-2xl font-black text-gray-900 leading-tight">
                            {event.title}
                        </h1>

                        {/* Price */}
                        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                            {price && price > 0 ? (
                                <div>
                                    <span className="text-3xl font-black text-gray-900">
                                        ${price.toLocaleString('es-MX')}
                                    </span>
                                    <span className="text-sm text-gray-400 ml-1">MXN</span>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2">
                                    <Tag className="w-5 h-5 text-green-500" />
                                    <span className="text-xl font-black text-green-600">Entrada Libre</span>
                                </div>
                            )}

                            {/* CTA Button */}
                            <Link href={`/live/${event.id}`}
                                className={`mt-4 w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-white font-bold text-base transition-all shadow-lg hover:shadow-xl active:scale-[0.98] ${isLive
                                    ? 'bg-red-600 hover:bg-red-700 animate-pulse'
                                    : 'bg-gradient-to-r from-red-500 to-pink-600 hover:from-red-600 hover:to-pink-700'
                                    }`}>
                                <Play className="w-5 h-5" fill="white" />
                                {isLive ? 'Entrar al Live Ahora' : isScheduled ? 'Reservar Lugar' : 'Ver Repetición'}
                            </Link>

                            {/* Secondary actions */}
                            <div className="flex gap-2 mt-3">
                                <button onClick={addToCart}
                                    className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-sm font-semibold transition-all ${cartAdded ? 'border-green-300 bg-green-50 text-green-600' : 'border-gray-200 hover:bg-gray-50 text-gray-700'}`}>
                                    {cartAdded ? '✅ Agregado' : <><ShoppingCart className="w-4 h-4" /> Agregar al carrito</>}
                                </button>
                                <button onClick={() => setLiked(!liked)}
                                    className={`px-4 py-2.5 rounded-xl border transition-colors ${liked ? 'border-red-200 bg-red-50 text-red-500' : 'border-gray-200 hover:bg-gray-50 text-gray-400'}`}>
                                    <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} />
                                </button>
                            </div>
                        </div>

                        {/* Event Details */}
                        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-3">
                            <h3 className="text-sm font-bold text-gray-900">Detalles del evento</h3>
                            <div className="space-y-2.5">
                                <div className="flex items-center gap-3 text-sm">
                                    <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                                    <span className="text-gray-700">
                                        {event.created_at
                                            ? new Date(event.created_at).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
                                            : 'Fecha por confirmar'}
                                    </span>
                                </div>
                                <div className="flex items-center gap-3 text-sm">
                                    <Clock className="w-4 h-4 text-gray-400 flex-shrink-0" />
                                    <span className="text-gray-700">Duración estimada: 60 min</span>
                                </div>
                                <div className="flex items-center gap-3 text-sm">
                                    <Users className="w-4 h-4 text-gray-400 flex-shrink-0" />
                                    <span className="text-gray-700">{event.viewer_count || 0} personas han visto esto</span>
                                </div>
                                <div className="flex items-center gap-3 text-sm">
                                    <Radio className="w-4 h-4 text-gray-400 flex-shrink-0" />
                                    <span className="text-gray-700">Transmisión en vivo HD</span>
                                </div>
                            </div>
                        </div>

                        {/* Host Info */}
                        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                            <h3 className="text-sm font-bold text-gray-900 mb-3">Vendedor / Organizador</h3>
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
                                    {host?.avatar_url ? (
                                        <img src={host.avatar_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full bg-gradient-to-br from-pink-400 to-purple-500 flex items-center justify-center text-white font-bold">
                                            {(host?.display_name || '?')[0]?.toUpperCase()}
                                        </div>
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-bold text-gray-900 text-sm">{host?.display_name || 'Anónimo'}</p>
                                    <p className="text-xs text-gray-400 truncate">{host?.bio || 'Vendedor en GoPocket Live'}</p>
                                </div>
                                <button onClick={toggleFollow}
                                    className={`flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-xl transition-colors ${following ? 'bg-gray-200 text-gray-700 hover:bg-gray-300' : 'bg-pink-600 hover:bg-pink-700 text-white'}`}>
                                    <UserPlus className="w-3.5 h-3.5" /> {following ? 'Siguiendo' : 'Seguir'}
                                </button>
                            </div>
                        </div>

                        {/* Payment Methods */}
                        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                            <h3 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-1.5">
                                <Shield className="w-4 h-4 text-green-500" /> Métodos de pago
                            </h3>
                            <div className="space-y-2">
                                {PAYMENT_METHODS.map((pm, i) => {
                                    const PMIcon = pm.icon;
                                    return (
                                        <div key={i} className="flex items-center gap-3 py-2 px-3 rounded-lg hover:bg-gray-50">
                                            <PMIcon className="w-5 h-5 text-gray-500 flex-shrink-0" />
                                            <div>
                                                <p className="text-sm font-medium text-gray-800">{pm.name}</p>
                                                <p className="text-[11px] text-gray-400">{pm.desc}</p>
                                            </div>
                                            <CheckCircle2 className="w-4 h-4 text-green-400 ml-auto flex-shrink-0" />
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="mt-3 flex items-center gap-2 bg-green-50 rounded-lg px-3 py-2">
                                <Shield className="w-4 h-4 text-green-600 flex-shrink-0" />
                                <p className="text-[11px] text-green-700 font-medium">
                                    Compra protegida por GoPocket — Tu dinero está seguro
                                </p>
                            </div>
                        </div>

                        {/* Guarantee */}
                        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-2xl border border-blue-100 p-5">
                            <div className="flex items-start gap-3">
                                <Shield className="w-6 h-6 text-blue-500 flex-shrink-0 mt-0.5" />
                                <div>
                                    <h4 className="text-sm font-bold text-blue-900">Garantía GoPocket</h4>
                                    <p className="text-xs text-blue-600 mt-1">
                                        Si el evento no se realiza, recibes reembolso completo automáticamente.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                </div>
            </main>

            {/* CSS for description images */}
            <style>{`
                .event-description img {
                    max-width: 100%;
                    width: 100%;
                    border-radius: 16px;
                    margin: 16px 0;
                    display: block;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.08);
                }
                .event-description h1 { font-size: 1.5em; font-weight: 800; margin: 0.5em 0; }
                .event-description h2 { font-size: 1.25em; font-weight: 700; margin: 0.5em 0; }
                .event-description h3 { font-size: 1.1em; font-weight: 600; margin: 0.5em 0; }
                .event-description ul { list-style: disc; padding-left: 1.5em; }
                .event-description ol { list-style: decimal; padding-left: 1.5em; }
                .event-description a { color: #e91e63; text-decoration: underline; }
                .event-description table { border-collapse: collapse; width: 100%; }
                .event-description td { border: 1px solid #ddd; padding: 8px; }
                .event-description p { margin: 0.5em 0; }
            `}</style>
        </div>
    );
}
