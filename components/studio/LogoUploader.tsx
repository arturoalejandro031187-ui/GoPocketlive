'use client';

import { useState, useRef } from 'react';
import { ImagePlus, X, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

interface LogoUploaderProps {
    sessionId: string;
    logoUrl?: string | null;
    onLogoChange?: (url: string | null) => void;
}

export function LogoUploader({ sessionId, logoUrl, onLogoChange }: LogoUploaderProps) {
    const [url, setUrl] = useState<string | null>(logoUrl ?? null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setError('Solo se permiten imágenes (PNG, JPG, WebP)');
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            setError('Máximo 2MB para logos');
            return;
        }

        setUploading(true);
        setError(null);

        try {
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;
            if (!token) {
                setError('Inicia sesión para subir');
                setUploading(false);
                return;
            }

            const formData = new FormData();
            formData.append('file', file);
            formData.append('folder', `studio-logos/${sessionId}`);

            const res = await fetch('/api/upload', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData,
            });
            const data = await res.json();

            if (!res.ok) throw new Error(data.error || 'Error al subir');

            const finalUrl = data.variants?.large || data.url;
            setUrl(finalUrl);
            onLogoChange?.(finalUrl);
        } catch (err: any) {
            setError(err.message || 'Error al subir logo');
        } finally {
            setUploading(false);
        }
    };

    const removeLogo = () => {
        setUrl(null);
        onLogoChange?.(null);
        if (fileRef.current) fileRef.current.value = '';
    };

    return (
        <div className="space-y-2">
            <input ref={fileRef} type="file" accept="image/*" onChange={handleUpload} className="hidden" id="logo-upload" />
            {url ? (
                <div className="relative rounded-xl overflow-hidden border border-white/10 bg-white/5 p-3 flex items-center gap-3">
                    <img src={url} alt="Logo" className="w-14 h-14 object-contain rounded-lg" />
                    <div className="flex-1 min-w-0">
                        <p className="text-[10px] text-emerald-400 font-bold">Logo del show</p>
                        <p className="text-[9px] text-gray-500 truncate">Visible para espectadores</p>
                    </div>
                    <button onClick={removeLogo} className="w-7 h-7 rounded-full bg-red-600/20 hover:bg-red-600/40 flex items-center justify-center transition-colors">
                        <X className="w-3 h-3 text-red-400" />
                    </button>
                </div>
            ) : (
                <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-white/15 hover:border-orange-500/40 bg-white/5 hover:bg-orange-500/5 transition-all text-gray-400 hover:text-orange-400 disabled:opacity-50"
                >
                    {uploading ? (
                        <><Loader2 className="w-4 h-4 animate-spin" /> Subiendo...</>
                    ) : (
                        <><ImagePlus className="w-4 h-4" /> Subir logo del estudio</>
                    )}
                </button>
            )}
            {error && (
                <p className="text-red-400 text-[10px]">{error}</p>
            )}
        </div>
    );
}
