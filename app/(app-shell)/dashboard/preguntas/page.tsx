'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { MessageSquare, Search, Send, ChevronDown, Eye } from 'lucide-react';
import Link from 'next/link';

interface Question {
    id: string;
    text: string;
    created_at: string;
    listing_title: string;
    listing_id: string;
    asker_name: string;
    asker_id: string;
    answer?: string;
    answered_at?: string;
}

export default function PreguntasPage() {
    const [questions, setQuestions] = useState<Question[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<'all' | 'pending' | 'answered'>('all');
    const [answerText, setAnswerText] = useState<Record<string, string>>({});
    const [answering, setAnswering] = useState<string | null>(null);

    useEffect(() => {
        const load = async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData.session?.access_token;
            if (!token) { setLoading(false); return; }

            try {
                const res = await fetch('/api/questions?seller=true', {
                    headers: { authorization: `Bearer ${token}` },
                });
                const data = await res.json();
                if (res.ok) setQuestions(data.questions || []);
            } catch { }
            setLoading(false);
        };
        load();
    }, []);

    const handleAnswer = async (qId: string) => {
        const text = answerText[qId]?.trim();
        if (!text) return;
        setAnswering(qId);

        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) { setAnswering(null); return; }

        try {
            const res = await fetch('/api/questions', {
                method: 'PUT',
                headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                body: JSON.stringify({ id: qId, answer: text }),
            });
            if (res.ok) {
                setQuestions(prev => prev.map(q => q.id === qId
                    ? { ...q, answer: text, answered_at: new Date().toISOString() } : q
                ));
                setAnswerText(prev => ({ ...prev, [qId]: '' }));
            }
        } catch { }
        setAnswering(null);
    };

    const filtered = questions.filter(q => {
        if (filter === 'pending' && q.answer) return false;
        if (filter === 'answered' && !q.answer) return false;
        if (search && !q.text.toLowerCase().includes(search.toLowerCase()) && !q.listing_title.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
    });

    const pendingCount = questions.filter(q => !q.answer).length;

    if (loading) {
        return <div className="p-6"><div className="animate-pulse space-y-4"><div className="h-8 bg-gray-200 rounded w-48" />{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-24 bg-gray-200 rounded-xl" />)}</div></div>;
    }

    return (
        <div className="p-6 max-w-4xl">
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <MessageSquare className="w-6 h-6 text-blue-500" /> Preguntas recibidas
                    {pendingCount > 0 && (
                        <span className="bg-red-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">{pendingCount}</span>
                    )}
                </h1>
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-3 mb-6">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input value={search} onChange={e => setSearch(e.target.value)}
                        placeholder="Buscar preguntas..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-red-200" />
                </div>
                <div className="flex gap-2">
                    {(['all', 'pending', 'answered'] as const).map(f => (
                        <button key={f} onClick={() => setFilter(f)}
                            className={`px-4 py-2.5 rounded-xl text-sm font-bold transition-colors ${filter === f ? 'bg-red-600 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                            {f === 'all' ? 'Todas' : f === 'pending' ? 'Pendientes' : 'Respondidas'}
                        </button>
                    ))}
                </div>
            </div>

            <p className="text-xs text-gray-400 mb-3">{filtered.length} pregunta{filtered.length !== 1 ? 's' : ''}</p>

            {filtered.length > 0 ? (
                <div className="space-y-3">
                    {filtered.map(q => (
                        <div key={q.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                            <div className="flex items-start gap-3">
                                <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                                    <span className="text-blue-600 font-bold text-sm">{(q.asker_name || '?')[0].toUpperCase()}</span>
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-sm font-bold text-gray-900">{q.asker_name}</span>
                                        <span className="text-[10px] text-gray-400">
                                            {new Date(q.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}
                                        </span>
                                    </div>
                                    <Link href={`/evento/${q.listing_id}`} className="text-xs text-blue-500 hover:underline">
                                        {q.listing_title}
                                    </Link>
                                    <p className="text-sm text-gray-700 mt-1.5">{q.text}</p>

                                    {q.answer ? (
                                        <div className="mt-3 bg-green-50 rounded-lg p-3 border-l-2 border-green-400">
                                            <p className="text-xs font-bold text-green-700 mb-1">Tu respuesta</p>
                                            <p className="text-sm text-gray-800">{q.answer}</p>
                                        </div>
                                    ) : (
                                        <div className="mt-3 flex gap-2">
                                            <input value={answerText[q.id] || ''}
                                                onChange={e => setAnswerText(prev => ({ ...prev, [q.id]: e.target.value }))}
                                                onKeyDown={e => e.key === 'Enter' && handleAnswer(q.id)}
                                                placeholder="Escribe tu respuesta..."
                                                className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
                                            />
                                            <button onClick={() => handleAnswer(q.id)}
                                                disabled={answering === q.id}
                                                className="bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-50 flex items-center gap-1">
                                                <Send className="w-3.5 h-3.5" /> {answering === q.id ? '...' : 'Responder'}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <MessageSquare className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-500">No hay preguntas</h3>
                    <p className="text-sm text-gray-400 mt-1">Las preguntas de tus compradores aparecerán aquí</p>
                </div>
            )}
        </div>
    );
}
