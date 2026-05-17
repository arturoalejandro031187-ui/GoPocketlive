'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { Camera, Loader2, Users, Lock, Globe, ArrowLeft, ShieldCheck } from 'lucide-react';
import { CoverFocalSlider } from '@/components/social/CoverFocalSlider';
import { CoverPanOverlay } from '@/components/social/CoverPanOverlay';
import {
    COMMUNITY_ENGINE_TERMS_TITLE,
    COMMUNITY_ENGINE_TERMS_POINTS,
    COMMUNITY_ENGINE_TERMS_VERSION,
} from '@/lib/communities/engineTerms';
import { compressImageInBrowser } from '@/lib/social/compressImageInBrowser';

export const dynamic = 'force-dynamic';

function clamp01(v: unknown) {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return 0.5;
    return Math.min(1, Math.max(0, n));
}

export default function CrearComunidadPage() {
    const router = useRouter();
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [privacy, setPrivacy] = useState<'public' | 'private'>('public');
    const [coverPreview, setCoverPreview] = useState<string | null>(null);
    const [coverUrl, setCoverUrl] = useState<string | null>(null);
    const [coverUploading, setCoverUploading] = useState(false);
    const [focalX, setFocalX] = useState(0.5);
    const [focalY, setFocalY] = useState(0.5);
    const [showFocal, setShowFocal] = useState(true);
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [showTermsModal, setShowTermsModal] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const coverInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        (async () => {
            const { data } = await supabase.auth.getSession();
            if (!data.session) {
                window.location.href = '/login';
                return;
            }
            setToken(data.session.access_token);
            setLoading(false);
        })();
    }, []);

    const handleCoverFile = async (file: File) => {
        if (!token) return;
        setCoverUploading(true);
        const localPreview = URL.createObjectURL(file);
        setCoverPreview(localPreview);
        try {
            const compressed = await compressImageInBrowser(file, 3.5, 3000);
            const form = new FormData();
            form.append('files', compressed);
            const res = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: form,
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.urls?.[0]) {
                setCoverUrl(data.urls[0]);
                setShowFocal(true);
            } else {
                alert(data.error || 'No se pudo subir la portada');
                setCoverPreview(null);
            }
        } catch {
            alert('Error de red al subir la portada');
            setCoverPreview(null);
        } finally {
            setCoverUploading(false);
        }
    };

    const displayCover = coverUrl || coverPreview;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!token) return;
        const trimmed = name.trim();
        if (trimmed.length < 2) {
            alert('El nombre debe tener al menos 2 caracteres.');
            return;
        }
        if (!acceptedTerms) {
            alert('Debes aceptar el reglamento del motor de comunidades GoPocket.');
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch('/api/communities', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    name: trimmed,
                    description: description.trim() || null,
                    privacy,
                    cover_url: coverUrl,
                    cover_focal_x: focalX,
                    cover_focal_y: focalY,
                    accept_engine_terms: true,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(data.error || 'No se pudo crear la comunidad');
                setSubmitting(false);
                return;
            }
            const id = data.community?.id;
            if (id) router.push(`/comunidad/${id}`);
            else router.push('/dashboard');
        } catch {
            alert('Error de red');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-[50vh] flex items-center justify-center bg-[#F0F2F5]">
                <Loader2 className="w-8 h-8 animate-spin adm-icon" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#F0F2F5] pb-16">
            <div className="max-w-2xl mx-auto px-4 pt-6">
                <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-[color:var(--admin-p-text)] mb-4"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Volver al feed
                </Link>

                <div className="flex items-center gap-3 mb-2">
                    <div className="w-11 h-11 rounded-xl adm-gradient-br flex items-center justify-center shadow-md">
                        <Users className="w-6 h-6 text-white" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-gray-900">Crear comunidad</h1>
                        <p className="text-xs text-gray-500">
                            Como un grupo de Facebook: el muro del grupo es en /comunidad/…; tu perfil /perfil sigue siendo
                            aparte.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="relative w-full rounded-2xl overflow-hidden adm-gradient-br shadow-md border border-gray-100 group">
                        {/* Aspect Ratio Spacer (3:1) */}
                        <div style={{ paddingTop: '33.3333%' }} />

                        <div className="absolute inset-0 w-full h-full">

                        {displayCover ? (
                            <img
                                src={displayCover}
                                alt="Portada de la comunidad"
                                draggable={false}
                                onDragStart={(e) => e.preventDefault()}
                                className="w-full h-full object-cover motion-reduce:transition-none pointer-events-none select-none"
                                style={{
                                    objectPosition: `${(focalX * 100).toFixed(2)}% ${(focalY * 100).toFixed(2)}%`,
                                    objectFit: 'cover',
                                    willChange: 'object-position',
                                    WebkitUserDrag: 'none',
                                    userSelect: 'none',
                                }}
                            />
                        ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-2">
                                <Camera className="w-8 h-8 text-white/60" />
                                <p className="text-white/75 text-[11px] px-4 text-center">
                                    Portada opcional · panorámica recomendada
                                </p>
                            </div>
                        )}

                        {displayCover && token && !coverUploading && showFocal && (
                            <CoverPanOverlay
                                enabled
                                focalX={focalX}
                                focalY={focalY}
                                onLive={(x, y) => {
                                    setFocalX(x);
                                    setFocalY(y);
                                }}
                                onCommit={(x, y) => {
                                    setFocalX(clamp01(x));
                                    setFocalY(clamp01(y));
                                }}
                            />
                        )}

                        {displayCover && token && showFocal && (
                            <div className="pointer-events-auto absolute bottom-2 left-2 z-10 max-h-[calc(100%-8px)] max-w-[min(100%,220px)] overflow-x-hidden overflow-y-auto overscroll-contain">
                                <CoverFocalSlider
                                    valueX={focalX}
                                    valueY={focalY}
                                    token={token}
                                    persistToServer={false}
                                    onPreview={(x, y) => {
                                        setFocalX(clamp01(x));
                                        setFocalY(clamp01(y));
                                    }}
                                    onFocalChange={(x, y) => {
                                        setFocalX(clamp01(x));
                                        setFocalY(clamp01(y));
                                    }}
                                    onClose={() => setShowFocal(false)}
                                />
                            </div>
                        )}

                        <div className="pointer-events-none absolute bottom-3 right-3 z-[8] flex flex-col items-end gap-1">
                            {displayCover && !showFocal && (
                                <button
                                    type="button"
                                    onClick={() => setShowFocal(true)}
                                    className="pointer-events-auto bg-black/50 hover:bg-black/70 backdrop-blur text-white text-[11px] font-semibold px-3 py-1.5 rounded-xl border border-white/20"
                                >
                                    Encuadrar
                                </button>
                            )}
                            <input
                                ref={coverInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) void handleCoverFile(f);
                                    e.target.value = '';
                                }}
                            />
                            <button
                                type="button"
                                onClick={() => coverInputRef.current?.click()}
                                disabled={coverUploading}
                                className="pointer-events-auto flex items-center gap-1.5 bg-black/50 hover:bg-black/70 backdrop-blur text-white text-xs font-semibold px-3 py-2 rounded-xl border border-white/20"
                            >
                                {coverUploading ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Subiendo…
                                    </>
                                ) : (
                                    <>
                                        <Camera className="w-3.5 h-3.5" />
                                        {displayCover ? 'Cambiar portada' : 'Subir portada'}
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>

                    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1.5">
                                Nombre de la comunidad
                            </label>
                            <input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                maxLength={120}
                                placeholder="Ej. Fans de los viernes en vivo"
                                className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm adm-input outline-none"
                                required
                                minLength={2}
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1.5">
                                Descripción (opcional)
                            </label>
                            <textarea
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                rows={3}
                                maxLength={2000}
                                placeholder="De qué va el grupo…"
                                className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm adm-input outline-none resize-y min-h-[80px]"
                            />
                        </div>

                        <div>
                            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Privacidad</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setPrivacy('public')}
                                    className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left transition-all ${
                                        privacy === 'public'
                                            ? 'border-[color:var(--admin-p)] gom-accent-bg-soft'
                                            : 'border-gray-100 hover:border-gray-200'
                                    }`}
                                >
                                    <Globe
                                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                                            privacy === 'public' ? 'adm-icon' : 'text-gray-400'
                                        }`}
                                    />
                                    <div>
                                        <p className="text-sm font-bold text-gray-900">Pública</p>
                                        <p className="text-[11px] text-gray-500 mt-0.5">
                                            Aparece en el carrusel «Comunidades» del inicio. Cualquiera puede ver portada y muro; las
                                            publicaciones pueden salir en el muro global.
                                        </p>
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPrivacy('private')}
                                    className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left transition-all ${
                                        privacy === 'private'
                                            ? 'border-[color:var(--admin-p)] gom-accent-bg-soft'
                                            : 'border-gray-100 hover:border-gray-200'
                                    }`}
                                >
                                    <Lock
                                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                                            privacy === 'private' ? 'adm-icon' : 'text-gray-400'
                                        }`}
                                    />
                                    <div>
                                        <p className="text-sm font-bold text-gray-900">Privada</p>
                                        <p className="text-[11px] text-gray-500 mt-0.5">
                                            No sale en el listado público del inicio (sí en tu carrusel si eres miembro). Portada y
                                            descripción sí se ven para invitar; el muro solo para miembros aprobados.
                                        </p>
                                    </div>
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                        <label className="flex items-start gap-3 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={acceptedTerms}
                                onChange={(e) => setAcceptedTerms(e.target.checked)}
                                className="mt-1 rounded border-gray-300 accent-[color:var(--admin-p)]"
                            />
                            <span className="text-sm text-gray-700">
                                Acepto el{' '}
                                <button
                                    type="button"
                                    className="adm-text font-bold underline"
                                    onClick={() => setShowTermsModal(true)}
                                >
                                    reglamento del motor de comunidades GoPocket
                                </button>{' '}
                                (versión {COMMUNITY_ENGINE_TERMS_VERSION}).
                            </span>
                        </label>
                    </div>

                    <button
                        type="submit"
                        disabled={submitting || !acceptedTerms}
                        className="w-full py-3.5 rounded-2xl gom-accent-bg disabled:opacity-50 disabled:pointer-events-none text-white font-bold text-sm shadow-lg transition-colors flex items-center justify-center gap-2"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                Creando…
                            </>
                        ) : (
                            <>
                                <ShieldCheck className="w-5 h-5" />
                                Crear comunidad
                            </>
                        )}
                    </button>
                </form>
            </div>

            {showTermsModal ? (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="terms-title"
                >
                    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[85vh] overflow-hidden flex flex-col border border-gray-100">
                        <div className="p-5 border-b border-gray-100 shrink-0">
                            <h2 id="terms-title" className="text-lg font-bold text-gray-900">
                                {COMMUNITY_ENGINE_TERMS_TITLE}
                            </h2>
                            <p className="text-[11px] text-gray-400 mt-1">Versión {COMMUNITY_ENGINE_TERMS_VERSION}</p>
                        </div>
                        <ul className="p-5 overflow-y-auto text-sm text-gray-700 space-y-3 list-disc pl-5">
                            {COMMUNITY_ENGINE_TERMS_POINTS.map((p, i) => (
                                <li key={i}>{p}</li>
                            ))}
                        </ul>
                        <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row gap-2 shrink-0 bg-gray-50">
                            <button
                                type="button"
                                onClick={() => setShowTermsModal(false)}
                                className="flex-1 py-2.5 rounded-xl border border-gray-200 font-semibold text-gray-700 hover:bg-gray-100"
                            >
                                Cerrar
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setAcceptedTerms(true);
                                    setShowTermsModal(false);
                                }}
                                className="flex-1 py-2.5 rounded-xl gom-accent-bg font-bold"
                            >
                                Entendido y acepto
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
}
