'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import { AlertTriangle, Send, Clock, CheckCircle, Search, MessageSquare } from 'lucide-react';

interface Claim {
    id: string;
    subject: string;
    description: string;
    status: string;
    created_at: string;
    response?: string;
    order_id?: string;
}

const STATUS_MAP: Record<string, { label: string; color: string; bg: string }> = {
    open: { label: 'Abierto', color: '#ff9800', bg: '#fff3e0' },
    in_review: { label: 'En revisión', color: '#2196f3', bg: '#e3f2fd' },
    resolved: { label: 'Resuelto', color: '#4caf50', bg: '#e8f5e9' },
    closed: { label: 'Cerrado', color: '#607d8b', bg: '#eceff1' },
};

export default function ReclamosPage() {
    const [claims, setClaims] = useState<Claim[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({ subject: '', description: '' });
    const [sending, setSending] = useState(false);

    useEffect(() => {
        const load = async () => {
            const { data: userData } = await supabase.auth.getUser();
            if (!userData?.user) return;

            const { data } = await supabase
                .from('claims')
                .select('*')
                .eq('user_id', userData.user.id)
                .order('created_at', { ascending: false });

            setClaims((data || []).map((c: any) => ({
                id: c.id,
                subject: c.subject || 'Reclamo',
                description: c.description || '',
                status: c.status || 'open',
                created_at: c.created_at,
                response: c.response,
                order_id: c.order_id,
            })));
            setLoading(false);
        };
        load();
    }, []);

    const handleSubmit = async () => {
        if (!form.subject.trim() || !form.description.trim()) return;
        setSending(true);
        const { data: userData } = await supabase.auth.getUser();
        if (userData?.user) {
            await supabase.from('claims').insert({
                user_id: userData.user.id,
                subject: form.subject,
                description: form.description,
                status: 'open',
            });
        }
        setForm({ subject: '', description: '' });
        setShowForm(false);
        setSending(false);
        window.location.reload();
    };

    if (loading) {
        return <div className="p-6"><div className="animate-pulse space-y-4"><div className="h-8 bg-gray-200 rounded w-48" />{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-20 bg-gray-200 rounded-xl" />)}</div></div>;
    }

    return (
        <div className="p-6 max-w-5xl">
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <AlertTriangle className="w-6 h-6 text-orange-500" /> Reclamos
                </h1>
                <button onClick={() => setShowForm(!showForm)}
                    className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 rounded-xl text-sm transition-colors">
                    <MessageSquare className="w-4 h-4" /> Nuevo reclamo
                </button>
            </div>

            {showForm && (
                <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm mb-6">
                    <h3 className="font-bold text-gray-900 mb-4">Nuevo reclamo</h3>
                    <input value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                        placeholder="Asunto" className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-red-200" />
                    <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                        placeholder="Describe tu problema con detalle..."
                        rows={4} className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-red-200 resize-none" />
                    <button onClick={handleSubmit} disabled={sending}
                        className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors disabled:opacity-50">
                        <Send className="w-4 h-4" /> {sending ? 'Enviando...' : 'Enviar reclamo'}
                    </button>
                </div>
            )}

            {claims.length > 0 ? (
                <div className="space-y-3">
                    {claims.map(c => {
                        const st = STATUS_MAP[c.status] || STATUS_MAP.open;
                        return (
                            <div key={c.id} className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                                <div className="flex items-start justify-between mb-2">
                                    <h3 className="font-semibold text-sm text-gray-900">{c.subject}</h3>
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg" style={{ color: st.color, background: st.bg }}>{st.label}</span>
                                </div>
                                <p className="text-sm text-gray-600 mb-2">{c.description}</p>
                                {c.response && (
                                    <div className="bg-blue-50 rounded-lg p-3 border border-blue-100 mt-2">
                                        <p className="text-xs text-blue-700 font-bold mb-1">Respuesta del equipo:</p>
                                        <p className="text-sm text-blue-800">{c.response}</p>
                                    </div>
                                )}
                                <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
                                    <Clock className="w-3 h-3" /> {new Date(c.created_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })}
                                </p>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-sm">
                    <CheckCircle className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-gray-500">Sin reclamos</h3>
                    <p className="text-sm text-gray-400 mt-1">Todo está en orden. Si tienes un problema, abre un reclamo.</p>
                </div>
            )}
        </div>
    );
}
