'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { MessageCircle, Search, Clock, Eye } from 'lucide-react';
import Link from 'next/link';

interface MyQuestion {
    id: string;
    text: string;
    created_at: string;
    listing_title: string;
    listing_id: string;
    answer?: string;
    answered_at?: string;
}

export default function RespuestasPage() {
    const [questions, setQuestions] = useState<MyQuestion[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');

    useEffect(() => {
        const load = async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData.session?.access_token;
            if (!token) { setLoading(false); return; }

            try {
                const res = await fetch('/api/questions?asker=true', {
                    headers: { authorization: `Bearer ${token}` },
                });
                const data = await res.json();
                if (res.ok) setQuestions(data.questions || []);
            } catch { }
            setLoading(false);
        };
        load();
    }, []);

    const filtered = questions.filter(q => {
        if (search && !q.text.toLowerCase().includes(search.toLowerCase()) &&
            !q.listing_title.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
    });

    if (loading) {
        return <div className="p-6"><div className="animate-pulse space-y-4"><div className="h-8 bg-gray-200 rounded w-48" />{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 bg-gray-200 rounded-xl" />)}</div></div>;
    }

    return (
        <div className="p-6 max-w-5xl">
            <h1 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                <MessageCircle className="w-6 h-6 text-sky-500" /> Respuestas
            </h1>

            <div className="relative mb-6">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input value={search} onChange={e => setSearch(e.target.value)}
                    placeholder="Buscar en mis preguntas..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-red-200" />
            </div>

            {filtered.length > 0 ? (
                <div className="space-y-3">
                    {filtered.map(q => (
                        <div key={q.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                            <Link href={`/evento/${q.listing_id}`} className="text-xs text-blue-500 hover:underline flex items-center gap-1 mb-2">
                                <Eye className="w-3 h-3" /> {q.listing_title}
                            </Link>
                            <div className="bg-gray-50 rounded-lg p-3 mb-2 border-l-2 border-gray-300">
                                <p className="text-xs text-gray-500 font-bold mb-1">Tu pregunta:</p>
                                <p className="text-sm text-gray-700">{q.text}</p>
                                <p className="text-[10px] text-gray-400 mt-1">
                                    {new Date(q.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}
                                </p>
                            </div>
                            {q.answer ? (
                                <div className="bg-green-50 rounded-lg p-3 border-l-2 border-green-400">
                                    <p className="text-xs text-green-700 font-bold mb-1">Respuesta del vendedor:</p>
                                    <p className="text-sm text-green-800">{q.answer}</p>
                                    {q.answered_at && (
                                        <p className="text-[10px] text-green-500 mt-1 flex items-center gap-1">
                                            <Clock className="w-3 h-3" />
                                            {new Date(q.answered_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <div className="bg-amber-50 rounded-lg px-3 py-2 border-l-2 border-amber-300">
                                    <p className="text-xs text-amber-600 font-medium">⏳ Esperando respuesta del vendedor</p>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <MessageCircle className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-500">No hay respuestas</h3>
                    <p className="text-sm text-gray-400 mt-1">Cuando hagas preguntas en eventos, aparecerán aquí</p>
                </div>
            )}
        </div>
    );
}
