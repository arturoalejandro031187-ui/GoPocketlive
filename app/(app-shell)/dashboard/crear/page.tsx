'use client';

import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabase/client';
import Link from 'next/link';
import { RichTextEditor } from '@/components/ui/RichTextEditor';
import {
    Radio, ArrowLeft, ArrowRight, ImagePlus, X, Trash2,
    Tv, Mic, GraduationCap, Ticket, Heart, Gamepad2,
    Briefcase, Music, BookOpen, Calendar, Clock, Users,
    DollarSign, AlertTriangle, Upload, Check, Loader2
} from 'lucide-react';
import { useActiveProfile } from '@/hooks/useBusinessProfile';
import { ProfileSwitcher } from '@/components/business/ProfileSwitcher';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';

// ─── Event Types ─────────────────────────────────────
const EVENT_TYPES = [
    { id: 'venta_live', label: 'Venta Live', icon: Tv, color: '#f44336', desc: 'Vende productos en vivo a tu audiencia', priceLabel: 'Precio del producto' },
    { id: 'masterclass', label: 'Masterclass', icon: GraduationCap, color: '#9c27b0', desc: 'Enseña algo increíble a tu audiencia', priceLabel: 'Precio de acceso' },
    { id: 'servicio', label: 'Servicio', icon: Briefcase, color: '#2196f3', desc: 'Ofrece consultas y servicios profesionales', priceLabel: 'Precio por sesión' },
    { id: 'podcast', label: 'Podcast / Radio', icon: Mic, color: '#ff9800', desc: 'Transmite audio en vivo con donaciones', priceLabel: null },
    { id: 'concierto', label: 'Concierto / Evento', icon: Music, color: '#e91e63', desc: 'Evento de pago por ver (pay-per-view)', priceLabel: 'Precio del boleto' },
    { id: 'rifa', label: 'Rifa / Sorteo', icon: Ticket, color: '#4caf50', desc: 'Vende boletos numerados con premios', priceLabel: 'Precio por boleto' },
    { id: 'beneficencia', label: 'Beneficencia', icon: Heart, color: '#00bcd4', desc: 'Recauda fondos para una causa', priceLabel: null },
    { id: 'streamer', label: 'Streamer', icon: Gamepad2, color: '#673ab7', desc: 'Transmite para tu audiencia con regalos', priceLabel: null },
    { id: 'despacho', label: '21 Black', icon: Briefcase, color: '#607d8b', desc: 'Mesa privada de Blackjack en Vivo', priceLabel: 'Entrada a mesa' },
] as const;

type EventType = typeof EVENT_TYPES[number]['id'];

