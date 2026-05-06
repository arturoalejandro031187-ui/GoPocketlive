'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { Building2, Store, ArrowRight, ArrowLeft, CheckCircle2, Loader2, AlertCircle } from 'lucide-react';
import { useActiveProfile } from '@/hooks/useBusinessProfile';

const CATEGORIES = [
    'Agricultura y Ganadería',
    'Alimentos y Bebidas',
    'Arte y Artesanías',
    'Artes Gráficas y Diseño',
    'Asesoría y Consultoría',
    'Bebés y Maternidad',
    'Belleza y Cosméticos',
    'Bienes Raíces y Propiedades',
    'Calzado',
    'Construcción y Remodelación',
    'Deportes',
    'Educación',
    'Entretenimiento y Medios',
    'Eventos y Fiestas',
    'Finanzas y Seguros',
    'Fotografía y Video',
    'Herramientas y Ferretería',
    'Hogar y Decoración',
    'Instrumentos Musicales',
    'Jardinería y Exteriores',
    'Joyería y Relojería',
    'Juguetes y Juegos',
    'Libros y Papelería',
    'Logística y Transporte',
    'Marketing y Publicidad',
    'Mascotas',
    'Moda y Ropa',
    'Muebles y Equipamiento',
    'Salud y Bienestar',
    'Servicios',
    'Software y Aplicaciones',
    'Tecnología',
    'Vehículos y Automoción',
    'Viajes y Turismo',
    'Otro'
];

type Step = 1 | 2 | 3;

