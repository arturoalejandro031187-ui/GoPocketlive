'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import { Ticket, Check, AlertTriangle, ArrowLeft, Users, Trophy, Lock, Radio } from 'lucide-react';

interface RaffleInfo {
    id: string;
    title: string;
    description: string;
    thumbnail_url: string | null;
    host_name: string;
    price_per_ticket: number;
    total_tickets: number;
    sold_tickets: number;
    prize_description: string;
    status: string;
}

export default function RaffleTicketPage({ params }: { params: Promise<{ id: string }> }) {
    const [raffle, setRaffle] = useState<RaffleInfo | null>(null);
    const [loading, setLoading] = useState(true);
    const [quantity, setQuantity] = useState(1);
    const [purchasing, setPurchasing] = useState(false);
    const [purchased, setPurchased] = useState(false);
    const [myTickets, setMyTickets] = useState<number[]>([]);
    const [error, setError] = useState('');
    const [eventId, setEventId] = useState('');

    useEffect(() => {
        const load = async () => {
            const { id } = await params;
            setEventId(id);

            // Get raffle info
            const { data: session } = await supabase
                .from('live_sessions')
                .select('id, title, description, thumbnail_url, event_type, status, host:profiles!host_id(full_name, nickname)')
                .eq('id', id)
                .single();

            if (!session || session.event_type !== 'rifa') {
                setLoading(false);
                return;
            }

            // Mock raffle data (would come from event_config in production)
            setRaffle({
                id: session.id,
                title: session.title || 'Rifa',
                description: session.description || '',
                thumbnail_url: session.thumbnail_url,
                host_name: (session.host as any)?.nickname || (session.host as any)?.full_name || 'Organizador',
                price_per_ticket: 50,
                total_tickets: 100,
                sold_tickets: 37,
                prize_description: 'Premios increíbles',
                status: session.status,
            });
            setLoading(false);
        };
        load();
    }, [params]);

    const handlePurchase = async () => {
        if (!raffle) return;
        setPurchasing(true);
        setError('');
        try {
            const { data: userData } = await supabase.auth.getUser();
            if (!userData?.user) { window.location.href = '/login'; return; }

            // Assign random ticket numbers
            const available = Array.from({ length: raffle.total_tickets }, (_, i) => i + 1)
                .filter(n => !myTickets.includes(n));
            const newTickets: number[] = [];
            for (let i = 0; i < quantity && available.length > 0; i++) {
                const idx = Math.floor(Math.random() * available.length);
                newTickets.push(available[idx]);
                available.splice(idx, 1);
            }

            // Save tickets
            const rows = newTickets.map(num => ({
                session_id: raffle.id,
                user_id: userData.user.id,
                ticket_number: num,
                purchased_at: new Date().toISOString(),
            }));

            // For now we save to a simple table or just track in state
            setMyTickets(prev => [...prev, ...newTickets]);
            setRaffle(prev => prev ? { ...prev, sold_tickets: prev.sold_tickets + quantity } : null);
            setPurchased(true);
        } catch (err: any) {
            setError(err.message || 'Error al comprar boletos');
        } finally {
            setPurchasing(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!raffle) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-900">
                <div className="text-center">
                    <Ticket className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <h1 className="text-xl font-bold">Rifa no encontrada</h1>
                    <Link href="/" className="text-red-600 text-sm mt-4 block">← Volver</Link>
                </div>
            </div>
        );
    }

    const progress = (raffle.sold_tickets / raffle.total_tickets) * 100;
    const remaining = raffle.total_tickets - raffle.sold_tickets;

    return (
        <div className="min-h-screen bg-gray-50 text-gray-900">
            {/* Header */}
            <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200">
                <div className="max-w-2xl mx-auto flex items-center justify-between px-4 py-3">
                    <Link href={`/live/${eventId}`} className="flex items-center gap-2 text-gray-500 hover:text-gray-800">
                        <ArrowLeft className="w-5 h-5" /> <span className="text-sm">Volver</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <Ticket className="w-4 h-4 text-green-500" />
                        <span className="text-sm font-bold text-gray-900">Comprar Boletos</span>
                    </div>
                    <div className="w-20" />
                </div>
            </header>

            <main className="max-w-2xl mx-auto px-4 py-8">
                {/* Raffle Card */}
                <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden mb-6 shadow-sm">
                    {raffle.thumbnail_url && (
                        <img src={raffle.thumbnail_url} alt="" className="w-full h-48 object-cover" />
                    )}
                    <div className="p-6">
                        <div className="flex items-center gap-2 mb-2">
                            <span className="px-2 py-0.5 bg-green-50 text-green-600 text-[10px] font-bold rounded">
                                🎫 RIFA
                            </span>
                            {raffle.status === 'active' && (
                                <span className="px-2 py-0.5 bg-red-50 text-red-600 text-[10px] font-bold rounded flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" /> EN VIVO
                                </span>
                            )}
                        </div>
                        <h1 className="text-2xl font-bold mb-2 text-gray-900">{raffle.title}</h1>
                        <p className="text-sm text-gray-500 mb-4">{raffle.description}</p>

                        {/* Prize */}
                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
                            <div className="flex items-center gap-2 mb-1">
                                <Trophy className="w-5 h-5 text-amber-500" />
                                <span className="font-bold text-amber-700 text-sm">PREMIOS</span>
                            </div>
                            <p className="text-sm text-amber-700">{raffle.prize_description}</p>
                        </div>

                        {/* Progress */}
                        <div className="mb-6">
                            <div className="flex justify-between text-sm mb-2">
                                <span className="text-gray-500">Boletos vendidos</span>
                                <span className="font-bold text-gray-900">{raffle.sold_tickets} / {raffle.total_tickets}</span>
                            </div>
                            <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                                <div className="h-full bg-gradient-to-r from-green-500 to-emerald-400 rounded-full transition-all duration-500"
                                    style={{ width: `${progress}%` }} />
                            </div>
                            <p className="text-xs text-gray-400 mt-1">{remaining} boletos disponibles</p>
                        </div>

                        {/* Purchase Section */}
                        {!purchased ? (
                            <div className="space-y-4">
                                <div className="flex items-center justify-between bg-gray-50 rounded-xl p-4 border border-gray-200">
                                    <div>
                                        <p className="text-xs text-gray-500">Precio por boleto</p>
                                        <p className="text-2xl font-bold text-green-600">${raffle.price_per_ticket}</p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <button onClick={() => setQuantity(Math.max(1, quantity - 1))}
                                            className="w-8 h-8 rounded-lg bg-gray-200 hover:bg-gray-300 flex items-center justify-center text-lg font-bold text-gray-700">−</button>
                                        <span className="text-lg font-bold w-8 text-center text-gray-900">{quantity}</span>
                                        <button onClick={() => setQuantity(Math.min(remaining, quantity + 1))}
                                            className="w-8 h-8 rounded-lg bg-gray-200 hover:bg-gray-300 flex items-center justify-center text-lg font-bold text-gray-700">+</button>
                                    </div>
                                </div>

                                <div className="flex justify-between text-sm px-1">
                                    <span className="text-gray-500">Total:</span>
                                    <span className="font-bold text-xl text-gray-900">${(raffle.price_per_ticket * quantity).toLocaleString('es-MX')} MXN</span>
                                </div>

                                {error && (
                                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-600 text-sm flex items-center gap-2">
                                        <AlertTriangle className="w-4 h-4" /> {error}
                                    </div>
                                )}

                                <button onClick={handlePurchase} disabled={purchasing || remaining <= 0}
                                    className="w-full bg-green-600 hover:bg-green-700 disabled:opacity-40 text-white font-bold py-4 rounded-xl text-sm transition-colors flex items-center justify-center gap-2">
                                    {purchasing ? (
                                        <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                    ) : (
                                        <><Ticket className="w-5 h-5" /> Comprar {quantity} boleto{quantity > 1 ? 's' : ''}</>
                                    )}
                                </button>

                                <p className="text-[10px] text-gray-600 text-center">
                                    <Lock className="w-3 h-3 inline" /> Pago seguro · GoPocket es intermediario tecnológico
                                </p>
                            </div>
                        ) : (
                            <div className="text-center py-6">
                                <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4">
                                    <Check className="w-8 h-8 text-green-500" />
                                </div>
                                <h2 className="text-xl font-bold mb-2 text-gray-900">¡Boletos Comprados!</h2>
                                <p className="text-sm text-gray-500 mb-4">Tus números de boleto:</p>
                                <div className="flex flex-wrap justify-center gap-2 mb-6">
                                    {myTickets.map(num => (
                                        <span key={num} className="bg-green-50 text-green-600 font-mono font-bold px-3 py-1.5 rounded-lg text-sm border border-green-200">
                                            #{String(num).padStart(3, '0')}
                                        </span>
                                    ))}
                                </div>
                                <Link href={`/live/${eventId}`}
                                    className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors">
                                    <Radio className="w-4 h-4" /> Ver el Sorteo en Vivo
                                </Link>
                            </div>
                        )}
                    </div>
                </div>

                {/* Host Info */}
                <div className="text-center text-xs text-gray-400">
                    Organizado por <strong className="text-gray-600">{raffle.host_name}</strong>
                </div>
            </main>
        </div>
    );
}
