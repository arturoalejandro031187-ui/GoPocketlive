'use client';

import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Upload, Trash2, Edit2, GripVertical, Image as ImageIcon, Banknote, Save, Loader2, Info } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { GamePrize } from '@/components/meeting/HostStateBroadcaster';

interface GamePrizesEditorProps {
    sessionId: string;
    prizes: GamePrize[];
    onChange: (prizes: GamePrize[]) => void;
    onClose: () => void;
}

export function GamePrizesEditor({ sessionId, prizes, onChange, onClose }: GamePrizesEditorProps) {
    const [localPrizes, setLocalPrizes] = useState<GamePrize[]>(prizes || []);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [uploading, setUploading] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    const handleSave = () => {
        // Enforce max 12 
        const limited = localPrizes.slice(0, 12).map((p, i) => ({ ...p, rank: i + 1 }));
        onChange(limited);
        onClose();
    };

    const handleAddPrize = (type: 'cash' | 'physical') => {
        if (localPrizes.length >= 12) return;
        const newPrize: GamePrize = {
            id: `prize-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
            rank: localPrizes.length + 1,
            type,
            title: type === 'cash' ? 'Premio en Efectivo' : 'Premio Sorpresa',
            amount: type === 'cash' ? 500 : undefined,
        };
        setLocalPrizes([...localPrizes, newPrize]);
        setEditingId(newPrize.id);
    };

    const handleRemovePrize = (id: string) => {
        setLocalPrizes(localPrizes.filter((p) => p.id !== id).map((p, idx) => ({ ...p, rank: idx + 1 })));
        if (editingId === id) setEditingId(null);
    };

    const updatePrize = (id: string, updates: Partial<GamePrize>) => {
        setLocalPrizes(localPrizes.map((p) => (p.id === id ? { ...p, ...updates } : p)));
    };

    const handleImageUpload = async (id: string, file: File) => {
        if (!file.type.startsWith('image/')) {
            alert('Solo se permiten imágenes');
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            alert('Máximo 2MB por imagen');
            return;
        }

        setUploading(id);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;
            if (!token) throw new Error('Inicia sesión para subir fotos');

            const formData = new FormData();
            formData.append('file', file);
            formData.append('folder', `prizes/${sessionId}`);

            const res = await fetch('/api/upload', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Error al subir');

            const finalUrl = data.variants?.large || data.url;
            updatePrize(id, { imageUrl: finalUrl });
        } catch (err: any) {
            alert(err.message || 'Error al subir la imagen');
        } finally {
            setUploading(null);
        }
    };

    return (
        <AnimatePresence>
            <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-[300000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
            >
                <div className="absolute inset-0 cursor-pointer" onClick={onClose} />
                <motion.div 
                    initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 10 }}
                    className="relative w-full max-w-2xl bg-slate-900 border border-slate-700/50 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-800/50">
                        <div>
                            <h2 className="text-xl font-black text-white flex items-center gap-2">
                                <span className="text-2xl">🎁</span> Configuración de Premios
                            </h2>
                            <p className="text-sm text-slate-400 mt-1">Configura hasta 12 premios para mostrar en el tablero gigante.</p>
                        </div>
                        <button onClick={onClose} className="p-2 bg-white/5 hover:bg-white/10 rounded-full transition-colors text-slate-300">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                        {localPrizes.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-10 px-4 text-center border-2 border-dashed border-slate-700/50 rounded-xl bg-slate-800/20">
                                <div className="w-16 h-16 bg-slate-800 rounded-full flex items-center justify-center mb-4">
                                    <ImageIcon className="w-8 h-8 text-slate-500" />
                                </div>
                                <h3 className="text-lg font-bold text-slate-300">No hay premios configurados</h3>
                                <p className="text-sm text-slate-500 max-w-sm mt-1 mb-6">Agrega incentivos en efectivo o especies para mantener la atención de tu audiencia al máximo.</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider px-2">
                                    <span className="w-6 text-center">#</span>
                                    <span className="flex-1">Detalles del Premio</span>
                                </div>
                                {localPrizes.map((prize, idx) => {
                                    const isEditing = editingId === prize.id;
                                    return (
                                        <div key={prize.id} className={`group relative bg-slate-800/60 border rounded-xl overflow-hidden transition-all ${isEditing ? 'border-indigo-500 shadow-[0_0_15px_rgba(99,102,241,0.2)]' : 'border-slate-700/50'}`}>
                                            <div className="flex items-start sm:items-center gap-3 p-3 sm:p-4">
                                                <div className="w-6 h-6 flex items-center justify-center bg-slate-900 rounded-full text-xs font-black text-slate-400 border border-slate-700 shrink-0 mt-1 sm:mt-0">{idx + 1}</div>
                                                
                                                {/* Left Icon / Image */}
                                                <div className="relative w-14 h-14 bg-slate-900 rounded-lg flex items-center justify-center overflow-hidden shrink-0 border border-slate-700">
                                                    {prize.type === 'physical' ? (
                                                        prize.imageUrl ? (
                                                            <img src={prize.imageUrl} alt={prize.title} className="w-full h-full object-cover" />
                                                        ) : (
                                                            <ImageIcon className="w-6 h-6 text-slate-600" />
                                                        )
                                                    ) : (
                                                        <Banknote className="w-7 h-7 text-emerald-500" />
                                                    )}
                                                    {prize.type === 'physical' && (
                                                        <label className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity">
                                                            {uploading === prize.id ? <Loader2 className="w-5 h-5 animate-spin text-white" /> : <Upload className="w-5 h-5 text-white" />}
                                                            <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                                                                if(e.target.files?.[0]) handleImageUpload(prize.id, e.target.files[0]);
                                                            }} />
                                                        </label>
                                                    )}
                                                </div>

                                                {/* Details */}
                                                <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-2">
                                                    {isEditing ? (
                                                        <div className="flex-1 space-y-2">
                                                            <input 
                                                                type="text" 
                                                                value={prize.title} 
                                                                onChange={(e) => updatePrize(prize.id, { title: e.target.value })}
                                                                placeholder="Ej: Televisión 55'' / Premio especial"
                                                                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                                                            />
                                                            {prize.type === 'cash' && (
                                                                <div className="relative">
                                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
                                                                    <input 
                                                                        type="number" 
                                                                        value={prize.amount || ''} 
                                                                        onChange={(e) => updatePrize(prize.id, { amount: parseInt(e.target.value) || 0 })}
                                                                        min="1"
                                                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-7 pr-3 py-1.5 text-sm numeric-font text-emerald-400 font-bold focus:outline-none focus:border-indigo-500"
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="flex-1 min-w-0" onClick={() => setEditingId(prize.id)}>
                                                            <h4 className="text-sm font-bold text-white truncate cursor-text hover:text-indigo-300 transition-colors">{prize.title}</h4>
                                                            {prize.type === 'cash' ? (
                                                                <p className="text-sm font-black text-emerald-400 numeric-font">${prize.amount?.toLocaleString('en-US')}</p>
                                                            ) : (
                                                                <p className="text-xs text-slate-400 truncate cursor-text">{prize.imageUrl ? '1 Imagen adjunta' : 'Sin imagen mostrada'}</p>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Actions */}
                                                <div className="flex sm:flex-col gap-1 items-center shrink-0">
                                                    <button onClick={() => isEditing ? setEditingId(null) : setEditingId(prize.id)} className={`p-1.5 rounded-md transition-colors ${isEditing ? 'bg-indigo-500/20 text-indigo-400' : 'text-slate-500 hover:text-slate-300 hover:bg-slate-700'}`}>
                                                        {isEditing ? <Save className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
                                                    </button>
                                                    <button onClick={() => handleRemovePrize(prize.id)} className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                        
                        {/* Summary info */}
                        {localPrizes.length >= 12 && (
                            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-start gap-2">
                                <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                <p className="text-xs text-amber-200/80">Has alcanzado el límite máximo de 12 premios por sesión.</p>
                            </div>
                        )}
                    </div>

                    {/* Footer Actions */}
                    <div className="p-4 bg-slate-800/80 border-t border-slate-700/50 flex flex-col sm:flex-row gap-3 items-center justify-between">
                        <div className="flex gap-2 w-full sm:w-auto">
                            <button 
                                onClick={() => handleAddPrize('cash')}
                                disabled={localPrizes.length >= 12}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 rounded-lg text-sm font-bold transition-all disabled:opacity-50"
                            >
                                <Plus className="w-4 h-4" /> Efectivo
                            </button>
                            <button 
                                onClick={() => handleAddPrize('physical')}
                                disabled={localPrizes.length >= 12}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 bg-fuchsia-500/10 hover:bg-fuchsia-500/20 text-fuchsia-400 border border-fuchsia-500/20 rounded-lg text-sm font-bold transition-all disabled:opacity-50"
                            >
                                <Plus className="w-4 h-4" /> Físico
                            </button>
                        </div>
                        
                        <button 
                            onClick={handleSave}
                            className="w-full sm:w-auto px-6 py-2 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white rounded-lg font-bold shadow-lg shadow-indigo-500/25 transition-all"
                        >
                            Guardar Premios y Transmitir
                        </button>
                    </div>
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
}
