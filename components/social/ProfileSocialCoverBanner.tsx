'use client';

import { useRef } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { CoverFocalSlider } from '@/components/social/CoverFocalSlider';
import { CoverPanOverlay } from '@/components/social/CoverPanOverlay';

export function clampCoverFocal(v: unknown): number {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n)) return 0.5;
    return Math.min(1, Math.max(0, n));
}

const EMPTY_COVER_HINT = '1500 × 500 px recomendado · JPG, PNG o WebP';

export type ProfileSocialCoverBannerProps = {
    coverUrl: string | null;
    coverFocalX: number;
    coverFocalY: number;
    /** Portada editable (tu feed o tu perfil público propio). */
    showControls: boolean;
    token: string | null;
    coverUploading: boolean;
    showFocalSlider: boolean;
    onShowFocalSlider: (show: boolean) => void;
    onFocalLive: (x: number, y: number) => void;
    onFocalCommit: (x: number, y: number) => Promise<void>;
    onFocalSliderSaved: (x: number, y: number) => void;
    onCoverFileSelected: (file: File) => void | Promise<void>;
};

/**
 * Portada social compartida: misma UX en Feed Social (`/dashboard`) y perfil público propio.
 */
export function ProfileSocialCoverBanner({
    coverUrl,
    coverFocalX,
    coverFocalY,
    showControls,
    token,
    coverUploading,
    showFocalSlider,
    onShowFocalSlider,
    onFocalLive,
    onFocalCommit,
    onFocalSliderSaved,
    onCoverFileSelected,
}: ProfileSocialCoverBannerProps) {
    const coverInputRef = useRef<HTMLInputElement>(null);

    return (
        <div className="relative w-full aspect-[3/1] max-h-[400px] bg-gradient-to-br from-red-600 via-pink-600 to-orange-500 overflow-hidden group">
            {coverUrl ? (
                <img
                    src={coverUrl}
                    alt="Portada"
                    className="w-full h-full object-cover"
                    style={{ objectPosition: `${coverFocalX * 100}% ${coverFocalY * 100}%` }}
                />
            ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 select-none">
                    <Camera className="w-9 h-9 text-white/50" />
                    <p className="text-white/70 text-xs">{EMPTY_COVER_HINT}</p>
                </div>
            )}

            {showControls && coverUrl && token && !coverUploading && showFocalSlider && (
                <CoverPanOverlay
                    enabled
                    focalX={coverFocalX}
                    focalY={coverFocalY}
                    onLive={onFocalLive}
                    onCommit={onFocalCommit}
                />
            )}

            {showControls && coverUrl && token && showFocalSlider && (
                <div className="absolute bottom-3 left-3 max-w-[min(100%,280px)] z-10">
                    <CoverFocalSlider
                        valueX={coverFocalX}
                        valueY={coverFocalY}
                        token={token}
                        onClose={() => onShowFocalSlider(false)}
                        onSaved={onFocalSliderSaved}
                    />
                </div>
            )}

            {showControls && (
                <div className="absolute bottom-3 right-4 flex flex-col items-end gap-1">
                    {coverUrl && token && !showFocalSlider && (
                        <button
                            type="button"
                            onClick={() => onShowFocalSlider(true)}
                            className="bg-black/50 hover:bg-black/70 backdrop-blur w-fit min-w-[130px] flex justify-center text-white text-[11px] font-semibold px-3 py-1.5 rounded-xl border border-white/20 transition-all shadow mb-0.5"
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
                            if (f) void onCoverFileSelected(f);
                            e.currentTarget.value = '';
                        }}
                    />
                    <button
                        type="button"
                        onClick={() => coverInputRef.current?.click()}
                        disabled={coverUploading}
                        className="flex items-center gap-1.5 bg-black/50 hover:bg-black/70 backdrop-blur text-white text-xs font-semibold px-3 py-2 rounded-xl border border-white/20 transition-all shadow"
                    >
                        {coverUploading ? (
                            <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Subiendo...
                            </>
                        ) : (
                            <>
                                <Camera className="w-3.5 h-3.5" /> {coverUrl ? 'Cambiar portada' : 'Subir portada'}
                            </>
                        )}
                    </button>
                    {!coverUrl && <span className="text-[10px] text-white/50">1500 × 500 px</span>}
                </div>
            )}
        </div>
    );
}
