'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { Plus, Loader2, AlertTriangle, X, Play } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { inferStoryMimeType } from '@/lib/stories/story-mime-infer';
import { useOfferMediaSourceSheet } from '@/lib/hooks/useOfferMediaSourceSheet';
import { MediaSourceSheet } from '@/components/media/MediaSourceSheet';

interface StoryUploaderProps {
    /** Callback: al subir exitosamente, recargar la lista */
    onUploaded?: () => void;
    userAvatarUrl?: string | null;
    userDisplayName?: string;
    /** Si viene, la historia se guarda en el muro del negocio (columna business_profile_id). */
    businessProfileId?: string | null;
    /** `card` = tarjeta vertical tipo Facebook (por defecto). `ring` = anillos circulares (legacy). */
    variant?: 'card' | 'ring';
    /** Solo variant ring: si ya hay historias activas */
    hasActiveStories?: boolean;
    allViewed?: boolean;
    onOpenMyStories?: () => void;
    storyPreviewUrl?: string | null;
    storyPreviewShowVideoBadge?: boolean;
}

const MAX_VIDEO_DURATION_S = 15; // 15 segundos máximo
const MAX_VIDEO_SIZE_MB = 10;
const SUPPORTED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp'];

export function StoryUploader({
    onUploaded,
    userAvatarUrl,
    userDisplayName,
    businessProfileId = null,
    variant = 'card',
    hasActiveStories = false,
    allViewed = true,
    onOpenMyStories,
    storyPreviewUrl,
    storyPreviewShowVideoBadge = false,
}: StoryUploaderProps) {
    const [uploading, setUploading] = useState(false);
    const [preview, setPreview] = useState<{ url: string; type: 'image' | 'video'; file: File } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [progress, setProgress] = useState(0);
    const galleryInputRef = useRef<HTMLInputElement>(null);
    /** Cámara solo foto: en Android, `accept` mixto + `capture` abre casi siempre modo foto. */
    const cameraPhotoInputRef = useRef<HTMLInputElement>(null);
    const cameraVideoInputRef = useRef<HTMLInputElement>(null);
    const [sourceSheetOpen, setSourceSheetOpen] = useState(false);
    const offerSourceSheet = useOfferMediaSourceSheet();

    const openStoryPicker = () => {
        if (offerSourceSheet) setSourceSheetOpen(true);
        else galleryInputRef.current?.click();
    };

    const handleSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setError(null);

        const effectiveType = inferStoryMimeType({ type: file.type, name: file.name });
        const isVideo = effectiveType.startsWith('video/');
        const isImage = effectiveType.startsWith('image/');

        if (!isVideo && !isImage) {
            setError('Solo se permiten imágenes o videos (reconocidos por extensión: mp4, mov, webm, jpg…).');
            return;
        }

        if (isVideo) {
            // Validar tipo de video
            if (!SUPPORTED_VIDEO_TYPES.includes(effectiveType)) {
                setError('Formato de video no compatible. Usa MP4, WebM o MOV.');
                return;
            }
            if (file.size > MAX_VIDEO_SIZE_MB * 1024 * 1024) {
                setError(`El video es muy grande. Máximo ${MAX_VIDEO_SIZE_MB} MB.`);
                return;
            }

            // Validar duración antes de mostrar preview
            const url = URL.createObjectURL(file);
            const tmpVideo = document.createElement('video');
            tmpVideo.src = url;
            tmpVideo.preload = 'metadata';
            await new Promise<void>((res) => {
                tmpVideo.onloadedmetadata = () => res();
                tmpVideo.onerror = () => res();
            });

            if (tmpVideo.duration > MAX_VIDEO_DURATION_S + 1) {
                URL.revokeObjectURL(url);
                setError(`El video es muy largo. Máximo ${MAX_VIDEO_DURATION_S} segundos.`);
                return;
            }

            setPreview({ url, type: 'video', file });
        } else {
            const url = URL.createObjectURL(file);
            setPreview({ url, type: 'image', file });
        }
    };

    /**
     * Genera thumbnail del primer frame del video usando Canvas.
     * Fallback gracioso: si falla (iOS Safari limitaciones), retorna null.
     */
    const generateVideoThumbnail = async (videoUrl: string): Promise<Blob | null> => {
        try {
            const video = document.createElement('video');
            video.src = videoUrl;
            video.crossOrigin = 'anonymous';
            video.muted = true;
            video.playsInline = true;
            await new Promise<void>((res, rej) => {
                video.onloadeddata = () => res();
                video.onerror = rej;
                setTimeout(() => rej(new Error('timeout')), 5000);
            });
            video.currentTime = 0.1;
            await new Promise<void>((res) => {
                video.onseeked = () => res();
                setTimeout(() => res(), 2000); // Fallback si onseeked no dispara (iOS)
            });
            const canvas = document.createElement('canvas');
            const w = Math.min(video.videoWidth, 540);
            const h = Math.round(w * (video.videoHeight / video.videoWidth));
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d')?.drawImage(video, 0, 0, w, h);
            return await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.7));
        } catch {
            // iOS Safari puede fallar — best effort, no es crítico
            return null;
        }
    };

    const handleUpload = async () => {
        if (!preview) return;
        setUploading(true);
        setProgress(10);
        setError(null);

        try {
            const { data: session } = await supabase.auth.getSession();
            const token = session?.session?.access_token;
            if (!token) throw new Error('Sesión expirada');

            const form = new FormData();
            form.append('file', preview.file);
            if (businessProfileId) form.append('business_profile_id', businessProfileId);

            if (preview.type === 'video') {
                setProgress(30);
                // Intentar generar thumbnail (best-effort para iOS Safari)
                const thumbBlob = await generateVideoThumbnail(preview.url);
                if (thumbBlob) {
                    form.append('thumbnail', new File([thumbBlob], 'thumb.webp', { type: 'image/webp' }));
                }

                // Obtener duración real
                const tmpVid = document.createElement('video');
                tmpVid.src = preview.url;
                tmpVid.preload = 'metadata';
                await new Promise<void>((res) => { tmpVid.onloadedmetadata = () => res(); });
                const durSec = Math.round(tmpVid.duration || 0);
                form.append('duration_sec', String(durSec));
            }

            setProgress(60);

            const res = await fetch('/api/stories', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                body: form,
            });

            setProgress(90);
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || 'Error al subir');

            setProgress(100);
            setPreview(null);
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('gp_stories_refresh'));
            }
            onUploaded?.();
        } catch (e: any) {
            setError(e.message || 'Error al subir la historia');
        } finally {
            setUploading(false);
            setProgress(0);
        }
    };

    const cancelPreview = () => {
        if (preview?.url) URL.revokeObjectURL(preview.url);
        setPreview(null);
        setError(null);
    };

    const ringStyle = hasActiveStories
        ? allViewed
            ? 'bg-gray-300'
            : 'bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600'
        : '';

    const innerStorySrc = storyPreviewUrl?.trim() || userAvatarUrl;

    const sharedTail = (
        <>
            <input
                ref={galleryInputRef}
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={handleSelect}
            />
            <input
                ref={cameraPhotoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleSelect}
            />
            <input
                ref={cameraVideoInputRef}
                type="file"
                accept="video/*"
                capture="environment"
                className="hidden"
                onChange={handleSelect}
            />

            <MediaSourceSheet
                open={sourceSheetOpen}
                title="Nueva historia"
                onClose={() => setSourceSheetOpen(false)}
                onPickGallery={() => galleryInputRef.current?.click()}
                onPickCamera={() => cameraPhotoInputRef.current?.click()}
                onPickCameraVideo={() => cameraVideoInputRef.current?.click()}
            />
            {preview && (
                <div className="fixed inset-0 z-[300] bg-black/80 backdrop-blur-sm overflow-y-auto overscroll-contain">
                    <div className="min-h-[100dvh] flex items-center justify-center p-3 sm:p-4 py-6 sm:py-8 box-border">
                        <div
                            className="bg-white rounded-2xl overflow-hidden w-full max-w-[min(92vw,300px)] sm:max-w-[320px] shadow-2xl flex flex-col max-h-[min(92dvh,860px)] mx-auto"
                            role="dialog"
                            aria-modal="true"
                            aria-label="Vista previa de historia"
                        >
                        <div className="relative bg-black w-full shrink-0 overflow-hidden aspect-[9/16] max-h-[min(72dvh,560px)] [&_img]:select-none [&_video]:select-none">
                            {preview.type === 'video' ? (
                                <video
                                    src={preview.url}
                                    className="absolute inset-0 w-full h-full object-contain"
                                    controls
                                    playsInline
                                    muted
                                />
                            ) : (
                                <img src={preview.url} alt="Preview" className="absolute inset-0 w-full h-full object-contain" />
                            )}
                            <button
                                type="button"
                                onClick={cancelPreview}
                                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/50 flex items-center justify-center z-10"
                            >
                                <X className="w-5 h-5 text-white" />
                            </button>
                        </div>

                        {uploading && (
                            <div className="h-1 bg-gray-100 shrink-0">
                                <div
                                    className="h-full bg-gradient-to-r from-pink-500 to-purple-600 transition-all duration-500"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        )}

                        <div className="p-4 space-y-3 shrink-0 bg-white border-t border-gray-100">
                            {error && (
                                <div className="flex items-start gap-2 text-rose-600 bg-rose-50 rounded-xl p-3 text-sm">
                                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                    <span>{error}</span>
                                </div>
                            )}

                            {preview.type === 'video' && (
                                <p className="text-[11px] text-gray-400 text-center leading-relaxed">
                                    En algunos dispositivos el thumbnail puede no generarse automáticamente.
                                    La historia se publicará correctamente igual.
                                </p>
                            )}

                            <div className="flex gap-3">
                                <button
                                    type="button"
                                    onClick={cancelPreview}
                                    disabled={uploading}
                                    className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handleUpload}
                                    disabled={uploading}
                                    className="flex-1 py-3 rounded-xl adm-gradient-r text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-70"
                                >
                                    {uploading ? (
                                        <><Loader2 className="w-4 h-4 animate-spin" /> Subiendo...</>
                                    ) : 'Publicar Historia'}
                                </button>
                            </div>
                        </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );

    if (variant === 'card') {
        const initial = (userDisplayName || 'T')[0].toUpperCase();
        return (
            <>
                <button
                    type="button"
                    onClick={openStoryPicker}
                    className="relative flex-shrink-0 w-[100px] sm:w-[108px] aspect-[9/14] rounded-xl overflow-hidden shadow-md border adm-border-light bg-white text-left group active:scale-[0.98] transition-transform"
                    aria-label="Crea tu momento"
                >
                    <div className="absolute top-0 left-0 right-0 bottom-[46px] overflow-hidden adm-gradient-soft-br">
                        <div className="relative w-full h-full">
                            {userAvatarUrl ? (
                                /* <img> como en el perfil: URL original nítida; next/image + sizes pequeño degradaba la calidad */
                                <img
                                    src={userAvatarUrl}
                                    alt=""
                                    className="absolute inset-0 h-full w-full object-cover"
                                    loading="lazy"
                                    decoding="async"
                                />
                            ) : (
                                <div className="absolute inset-0 flex items-center justify-center adm-gradient-br">
                                    <span className="text-3xl font-bold text-white drop-shadow-sm">{initial}</span>
                                </div>
                            )}
                        </div>
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 h-[46px] bg-gradient-to-b from-[var(--admin-p-softer)] to-white flex flex-col items-center justify-end pb-1.5 pt-5 border-t adm-border-light">
                        <span
                            className="absolute -top-4 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full adm-gradient-r flex items-center justify-center shadow-lg border-[3px] border-white z-10 pointer-events-none"
                            aria-hidden
                        >
                            <Plus className="w-[18px] h-[18px] stroke-[2.5]" />
                        </span>
                        <span className="text-[10px] sm:text-[11px] font-bold adm-text text-center px-1 leading-tight mt-0.5">
                            Crea tu momento
                        </span>
                    </div>
                </button>
                {sharedTail}
            </>
        );
    }

    return (
        <>
            {hasActiveStories ? (
                <div className="flex flex-col items-center gap-1.5 flex-shrink-0">
                    <div className="relative w-16 h-16 flex-shrink-0">
                        <button
                            type="button"
                            onClick={() => onOpenMyStories?.()}
                            className="block w-16 h-16 p-0 border-0 bg-transparent cursor-pointer"
                            aria-label="Ver tus historias"
                        >
                            <div
                                className={`w-16 h-16 rounded-full p-0.5 transition-transform active:scale-95 ${ringStyle}`}
                            >
                                <div className="w-full h-full rounded-full bg-white p-[2px]">
                                    <div className="w-14 h-14 rounded-full overflow-hidden relative bg-gray-100 mx-auto">
                                        {innerStorySrc ? (
                                            <>
                                                <Image
                                                    src={innerStorySrc}
                                                    alt=""
                                                    fill
                                                    sizes="56px"
                                                    className="object-cover"
                                                />
                                                {storyPreviewShowVideoBadge && storyPreviewUrl && (
                                                    <span className="absolute bottom-0.5 right-0.5 w-5 h-5 rounded-full bg-black/55 flex items-center justify-center border border-white/80">
                                                        <Play className="w-2.5 h-2.5 text-white fill-white" />
                                                    </span>
                                                )}
                                            </>
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-pink-400 to-purple-500">
                                                <span className="text-white font-bold text-lg">
                                                    {(userDisplayName || 'T')[0].toUpperCase()}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </button>
                        <button
                            type="button"
                            onClick={openStoryPicker}
                            className="absolute bottom-0 right-0 z-10 w-7 h-7 rounded-full bg-pink-500 flex items-center justify-center shadow-md border-2 border-white"
                            aria-label="Añadir historia"
                        >
                            <Plus className="w-4 h-4 text-white" />
                        </button>
                    </div>
                    <span className="text-[10px] font-semibold text-pink-600 text-center leading-tight max-w-[60px] truncate">
                        Tu historia
                    </span>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={openStoryPicker}
                    className="flex flex-col items-center gap-1.5 flex-shrink-0 group"
                    aria-label="Añadir historia"
                >
                    <div className="w-16 h-16 rounded-full relative bg-gray-100 border-2 border-dashed border-pink-300 group-hover:border-pink-500 transition-colors flex items-center justify-center overflow-hidden">
                        {userAvatarUrl && (
                            <img src={userAvatarUrl} alt="" className="absolute inset-0 w-full h-full object-cover opacity-40" />
                        )}
                        <div className="relative z-10 w-7 h-7 rounded-full bg-pink-500 flex items-center justify-center shadow-sm">
                            <Plus className="w-4 h-4 text-white" />
                        </div>
                    </div>
                    <span className="text-[10px] font-semibold text-pink-600 text-center leading-tight">Tu historia</span>
                </button>
            )}

            {sharedTail}
        </>
    );
}
