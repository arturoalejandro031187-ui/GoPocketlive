'use client';

import { useState, useRef, type Dispatch, type SetStateAction } from 'react';
import { ImagePlus, X, Loader2, Layers } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { VideoOverlayItem } from '@/lib/video-overlay-types';
import { defaultNewOverlay } from '@/lib/video-overlay-types';

interface PodcastOverlayUploaderProps {
    sessionId: string;
    overlays: VideoOverlayItem[];
    /** Compatible con setState: acepta valor o función para no perder PNGs al añadir varios seguidos */
    onOverlaysChange: Dispatch<SetStateAction<VideoOverlayItem[]>>;
}

const MAX = 12;

export function PodcastOverlayUploader({ sessionId, overlays, onOverlaysChange }: PodcastOverlayUploaderProps) {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.type !== 'image/png') {
            setError('Solo PNG (transparencia sobre el video)');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setError('Máximo 5MB por imagen');
            return;
        }
        if (overlays.length >= MAX) {
            setError(`Máximo ${MAX} imágenes`);
            return;
        }

        setUploading(true);
        setError(null);

        try {
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;
            if (!token) {
                setError('Inicia sesión para subir imágenes');
                setUploading(false);
                return;
            }

            const formData = new FormData();
            formData.append('file', file);
            formData.append('folder', `podcast-overlays/${sessionId}`);

            const res = await fetch('/api/upload', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || 'Upload failed');
            }

            const url = data.variants?.large || data.url;
            const next = defaultNewOverlay(url);
            onOverlaysChange((prev) => [...prev, next]);
        } catch (err: unknown) {
            console.error('[PodcastOverlay] Upload error:', err);
            setError(err instanceof Error ? err.message : 'Error al subir imagen');
        } finally {
            setUploading(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const remove = (id: string) => {
        onOverlaysChange((prev) => prev.filter((o) => o.id !== id));
    };

    return (
        <div className="space-y-2">
            <input
                ref={fileRef}
                type="file"
                accept="image/png"
                onChange={handleUpload}
                className="hidden"
                id="podcast-overlay-upload"
            />

            {overlays.length > 0 && (
                <ul className="space-y-2 max-h-40 overflow-y-auto live-scroll pr-1">
                    {overlays.map((o) => (
                        <li
                            key={o.id}
                            className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 p-1.5"
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={o.url} alt="" className="h-10 w-14 shrink-0 rounded object-contain bg-black/40" />
                            <span className="min-w-0 flex-1 truncate text-[9px] text-gray-500">
                                PNG · Arrastra y redimensiona en el video
                            </span>
                            <button
                                type="button"
                                onClick={() => remove(o.id)}
                                className="shrink-0 rounded-full bg-black/50 p-1 hover:bg-red-600/80"
                                aria-label="Quitar overlay"
                            >
                                <X className="h-3 w-3 text-white" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading || overlays.length >= MAX}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-white/15 bg-white/5 py-3.5 text-gray-400 transition-all hover:border-orange-500/40 hover:bg-orange-500/5 hover:text-orange-300 disabled:opacity-50"
            >
                {uploading ? (
                    <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Subiendo a Cloudflare...
                    </>
                ) : (
                    <>
                        <ImagePlus className="h-4 w-4" /> Añadir PNG encima del video
                    </>
                )}
            </button>

            {error && (
                <div className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2">
                    <p className="flex-1 text-[10px] text-red-400">{error}</p>
                    <button type="button" onClick={() => setError(null)} className="text-red-400 hover:text-red-300">
                        <X className="h-3 w-3" />
                    </button>
                </div>
            )}

            <p className="flex items-start gap-1.5 text-[9px] leading-relaxed text-gray-600">
                <Layers className="mt-0.5 h-3 w-3 shrink-0 text-gray-500" />
                PNG con transparencia · Coloca y redimensiona en la vista previa del live · Se sincroniza con la audiencia
            </p>
            <p className="text-center text-[9px] text-gray-600">☁️ Cloudflare · Se elimina al terminar el live</p>
        </div>
    );
}
