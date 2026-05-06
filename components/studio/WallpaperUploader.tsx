'use client';

import { useState, useRef } from 'react';
import { ImagePlus, X, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

interface WallpaperUploaderProps {
    sessionId: string;
    onWallpaperChange?: (url: string | null) => void;
}

export function WallpaperUploader({ sessionId, onWallpaperChange }: WallpaperUploaderProps) {
    const [wallpaperUrl, setWallpaperUrl] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    // Track the R2 key for deletion
    const r2KeyRef = useRef<string | null>(null);

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setError('Solo se permiten imágenes');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setError('Máximo 5MB por imagen');
            return;
        }

        setUploading(true);
        setError(null);

        try {
            // Get auth token
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;
            if (!token) {
                setError('Inicia sesión para subir imágenes');
                setUploading(false);
                return;
            }

            // Upload via existing /api/upload → Cloudflare R2
            const formData = new FormData();
            formData.append('file', file);
            formData.append('folder', `wallpapers/${sessionId}`);

            const res = await fetch('/api/upload', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData,
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || 'Upload failed');
            }

            // Use the large variant (best quality for backgrounds)
            const url = data.variants?.large || data.url;
            r2KeyRef.current = data.key || null;
            setWallpaperUrl(url);
            onWallpaperChange?.(url);
        } catch (err: any) {
            console.error('[Wallpaper] Upload error:', err);
            setError(err.message || 'Error al subir imagen');
        } finally {
            setUploading(false);
        }
    };

    const removeWallpaper = () => {
        setWallpaperUrl(null);
        onWallpaperChange?.(null);
        r2KeyRef.current = null;
        if (fileRef.current) fileRef.current.value = '';
    };

    return (
        <div className="space-y-2">
            <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleUpload}
                className="hidden"
                id="wallpaper-upload"
            />

            {wallpaperUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-white/10">
                    <img src={wallpaperUrl} alt="Fondo" className="w-full h-24 object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
                        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                        <span className="text-white text-[10px] font-bold">Fondo activo</span>
                    </div>
                    <button
                        onClick={removeWallpaper}
                        className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/60 hover:bg-red-600/80 flex items-center justify-center transition-colors"
                    >
                        <X className="w-3 h-3 text-white" />
                    </button>
                </div>
            ) : (
                <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="w-full flex items-center justify-center gap-2 py-4 rounded-xl border-2 border-dashed border-white/15 hover:border-purple-500/40 bg-white/5 hover:bg-purple-500/5 transition-all text-gray-400 hover:text-purple-400 disabled:opacity-50"
                >
                    {uploading ? (
                        <><Loader2 className="w-4 h-4 animate-spin" /> Subiendo a Cloudflare...</>
                    ) : (
                        <><ImagePlus className="w-4 h-4" /> Subir wallpaper de fondo</>
                    )}
                </button>
            )}

            {error && (
                <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                    <p className="text-red-400 text-[10px] flex-1">{error}</p>
                    <button onClick={() => setError(null)} className="text-red-400 hover:text-red-300">
                        <X className="w-3 h-3" />
                    </button>
                </div>
            )}

            <p className="text-[9px] text-gray-600 text-center leading-relaxed">
                ☁️ Imagen vía Cloudflare · Se elimina al terminar el live
                <span className="block text-gray-500 mt-0.5">Si el live usa “fondo al apagar cámara”, la imagen solo se ve con la cámara apagada.</span>
            </p>
        </div>
    );
}
