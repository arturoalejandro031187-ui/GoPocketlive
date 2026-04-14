'use client';

import React from 'react';

interface GiftChipProps {
    giftName: string;
    donorName: string;
    /** Reservado por compatibilidad; ya no se muestra en UI */
    imageUrl?: string | null;
    emoji?: string | null;
    className?: string;
    /** Si es false, solo un texto corto “Regaló” (p. ej. junto al nombre en comentarios) */
    showLabel?: boolean;
}

/** Chip de texto: quién regaló y qué regalo (detalle en title), sin miniatura ni fondos oscuros. */
export function GiftChip({
    giftName,
    donorName,
    imageUrl,
    className = '',
    showLabel = true,
}: GiftChipProps) {
    return (
        <div
            className={`group inline-flex items-center gap-1.5 rounded-full bg-slate-900/50 hover:bg-slate-900/80 border border-white/10 px-2.5 py-1.5 shadow-xl backdrop-blur-md transition-all hover:scale-105 hover:shadow-purple-500/30 animate-in fade-in zoom-in-95 duration-300 ${className}`}
            title={`${giftName} - de ${donorName}`}
        >
            <div className="relative flex items-center justify-center w-8 h-8 shrink-0">
                {/* Glow de fondo animado */}
                <div className="absolute inset-0 rounded-full bg-purple-500/20 blur-xl group-hover:bg-purple-500/40 animate-pulse" />
                
                {imageUrl ? (
                    <img
                        src={imageUrl.replace('.jpg', '.png')}
                        alt={giftName}
                        className="relative w-8 h-8 object-contain z-10 motion-safe:animate-gift-float select-none drop-shadow-[0_0_8px_rgba(168,85,247,0.4)]"
                        loading="lazy"
                    />
                ) : null}
            </div>
            <div className="flex flex-col overflow-hidden">
                <span className="text-xs font-bold text-white truncate">{giftName}</span>
                {showLabel && (
                    <span className="text-[10px] text-purple-200/80 truncate">
                        de {donorName}
                    </span>
                )}
            </div>
        </div>
    );
}
