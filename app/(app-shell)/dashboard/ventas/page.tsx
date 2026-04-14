'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import {
    ShoppingBag, Search, Filter, ChevronDown, Eye, Clock, DollarSign,
    CheckCircle, AlertTriangle, Package, Star, MessageSquare, ChevronRight,
    Tv, Mic, GraduationCap, Ticket, Heart, Gamepad2, Briefcase, Music, BookOpen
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

type OrderStatus = 'paid' | 'delivered' | 'completed' | 'disputed' | 'refunded';
const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; bg: string; icon: any }> = {
    paid: { label: 'Pagado', color: '#2196f3', bg: '#e3f2fd', icon: DollarSign },
    delivered: { label: 'Entregado', color: '#ff9800', bg: '#fff3e0', icon: Package },
    completed: { label: 'Completado', color: '#4caf50', bg: '#e8f5e9', icon: CheckCircle },
    disputed: { label: 'En disputa', color: '#f44336', bg: '#ffebee', icon: AlertTriangle },
    refunded: { label: 'Reembolsado', color: '#607d8b', bg: '#eceff1', icon: AlertTriangle },
};

interface Order {
    id: string;
    created_at: string;
    status: OrderStatus;
    total: number;
    buyer_id: string;
    buyer_name: string;
    items: { title: string; quantity: number; price: number; event_type?: string }[];
    event_title?: string;
    event_type?: string;
    rating?: number;
}

export default function VentasPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [filterStatus, setFilterStatus] = useState<string>('all');
    const [search, setSearch] = useState('');
    const [stats, setStats] = useState({ total: 0, revenue: 0, pending: 0, completed: 0 });

    useEffect(() => {
        const load = async () => {
            const { data: userData } = await supabase.auth.getUser();
            if (!userData?.user) return;

            // Fetch orders where user is the seller
            const { data: orderData } = await supabase
                .from('orders')
                .select('*')
                .eq('seller_id', userData.user.id)
                .order('created_at', { ascending: false });

            const rows = (orderData || []).map((o: any) => ({
                id: o.id,
                created_at: o.created_at,
                status: o.status || 'paid',
                total: o.total || 0,
                buyer_id: o.buyer_id,
                buyer_name: o.buyer_name || 'Comprador',
                items: o.items || [],
                event_title: o.event_title,
                event_type: o.event_type,
                rating: o.rating,
            }));

            setOrders(rows);
            setStats({
                total: rows.length,
                revenue: rows.filter(o => o.status === 'completed').reduce((s, o) => s + o.total, 0),
                pending: rows.filter(o => o.status === 'paid' || o.status === 'delivered').length,
                completed: rows.filter(o => o.status === 'completed').length,
            });
            setLoading(false);
        };
        load();
    }, []);

    const filtered = orders.filter(o => {
        if (filterStatus !== 'all' && o.status !== filterStatus) return false;
        if (search && !o.event_title?.toLowerCase().includes(search.toLowerCase())
            && !o.buyer_name.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
    });

    if (loading) {
        return (
            <div className="p-6">
                <div className="animate-pulse space-y-4">
                    <div className="h-8 bg-gray-200 rounded w-48" />
                    <div className="grid grid-cols-4 gap-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-20 bg-gray-200 rounded-xl" />)}</div>
                    {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-16 bg-gray-200 rounded-xl" />)}
                </div>
            </div>
        );
    }

    return (
        <div className="p-6 max-w-5xl">
            <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                <ShoppingBag className="w-6 h-6 text-green-500" /> Ventas
            </h1>

            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                {[
                    { label: 'Total Ventas', value: stats.total, color: 'blue' },
                    { label: 'Ingresos', value: `$${stats.revenue.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`, color: 'green' },
                    { label: 'Pendientes', value: stats.pending, color: 'orange' },
                    { label: 'Completadas', value: stats.completed, color: 'emerald' },
                ].map((s, i) => (
                    <div key={i} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                        <p className={`text-xs text-${s.color}-600 font-semibold`}>{s.label}</p>
                        <p className="text-xl font-bold text-gray-900 mt-1">{s.value}</p>
                    </div>
                ))}
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-3 mb-6">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                        value={search} onChange={e => setSearch(e.target.value)}
                        placeholder="Buscar por evento o comprador..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
                    />
                </div>
                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                    className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-red-200">
                    <option value="all">Todos los estados</option>
                    {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                    ))}
                </select>
            </div>

            {/* Orders */}
            {filtered.length > 0 ? (
                <div className="space-y-3">
                    {filtered.map(order => {
                        const st = STATUS_CONFIG[order.status] || STATUS_CONFIG.paid;
                        const StIcon = st.icon;
                        const evMeta = EVENT_TYPE_META[order.event_type || 'venta_live'] || EVENT_TYPE_META.venta_live;
                        const EvIcon = evMeta.icon;

                        return (
                            <div key={order.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-start justify-between">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 mb-1">
                                            <h3 className="font-semibold text-sm text-gray-900 truncate">
                                                {order.event_title || 'Venta directa'}
                                            </h3>
                                            <span className="flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded flex-shrink-0"
                                                style={{ color: evMeta.color, background: `${evMeta.color}20` }}>
                                                <EvIcon className="w-3 h-3" /> {evMeta.label}
                                            </span>
                                        </div>
                                        <p className="text-xs text-gray-500">
                                            Comprador: <span className="font-medium text-gray-700">{order.buyer_name}</span>
                                        </p>
                                        <div className="flex items-center gap-3 mt-2">
                                            <span className="flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-lg"
                                                style={{ color: st.color, background: st.bg }}>
                                                <StIcon className="w-3 h-3" /> {st.label}
                                            </span>
                                            <span className="text-xs text-gray-400 flex items-center gap-1">
                                                <Clock className="w-3 h-3" />
                                                {new Date(order.created_at).toLocaleDateString('es-MX', {
                                                    day: 'numeric', month: 'short', year: 'numeric'
                                                })}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="text-right flex-shrink-0 ml-4">
                                        <p className="text-lg font-bold text-gray-900">
                                            ${order.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                                        </p>
                                        {order.rating && (
                                            <div className="flex items-center gap-1 justify-end mt-1">
                                                {Array.from({ length: 5 }).map((_, i) => (
                                                    <Star key={i} className={`w-3 h-3 ${i < order.rating! ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-500">No hay ventas{filterStatus !== 'all' ? ` con estado "${STATUS_CONFIG[filterStatus as OrderStatus]?.label}"` : ''}</h3>
                    <p className="text-sm text-gray-400 mt-1">Tus ventas de eventos y servicios aparecerán aquí</p>
                </div>
            )}
        </div>
    );
}