export default function CreateBusinessPage() {
    const router = useRouter();
    const { refreshProfiles } = useActiveProfile();

    const [step, setStep]             = useState<Step>(1);
    const [name, setName]             = useState('');
    const [handle, setHandle]         = useState('');
    const [category, setCategory]     = useState('');
    const [bio, setBio]               = useState('');
    const [sellerUrl, setSellerUrl]   = useState('');
    const [saving, setSaving]         = useState(false);
    const [error, setError]           = useState<string | null>(null);
    const [created, setCreated]       = useState(false);

    // Asegura fila `profiles` en Live antes del POST (evita FK owner_id al crear negocio).
    useEffect(() => {
        void (async () => {
            const { data: { session } } = await supabase.auth.getSession();
            const tok = session?.access_token;
            if (!tok) return;
            await fetch('/api/auth/ensure-profile', {
                method: 'POST',
                headers: { Authorization: `Bearer ${tok}` },
            }).catch(() => {});
        })();
    }, []);

    // Auto-generar handle desde el nombre
    const autoHandle = (n: string) =>
        n.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_\-]/g, '').slice(0, 40);

    const handleNameChange = (v: string) => {
        setName(v);
        if (!handle || handle === autoHandle(name)) setHandle(autoHandle(v));
    };

    const handleHandleChange = (v: string) =>
        setHandle(v.toLowerCase().replace(/[^a-z0-9_\-]/g, '').slice(0, 40));

    const submit = async () => {
        setSaving(true); setError(null);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) throw new Error('Sesión expirada, inicia sesión');

            const res = await fetch('/api/business-profiles', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${session.access_token}`,
                },
                body: JSON.stringify({ name, handle, bio: bio || null, category: category || null, gopocket_seller_id: sellerUrl || null }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || 'Error al crear');

            await refreshProfiles();
            setCreated(true);
        } catch (e: any) {
            setError(e.message);
        }
        setSaving(false);
    };

    if (created) return (
        <div className="min-h-[70vh] flex items-center justify-center px-4">
            <div className="max-w-sm w-full text-center space-y-4">
                <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500" />
                </div>
                <h1 className="text-2xl font-black text-gray-900">¡Perfil creado!</h1>
                <p className="text-gray-500">Tu perfil de empresa <strong>@{handle}</strong> ya está listo.</p>
                <div className="flex flex-col gap-2 pt-2">
                    <button onClick={() => router.push(`/negocio/${handle}`)}
                        className="w-full py-3 rounded-2xl bg-gradient-to-r from-pink-500 to-red-500 text-white font-bold shadow-sm">
                        Ver mi perfil de empresa
                    </button>
                    <button onClick={() => router.push('/dashboard')}
                        className="w-full py-3 rounded-2xl bg-gray-100 text-gray-700 font-bold">
                        Ir al feed
                    </button>
                </div>
            </div>
        </div>
    );

    return (
        <div className="min-h-[70vh] px-4 py-8">
            <div className="max-w-md mx-auto">

                {/* Header */}
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-pink-500 to-red-500 flex items-center justify-center shadow-sm">
                        <Building2 className="w-5 h-5 text-white" />
                    </div>
                    <div>
                        <h1 className="text-xl font-black text-gray-900">Crear perfil de empresa</h1>
                        <p className="text-xs text-gray-400">Paso {step} de 3</p>
                    </div>
                </div>

                {/* Progress */}
                <div className="flex gap-1.5 mb-6">
                    {[1, 2, 3].map(s => (
                        <div key={s} className={`h-1.5 flex-1 rounded-full transition-colors ${s <= step ? 'bg-pink-500' : 'bg-gray-200'}`} />
                    ))}
                </div>

                {/* Steps */}
                {step === 1 && (
                    <div className="space-y-4">
                        <h2 className="text-base font-bold text-gray-800">Información básica</h2>

                        <div>
                            <label className="block text-xs font-bold text-gray-600 mb-1">Nombre de la empresa *</label>
                            <input
                                value={name} onChange={e => handleNameChange(e.target.value)}
                                placeholder="Ej: Herbalife Arturo"
                                maxLength={80}
                                className="w-full px-4 py-3 rounded-2xl border border-gray-200 bg-white text-gray-900 text-sm focus:outline-none focus:border-pink-400 shadow-sm"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-600 mb-1">Handle (@) *</label>
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-bold">@</span>
                                <input
                                    value={handle} onChange={e => handleHandleChange(e.target.value)}
                                    placeholder="herbalife-arturo"
                                    maxLength={40}
                                    className="w-full pl-8 pr-4 py-3 rounded-2xl border border-gray-200 bg-white text-gray-900 text-sm focus:outline-none focus:border-pink-400 shadow-sm"
                                />
                            </div>
                            <p className="text-[10px] text-gray-400 mt-1">Solo letras minúsculas, números, - y _</p>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-600 mb-1">Categoría</label>
                            <select
                                value={category} onChange={e => setCategory(e.target.value)}
                                className="w-full px-4 py-3 rounded-2xl border border-gray-200 bg-white text-gray-900 text-sm focus:outline-none focus:border-pink-400 shadow-sm"
                            >
                                <option value="">Seleccionar categoría...</option>
                                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>
                    </div>
                )}

                {step === 2 && (
                    <div className="space-y-4">
                        <h2 className="text-base font-bold text-gray-800">Descripción</h2>
                        <div>
                            <label className="block text-xs font-bold text-gray-600 mb-1">Bio / Descripción</label>
                            <textarea
                                value={bio} onChange={e => setBio(e.target.value)}
                                placeholder="Describe qué ofrece tu empresa..."
                                maxLength={500}
                                rows={5}
                                className="w-full px-4 py-3 rounded-2xl border border-gray-200 bg-white text-gray-900 text-sm focus:outline-none focus:border-pink-400 shadow-sm resize-none"
                            />
                            <p className="text-[10px] text-gray-400 mt-1 text-right">{bio.length}/500</p>
                        </div>
                        <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4">
                            <div className="flex items-center gap-1.5 mb-1">
                                <Store className="w-3.5 h-3.5 text-blue-500" />
                                <p className="text-xs font-bold text-blue-700">Foto de perfil y portada</p>
                            </div>
                            <p className="text-[11px] text-blue-600">Podrás subir tu logo y portada después de crear el perfil, desde la sección de configuración.</p>
                        </div>
                    </div>
                )}

                {step === 3 && (
                    <div className="space-y-4">
                        <h2 className="text-base font-bold text-gray-800">Enlace a GoPocket (opcional)</h2>
                        <p className="text-xs text-gray-500">Si tienes artículos publicados en GoPocket, ingresa el ID o URL de tu perfil de vendedor para mostrarlos en tu pestaña de Tienda.</p>
                        <div>
                            <label className="block text-xs font-bold text-gray-600 mb-1">URL o ID de vendedor en GoPocket</label>
                            <input
                                value={sellerUrl} onChange={e => setSellerUrl(e.target.value)}
                                placeholder="https://gopocket.com.mx/perfil/..."
                                className="w-full px-4 py-3 rounded-2xl border border-gray-200 bg-white text-gray-900 text-sm focus:outline-none focus:border-pink-400 shadow-sm"
                            />
                        </div>
                        <p className="text-[10px] text-gray-400">Puedes dejarlo vacío y configurarlo después.</p>

                        {/* Resumen */}
                        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 space-y-2">
                            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Resumen</p>
                            <p className="text-sm font-bold text-gray-900">{name}</p>
                            <p className="text-xs text-pink-500 font-semibold">@{handle}</p>
                            {category && <p className="text-xs text-gray-500">{category}</p>}
                        </div>
                    </div>
                )}

                {/* Error */}
                {error && (
                    <div className="mt-4 bg-red-50 border border-red-200 rounded-2xl p-3 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                        <p className="text-xs text-red-700">{error}</p>
                    </div>
                )}

                {/* Botones */}
                <div className="flex gap-3 mt-6">
                    {step > 1 && (
                        <button onClick={() => setStep(s => (s - 1) as Step)}
                            className="flex items-center gap-1.5 px-5 py-3 rounded-2xl border border-gray-200 bg-white text-gray-700 font-bold text-sm shadow-sm hover:bg-gray-50">
                            <ArrowLeft className="w-4 h-4" /> Atrás
                        </button>
                    )}
                    {step < 3 ? (
                        <button
                            disabled={step === 1 && (!name.trim() || !handle.trim())}
                            onClick={() => setStep(s => (s + 1) as Step)}
                            className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-gradient-to-r from-pink-500 to-red-500 text-white font-bold text-sm shadow-sm disabled:opacity-50">
                            Siguiente <ArrowRight className="w-4 h-4" />
                        </button>
                    ) : (
                        <button onClick={submit} disabled={saving}
                            className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-gradient-to-r from-pink-500 to-red-500 text-white font-bold text-sm shadow-sm disabled:opacity-70">
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                            {saving ? 'Creando...' : 'Crear perfil de empresa'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
