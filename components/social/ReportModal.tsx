'use client';

import { useState } from 'react';
import { X, AlertTriangle, ShieldCheck, Flag, CheckCircle2, ChevronRight, Loader2 } from 'lucide-react';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    targetId: string;
    targetType: 'post' | 'comment';
    token: string | null;
}

const REPORT_REASONS = [
    { title: 'Spam', desc: 'Contenido repetitivo, irrelevante o engañoso.' },
    { title: 'Discurso de odio', desc: 'Ataques directos basados en raza, religión, sexo, etc.' },
    { title: 'Acoso', desc: 'Ataques personales o comportamientos agresivos.' },
    { title: 'Contenido sexual', desc: 'Desnudez o contenido sexual inapropiado.' },
    { title: 'Violencia', desc: 'Contenido gráfico, amenazas o apología del crimen.' },
    { title: 'Información falsa', desc: 'Noticias falsas o engaños peligrosos.' },
    { title: 'Venta no autorizada', desc: 'Venta de productos ilegales o regulados.' },
    { title: 'Otro', desc: 'No encaja en ninguna de las categorías anteriores.' }
];

export default function ReportModal({ isOpen, onClose, targetId, targetType, token }: Props) {
    const [step, setStep] = useState<'selection' | 'details' | 'success'>('selection');
    const [selectedReason, setSelectedReason] = useState<string | null>(null);
    const [comment, setComment] = useState('');
    const [loading, setLoading] = useState(false);

    if (!isOpen) return null;

    const handleSubmit = async () => {
        if (!token || !selectedReason) return;
        setLoading(true);
        try {
            const res = await fetch('/api/social/reports', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}` 
                },
                body: JSON.stringify({
                    targetId,
                    targetType,
                    reason: selectedReason,
                    comment: comment.trim()
                })
            });
            if (res.ok) {
                setStep('success');
            } else {
                const data = await res.json();
                alert(data.error || 'No se pudo enviar el reporte');
            }
        } catch (err) {
            alert('Error de red');
        } finally {
            setLoading(false);
        }
    };

    const handleReset = () => {
        setStep('selection');
        setSelectedReason(null);
        setComment('');
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300" onClick={onClose} />
            
            <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md relative overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-4 duration-300">
                {/* Header */}
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <h3 className="font-bold text-gray-900">Denunciar</h3>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                        <X className="w-5 h-5 text-gray-500" />
                    </button>
                </div>

                {/* Content */}
                <div className="px-6 py-6">
                    {step === 'selection' && (
                        <div className="space-y-4">
                            <div className="flex items-center gap-3 mb-6">
                                <div className="p-3 bg-pink-50 rounded-2xl">
                                    <AlertTriangle className="w-6 h-6 text-pink-600" />
                                </div>
                                <div>
                                    <p className="font-bold text-gray-900 leading-tight">¿Qué ocurre con esta publicación?</p>
                                    <p className="text-xs text-gray-500">Si alguien corre peligro inminente, llama a emergencias.</p>
                                </div>
                            </div>

                            <div className="space-y-2 max-h-[300px] overflow-y-auto no-scrollbar">
                                {REPORT_REASONS.map((r) => (
                                    <button 
                                        key={r.title}
                                        onClick={() => {
                                            setSelectedReason(r.title);
                                            setStep('details');
                                        }}
                                        className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all text-left group"
                                    >
                                        <div className="flex-1 min-w-0">
                                            <p className="font-bold text-sm text-gray-800">{r.title}</p>
                                            <p className="text-[10px] text-gray-400 truncate">{r.desc}</p>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-pink-500 group-hover:translate-x-1 transition-all" />
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {step === 'details' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                            <div className="flex items-center gap-3">
                                <button onClick={() => setStep('selection')} className="p-2 hover:bg-gray-100 rounded-full transition-colors -ml-2">
                                    <Flag className="w-4 h-4 text-pink-600" />
                                </button>
                                <p className="font-bold text-gray-900">Motivo: {selectedReason}</p>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-bold text-gray-500 uppercase ml-1">Detalles adicionales (opcional)</label>
                                <textarea 
                                    className="w-full bg-gray-50 border border-gray-100 rounded-xl p-4 text-sm focus:ring-2 focus:ring-pink-500 outline-none min-h-[120px]"
                                    placeholder="Cuéntanos más para ayudarnos a entender..."
                                    value={comment}
                                    onChange={(e) => setComment(e.target.value)}
                                />
                            </div>

                            <button 
                                onClick={handleSubmit}
                                disabled={loading}
                                className="w-full bg-pink-600 hover:bg-pink-700 py-4 rounded-2xl text-white font-bold transition-all shadow-lg active:scale-[0.98] flex items-center justify-center gap-2"
                            >
                                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Enviar Denuncia'}
                            </button>
                            <p className="text-[10px] text-gray-400 text-center leading-relaxed">
                                Al enviar, nuestro equipo de moderación revisará el contenido para determinar si infringe nuestras normas comunitarias.
                            </p>
                        </div>
                    )}

                    {step === 'success' && (
                        <div className="py-8 text-center animate-in zoom-in-95 duration-300">
                            <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-6">
                                <CheckCircle2 className="w-10 h-10 text-green-500" />
                            </div>
                            <h4 className="text-xl font-black text-gray-900 mb-2">Gracias por informar</h4>
                            <p className="text-sm text-gray-500 mb-8 max-w-[280px] mx-auto">
                                Usamos tus comentarios para hacer de GoPocket un lugar más seguro para todos.
                            </p>
                            <button 
                                onClick={handleReset}
                                className="w-full bg-gray-900 text-white font-bold py-4 rounded-2xl hover:bg-black transition-colors"
                            >
                                Aceptar
                            </button>
                        </div>
                    )}
                </div>

                {/* Footer decorations */}
                <div className="h-2 w-full bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500" />
            </div>
        </div>
    );
}
