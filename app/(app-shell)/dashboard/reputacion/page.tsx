'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Star, ThumbsUp, ThumbsDown, TrendingUp, Award, Users } from 'lucide-react';

export default function ReputacionPage() {
    const [stats, setStats] = useState({ positive: 0, neutral: 0, negative: 0, total: 0 });
    const [reviews, setReviews] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const load = async () => {
            const { data: userData } = await supabase.auth.getUser();
            if (!userData?.user) return;

            const { data } = await supabase
                .from('reviews')
                .select('*')
                .eq('seller_id', userData.user.id)
                .order('created_at', { ascending: false })
                .limit(20);

            const rows = data || [];
            setReviews(rows);
            setStats({
                positive: rows.filter((r: any) => r.rating >= 4).length,
                neutral: rows.filter((r: any) => r.rating === 3).length,
                negative: rows.filter((r: any) => r.rating <= 2).length,
                total: rows.length,
            });
            setLoading(false);
        };
        load();
    }, []);

    const score = stats.total > 0 ? Math.round((stats.positive / stats.total) * 100) : 100;

    if (loading) {
        return <div className="p-6"><div className="animate-pulse space-y-4"><div className="h-8 bg-gray-200 rounded w-48" /><div className="h-40 bg-gray-200 rounded-xl" /></div></div>;
    }

    return (
        <div className="p-6 max-w-5xl">
            <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                <Star className="w-6 h-6 text-yellow-500" /> Reputación
            </h1>

            {/* Score Card */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm mb-6">
                <div className="flex items-center gap-6">
                    <div className={`w-20 h-20 rounded-full flex items-center justify-center text-2xl font-black text-white ${score >= 80 ? 'bg-green-500' : score >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}>
                        {score}%
                    </div>
                    <div className="flex-1">
                        <h2 className="text-lg font-bold text-gray-900">{score >= 80 ? '¡Excelente reputación!' : score >= 50 ? 'Buena reputación' : 'Necesitas mejorar'}</h2>
                        <div className="grid grid-cols-3 gap-3 mt-3">
                            <div className="flex items-center gap-2">
                                <ThumbsUp className="w-4 h-4 text-green-500" />
                                <span className="text-sm"><span className="font-bold text-green-600">{stats.positive}</span> positivas</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Star className="w-4 h-4 text-yellow-500" />
                                <span className="text-sm"><span className="font-bold text-yellow-600">{stats.neutral}</span> neutras</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <ThumbsDown className="w-4 h-4 text-red-500" />
                                <span className="text-sm"><span className="font-bold text-red-600">{stats.negative}</span> negativas</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Reviews */}
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <Users className="w-5 h-5 text-gray-500" /> Opiniones recientes
            </h2>

            {reviews.length > 0 ? (
                <div className="space-y-3">
                    {reviews.map((r: any) => (
                        <div key={r.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                            <div className="flex items-center gap-2 mb-2">
                                <div className="flex gap-0.5">
                                    {Array.from({ length: 5 }).map((_, i) => (
                                        <Star key={i} className={`w-3.5 h-3.5 ${i < (r.rating || 0) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
                                    ))}
                                </div>
                                <span className="text-xs text-gray-400">{new Date(r.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}</span>
                            </div>
                            <p className="text-sm text-gray-700">{r.comment || 'Sin comentario'}</p>
                            <p className="text-xs text-gray-400 mt-2">De: {r.buyer_name || 'Usuario'}</p>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <Award className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-500">Sin opiniones aún</h3>
                    <p className="text-sm text-gray-400 mt-1">Las reseñas de tus compradores aparecerán aquí</p>
                </div>
            )}
        </div>
    );
}