export default function CreateEventPage() {
    const [step, setStep] = useState(1);
    const [eventType, setEventType] = useState<EventType | null>(null);
    const [form, setForm] = useState({
        title: '',
        description: '',
        price: '',
        scheduledDate: '',
        scheduledTime: '',
        duration: '60',
        maxAttendees: '',
        // Rifa fields
        totalTickets: '',
        prizeDescription: '',
        legalAccepted: false,
        // Despacho fields
        appointmentDuration: '30',
    });
    const [images, setImages] = useState<string[]>([]); // These will be the final R2 URLs
    const [previews, setPreviews] = useState<string[]>([]); // Same as images
    const [uploadingImages, setUploadingImages] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState<string | null>(null);
    const { activeBusinessProfile } = useActiveProfile();
    const fileRef = useRef<HTMLInputElement>(null);

    const selectedType = EVENT_TYPES.find(t => t.id === eventType);
    const needsPrice = selectedType?.priceLabel !== null;
    const isRifa = eventType === 'rifa';
    const isDespacho = eventType === 'despacho';
    const isFree = eventType === 'podcast' || eventType === 'beneficencia' || eventType === 'streamer';

    // Image handling
    const addImages = async (files: FileList | null) => {
        if (!files) return;
        const newFileList = Array.from(files).slice(0, 15 - images.length);
        if (newFileList.length === 0) return;

        setUploadingImages(true);
        setError('');

        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData.session?.access_token;
            if (!token) throw new Error('Inicia sesión para subir imágenes');

            const uploadedUrls: string[] = [];

            for (const file of newFileList) {
                // Optimization: Preview locally first if needed, but here we upload immediately
                const formData = new FormData();
                formData.append('file', file);
                formData.append('folder', 'live-events');

                const res = await fetch('/api/upload', {
                    method: 'POST',
                    headers: { authorization: `Bearer ${token}` },
                    body: formData,
                });

                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    console.error('Upload failed:', errData);
                    continue;
                }

                const data = await res.json();
                if (data.url) {
                    uploadedUrls.push(data.url);
                }
            }

            setImages(prev => [...prev, ...uploadedUrls]);
            setPreviews(prev => [...prev, ...uploadedUrls]);
        } catch (err: any) {
            console.error('Image selection/upload error:', err);
            setError('Error al subir algunas imágenes. Intenta de nuevo.');
        } finally {
            setUploadingImages(false);
        }
    };

    const removeImage = (index: number) => {
        setImages(prev => prev.filter((_, i) => i !== index));
        setPreviews(prev => prev.filter((_, i) => i !== index));
    };

    // Submit
    const handleSubmit = async () => {
        if (!eventType) return;
        setError('');
        setSubmitting(true);

        try {
            const { data: userData } = await supabase.auth.getUser();
            if (!userData?.user) throw new Error('No autenticado');

            if (uploadingImages) throw new Error('Espera a que terminen de subirse las imágenes');

            const imageUrls = images;

            // Build event_config
            const eventConfig: Record<string, any> = {
                scheduled_at: form.scheduledDate && form.scheduledTime
                    ? new Date(`${form.scheduledDate}T${form.scheduledTime}`).toISOString()
                    : null,
                duration_minutes: parseInt(form.duration) || 60,
                max_attendees: form.maxAttendees ? parseInt(form.maxAttendees) : null,
                accepting_donations: isFree,
            };

            if (isRifa) {
                eventConfig.total_tickets = parseInt(form.totalTickets) || 100;
                eventConfig.prize_description = form.prizeDescription;
                eventConfig.requires_legal_disclaimer = true;
                eventConfig.legal_disclaimer_accepted = form.legalAccepted;
            }

            if (isDespacho) {
                eventConfig.appointment_duration = parseInt(form.appointmentDuration) || 30;
                eventConfig.is_private = true;
            }

            // Create live session via API (bypasses RLS)
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData.session?.access_token;
            if (!token) throw new Error('Sesión expirada. Inicia sesión de nuevo.');

            const createRes = await fetch('/api/events/create', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    title: form.title,
                    description: form.description,
                    event_type: eventType,
                    thumbnail_url: imageUrls[0] || null,
                    price: parseFloat(form.price) || 0,
                    business_profile_id: activeBusinessProfile?.id || null, // <--- ID del negocio activo
                    event_config: eventConfig,
                }),
            });

            const createData = await createRes.json();
            if (!createRes.ok) throw new Error(createData.error || 'Error al crear evento');

            setSuccess(createData.id);
        } catch (err: any) {
            console.error('Event creation error:', err);
            setError(err.message || 'Error al crear el evento');
        } finally {
            setSubmitting(false);
        }
    };

    // Success screen
    if (success) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
                <div className="text-center max-w-md">
                    <div className="w-20 h-20 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Check className="w-10 h-10 text-green-400" />
                    </div>
                    <h1 className="text-2xl font-bold text-gray-900 mb-2">¡Evento Creado!</h1>
                    <p className="text-sm text-gray-500 mb-6">Tu evento está listo. Puedes iniciar la transmisión cuando quieras.</p>
                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                        <Link href={`/live/preview?title=${encodeURIComponent(form.title)}&event_type=${encodeURIComponent(eventType || 'venta-live')}&session_id=${success}`}
                            className="bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors">
                            🎬 Abrir Estudio
                        </Link>
                        <Link href="/dashboard"
                            className="bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold px-6 py-3 rounded-xl text-sm border border-gray-200 transition-colors">
                            Ir al Dashboard
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 text-gray-900">
            {/* Header */}
            <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-gray-200">
                <div className="max-w-3xl mx-auto flex items-center justify-between px-4 py-3">
                    <Link href="/dashboard" className="flex items-center gap-2 text-gray-500 hover:text-gray-800 transition-colors">
                        <ArrowLeft className="w-5 h-5" />
                        <span className="text-sm font-medium">Dashboard</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <GoPocketLiveLogo size="sm" linkTo="" />
                        <span className="text-sm font-bold ml-1">· Crear Evento</span>
                    </div>
                    <div className="w-20" /> {/* spacer */}
                </div>
                {/* Progress */}
                <div className="max-w-3xl mx-auto px-4 pb-2">
                    <div className="flex items-center gap-2">
                        {[1, 2, 3].map(s => (
                            <div key={s} className={`flex-1 h-1 rounded-full transition-colors ${s <= step ? 'bg-red-500' : 'bg-gray-300'}`} />
                        ))}
                    </div>
                    <div className="flex justify-between mt-1">
                        <span className={`text-[10px] ${step >= 1 ? 'text-gray-900' : 'text-gray-400'}`}>Tipo</span>
                        <span className={`text-[10px] ${step >= 2 ? 'text-gray-900' : 'text-gray-400'}`}>Detalles</span>
                        <span className={`text-[10px] ${step >= 3 ? 'text-gray-900' : 'text-gray-400'}`}>Configurar</span>
                    </div>
                </div>
            </header>

            <main className="max-w-3xl mx-auto px-4 py-8">
                {error && (
                    <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-600 text-sm flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 flex-shrink-0" /> {error}
                    </div>
                )}

                {/* ═══════════ STEP 1: Event Type ═══════════ */}
                {step === 1 && (
                    <div>
                        <h1 className="text-2xl font-bold mb-2 text-gray-900">¿Qué tipo de evento quieres crear?</h1>
                        <p className="text-sm text-gray-500 mb-8">Elige el formato que mejor se adapte a tu contenido</p>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {EVENT_TYPES.map(type => {
                                const Icon = type.icon;
                                const isSelected = eventType === type.id;
                                return (
                                    <button
                                        key={type.id}
                                        onClick={() => setEventType(type.id as EventType)}
                                        className={`p-4 rounded-xl border-2 text-left transition-all hover:scale-[1.02] ${isSelected
                                            ? 'border-red-500 bg-red-50'
                                            : 'border-gray-200 bg-white hover:border-gray-300 shadow-sm'
                                            }`}
                                    >
                                        <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3"
                                            style={{ background: `${type.color}20` }}>
                                            <Icon className="w-5 h-5" style={{ color: type.color }} />
                                        </div>
                                        <h3 className="font-bold text-sm text-gray-900">{type.label}</h3>
                                        <p className="text-[11px] text-gray-500 mt-1 leading-tight">{type.desc}</p>
                                    </button>
                                );
                            })}
                        </div>

                        {eventType === 'venta_live' && (
                            <div className="mt-6 p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-sm">
                                <p className="font-semibold mb-1">💡 Las ventas se publican desde GoPocket</p>
                                <p className="text-xs text-blue-600">Al publicar un producto en GoPocket y hacer Live, aparecerá automáticamente aquí. Usa el botón para ir a publicar.</p>
                            </div>
                        )}

                        <div className="flex justify-end mt-8">
                            {eventType === 'venta_live' ? (
                                <a
                                    href="https://www.gopocket.com.mx/sell"
                                    className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors"
                                >
                                    Ir a Publicar en GoPocket <ArrowRight className="w-4 h-4" />
                                </a>
                            ) : (
                                <button
                                    onClick={() => eventType && setStep(2)}
                                    disabled={!eventType}
                                    className="flex items-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:hover:bg-red-600 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors"
                                >
                                    Siguiente <ArrowRight className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {/* ═══════════ STEP 2: Details ═══════════ */}
                {step === 2 && (
                    <div>
                        <h1 className="text-2xl font-bold mb-2 text-gray-900">Detalles del evento</h1>
                        <p className="text-sm text-gray-500 mb-8">
                            Información que verán los usuarios en tu anuncio
                        </p>

                        <div className="mb-8 p-4 bg-white border border-gray-200 rounded-2xl shadow-sm flex items-center justify-between">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900">Transmitir como...</h3>
                                <p className="text-[11px] text-gray-500">Tu identidad pública durante el live</p>
                            </div>
                            <ProfileSwitcher compact />
                        </div>

                        <div className="space-y-6">
                            {/* Title */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                    Título del evento *
                                </label>
                                <input type="text" value={form.title}
                                    onChange={e => setForm({ ...form, title: e.target.value })}
                                    placeholder={eventType === 'masterclass' ? 'Ej: Aprende React desde cero' :
                                        eventType === 'rifa' ? 'Ej: Gran Rifa iPhone 16 Pro Max' :
                                            eventType === 'podcast' ? 'Ej: El Podcast de Negocios' :
                                                'Ej: Mi evento en vivo'}
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
                                    maxLength={150}
                                />
                                <span className="text-[10px] text-gray-400 mt-1 block text-right">{form.title.length}/150</span>
                            </div>

                            {/* Description */}
                            <RichTextEditor
                                value={form.description}
                                onChange={(html) => setForm({ ...form, description: html })}
                                placeholder="Describe tu evento, qué van a ver los asistentes, qué incluye..."
                                minHeight="200px"
                                availableImages={previews}
                            />

                            {/* Images */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                    Imágenes (máx. 15)
                                </label>
                                <div className="flex flex-wrap gap-2">
                                    {previews.map((src, i) => (
                                        <div key={i} className="relative w-20 h-20 rounded-lg overflow-hidden group border border-gray-200">
                                            <img src={src} alt="" className="w-full h-full object-cover" />
                                            <button onClick={() => removeImage(i)}
                                                className="absolute top-1 right-1 p-1 bg-red-600/80 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Trash2 className="w-3 h-3" />
                                            </button>
                                        </div>
                                    ))}
                                    {uploadingImages && (
                                        <div className="w-20 h-20 rounded-lg border-2 border-dashed border-red-200 flex flex-col items-center justify-center gap-1 bg-red-50 text-red-500">
                                            <Loader2 className="w-5 h-5 animate-spin" />
                                            <span className="text-[10px] font-bold">Subiendo...</span>
                                        </div>
                                    )}
                                    {images.length < 15 && !uploadingImages && (
                                        <button onClick={() => fileRef.current?.click()}
                                            className="w-20 h-20 rounded-lg border-2 border-dashed border-white/20 hover:border-white/40 flex flex-col items-center justify-center gap-1 transition-colors">
                                            <ImagePlus className="w-5 h-5 text-gray-500" />
                                            <span className="text-[10px] text-gray-500">Subir</span>
                                        </button>
                                    )}
                                </div>
                                <input ref={fileRef} type="file" accept="image/*" multiple
                                    className="hidden" onChange={e => addImages(e.target.files)} />
                            </div>

                            {/* Price */}
                            {needsPrice && (
                                <div>
                                    <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                        <DollarSign className="w-3 h-3 inline" /> {selectedType?.priceLabel} (MXN) *
                                    </label>
                                    <input type="number" value={form.price}
                                        onChange={e => setForm({ ...form, price: e.target.value })}
                                        placeholder="0.00"
                                        min="0" step="0.01"
                                        className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500" />
                                </div>
                            )}
                            {isFree && (
                                <div className="bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-3 text-sm text-green-400 flex items-center gap-2">
                                    <Heart className="w-4 h-4" />
                                    Este tipo de evento es gratuito. Los espectadores pueden enviar donaciones y regalos.
                                </div>
                            )}
                        </div>

                        <div className="flex justify-between mt-8">
                            <button onClick={() => setStep(1)}
                                className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold px-6 py-3 rounded-xl text-sm border border-gray-200 transition-colors">
                                <ArrowLeft className="w-4 h-4" /> Atrás
                            </button>
                            <button
                                onClick={() => form.title.trim() && setStep(3)}
                                disabled={!form.title.trim()}
                                className="flex items-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors"
                            >
                                Siguiente <ArrowRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}

                {/* ═══════════ STEP 3: Config ═══════════ */}
                {step === 3 && (
                    <div>
                        <h1 className="text-2xl font-bold mb-2 text-gray-900">Configuración del evento</h1>
                        <p className="text-sm text-gray-500 mb-8">
                            Fecha, duración y opciones específicas para {selectedType?.label}
                        </p>

                        <div className="space-y-6">
                            {/* Schedule */}
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                        <Calendar className="w-3 h-3 inline" /> Fecha
                                    </label>
                                    <input type="date" value={form.scheduledDate}
                                        onChange={e => setForm({ ...form, scheduledDate: e.target.value })}
                                        className="w-full bg-[#181818] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-red-500 [color-scheme:dark]" />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                        <Clock className="w-3 h-3 inline" /> Hora
                                    </label>
                                    <input type="time" value={form.scheduledTime}
                                        onChange={e => setForm({ ...form, scheduledTime: e.target.value })}
                                        className="w-full bg-[#181818] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-red-500 [color-scheme:dark]" />
                                </div>
                            </div>

                            {/* Duration */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                    Duración estimada (minutos)
                                </label>
                                <select value={form.duration}
                                    onChange={e => setForm({ ...form, duration: e.target.value })}
                                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:border-red-500">
                                    <option value="15">15 minutos</option>
                                    <option value="30">30 minutos</option>
                                    <option value="60">1 hora</option>
                                    <option value="90">1.5 horas</option>
                                    <option value="120">2 horas</option>
                                    <option value="180">3 horas</option>
                                    <option value="240">4 horas</option>
                                </select>
                            </div>

                            {/* Max attendees */}
                            <div>
                                <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                    <Users className="w-3 h-3 inline" /> Aforo máximo (opcional)
                                </label>
                                <input type="number" value={form.maxAttendees}
                                    onChange={e => setForm({ ...form, maxAttendees: e.target.value })}
                                    placeholder="Sin límite"
                                    className="w-full bg-[#181818] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-red-500" />
                            </div>

                            {/* ── Rifa specific ── */}
                            {isRifa && (
                                <div className="bg-[#181818] rounded-xl border border-white/10 p-5 space-y-4">
                                    <h3 className="font-bold text-sm flex items-center gap-2">
                                        <Ticket className="w-4 h-4 text-green-400" /> Configuración de Rifa
                                    </h3>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                            Total de boletos
                                        </label>
                                        <input type="number" value={form.totalTickets}
                                            onChange={e => setForm({ ...form, totalTickets: e.target.value })}
                                            placeholder="100"
                                            className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                            Descripción del premio
                                        </label>
                                        <textarea value={form.prizeDescription}
                                            onChange={e => setForm({ ...form, prizeDescription: e.target.value })}
                                            placeholder="Describe los premios de la rifa..."
                                            rows={3}
                                            className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-red-500 resize-none" />
                                    </div>

                                    {/* Legal Disclaimer */}
                                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4">
                                        <div className="flex items-start gap-3">
                                            <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                                            <div>
                                                <p className="text-xs text-amber-300 font-bold mb-1">Aviso Legal Obligatorio</p>
                                                <p className="text-[11px] text-amber-200/80 leading-relaxed">
                                                    GoPocket Live actúa estrictamente como intermediario tecnológico.
                                                    La organización del evento y la obtención de permisos legales
                                                    (SEGOB u otros) son responsabilidad exclusiva del organizador.
                                                </p>
                                                <label className="flex items-center gap-2 mt-3 cursor-pointer">
                                                    <input type="checkbox" checked={form.legalAccepted}
                                                        onChange={e => setForm({ ...form, legalAccepted: e.target.checked })}
                                                        className="w-4 h-4 rounded border-amber-500 bg-transparent accent-red-500" />
                                                    <span className="text-xs text-white font-medium">
                                                        Acepto la responsabilidad total como organizador
                                                    </span>
                                                </label>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* ── 21 Black specific ── */}
                            {isDespacho && (
                                <div className="bg-[#181818] rounded-xl border border-white/10 p-5 space-y-4">
                                    <h3 className="font-bold text-sm flex items-center gap-2">
                                        <Briefcase className="w-4 h-4 text-blue-400" /> Configuración de Mesa 21 Black
                                    </h3>
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-400 mb-1.5">
                                            Duración de la sesión
                                        </label>
                                        <select value={form.appointmentDuration}
                                            onChange={e => setForm({ ...form, appointmentDuration: e.target.value })}
                                            className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:border-red-500">
                                            <option value="15">15 minutos</option>
                                            <option value="30">30 minutos</option>
                                            <option value="45">45 minutos</option>
                                            <option value="60">1 hora</option>
                                        </select>
                                    </div>
                                    <p className="text-[11px] text-gray-500">
                                        🔒 Las citas se realizan en salas privadas 1-a-1 con escrow de pago.
                                    </p>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-between mt-8">
                            <button onClick={() => setStep(2)}
                                className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-800 font-semibold px-6 py-3 rounded-xl text-sm border border-gray-200 transition-colors">
                                <ArrowLeft className="w-4 h-4" /> Atrás
                            </button>
                            <button
                                onClick={handleSubmit}
                                disabled={submitting || (isRifa && !form.legalAccepted)}
                                className="flex items-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white font-bold px-8 py-3 rounded-xl text-sm transition-colors"
                            >
                                {submitting ? (
                                    <><Loader2 className="w-4 h-4 animate-spin" /> Publicando...</>
                                ) : (
                                    <><Upload className="w-4 h-4" /> Publicar Evento</>
                                )}
                            </button>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
