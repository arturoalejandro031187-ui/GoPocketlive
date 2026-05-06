'use client';

import { useRef } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { CoverFocalSlider } from '@/components/social/CoverFocalSlider';
import { CoverPanOverlay } from '@/components/social/CoverPanOverlay';
import { DEFAULT_COVER_IMAGE } from '@/lib/social/defaultProfileImages';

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
    /** Encuadre en perfil de empresa (PATCH /api/business-profiles/{id}); si no, se usa perfil personal. */
    businessProfileId?: string | null;
};

/**
 * Portada social compartida: misma UX en Feed Social (`/dashboard`) y perfil público propio.
 * Imagen + overlay de arrastre + panel de barras viven en el mismo contenedor `absolute inset-0`
 * para que el z-index sea coherente (el panel solo tapa su esquina, no todo el bloque encima del overlay).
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
    businessProfileId = null,
}: ProfileSocialCoverBannerProps) {
    const coverInputRef = useRef<HTMLInputElement>(null);
    const effectiveCoverUrl = coverUrl || DEFAULT_COVER_IMAGE;

    return (
        <div
            className="relative w-full max-h-[400px] bg-gradient-to-br from-red-600 via-pink-600 to-orange-500 overflow-hidden group"
            style={{ minHeight: '100px' }}
        >
            {/* Aspect ratio 3:1 */}
            <div style={{ paddingTop: '33.3333%' }} />

            {/* z-[1]: capa de portada; panel/botones llevan z mayor para quedar por encima del overlay de arrastre */}
            <div className="absolute inset-0 z-[1] w-full h-full">
                <img
                    src={effectiveCoverUrl}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover motion-reduce:transition-none select-none"
                    style={{
                        objectPosition: `${(coverFocalX * 100).toFixed(2)}% ${(coverFocalY * 100).toFixed(2)}%`,
                        objectFit: 'cover',
                        willChange: 'object-position',
                        WebkitUserDrag: 'none',
                        userSelect: 'none',
                    }}
                />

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
                    <div className="pointer-events-auto absolute bottom-2 left-2 z-[110] max-h-[calc(100%-8px)] max-w-[min(100%,220px)] touch-manipulation overflow-x-hidden overflow-y-auto overscroll-contain">
                        <CoverFocalSlider
                            valueX={coverFocalX}
                            valueY={coverFocalY}
                            token={token}
                            onPreview={onFocalLive}
                            onClose={() => onShowFocalSlider(false)}
                            onSaved={onFocalSliderSaved}
                            businessProfileId={businessProfileId}
                        />
                    </div>
                )}
            </div>

            {showControls && (
                <div className="pointer-events-none absolute bottom-3 right-4 z-[115] flex flex-col items-end gap-1">
                    {coverUrl && token && !showFocalSlider && (
                        <button
                            type="button"
                            onClick={() => onShowFocalSlider(true)}
                            className="pointer-events-auto bg-black/50 hover:bg-black/70 backdrop-blur w-fit min-w-[130px] flex justify-center text-white text-[11px] font-semibold px-3 py-1.5 rounded-xl border border-white/20 transition-all shadow mb-0.5"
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
                        className="pointer-events-auto flex items-center gap-1.5 bg-black/50 hover:bg-black/70 backdrop-blur text-white text-xs font-semibold px-3 py-2 rounded-xl border border-white/20 transition-all shadow"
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
                    {!coverUrl && <span className="text-[10px] text-white/70">{EMPTY_COVER_HINT}</span>}
                </div>
            )}
        </div>
    );
}
