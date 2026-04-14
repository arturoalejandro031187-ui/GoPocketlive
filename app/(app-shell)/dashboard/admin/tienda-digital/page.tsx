'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Store, Plus, Loader2, Image as ImageIcon, CheckCircle, Package, Edit3, X, EyeOff, Eye } from 'lucide-react';

type CatalogItem = {
    id: string;
    name: string;
    type: 'marco' | 'animacion' | 'emoji_pack';
    price_coins: number;
    url: string;
    is_active: boolean;
    created_at: string;
};

export default function AdminTiendaDigitalPage() {
    const [token, setToken] = useState<string | null>(null);
    const [items, setItems] = useState<CatalogItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    
    // Modal states
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    
    // Form states
    const [formName, setFormName] = useState('');
    const [formType, setFormType] = useState<'marco' | 'animacion' | 'emoji_pack'>('emoji_pack');
    const [formPrice, setFormPrice] = useState('49');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setToken(data.session?.access_token ?? null);
        });
    }, []);

    const loadItems = async () => {
        if (!token) return;
        setLoading(true);
        setError(null);
        try {
            const res = await fetch('/api/admin/tienda-digital', {
                headers: { authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Error al cargar inventario');
            setItems(data.items || []);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (token) void loadItems();
    }, [token]);

    const toggleActive = async (id: string, currentStatus: boolean) => {
        if (!token) return;
        setActionLoading(id);
        try {
            const res = await fetch('/api/admin/tienda-digital', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ action: 'toggle_active', item_id: id, is_active: !currentStatus })
            });
            if (!res.ok) throw new Error('Error al actualizar');
            setItems(p => p.map(i => i.id === id ? { ...i, is_active: !currentStatus } : i));
        } catch (e: any) {
            alert(e.message);
        } finally {
            setActionLoading(null);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!token || !selectedFile || !formName || !formPrice) return;
        setUploading(true);
        
        try {
            // 1. Subir imagen a R2
            const formData = new FormData();
            formData.append('files', selectedFile);
            const uploadRes = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: formData
            });
            const uploadData = await uploadRes.json();
            if (!uploadRes.ok || !uploadData.urls || uploadData.urls.length === 0) {
                throw new Error(uploadData.error || 'Error subiendo archivo');
            }
            
            const fileUrl = uploadData.urls[0];

            // 2. Crear registro en BD
            const createRes = await fetch('/api/admin/tienda-digital', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    action: 'create',
                    name: formName,
                    type: formType,
                    price_coins: Number(formPrice),
                    url: fileUrl
                })
            });
            
            const createData = await createRes.json();
            if (!createRes.ok) throw new Error(createData.error || 'Error guardando en base de datos');
            
            // Éxito
            setIsModalOpen(false);
            setFormName('');
            setFormPrice('49');
            setSelectedFile(null);
            void loadItems();
            
        } catch(e: any) {
            alert(e.message);
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 max-w-5xl space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <Store className="w-7 h-7 text-[#ff9800]" />
                        Tienda Digital (Skins y Emojis)
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Sube y administra los paquetes de personalización que se venden por GoCoins.
                    </p>
                </div>
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-pink-600 hover:bg-pink-700 text-white font-bold text-sm rounded-xl transition-colors shadow-sm"
                >
                    <Plus className="w-4 h-4" />
                    Nuevo Artículo
                </button>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-sm font-semibold">
                    {error} 
                    <br/><span className="font-normal text-xs mt-1 block">¿Ya corriste el script SQL en Supabase para crear las tablas?</span>
                </div>
            )}

            {/* Listado de Inventario */}
            {loading ? (
                <div className="flex items-center justify-center py-20 text-gray-400">
                    <Loader2 className="w-8 h-8 animate-spin" />
                </div>
            ) : items.length === 0 && !error ? (
                <div className="flex flex-col items-center justify-center py-20 text-center border-2 border-dashed border-gray-200 rounded-2xl bg-white">
                    <div className="w-16 h-16 bg-pink-50 rounded-full flex items-center justify-center mb-3">
                        <Package className="w-8 h-8 text-pink-500" />
                    </div>
                    <h3 className="text-lg font-bold text-gray-800">Inventario Vacío</h3>
                    <p className="text-gray-500 text-sm mt-1 max-w-sm">
                        Aún no tienes artículos a la venta. Sube tu primer paquete de Emojis o Marco.
                    </p>
                    <button onClick={() => setIsModalOpen(true)} className="mt-4 px-4 py-2 bg-gray-100 font-semibold text-sm rounded-lg hover:bg-gray-200">
                        Subir ahora
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {items.map(item => (
                        <div key={item.id} className={`bg-white rounded-2xl border ${item.is_active ? 'border-gray-200' : 'border-red-100 bg-gray-50'} overflow-hidden shadow-sm flex flex-col`}>
                            <div className="h-40 bg-gray-100 flex items-center justify-center p-4 relative group">
                                <img src={item.url} alt={item.name} className="max-w-full max-h-full object-contain drop-shadow-sm" />
                                {!item.is_active && (
                                    <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center">
                                        <span className="bg-red-100 text-red-700 px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-lg shadow-sm flex items-center gap-1"><EyeOff className="w-3 h-3"/> Pausado</span>
                                    </div>
                                )}
                            </div>
                            <div className="p-4 flex flex-col flex-1">
                                <div className="flex justify-between items-start gap-2 mb-2">
                                    <h3 className="font-bold text-gray-900 leading-tight">{item.name}</h3>
                                    <span className="font-black text-pink-600 bg-pink-50 px-2 py-0.5 rounded text-sm shrink-0 whitespace-nowrap">
                                        ${item.price_coins}
                                    </span>
                                </div>
                                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-4">
                                    {item.type === 'emoji_pack' ? 'Reacciones / Emojis' : item.type === 'marco' ? 'Marco de Avatar' : 'Animación'}
                                </p>
                                
                                <div className="mt-auto pt-4 border-t border-gray-100">
                                    <button 
                                        onClick={() => toggleActive(item.id, item.is_active)}
                                        disabled={actionLoading === item.id}
                                        className={`w-full flex items-center justify-center gap-2 py-2 rounded-xl text-sm font-bold transition-colors ${
                                            item.is_active 
                                                ? 'bg-gray-100 text-gray-600 hover:bg-gray-200' 
                                                : 'bg-green-50 text-green-700 hover:bg-green-100 border border-green-200'
                                        }`}
                                    >
                                        {actionLoading === item.id ? <Loader2 className="w-4 h-4 animate-spin"/> : item.is_active ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                        {item.is_active ? 'Pausar Venta' : 'Reanudar Venta'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Modal de Creación */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !uploading && setIsModalOpen(false)}></div>
                    <div className="bg-white rounded-3xl w-full max-w-md relative z-10 shadow-2xl animate-in zoom-in-95 duration-200 overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="bg-gray-50 border-b border-gray-100 px-6 py-4 flex items-center justify-between shrink-0">
                            <h2 className="font-bold text-lg text-gray-900">Agregar a Tienda</h2>
                            <button onClick={() => !uploading && setIsModalOpen(false)} className="p-1 rounded-full hover:bg-gray-200 text-gray-500 transition">
                                <X className="w-5 h-5"/>
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto min-h-0">
                            <form onSubmit={handleCreate} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Nombre del Paquete</label>
                                    <input 
                                        type="text" 
                                        required
                                        value={formName}
                                        disabled={uploading}
                                        onChange={e => setFormName(e.target.value)}
                                        placeholder="Ej. Reacciones de Batman"
                                        className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-semibold outline-none focus:ring-2 focus:ring-pink-500"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Tipo</label>
                                        <select 
                                            value={formType}
                                            disabled={uploading}
                                            onChange={e => setFormType(e.target.value as any)}
                                            className="w-full border border-gray-200 rounded-xl px-4 py-3 bg-white text-sm font-semibold outline-none focus:ring-2 focus:ring-pink-500"
                                        >
                                            <option value="emoji_pack">Reacciones (Emojis)</option>
                                            <option value="marco">Marco de Perfil</option>
                                            <option value="animacion">Animación Live</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Precio (MXN/GoCoins)</label>
                                        <div className="relative">
                                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">$</span>
                                            <input 
                                                type="number" 
                                                required min="1"
                                                value={formPrice}
                                                disabled={uploading}
                                                onChange={e => setFormPrice(e.target.value)}
                                                className="w-full border border-gray-200 rounded-xl pl-8 pr-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-pink-500"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Archivo / Imagen (.png)</label>
                                    <div 
                                        onClick={() => !uploading && fileRef.current?.click()}
                                        className={`w-full border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-6 transition-colors ${selectedFile ? 'border-pink-300 bg-pink-50' : 'border-gray-200 bg-gray-50 hover:bg-gray-100 hover:border-gray-300 cursor-pointer'}`}
                                    >
                                        {selectedFile ? (
                                            <>
                                                <div className="w-12 h-12 rounded-full bg-pink-100 flex items-center justify-center mb-2">
                                                    <CheckCircle className="w-6 h-6 text-pink-500" />
                                                </div>
                                                <p className="text-sm font-bold text-pink-900 truncate max-w-[200px]">{selectedFile.name}</p>
                                                <p className="text-xs text-pink-600 mt-1">Clic para cambiar</p>
                                            </>
                                        ) : (
                                            <>
                                                <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center mb-2 shadow-sm border border-gray-100">
                                                    <ImageIcon className="w-6 h-6 text-gray-400" />
                                                </div>
                                                <p className="text-sm font-bold text-gray-700">Seleccionar imagen</p>
                                                <p className="text-xs text-gray-400 mt-1">Recomendado: Fondo transparente</p>
                                            </>
                                        )}
                                        <input 
                                            type="file" 
                                            ref={fileRef} 
                                            className="hidden" 
                                            accept="image/*"
                                            onChange={e => e.target.files?.[0] && setSelectedFile(e.target.files[0])}
                                            disabled={uploading}
                                        />
                                    </div>
                                </div>
                                
                                <button 
                                    type="submit" 
                                    disabled={!selectedFile || !formName || uploading}
                                    className="w-full mt-2 py-4 bg-gray-900 hover:bg-black text-white font-bold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                >
                                    {uploading ? <Loader2 className="w-5 h-5 animate-spin"/> : <Plus className="w-5 h-5"/> }
                                    {uploading ? 'Subiendo a la nube...' : 'Subir e Implementar para Venta'}
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

